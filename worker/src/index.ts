// The Fandex API. One Worker: the shared catalog, the account layer, the IGDB
// proxy, and a ten-minute cron. docs/app-plan.md is the why; this file is the
// route table.
//
//   Public (no session)
//     GET  /v1/health
//     GET  /v1/catalog/delta?since&after&limit&count   the scoring pool, as a delta
//     GET  /v1/catalog/baseline                        which pool titles are the score's baseline
//     GET  /v1/catalog/mood-pace                       which moods and which pace each pool title has
//     GET  /v1/taxonomy                              tag categories, aliases, scoring config
//     GET  /v1/items/{id}?region                       one item's detail
//     GET  /v1/items/{type}/{slug}?region
//     GET  /v1/items/{id}/votes                        how many people voted on its tags
//     GET  /v1/resolve/{source}/{type}/{id}            find or fetch a provider title
//     POST /v1/lookup  {refs:[{source,type,id}]}       which of these are held (no fetch)
//     GET  /v1/shows/{id}/episodes
//     GET  /v1/search/games?q                          IGDB search (the secret stays here)
//     GET  /v1/calendar/{YYYY-MM}?region               the month's popular releases
//     POST /v1/catalog/release-dates {region, ids}     films whose date in that country differs
//     GET  /v1/catalog/season-premieres?month          seasons after the first that start that month
//
//   Sign-in
//     POST /v1/auth/google   {idToken, nonce}
//     POST /v1/auth/discord  {accessToken}         Discord's implicit grant, checked with Discord
//     POST /v1/auth/trakt    {accessToken}
//     POST /v1/auth/review   {username, password}  the store reviewer's demo account; a 404 without its secret
//     POST /v1/auth/merge    {mergeToken, resolution}
//     POST /v1/auth/logout
//
//   Your rows (session required)
//     GET    /v1/me
//     PUT    /v1/me/prefs
//     GET    /v1/me/state/{items|episodes|hidden|follows|votes|counts}
//     PUT    /v1/me/state
//     GET    /v1/me/export
//     GET    /v1/me/steam                          the Steam library and wishlist, for the device's sync
//     DELETE /v1/me

import { providerBreakerSnapshot } from "@/lib/http";
import { discoverIgdbFacetCards, discoverIgdbUpcoming, igdbConfigured, igdbImageUrl, igdbReleaseDate, isIgdbAddon, searchIgdbGames } from "@/lib/sources/igdb";
import { buildAccountExportJson, deleteAccount, disconnectIdentity, type MergeResolution } from "./account";
import { accountDetail, isAdmin, parseDays, usersSnapshot } from "./admin";
import { analyticsSnapshot, countPageView, flushPageViews } from "./telemetry";
import { bump, countAppBatch, countRequest, countSignup, flushUsage, usageOn, usageSnapshot } from "./usage";
import { parseScoreReports, saveScoreReports, scoreSummary } from "./scoreReport";
import {
  clearIpOverride, clearLabel, clearTagOverride, deleteAlias, deleteBundle, deleteCategory, parseAliases, parseCategory, parseCategoryWeights,
  parseIpOverride, parseLabel, parseScoringConfig, setIpOverride, parseTagOverrides, saveCategory, saveCategoryWeights, saveScoringConfig, setAlias, setLabel,
  setTagOverrides, dismissSuggestion, dismissedJson, parseDismissal, undismissSuggestion, type AliasTable,
} from "./adminScoring";
import { clearedSessionCookie, createSession, readSession, bumpSessionEpoch, sessionCookie, type Session } from "./auth/session";
import { completeMerge, MergesExhausted, signIn, SignupsClosed, type SignInOutcome } from "./auth/signin";
import { IdentityRejected, steamProfileName, verifyDiscordToken, verifyGoogleIdToken, verifySteamOpenId, verifyTraktToken, type VerifiedIdentity } from "./auth/verify";
import { capFrom, kvGet, kvSet, spend, spendSoft, spendSoftShared, spent } from "./budget";
import { calendarMonth, validMonth } from "./calendar";
import {
  catalogDeltaJson, catalogPlatformsJson, itemDetailJson, parseCursor, parseItemIds, regionalReleaseDatesJson, RELEASE_DATES_MAX, seasonPremieresJson,
  keepTaxonomy, keptTaxonomy, keptTaxonomyEtag, showEpisodesJson,
} from "./catalog/read";
import { noteSeen, SEEN_LOOKUP_MAX, wantTitles } from "./intake";
import { gameCard } from "./gameCard";
import { homeJson } from "./home";
import { LOOKUP_FACETS_MAX, LOOKUP_MAX, lookupRefsJson, parseRefs, resolveItem, useSharedIgdbToken } from "./catalog/resolve";
import { DB_SIZE_KEY, runFastScheduled, runScheduled } from "./cron";
import { noteItemViewed } from "./freshness";
import { baselineJson, FAST_CRON } from "./baseline";
import { moodPaceJson } from "./moodPace";
import { shelves } from "./shelves";
import { applyVotes, correctByHand, correctionsJson, itemVotesJson, parseHandCorrection, parseVotes, tagVotesOn, votesJson } from "./votes";
import { DEFAULT_DAILY_STEAM_CAP, steamLibrary } from "./steam";
import { coverRoute } from "./covers";
import { nowSeconds } from "./d1";
import { DEV_ACCOUNTS, devConnect, devLogin, devLoginAllowed } from "./devLogin";
import type { Env } from "./env";
import { isReviewUser, reviewLogin, reviewLoginOn } from "./reviewLogin";
import { allow, BodyError, cachedAnswer, clientIp, csrfOk, error, json, preflight, readJson, trustedOrigin, withCors } from "./http";
import {
  applyStateWrite, BadRequest, DEFAULT_DAILY_USER_READ_CAP_PER_USER, DEFAULT_DAILY_USER_WRITE_CAP, DEFAULT_DAILY_USER_WRITE_CAP_PER_USER, episodeStateJson, followsCount, followsJson, hiddenJson,
  itemStateJson, parsePrefs, parseStateWrite, profileJson, writePrefs, type RowsOut,
} from "./me";
import { stateCounts } from "./keptCounts";
import { countInvocation, flushLoad, loadFlushDue, loadSnapshot, meteredDb, whoAsks } from "./load";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;
const TYPES = new Set(["movie", "show", "game", "book", "boardgame"]);

const AUTH_BODY_MAX = 16 * 1024;
const LOOKUP_BODY_MAX = 256 * 1024;
const DATES_BODY_MAX = 16 * 1024;
const STATE_BODY_MAX = 2 * 1024 * 1024;

/**
 * Daily ceilings on the two open routes that read many rows a call. Priced so
 * both at their caps stay under half of D1 Free's 5M reads a day: a delta page
 * reads up to ~400 rows (4,000 pages, ~1.6M), a looked-up ref two (300,000 refs,
 * ~0.6M). A normal day is a few hundred of each.
 */
const DEFAULT_DAILY_DELTA_CAP = 4000;
const DEFAULT_DAILY_LOOKUP_CAP = 300_000;
/** What building one Home answer counts for against the same cap: about the cards it looks up. */
const HOME_BUILD_UNITS = 500;

/** A short client-side cache for catalog reads. The data changes on the scale of days. */
const CATALOG_CACHE = { "Cache-Control": "public, max-age=300" };
const PRIVATE = { "Cache-Control": "private, no-store" };
/** Films the release-dates route answers per UTC day, across everybody. A film is up to twenty row reads. */
const DEFAULT_DAILY_DATES_CAP = 200_000;
/** What one lookup call costs at least, however few refs it carries. */
const LOOKUP_MIN_UNITS = 20;
/** What one release-dates call costs at least, however few films it asks about. */
const DATES_MIN_UNITS = 20;
/** Data exports one account may ask for per UTC day. Each reads every row it holds. */
const DAILY_EXPORTS_PER_USER = 10;

type Ctx = { env: Env; request: Request; url: URL; defer: (p: Promise<unknown>) => void };

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Who this run is charged to, and a database that counts its rows for them (load.ts).
    const who = whoAsks(request);
    countInvocation(who);
    if (request.method === "OPTIONS") return preflight(env, request);
    const c: Ctx = { env, request, url: new URL(request.url), defer: (p) => ctx.waitUntil(p) };
    // Who is asking, for the caps that keep a share for accounts and the cron
    // (audit D9, budget.ts). Asked only when a capped path needs it, and once:
    // no token is anonymous at no cost; a token costs the session check.
    let anonymous: Promise<boolean> | null = null;
    c.env = {
      ...env,
      DB: meteredDb(env.DB, who),
      RAW: meteredDb(env.RAW, who),
      anonymousCaller: () => (anonymous ??= request.headers.has("Authorization")
        ? actingSession(c).then((s) => !s, () => true)
        : Promise.resolve(true)),
    };
    let response: Response;
    try {
      response = await route(c);
    } catch (e) {
      if (e instanceof BodyError) response = error(e.status, e.status === 413 ? "payload-too-large" : "bad-request", e.message);
      else if (e instanceof BadRequest) response = error(400, "bad-request", e.message);
      else if (e instanceof MergesExhausted) response = error(503, "budget-exhausted", "Fandex cannot join more accounts until tomorrow (UTC).");
      else if (e instanceof SignupsClosed) response = error(503, "signups-closed", "Fandex is not taking new accounts right now. Try again tomorrow.");
      else {
        console.error("unhandled", { path: c.url.pathname, error: e instanceof Error ? e.stack ?? e.message : String(e) });
        response = error(500, "internal");
      }
    }
    // After the answer is decided, and never able to change it (usage.ts).
    countRequest(c.env, request.method, c.url.pathname.split("/").filter(Boolean), response.status, c.defer);
    if (loadFlushDue()) c.defer(flushLoad(env.DB));
    return withCors(env, request, response);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    countInvocation("cron");
    const counted: Env = { ...env, DB: meteredDb(env.DB, "cron"), RAW: meteredDb(env.RAW, "cron") };
    ctx.waitUntil(
      (controller.cron === FAST_CRON ? runFastScheduled(counted, controller.scheduledTime) : runScheduled(counted))
        .finally(() => (loadFlushDue() ? flushLoad(env.DB) : 0)),
    );
  },
} satisfies ExportedHandler<Env>;

async function route(c: Ctx): Promise<Response> {
  const { request, url } = c;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] !== "v1") return error(404, "not-found");
  const method = request.method;
  const [, a, b, d, e] = parts;

  // HEAD too: it is what an uptime check sends.
  if (a === "health" && !b && (method === "GET" || method === "HEAD")) {
    const res = await health(c);
    return method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
  }

  // Any other route that answers GET answers HEAD as GET would, without the body
  // (HEAD on an item was a 405, 2026-10-23). It runs the GET, limits and caps included.
  if (method === "HEAD" && !(a === "cover")) {
    const allowed = methodsFor(parts.slice(1).join("/"));
    if (allowed?.split(", ").includes("GET")) {
      const res = await route({ ...c, request: new Request(request, { method: "GET" }) });
      return new Response(null, { status: res.status, headers: res.headers });
    }
  }

  if (a === "catalog" && b === "delta" && method === "GET") {
    // Open to anybody and up to ~400 rows read a page, so a script looping on it
    // could spend the day's 5M reads and stop every query until midnight UTC.
    if (!(await allow(c.env.RL_READ, `delta:${clientIp(request)}`))) return error(429, "rate-limited");
    if (!spendSoftShared(c.env.DB, "delta_pages", capFrom(c.env.DAILY_DELTA_CAP, DEFAULT_DAILY_DELTA_CAP), 1, c.defer, await c.env.anonymousCaller!())) {
      return error(503, "budget-exhausted", "The catalog cannot be synced again until tomorrow (UTC).");
    }
    const body = await catalogDeltaJson(
      c.env.DB,
      parseCursor(url.searchParams.get("since"), url.searchParams.get("after")),
      Number(url.searchParams.get("limit") ?? 0),
      url.searchParams.get("count") === "1",
    );
    // Not cacheable: the answer for a given cursor changes as items change.
    return json(body, 200, { "Cache-Control": "no-store" });
  }

  if (a === "catalog" && b === "platforms" && method === "GET") {
    // A build is the only costly path, so only a build meets the limiter and
    // the day's cap. Thirty-one countries exist; a normal day builds a handful.
    const body = await catalogPlatformsJson(c.env, url.searchParams.get("region"), async () =>
      (await allow(c.env.RL_RESOLVE, `platforms:${clientIp(request)}`)) && (await spend(c.env.DB, "platform_builds", 40)));
    if (!body) return error(503, "budget-exhausted", "This country's line-up is not built yet. Try again later.");
    return json(body, 200, { "Cache-Control": "public, max-age=3600" });
  }

  if (a === "catalog" && b === "baseline" && method === "GET" && !d) {
    // Which pool titles are the score's baseline (src/baseline.ts). A device asks
    // once a day and mostly gets a 304 off one kept row; only a rebuild reads
    // the table, at most every six hours and under a cap of its own.
    const answer = await baselineJson(c.env.DB, async () =>
      (await allow(c.env.RL_RESOLVE, `baseline:${clientIp(request)}`)) && (await spend(c.env.DB, "baseline_builds", 24)));
    if (!answer) return error(503, "budget-exhausted", "The baseline list is not built yet. Try again later.");
    const asked = request.headers.get("If-None-Match");
    if (asked && asked === answer.etag) return new Response(null, { status: 304, headers: { ETag: answer.etag, "Cache-Control": "no-cache" } });
    return json(answer.body, 200, { ETag: answer.etag, "Cache-Control": "no-cache" });
  }

  if (a === "catalog" && b === "mood-pace" && method === "GET" && !d) {
    // The same shape as the baseline list above: one kept row, a 304 most days.
    const answer = await moodPaceJson(c.env.DB, async () =>
      (await allow(c.env.RL_RESOLVE, `mood-pace:${clientIp(request)}`)) && (await spend(c.env.DB, "mood_pace_builds", 24)));
    if (!answer) return error(503, "budget-exhausted", "The mood list is not built yet. Try again later.");
    const asked = request.headers.get("If-None-Match");
    if (asked && asked === answer.etag) return new Response(null, { status: 304, headers: { ETag: answer.etag, "Cache-Control": "no-cache" } });
    return json(answer.body, 200, { ETag: answer.etag, "Cache-Control": "no-cache" });
  }

  if (a === "catalog" && b === "season-premieres" && method === "GET" && !d) {
    // An indexed range read of a few dozen rows, the same answer for everybody.
    const month = url.searchParams.get("month") ?? "";
    if (!validMonth(month)) return error(400, "bad-request", "Expected ?month=YYYY-MM within two years of today");
    return json(await seasonPremieresJson(c.env.DB, month), 200, { "Cache-Control": "public, max-age=3600" });
  }

  if (a === "catalog" && b === "release-dates" && method === "POST" && !d) {
    const body = (await readJson(request, DATES_BODY_MAX)) as { region?: unknown } | null;
    const ids = parseItemIds(body);
    if (!ids) return error(400, "bad-request", `Expected {region, ids: [item id]}, at most ${RELEASE_DATES_MAX}`);
    // Every film asked about is a blob read, so this one meets the limiter on every call.
    if (!(await allow(c.env.RL_RESOLVE, `dates:${clientIp(request)}`))) return error(429, "rate-limited");
    // A limiter alone let a handful of addresses read the day away, up to
    // twenty rows a film (audit, 2026-11-22). Counted in films asked about.
    if (!spendSoftShared(c.env.DB, "date_films", capFrom(c.env.DAILY_DATES_CAP, DEFAULT_DAILY_DATES_CAP), Math.max(ids.length, DATES_MIN_UNITS), c.defer, await c.env.anonymousCaller!())) {
      return error(503, "budget-exhausted", "Fandex cannot answer more release dates until tomorrow (UTC).");
    }
    const region = typeof body?.region === "string" ? body.region : null;
    return json(await regionalReleaseDatesJson(c.env, ids, region), 200, { "Cache-Control": "no-store" });
  }

  if (a === "taxonomy" && method === "GET") {
    // Devices ask on every start and every return to the app, so the usual
    // answer is a 304 off one kept row. no-cache: a browser must ask too, or a
    // change waits out its HTTP cache.
    const asked = request.headers.get("If-None-Match");
    const notModified = (etag: string) => new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": "no-cache" } });
    if (asked && asked === (await keptTaxonomyEtag(c.env.DB))) return notModified(asked);
    // The full answer is limited; the 304 above is one kept row and stays open,
    // so phones sharing a carrier's address are not refused (audit D8). A
    // refused device keeps the taxonomy it stored.
    if (!(await allow(c.env.RL_READ, `taxonomy:${clientIp(request)}`))) return error(429, "rate-limited");
    const { body, etag } = await keptTaxonomy(c.env.DB);
    if (asked === etag) return notModified(etag);
    return json(body, 200, { ETag: etag, "Cache-Control": "no-cache" });
  }

  if (a === "items" && method === "GET") {
    // How many people said what about its tags (votes.ts). Asked when the voting sheet opens, by anybody.
    if (b && UUID.test(b) && d === "votes" && !e) {
      if (!(await allow(c.env.RL_READ, `item-votes:${clientIp(request)}`))) return error(429, "rate-limited");
      if (!spendSoftShared(c.env.DB, "lookup_refs", capFrom(c.env.DAILY_LOOKUP_CAP, DEFAULT_DAILY_LOOKUP_CAP), LOOKUP_MIN_UNITS, c.defer, await c.env.anonymousCaller!())) {
        return error(503, "budget-exhausted");
      }
      return json(await itemVotesJson(c.env.DB, b.toLowerCase()), 200, { "Cache-Control": "no-store" });
    }
    const region = url.searchParams.get("region");
    let body: string | null = null;
    if (b && !d && UUID.test(b)) body = await itemDetailJson(c.env, { id: b.toLowerCase() }, region);
    else if (b && d && !e && TYPES.has(b) && SLUG.test(d)) body = await itemDetailJson(c.env, { type: b, slug: d }, region);
    else return error(400, "bad-request");
    // After the answer: a copy a month old is queued for a refresh (freshness.ts), so the next visit sees it fresh.
    const viewed = body ? /^\{"id":"([0-9a-f-]{36})"/.exec(body)?.[1] : null;
    if (viewed) c.defer(noteItemViewed(c.env, viewed));
    return body ? json(body, 200, CATALOG_CACHE) : error(404, "not-found");
  }

  if (a === "resolve" && method === "GET" && b && d && e) return resolve(c, b, d, e);

  if (a === "lookup" && method === "POST" && !b) {
    const body = await readJson(request, LOOKUP_BODY_MAX);
    const refs = parseRefs(body);
    if (!refs) return error(400, "bad-request", `Expected {refs: [{source, type, id}]}, at most ${LOOKUP_MAX}`);
    const facets = (body as { facets?: unknown } | null)?.facets === true;
    if (facets && refs.length > LOOKUP_FACETS_MAX) return error(400, "bad-request", `At most ${LOOKUP_FACETS_MAX} refs with facets`);
    // Two primary-key reads a ref and no sign-in needed: the cheapest way to
    // spend the day's reads, so both a limiter and a daily count of refs.
    if (!(await allow(c.env.RL_READ, `lookup:${clientIp(request)}`))) return error(429, "rate-limited");
    if (!spendSoftShared(c.env.DB, "lookup_refs", capFrom(c.env.DAILY_LOOKUP_CAP, DEFAULT_DAILY_LOOKUP_CAP), Math.max(refs.length, LOOKUP_MIN_UNITS), c.defer, await c.env.anonymousCaller!())) {
      return error(503, "budget-exhausted", "Fandex cannot look up more titles until tomorrow (UTC).");
    }
    // A lookup the size of a screen names the cards a screen showed. The ids the catalog lacks are
    // noted, with the day and nothing of the caller, so a title seen on two days is stored
    // (intake.ts, lane 4). ⚠️ Not the facets lookup: the app sends that one only for cards it
    // already knows are held, so it never names a title the catalog lacks.
    if (refs.length <= SEEN_LOOKUP_MAX) c.defer(noteSeen(c.env, refs).catch((e) => console.warn("note_seen_failed", { error: e instanceof Error ? e.message : String(e) })));
    // A person's or a studio's page names its most popular titles (`want`): a signed-in open queues
    // the ones the catalog lacks at once (intake.ts, `wantTitles`). The session is only asked
    // whether there is one, after the answer has gone out, and nothing of it is written.
    const want = parseRefs({ refs: (body as { want?: unknown } | null)?.want });
    if (want) {
      c.defer(actingSession(c).then((s) => (s ? wantTitles(c.env, want) : 0))
        .catch((e) => console.warn("want_titles_failed", { error: e instanceof Error ? e.message : String(e) })));
    }
    return json(await lookupRefsJson(c.env.DB, refs, { facets }), 200, { "Cache-Control": "no-store" });
  }

  if (a === "shows" && d === "episodes" && method === "GET" && b) {
    // Not a UUID is no such show, not a wrong verb: it fell through to the 405 table (2026-10-23).
    if (!UUID.test(b)) return error(404, "not-found");
    const id = b.toLowerCase();
    // One show can hold more than a thousand episode rows and nobody signs in
    // to ask, so a few thousand calls were a day's row reads (audit, 2026-11-22).
    // The edge keeps each show's answer for ten minutes, keyed on the id alone,
    // and what still reaches the database meets the limiter. The app asks once
    // per opened show page (EpisodeTracker), far under it.
    const cacheKey = new Request(`https://cache.fandex.internal/shows/${id}/episodes`);
    const hit = await caches.default.match(cacheKey);
    if (hit) return cachedAnswer(hit, CATALOG_CACHE["Cache-Control"]);
    if (!(await allow(c.env.RL_READ, `episodes:${clientIp(request)}`))) return error(429, "rate-limited");
    const body = await showEpisodesJson(c.env.DB, id);
    if (!body) return error(404, "not-found");
    const response = json(body, 200, CATALOG_CACHE);
    const kept = new Response(response.clone().body, response);
    kept.headers.set("Cache-Control", "public, max-age=600");
    c.defer(caches.default.put(cacheKey, kept));
    return response;
  }

  // Books and board games: worker/src/shelves.ts.
  const shelf = await shelves(c, method, a, b, d);
  if (shelf) return shelf;

  // A book cover copied from Hardcover: worker/src/covers.ts.
  const cover = await coverRoute(c, method, parts);
  if (cover) return cover;

  if (a === "search" && b === "games" && method === "GET") return searchGames(c);
  if (a === "browse" && b === "games" && !d && method === "GET") return browseGames(c);
  if (a === "facet" && b === "games" && !d && method === "GET") return facetGames(c);

  if (a === "calendar" && b && !d && method === "GET") {
    const out = await calendarMonth(c.env, b, url.searchParams.get("region"),
      () => allow(c.env.RL_RESOLVE, `calendar:${clientIp(request)}`), undefined, c.defer);
    if (out.ok) return json(out.body, 200, { "Cache-Control": "public, max-age=900" });
    switch (out.reason) {
      case "bad-request": return error(400, "bad-request", "Expected /v1/calendar/YYYY-MM within two years of today");
      case "rate-limited": return error(429, "rate-limited");
      case "budget": return error(503, "budget-exhausted");
      case "provider": return error(502, "provider-unavailable");
    }
  }

  // Home's months, popular lists and which of their cards are held, in one answer (home.ts).
  // Built from stored rows only; the edge keeps it ten minutes a country, so a build is rare.
  if (a === "home" && method === "GET" && !b) {
    const region = url.searchParams.get("region");
    const month = url.searchParams.get("month");
    const cacheKey = new Request(`https://cache.fandex.internal/home?v=1&region=${encodeURIComponent((region ?? "").toUpperCase())}&month=${encodeURIComponent(month ?? "")}`);
    const hit = await caches.default.match(cacheKey);
    if (hit) return cachedAnswer(hit, "public, max-age=600");
    if (!(await allow(c.env.RL_READ, `home:${clientIp(request)}`))) return error(429, "rate-limited");
    if (!spendSoftShared(c.env.DB, "lookup_refs", capFrom(c.env.DAILY_LOOKUP_CAP, DEFAULT_DAILY_LOOKUP_CAP), HOME_BUILD_UNITS, c.defer, await c.env.anonymousCaller!())) {
      return error(503, "budget-exhausted");
    }
    const body = await homeJson(c.env, region, month);
    if (!body) return error(400, "bad-request", "Expected /v1/home?month=YYYY-MM within two years of today");
    const response = json(body, 200, { "Cache-Control": "public, max-age=600" });
    c.defer(caches.default.put(cacheKey, response.clone()));
    return response;
  }

  if (a === "auth" && method === "POST") {
    if (b === "google" || b === "trakt" || b === "discord") return authenticate(c, b);
    if (b === "steam") return connectSteam(c);
    if (b === "review" && !d && reviewLoginOn(c.env)) return reviewSignIn(c);
    if (b === "merge") return merge(c);
    if (b === "logout") return logout(c);
  }

  // The pageview beacon. It answers 200 whatever it decided: a page has no use
  // for the outcome, and a script probing the gate learns nothing from it.
  if (a === "t" && b === "pv" && method === "POST" && !d) {
    if (!(await allow(c.env.RL_WRITE, `pv:${clientIp(request)}`))) return json({ ok: true }, 200, PRIVATE);
    const session = await readSession(c.env, request, c.defer);
    let body: unknown = null;
    try { body = await readJson(request, AUTH_BODY_MAX); } catch { /* an unreadable body is a bad request, decided below */ }
    await countPageView(c.env, request, body, !!session, new Date(), c.defer);
    return json({ ok: true }, 200, PRIVATE);
  }

  // The app's usage counts (usage.ts): totals a device gathered, sent as one
  // batch. No session is read and nothing about the sender is kept. Like the
  // beacon it answers 200 whatever it decided.
  if (a === "t" && b === "usage" && method === "POST" && !d) {
    if (!usageOn(c.env)) return json({ ok: true }, 200, PRIVATE);
    if (!(await allow(c.env.RL_WRITE, `usage:${clientIp(request)}`))) return json({ ok: true }, 200, PRIVATE);
    let body: unknown = null;
    try { body = await readJson(request, AUTH_BODY_MAX); } catch { /* an unreadable body counts nothing */ }
    countAppBatch(c.env, body, c.defer);
    return json({ ok: true }, 200, PRIVATE);
  }

  if (a === "me") return me(c, method, b, d);

  if (a === "admin") return admin(c, method, b, d);

  // A test account, on a developer's machine only (src/devLogin.ts). Anywhere
  // else this is a path that does not exist.
  if (a === "dev" && b === "login" && method === "POST" && !d && devLoginAllowed(c.env, url)) {
    const body = (await readJson(request, AUTH_BODY_MAX).catch(() => null)) as { account?: unknown; connect?: unknown } | null;
    const name = typeof body?.account === "string" ? body.account : "smoketest";
    // Connect: add that test account's way in to the signed-in one, through
    // the real signIn(), which is how joining two accounts is tested locally.
    if (body?.connect === true) {
      const session = await readSession(c.env, c.request, c.defer);
      if (!session) return error(401, "unauthorized");
      const joined = await devConnect(c.env, name, session.user);
      if (!joined) return error(400, "bad-request", `account must be one of: ${Object.keys(DEV_ACCOUNTS).join(", ")}`);
      return signInResponse(c, joined);
    }
    const out = await devLogin(c.env, name);
    if (!out) return error(400, "bad-request", `account must be one of: ${Object.keys(DEV_ACCOUNTS).join(", ")}`);
    return signInResponse(c, { kind: out.created ? "created" : "signed-in", token: out.token, user: out.user });
  }

  // A real route asked with the wrong verb: say which verbs it takes.
  const allowed = methodsFor(parts.slice(1).join("/"));
  if (allowed) return json({ error: "method-not-allowed" }, 405, { Allow: allowed, "Cache-Control": "no-store" });

  return error(404, "not-found");
}

/**
 * The public routes and the verbs each takes, for the 405 above. `/v1/me` and
 * `/v1/admin` answer for themselves, and must: an admin route says 404 to
 * anybody who is not an admin, whatever the verb.
 */
const PUBLIC_ROUTES: [RegExp, string][] = [
  [/^health$/, "GET, HEAD"],
  [/^catalog\/(delta|platforms|baseline|mood-pace)$/, "GET"],
  [/^catalog\/release-dates$/, "POST"],
  [/^taxonomy$/, "GET"],
  [/^items\/[^/]+(\/[^/]+)?$/, "GET"],
  [/^resolve\/[^/]+\/[^/]+\/[^/]+$/, "GET"],
  [/^lookup$/, "POST"],
  [/^home$/, "GET"],
  [/^shows\/[^/]+\/episodes$/, "GET"],
  [/^search\/(games|books|boardgames)$/, "GET"],
  [/^browse\/(games|books|boardgames)$/, "GET"],
  [/^facet\/(games|books)$/, "GET"],
  [/^features$/, "GET"],
  [/^cover\/hardcover\/.+$/, "GET, HEAD"],
  [/^calendar\/[^/]+$/, "GET"],
  [/^auth\/(google|trakt|discord|steam|merge|logout)$/, "POST"],
  [/^t\/(pv|usage)$/, "POST"],
];

function methodsFor(path: string): string | null {
  return PUBLIC_ROUTES.find(([shape]) => shape.test(path))?.[1] ?? null;
}

// ── Public ───────────────────────────────────────────────────────────────────

async function health(c: Ctx): Promise<Response> {
  // Is D1 answering. That is all a stranger is told: the day's budgets told
  // anyone how close each cap was, which is a map for spending it (audit D13,
  // 2026-11-22). An admin's token also gets how much of today's budgets is
  // gone. `hardcover` is requests against Hardcover's 5,000 a day (capped at
  // 4,000 here), `covers` the covers copied from it today.
  const session = await actingSession(c);
  if (!session || !isAdmin(c.env, session.user.userId)) {
    await c.env.DB.prepare("SELECT 1").first();
    return json({ ok: true, time: nowSeconds() }, 200, { "Cache-Control": "no-store" });
  }
  const fetches = await spent(c.env.DB, "fetch");
  const userWrites = await spent(c.env.DB, "user_writes");
  const smallSaves = await spent(c.env.DB, "small_saves");
  const hardcover = await spent(c.env.DB, "hardcover");
  const covers = await spent(c.env.DB, "cover");
  // As of the last daily housekeeping (audit D10). D1 Free holds 500 MB a database.
  const dbBytes = Number((await kvGet(c.env.DB, DB_SIZE_KEY)) ?? 0);
  // Providers this isolate has stopped calling, as the old site's health had.
  // ⚠️ One isolate's view: `{}` here says this isolate has seen no trouble, not
  // that TMDB and IGDB are up. A host listed here IS being refused, though.
  const openProviderCircuits = providerBreakerSnapshot();
  return json({ ok: true, time: nowSeconds(), today: { fetches, userWrites, smallSaves, hardcover, covers }, dbBytes, openProviderCircuits }, 200, { "Cache-Control": "no-store" });
}

async function resolve(c: Ctx, source: string, type: string, id: string): Promise<Response> {
  // The limiter is consulted only if the title has to be FETCHED.
  const out = await resolveItem(c.env, source, type, id, () => allow(c.env.RL_RESOLVE, `resolve:${clientIp(c.request)}`));
  if (out.ok) return json({ id: out.id, created: out.created }, 200, { "Cache-Control": "no-store" });
  switch (out.reason) {
    case "bad-request": return error(400, "bad-request");
    case "rate-limited": return error(429, "rate-limited");
    case "not-found": return error(404, "not-found");
    // The day's provider budget is spent. Not the caller's fault and not
    // retryable today, so 503 with the reason rather than a 429.
    case "budget": return error(503, "budget-exhausted", "The catalog cannot fetch new titles until tomorrow (UTC).");
    case "provider": return error(502, "provider-unavailable");
  }
}

async function searchGames(c: Ctx): Promise<Response> {
  // Angle brackets are dropped before anything else sees the term. No title
  // needs one, and IGDB's edge refuses a request carrying a tag: "<script>"
  // came back as an error from the provider, which reads as IGDB being down
  // and counts towards shutting it off for everybody (SM66, 2026-10-11).
  const q = (c.url.searchParams.get("q") ?? "").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  if (q.length < 2) return error(400, "bad-request", "q must be at least two characters");

  // The edge cache answers a repeat of the same search without spending an IGDB
  // call. Keyed on the normalised term, not the raw url.
  const cacheKey = new Request(`https://cache.fandex.internal/search/games?v=${GAME_CARD_VERSION}&q=${encodeURIComponent(q.toLowerCase())}`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return cachedAnswer(hit);

  if (!(await allow(c.env.RL_RESOLVE, `search:${clientIp(c.request)}`))) return error(429, "rate-limited");

  useSharedIgdbToken(c.env);
  let rows: any[];
  try {
    rows = await searchIgdbGames(q, 20);
  } catch (e) {
    console.warn("igdb_search_failed", { error: e instanceof Error ? e.message : String(e) });
    return error(502, "provider-unavailable");
  }
  // The same card every other games route answers with: search used to build
  // its own, without genres or the artwork fallback, so a searched game had
  // nothing to estimate a score from.
  const results = rows.filter((g) => g?.id && g?.name).map(gameCard);
  const response = json({ results }, 200, { "Cache-Control": "public, max-age=3600" });
  // Never cache an empty answer for long: an empty result during an IGDB hiccup
  // would pin "no such game" in place for the whole TTL.
  if (results.length) c.defer(cache.put(cacheKey, response.clone()));
  return response;
}

/**
 * The game card's shape, in the edge cache keys of every route that answers
 * with it. Bump it when gameCard changes, or the old shape is served for up to
 * a week (2: genres, 2026-10-18; 3: search uses it too, 2026-10-23; 4: `addon`,
 * and search re-ranked, 2026-10-23).
 */
const GAME_CARD_VERSION = 4;

/** Pages of upcoming games a browse asks for. The old site's feed went ten pages deep at most. */
const BROWSE_GAME_PAGES = 10;
/** The old site's browse window: about eighteen months ahead (src/lib/discoverFeed.ts, DAYS_WINDOW). */
const BROWSE_WINDOW_DAYS = 550;

/** "Recent" is the old site's trending games: out in the last sixty days (discoverFeed.ts, fetchTrendingGames). */
const RECENT_GAME_DAYS = 60;

/**
 * Upcoming games, most anticipated first, forty a page: the Search screen's
 * feed when nothing is typed, beyond what the catalog holds. With
 * `window=recent`, the games out in the last sixty days, most rated first:
 * Home's "Popular right now". The old site's
 * IGDB page (discoverFeed.ts, igdbGamePage), card fields only. Films and shows
 * the device asks TMDB for itself. Nothing is stored and no D1 row is read:
 * the edge cache answers a repeat for six hours, which is what makes a
 * crawler or a busy day cost one IGDB call per page.
 */
async function browseGames(c: Ctx): Promise<Response> {
  const page = Number(c.url.searchParams.get("page") ?? "1");
  if (!Number.isInteger(page) || page < 1 || page > BROWSE_GAME_PAGES) return error(400, "bad-request", `page must be 1 to ${BROWSE_GAME_PAGES}`);
  // Keyed by the day, so the window moves with it.
  const day = new Date().toISOString().slice(0, 10);
  const recent = c.url.searchParams.get("window") === "recent";
  const cacheKey = new Request(`https://cache.fandex.internal/browse/games?v=${GAME_CARD_VERSION}&day=${day}&page=${page}&recent=${recent ? 1 : 0}`);
  const hit = await caches.default.match(cacheKey);
  if (hit) return cachedAnswer(hit);
  if (!(await allow(c.env.RL_RESOLVE, `browse:${clientIp(c.request)}`))) return error(429, "rate-limited");

  useSharedIgdbToken(c.env);
  const now = Math.floor(Date.now() / 1000);
  const rows = recent
    ? await discoverIgdbUpcoming(now - RECENT_GAME_DAYS * 86_400, now, 40, (page - 1) * 40, "total_rating_count", "card")
    : await discoverIgdbUpcoming(now, now + BROWSE_WINDOW_DAYS * 86_400, 40, (page - 1) * 40, "hypes", "card");
  const results = rows.filter((g) => g?.id && g?.name).map(gameCard);
  const response = json({ results, page, more: results.length === 40 && page < BROWSE_GAME_PAGES }, 200, { "Cache-Control": "public, max-age=3600" });
  // discoverIgdbUpcoming answers [] for a failure too: never keep an empty page.
  if (results.length) c.defer(caches.default.put(cacheKey, new Response(response.clone().body, { headers: { ...Object.fromEntries(response.headers), "Cache-Control": "public, max-age=21600" } })));
  return response;
}

/**
 * A tag's or a studio's games, most rated first: what a facet page adds from
 * IGDB beyond the catalog. The old site did this for tags and cached it for a
 * week, because IGDB's contains-match over themes, keywords and genres took
 * 4.3 to 4.7 s (src/lib/detail/publicFacetDetail.ts). Same week here, at the
 * edge. A failed call is answered 502 and not cached; a tag IGDB knows no games
 * for is cached as empty, so it is not asked again on every visit.
 */
async function facetGames(c: Ctx): Promise<Response> {
  const kind = c.url.searchParams.get("kind");
  const label = (c.url.searchParams.get("q") ?? "").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  if ((kind !== "tag" && kind !== "studio" && kind !== "franchise") || label.length < 2) return error(400, "bad-request", "kind must be tag, studio or franchise, q at least two characters");
  const cacheKey = new Request(`https://cache.fandex.internal/facet/games?v=${GAME_CARD_VERSION}&kind=${kind}&q=${encodeURIComponent(label.toLowerCase())}`);
  const hit = await caches.default.match(cacheKey);
  if (hit) return cachedAnswer(hit);
  if (!(await allow(c.env.RL_RESOLVE, `facet:${clientIp(c.request)}`))) return error(429, "rate-limited");

  useSharedIgdbToken(c.env);
  let rows: any[];
  try {
    rows = await discoverIgdbFacetCards(kind, label, 40);
  } catch (e) {
    console.warn("igdb_facet_failed", { error: e instanceof Error ? e.message : String(e) });
    return error(502, "provider-unavailable");
  }
  const results = rows.filter((g) => g?.id && g?.name).map(gameCard);
  const response = json({ results }, 200, { "Cache-Control": "public, max-age=3600" });
  // An empty answer is kept only when IGDB was really asked. With the kill switch
  // on, every facet answers [] without a call, and keeping that for a week would
  // outlast the switch by the whole week.
  if (results.length || igdbConfigured()) {
    c.defer(caches.default.put(cacheKey, new Response(response.clone().body, { headers: { ...Object.fromEntries(response.headers), "Cache-Control": "public, max-age=604800" } })));
  }
  return response;
}

// ── Sign-in ──────────────────────────────────────────────────────────────────

/**
 * The session a request may ACT with: one sent as a Bearer token. The cookie a
 * browser on our own origin also holds is good for one thing only, telling the
 * pageview beacon that somebody is signed in. It used to count everywhere, and
 * a cookie that outlived a failed sign-out then made the NEXT person's sign-in
 * in that browser join the previous person's account (audit, 2026-11-22). Every
 * client sends the Bearer token on every call (mobile/src/lib/api.ts), so a
 * request with the cookie alone is not one of ours acting for a user.
 */
async function actingSession(c: Ctx): Promise<Session | null> {
  const session = await readSession(c.env, c.request, c.defer);
  if (!session || session.via !== "bearer") return null;
  // Taking the reviewer's secret away ends the sessions it gave out as well.
  if (isReviewUser(session.user.userId) && !reviewLoginOn(c.env)) return null;
  return session;
}

function signInResponse(c: Ctx, out: SignInOutcome | { kind: "merged"; token: string; user: Session["user"] }): Response {
  switch (out.kind) {
    case "provider-taken":
      return error(409, "provider-taken", undefined, { provider: out.provider, conflict: out.conflict });
    case "merge-required":
      return error(409, "merge-required", undefined, { mergeToken: out.mergeToken, conflicts: out.conflicts, mine: out.mine, theirs: out.theirs, provider: out.provider });
    default: {
      const headers: Record<string, string> = { ...PRIVATE };
      // A browser client on an origin we serve also gets the cookie. The app has
      // no cookie jar worth trusting and uses the token in the body.
      if (trustedOrigin(c.env, c.request)) headers["Set-Cookie"] = sessionCookie(out.token);
      return json({ outcome: out.kind, token: out.token, user: out.user }, 200, headers);
    }
  }
}

async function authenticate(c: Ctx, provider: "google" | "trakt" | "discord"): Promise<Response> {
  if (!(await allow(c.env.RL_AUTH, `auth:${clientIp(c.request)}`))) return error(429, "rate-limited");
  const body = (await readJson(c.request, AUTH_BODY_MAX)) as Record<string, unknown> | null;
  const credential = provider === "google" ? body?.idToken : body?.accessToken;
  if (typeof credential !== "string" || !credential) return error(400, "bad-request", "Missing credential");
  // The secret behind the token's nonce (auth/verify.ts). Required: a Google
  // token on its own is never enough.
  const nonce = provider === "google" ? body?.nonce : "";
  if (typeof nonce !== "string" || (provider === "google" && !nonce)) return error(400, "bad-request", "Missing nonce");

  let identity: VerifiedIdentity;
  try {
    identity = provider === "google"
      ? await verifyGoogleIdToken(c.env, credential, nonce)
      : provider === "discord"
        ? await verifyDiscordToken(c.env, credential)
        : await verifyTraktToken(c.env, credential);
  } catch (e) {
    if (e instanceof IdentityRejected) return error(401, "identity-rejected", e.message);
    console.warn("identity_check_failed", { provider, error: e instanceof Error ? e.message : String(e) });
    return error(502, "provider-unavailable");
  }

  // The link target is whoever this request is ALREADY signed in as. Never a
  // user id from the body.
  const session = await actingSession(c);
  if (session && !csrfOk(c.env, c.request, session)) return error(403, "forbidden");
  if (session && isReviewUser(session.user.userId)) return refusedForReviewer("connect another sign-in");
  const out = await signIn(c.env, identity, session?.user ?? null);
  countSignIn(c, provider, out.kind);
  return signInResponse(c, out);
}

/**
 * Connect a Steam account to the one that is signed in. Steam is a connection,
 * never a way in: with no session this is a 401 before Steam is asked anything,
 * so an account whose only identity is Steam cannot be created here. Which
 * account gets the identity is decided by the session, as for every provider,
 * and an identity another account owns goes through the same merge rules.
 *
 * The client sends back the `openid.*` values Steam put on our return page
 * (auth/verify.ts says what is checked). The page that received them compares
 * the `state` it started with before sending them, and sends the secret that
 * `state` is the hash of, which is what ties an answer to the device that
 * asked for it; the Worker holds no state for it.
 */
async function connectSteam(c: Ctx): Promise<Response> {
  if (!(await allow(c.env.RL_AUTH, `auth:${clientIp(c.request)}`))) return error(429, "rate-limited");
  const session = await actingSession(c);
  if (!session) return error(401, "unauthorized", "Sign in first, then connect Steam in Settings.");
  if (!csrfOk(c.env, c.request, session)) return error(403, "forbidden");
  if (isReviewUser(session.user.userId)) return refusedForReviewer("connect another sign-in");
  const body = (await readJson(c.request, AUTH_BODY_MAX)) as { params?: unknown; secret?: unknown } | null;
  const params = body?.params;
  if (!params || typeof params !== "object" || Array.isArray(params)) return error(400, "bad-request", "Missing Steam answer");

  let identity: VerifiedIdentity;
  try {
    identity = await verifySteamOpenId(c.env, params as Record<string, unknown>, body?.secret, {
      // Written only for an answer Steam has confirmed, so a stranger cannot
      // make this spend row writes. Ten minutes outlives the five an answer is good for.
      usedBefore: async (nonce) => {
        const key = `steam-answer:${nonce.slice(0, 120)}`;
        if (await kvGet(c.env.DB, key)) return true;
        await kvSet(c.env.DB, key, "1", 600);
        return false;
      },
    });
  } catch (e) {
    if (e instanceof IdentityRejected) return error(401, "identity-rejected", e.message);
    console.warn("identity_check_failed", { provider: "steam", error: e instanceof Error ? e.message : String(e) });
    return error(502, "provider-unavailable");
  }
  // The profile name is display only and costs one call of the Steam budget.
  if (await spend(c.env.DB, "steam", capFrom(c.env.DAILY_STEAM_CAP, DEFAULT_DAILY_STEAM_CAP), 1)) {
    identity = { ...identity, displayName: await steamProfileName(c.env, identity.providerUserId) };
  }
  const out = await signIn(c.env, identity, session.user);
  countSignIn(c, "steam", out.kind);
  return signInResponse(c, out);
}

/**
 * The store reviewer's sign-in (src/reviewLogin.ts). Whoever the request is
 * already signed in as plays no part: this opens the demo account, never links it.
 * No daily cap on wrong guesses: a stranger could spend it and lock the reviewer out.
 */
async function reviewSignIn(c: Ctx): Promise<Response> {
  if (!(await allow(c.env.RL_AUTH, `auth:${clientIp(c.request)}`))) return error(429, "rate-limited");
  const body = (await readJson(c.request, AUTH_BODY_MAX)) as { username?: unknown; password?: unknown } | null;
  if (typeof body?.username !== "string" || typeof body.password !== "string") return error(400, "bad-request", "username and password are required");
  const out = await reviewLogin(c.env, body.username, body.password);
  if (!out) return error(401, "identity-rejected", "Wrong username or password");
  return signInResponse(c, { kind: "signed-in", ...out });
}

/** What the demo account may not do, because other people's data or its next user would feel it. */
function refusedForReviewer(what: string): Response {
  return error(403, "demo-account", `The demo account cannot ${what}.`);
}

/** A new account, or a new way in to an old one, for the usage counters. No user id. */
function countSignIn(c: Ctx, provider: string, kind: SignInOutcome["kind"]): void {
  if (kind === "created") countSignup(c.env, provider, nowSeconds(), c.defer);
  else if (kind === "linked") bump(c.env, `link:${provider}`, 1, c.defer);
}

async function merge(c: Ctx): Promise<Response> {
  const session = await actingSession(c);
  if (!session) return error(401, "unauthorized");
  if (!csrfOk(c.env, c.request, session)) return error(403, "forbidden");
  const body = (await readJson(c.request, AUTH_BODY_MAX)) as Record<string, unknown> | null;
  const resolution = body?.resolution;
  // No default. Which side wins is the person's decision, stated explicitly.
  if (resolution !== "keep-mine" && resolution !== "keep-theirs") return error(400, "bad-request", "resolution is required");
  if (typeof body?.mergeToken !== "string") return error(400, "bad-request", "mergeToken is required");

  const out = await completeMerge(c.env, session.user, body.mergeToken, resolution as MergeResolution);
  if (out.kind === "invalid") return error(400, "merge-invalid", "The merge request expired. Sign in again to restart it.");
  return signInResponse(c, out);
}

async function logout(c: Ctx): Promise<Response> {
  const session = await readSession(c.env, c.request, c.defer);
  // `?scope=device` (2026-10-23, Nils: "Sign out" is this device) only clears
  // this browser's cookie; the device forgets its own bearer token. Without it
  // the call is "Sign out everywhere", what every app before 0.3.15 sends.
  const everywhere = c.url.searchParams.get("scope") !== "device";
  if (session) {
    if (!csrfOk(c.env, c.request, session)) return error(403, "forbidden");
    // Bumping the epoch signs out EVERY device: a token cannot be revoked on its
    // own, so one this device forgot stays valid until it expires (30 days),
    // and "Sign out everywhere" is the answer to a token that may have leaked.
    if (everywhere) await bumpSessionEpoch(c.env.DB, session.user.userId);
  }
  return json({ ok: true }, 200, { ...PRIVATE, "Set-Cookie": clearedSessionCookie() });
}

// ── Your rows ────────────────────────────────────────────────────────────────

/** The profile, with `admin: true` for an admin and nothing added for anybody else. */
function withAdminFlag(env: Env, userId: string, profile: string): string {
  return isAdmin(env, userId) ? `${profile.slice(0, -1)},"admin":true}` : profile;
}

/** How long an admin page's answer is kept. */
const ADMIN_ANSWER_TTL_SECONDS = 3600;
/** The `kv` keys the kept admin answers live under. Erasure removes them (below). */
const ADMIN_ANSWER_PREFIX = "admin:";

/**
 * An admin page's answer, from the copy kept in `kv` or built and kept now.
 * `kv` is never exported (cron.ts), and an account that is deleted takes the
 * kept answers with it, since the Users page's answer names accounts.
 */
async function keptAdminAnswer(db: D1Database, name: string, build: () => Promise<object>): Promise<string> {
  const key = `${ADMIN_ANSWER_PREFIX}${name}`;
  const kept = await kvGet(db, key);
  if (kept !== null) return kept;
  const body = JSON.stringify(await build());
  await kvSet(db, key, body, ADMIN_ANSWER_TTL_SECONDS);
  return body;
}

/**
 * The admin pages' routes. A caller who is not an admin gets the same 404 as a
 * path that does not exist, signed in or not.
 */
async function admin(c: Ctx, method: string, b?: string, d?: string): Promise<Response> {
  const session = await actingSession(c);
  if (!session || !isAdmin(c.env, session.user.userId)) return error(404, "not-found");
  if (!csrfOk(c.env, c.request, session)) return error(403, "forbidden");
  if (b === "analytics" && method === "GET") {
    await flushPageViews(c.env.DB);
    return json(await analyticsSnapshot(c.env.DB, parseDays(c.url.searchParams.get("days"))), 200, PRIVATE);
  }
  // One account's detail: that account's rows only, so it is read fresh and never kept.
  if (b === "users" && method === "GET" && d) {
    const detail = await accountDetail(c.env.DB, d);
    return detail ? json(detail, 200, PRIVATE) : error(404, "not-found");
  }
  // The Users and Usage pages read every account's rows: half a million rows
  // a look at three hundred accounts (measured 2026-11-22), so a few looks at a
  // thousand would be the day's reads. Each answer is kept for an hour.
  if (b === "users" && method === "GET") {
    const days = parseDays(c.url.searchParams.get("days"));
    return json(await keptAdminAnswer(c.env.DB, `users:${days}`, () => usersSnapshot(c.env.DB, days)), 200, PRIVATE);
  }
  // The Usage page (usage.ts). What this isolate still holds is written first,
  // so a fresh answer is not thirty seconds behind.
  if (b === "usage" && method === "GET" && !d) {
    const days = parseDays(c.url.searchParams.get("days"));
    return json(await keptAdminAnswer(c.env.DB, `usage:${days}`, async () => {
      await flushUsage(c.env);
      return usageSnapshot(c.env, days);
    }), 200, PRIVATE);
  }
  // The App page's limits charts (load.ts). A few rows, so read fresh, after
  // what this isolate still holds is written.
  if (b === "load" && method === "GET" && !d) {
    await flushLoad(c.env.DB);
    return json(await loadSnapshot(c.env.DB, parseDays(c.url.searchParams.get("days"))), 200, PRIVATE);
  }
  // The Score page: every user's score report summed (scoreReport.ts).
  if (b === "score" && method === "GET" && !d) {
    return json(await scoreSummary(c.env.DB), 200, PRIVATE);
  }

  // The Scoring page's writes. Each answers with the taxonomy as it now is, so
  // the page redraws from what was stored and not from what it sent.
  const db = c.env.DB;
  // Builds and keeps it again, so every device's next check sees the write.
  const saved = async () => json((await keepTaxonomy(db)).body, 200, PRIVATE);
  if (b === "scoring" && method === "PUT" && !d) {
    await saveScoringConfig(db, parseScoringConfig(await readJson(c.request, AUTH_BODY_MAX)));
    return saved();
  }
  if (b === "categories") {
    if (method === "PUT" && !d) {
      await saveCategoryWeights(db, parseCategoryWeights(await readJson(c.request, AUTH_BODY_MAX)));
      return saved();
    }
    if (method === "POST" && !d) {
      await saveCategory(db, parseCategory(await readJson(c.request, AUTH_BODY_MAX)));
      return saved();
    }
    if (method === "DELETE" && d) {
      await deleteCategory(db, d);
      return saved();
    }
  }
  const q = c.url.searchParams;
  if (b === "tag-overrides" && !d) {
    if (method === "POST") {
      const { tagKeys, categoryId } = parseTagOverrides(await readJson(c.request, LOOKUP_BODY_MAX));
      await setTagOverrides(db, tagKeys, categoryId);
      return saved();
    }
    if (method === "DELETE") {
      await clearTagOverride(db, q.get("tagKey") ?? "");
      return saved();
    }
  }
  // One pair of routes for both alias tables: tags that are one tag, franchises that are one franchise.
  if ((b === "tag-aliases" || b === "ip-aliases") && !d) {
    const table: AliasTable = b === "tag-aliases" ? "tag_alias" : "ip_alias";
    if (method === "POST") {
      const { canonical, members, displayLabel } = parseAliases(await readJson(c.request, AUTH_BODY_MAX));
      for (const m of members) if (m !== canonical) await setAlias(db, table, m, canonical);
      if (displayLabel) await setLabel(db, table === "tag_alias" ? "tag" : "ip", canonical, displayLabel);
      return saved();
    }
    if (method === "DELETE") {
      const alias = q.get("alias");
      const canonical = q.get("canonical");
      if (alias) await deleteAlias(db, table, alias);
      else if (canonical) await deleteBundle(db, table, canonical);
      else return error(400, "bad-request", "alias or canonical required");
      return saved();
    }
  }
  if (b === "ip-overrides" && !d) {
    if (method === "POST") {
      await setIpOverride(db, parseIpOverride(await readJson(c.request, AUTH_BODY_MAX)));
      return saved();
    }
    if (method === "DELETE") {
      await clearIpOverride(db, q.get("mediaItemId"), q.get("ipKey"));
      return saved();
    }
  }
  if (b === "labels" && !d) {
    if (method === "POST") {
      const l = parseLabel(await readJson(c.request, AUTH_BODY_MAX));
      await setLabel(db, l.kind, l.key, l.label);
      return saved();
    }
    if (method === "DELETE") {
      await clearLabel(db, q.get("kind"), q.get("key"));
      return saved();
    }
  }
  // What the votes made of titles' tags, newest first, and settling one by hand (votes.ts).
  if (b === "corrections" && !d) {
    if (method === "PUT") await correctByHand(db, parseHandCorrection(await readJson(c.request, AUTH_BODY_MAX)));
    else if (method !== "GET") return error(404, "not-found");
    return json(await correctionsJson(db), 200, PRIVATE);
  }
  // The Review section's own route: the proposals somebody said no to. The
  // proposals are worked out on the device; accepting one uses the routes above.
  // Each call answers with the whole list, which is short.
  if (b === "suggestions" && d === "dismissed") {
    if (method === "POST") {
      const body = (await readJson(c.request, AUTH_BODY_MAX)) as { kind?: unknown; ref?: unknown } | null;
      const no = parseDismissal(body?.kind, body?.ref);
      await dismissSuggestion(db, no.kind, no.ref);
    } else if (method === "DELETE") {
      const no = parseDismissal(q.get("kind"), q.get("ref"));
      await undismissSuggestion(db, no.kind, no.ref);
    } else if (method !== "GET") {
      return error(404, "not-found");
    }
    return json(await dismissedJson(db), 200, PRIVATE);
  }
  return error(404, "not-found");
}

/** The state reads the account's daily read allowance covers. */
const STATE_READS = new Set(["items", "episodes", "hidden", "follows", "votes", "counts"]);

/** The account has read its day's allowance of its own rows (audit D2). */
function readsExhausted(): Response {
  return error(429, "read-budget-exhausted", "Fandex has sent this account as much as it can today. Try again tomorrow (UTC).");
}

async function me(c: Ctx, method: string, b?: string, d?: string): Promise<Response> {
  const session = await actingSession(c);
  // An auth gate must ASK, never disappear: 401 with a code the client turns
  // into a sign-in prompt, never an empty 200 that reads as "you have nothing".
  if (!session) return error(401, "unauthorized");
  if (!csrfOk(c.env, c.request, session)) return error(403, "forbidden");
  const { userId } = session.user;
  const db = c.env.DB;
  // Every signed-in read meets a limiter (audit, 2026-11-22): hidden titles,
  // follows, counts and the export had none, and each reads as many rows as
  // the account holds. The paged state pulls keep their own key below.
  if ((method === "GET" || method === "HEAD") && !(b === "state" && (d === "items" || d === "episodes"))
    && !(await allow(c.env.RL_READ, `me:${userId}`))) return error(429, "rate-limited");

  if (!b) {
    if (method === "GET") {
      const body = await profileJson(db, userId);
      return body ? json(withAdminFlag(c.env, userId, body), 200, PRIVATE) : error(401, "unauthorized");
    }
    if (method === "DELETE") {
      const result = await deleteAccount(db, userId);
      // The admin pages' kept answers may still name the account (keptAdminAnswer).
      await db.prepare("DELETE FROM kv WHERE key LIKE ?").bind(`${ADMIN_ANSWER_PREFIX}%`).run();
      return json({ deleted: true, ...result }, 200, { ...PRIVATE, "Set-Cookie": clearedSessionCookie() });
    }
  }

  if (b === "prefs" && method === "PUT") {
    // A row write like any other: the write limiter and the account's share of the day (audit, 2026-11-22).
    if (!(await allow(c.env.RL_WRITE, `write:${userId}`))) return error(429, "rate-limited");
    if (!(await spend(db, `user_writes:${userId}`, capFrom(c.env.DAILY_USER_WRITE_CAP_PER_USER, DEFAULT_DAILY_USER_WRITE_CAP_PER_USER), 1))) {
      return error(503, "budget-exhausted", "Fandex cannot save more changes until tomorrow (UTC).");
    }
    await writePrefs(db, userId, parsePrefs(await readJson(c.request, AUTH_BODY_MAX)));
    const body = await profileJson(db, userId);
    return json(body ? withAdminFlag(c.env, userId, body) : body, 200, PRIVATE);
  }

  // The score's goalpost (scoreReport.ts): counts the device worked out, at
  // most a row per medium, sent about once a day. Behind the write limiter
  // and the account's share of the day's writes like any other write.
  if (b === "score-report" && method === "PUT" && !d) {
    if (!(await allow(c.env.RL_WRITE, `write:${userId}`))) return error(429, "rate-limited");
    const reports = parseScoreReports(await readJson(c.request, AUTH_BODY_MAX));
    // Made-up ratings would skew the measurement of everybody's score.
    if (isReviewUser(userId)) return json({ ok: true, saved: 0 }, 200, PRIVATE);
    if (!(await spend(db, `user_writes:${userId}`, capFrom(c.env.DAILY_USER_WRITE_CAP_PER_USER, DEFAULT_DAILY_USER_WRITE_CAP_PER_USER), reports.length))) {
      return error(503, "budget-exhausted", "Fandex cannot save more changes until tomorrow (UTC).");
    }
    await saveScoreReports(db, userId, reports);
    return json({ ok: true, saved: reports.length }, 200, PRIVATE);
  }

  if (b === "state") {
    if (method === "GET" && d && STATE_READS.has(d)) {
      // A page is up to 4,000 rows read. A full pull is a handful of pages.
      if ((d === "items" || d === "episodes") && !(await allow(c.env.RL_READ, `state:${userId}`))) return error(429, "rate-limited");
      // The account's read allowance for the day (audit D2): checked first, then
      // charged what the answer held. A refused pull is an error on the device,
      // which never prunes on one (the prune invariant).
      const readCap = capFrom(c.env.DAILY_USER_READ_CAP_PER_USER, DEFAULT_DAILY_USER_READ_CAP_PER_USER);
      if (!spendSoft(db, `user_reads:${userId}`, readCap, 1, c.defer)) return readsExhausted();
      const rows: RowsOut = { n: 1 };
      const body = d === "items" ? await itemStateJson(db, userId, c.url.searchParams, rows)
        : d === "episodes" ? await episodeStateJson(db, userId, c.url.searchParams, rows)
        : d === "hidden" ? await hiddenJson(db, userId, rows)
        : d === "follows" ? await followsJson(db, userId, rows)
        : d === "votes" ? await votesJson(db, userId, c.url.searchParams, rows)
        : { ...(await stateCounts(db, userId)), ...(await followsCount(db, userId)) };
      if (rows.n > 1) spendSoft(db, `user_reads:${userId}`, readCap, rows.n - 1, c.defer);
      return json(body, 200, PRIVATE);
    }
    if (method === "PUT" && !d) {
      if (!(await allow(c.env.RL_WRITE, `write:${userId}`))) return error(429, "rate-limited");
      const sent = await readJson(c.request, STATE_BODY_MAX);
      // Votes (votes.ts) have a budget and an answer of their own, so they are sent alone.
      const votes = (sent as { votes?: unknown } | null)?.votes;
      if (votes !== undefined) {
        if (!tagVotesOn(c.env)) return error(404, "not-found");
        if (isReviewUser(userId)) return refusedForReviewer("vote");
        if (Object.keys(sent as object).length > 1) return error(400, "bad-request", "votes are sent on their own");
        const saved = await applyVotes(c.env, userId, parseVotes(votes));
        return saved.ok ? json(saved, 200, PRIVATE) : error(503, "budget-exhausted", "Fandex cannot save more votes until tomorrow (UTC).");
      }
      const write = parseStateWrite(sent);
      const result = await applyStateWrite(c.env, userId, write);
      if (!result.ok) return error(503, "budget-exhausted", "Fandex cannot save more changes until tomorrow (UTC).");
      return json(result, 200, PRIVATE);
    }
  }

  if (b === "identities" && d && method === "DELETE") {
    if (!(await allow(c.env.RL_WRITE, `write:${userId}`))) return error(429, "rate-limited");
    const out = await disconnectIdentity(db, userId, d.toLowerCase(),
      (rows) => spend(db, "user_writes", capFrom(c.env.DAILY_USER_WRITE_CAP, DEFAULT_DAILY_USER_WRITE_CAP), rows));
    if (!out.ok) {
      if (out.reason === "not-connected") return error(404, "not-connected");
      if (out.reason === "only-login") return error(409, "only-login", "Cannot disconnect your only login method");
      return error(503, "budget-exhausted", "Fandex cannot save more changes until tomorrow (UTC).");
    }
    // Every token minted before this is dead, the caller's included: one of
    // them may have come from the identity that just went. The answer carries
    // the replacement, signed in through an identity that is still there.
    await bumpSessionEpoch(db, userId);
    const user = { userId, provider: out.remaining.provider, displayName: out.remaining.displayName };
    const token = await createSession(c.env, user);
    const headers: Record<string, string> = { ...PRIVATE };
    if (trustedOrigin(c.env, c.request)) headers["Set-Cookie"] = sessionCookie(token);
    return json({ ok: true, removedRows: out.removedRows, token, user }, 200, headers);
  }
  // The Steam library and wishlist, for the device's Steam sync (src/steam.ts).
  if (b === "steam" && method === "GET" && !d) return steamLibrary(c, userId);
  if (b === "export" && method === "GET") {
    // It reads every row the account holds, so it is counted: ten a day is more
    // than a person asks for and far fewer than a loop does (audit, 2026-11-22).
    // It also reads every state row: charged to the day's read allowance by the kept counts, before it runs.
    const counts = await stateCounts(db, userId);
    const readCap = capFrom(c.env.DAILY_USER_READ_CAP_PER_USER, DEFAULT_DAILY_USER_READ_CAP_PER_USER);
    if (!spendSoft(db, `user_reads:${userId}`, readCap, 1 + counts.items + counts.episodes + counts.hidden, c.defer)) return readsExhausted();
    if (!(await spend(db, `export:${userId}`, DAILY_EXPORTS_PER_USER))) {
      return error(429, "rate-limited", "That is ten exports today. Try again tomorrow (UTC).");
    }
    const body = await buildAccountExportJson(db, userId);
    if (!body) return error(401, "unauthorized");
    return json(body, 200, {
      ...PRIVATE,
      "Content-Disposition": `attachment; filename="fandex-export-${new Date().toISOString().slice(0, 10)}.json"`,
    });
  }

  return error(404, "not-found");
}
