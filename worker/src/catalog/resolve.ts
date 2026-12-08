// "Updated by the users", in the one form that is safe (docs/app-plan.md).
//
// A client names a title by (provider, type, id). The Worker looks it up, and on
// a miss fetches it from the provider with ITS credentials and writes the row.
// A client never supplies catalog data: anything else would hand the catalog's
// write access to whoever unzips the APK.
//
// The old site's /r/{source}/{type}/{id} page did this job, and its four guards
// carry over: a title already held costs one indexed read and no provider call,
// the ids are validated before anything is fetched, a failed fetch writes
// nothing, and the whole thing sits behind a budget.

import { getTmdbMovie, getTmdbShow } from "@/lib/sources/tmdb";
import { getIgdbGame, igdbGameIdForSteamApp, igdbReleaseDate, setIgdbTokenStore } from "@/lib/sources/igdb";
import type { MediaType } from "@/types";
import { capFrom, kvGet, kvSet, spendShared } from "../budget";
import { first } from "../d1";
import type { Env } from "../env";
import { linkSourceToItem, upsertMediaItem, type SourceItem } from "./ingest";
import { bookDate, getOpenLibraryWork, openLibraryWorkByIsbn } from "@/lib/sources/openlibrary";
import { getHardcoverBook, HardcoverNotConfigured } from "@/lib/sources/hardcover";
import { getBggThing } from "@/lib/sources/bgg";
import { spendHardcover, useHardcover } from "../hardcover";
import { useBggToken } from "../shelves";

export type ResolveSource = "tmdb" | "igdb" | "openlibrary" | "hardcover" | "bgg" | "steam";

export type ResolveOutcome =
  | { ok: true; id: string; created: boolean }
  | { ok: false; reason: "bad-request" | "not-found" | "budget" | "provider" | "rate-limited" };

/**
 * Which types each provider holds, and what its ids look like. Explicit per
 * source: the rule used to be "TMDB is anything but a game", which a new type
 * would have slipped through (2026-10-17).
 */
const TARGETS: Record<ResolveSource, { types: Set<string>; id: RegExp }> = {
  tmdb: { types: new Set(["movie", "show"]), id: /^\d{1,12}$/ },
  igdb: { types: new Set(["game"]), id: /^\d{1,12}$/ },
  openlibrary: { types: new Set(["book"]), id: /^OL\d{1,12}W$/ },
  hardcover: { types: new Set(["book"]), id: /^\d{1,12}$/ },
  bgg: { types: new Set(["boardgame"]), id: /^\d{1,9}$/ },
  // A Steam app id. Not a source of its own: it is answered by the IGDB game
  // IGDB maps it to, and kept as an alias of that title (2026-10-23).
  steam: { types: new Set(["game"]), id: /^\d{1,10}$/ },
};
const TYPES = new Set<string>(["movie", "show", "game", "book", "boardgame"]);

/**
 * The sources a stored title can be fetched again from (src/freshness.ts):
 * every source above but Steam, whose app id is answered by IGDB and stored as
 * an alias. A source added to `TARGETS` is kept fresh with no other change.
 */
export const REFETCH_SOURCES: readonly ResolveSource[] = (Object.keys(TARGETS) as ResolveSource[]).filter((s) => s !== "steam");
// The busiest real day so far was 176 fetches (2026-11-29). 2,000 left room for
// a stranger to add 20 to 50 MB of catalog a day (audit D10); 500 is close to
// three times that day and a quarter of the growth.
const DEFAULT_DAILY_FETCH_CAP = 500;
const TWITCH_TOKEN_KEY = "twitch_app_token";

/**
 * Point the IGDB module's token cache at D1, so every isolate shares one Twitch
 * app token instead of minting its own. Cheap and idempotent; called at the top
 * of any path that may reach IGDB.
 */
export function useSharedIgdbToken(env: Env): void {
  setIgdbTokenStore({
    async get() {
      const raw = await kvGet(env.DB, TWITCH_TOKEN_KEY);
      if (!raw) return null;
      try {
        const t = JSON.parse(raw) as { token: string; expiresAt: number };
        return typeof t.token === "string" && typeof t.expiresAt === "number" ? t : null;
      } catch {
        return null;
      }
    },
    async set(t) {
      const ttl = Math.max(60, Math.floor((t.expiresAt - Date.now()) / 1000));
      await kvSet(env.DB, TWITCH_TOKEN_KEY, JSON.stringify(t), ttl);
    },
  });
}

export function validResolveTarget(source: string, type: string, id: string): boolean {
  const target = Object.prototype.hasOwnProperty.call(TARGETS, source) ? TARGETS[source as ResolveSource] : null;
  return !!target && target.types.has(type) && target.id.test(id);
}

/**
 * The item a provider id already maps to, or null. One indexed read, and a
 * second one into `provider_aliases` only on a miss.
 */
export async function findByProviderId(db: D1Database, source: string, type: string, id: string): Promise<string | null> {
  const row = await first<{ media_item_id: string }>(
    db,
    "SELECT media_item_id FROM media_links WHERE source = ? AND source_id = ? AND media_type = ?",
    [source, id, type],
  );
  if (row) return row.media_item_id;
  const alias = await first<{ media_item_id: string }>(
    db,
    "SELECT media_item_id FROM provider_aliases WHERE source = ? AND source_id = ? AND media_type = ?",
    [source, id, type],
  );
  return alias?.media_item_id ?? null;
}

/**
 * Remember that `askedId` answered as `itemId` under another id (migration
 * 0004). Best effort: a failure here costs a provider call next time, nothing else.
 */
async function rememberAlias(db: D1Database, source: string, type: string, askedId: string, itemId: string): Promise<void> {
  try {
    await db.prepare(
      "INSERT OR IGNORE INTO provider_aliases (source, source_id, media_type, media_item_id) VALUES (?, ?, ?, ?)",
    ).bind(source, askedId, type, itemId).run();
  } catch (e) {
    console.warn("alias_write_failed", { source, type, askedId, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Which daily budget a fetch is counted against. The users' resolves share `fetch`; the baseline walk has its own (src/baseline.ts). */
export interface FetchBudget {
  kind: string;
  cap: number;
}

/**
 * `mayFetch` is the caller's rate limiter. It is asked only on a MISS: a title
 * already held is one indexed read with no provider call and no write, and a
 * client syncing a library resolves hundreds of those in a row.
 */
export async function resolveItem(
  env: Env,
  source: string,
  type: string,
  id: string,
  mayFetch?: () => Promise<boolean>,
  budget?: FetchBudget,
): Promise<ResolveOutcome> {
  if (!validResolveTarget(source, type, id)) return { ok: false, reason: "bad-request" };

  const held = await findByProviderId(env.DB, source, type, id);
  if (held) return { ok: true, id: held, created: false };

  if (mayFetch && !(await mayFetch())) return { ok: false, reason: "rate-limited" };

  // Counted before the fetch, so a provider that is down still spends budget.
  // That is the safe direction: a caller hammering a dead provider is exactly
  // what the cap is for.
  const { kind, cap } = budget ?? { kind: "fetch", cap: capFrom(env.DAILY_FETCH_CAP, DEFAULT_DAILY_FETCH_CAP) };
  if (!(await spendShared(env, kind, cap))) {
    return { ok: false, reason: "budget" };
  }

  let item: SourceItem | null;
  try {
    item = await fetchFromProvider(env, source as ResolveSource, type as MediaType, id);
  } catch (e) {
    // Hardcover switched off is a title that does not exist, not an outage.
    if (e instanceof HardcoverNotConfigured) return { ok: false, reason: "not-found" };
    console.warn("resolve_fetch_failed", { source, type, id, error: e instanceof Error ? e.message : String(e) });
    return { ok: false, reason: "provider" };
  }
  if (!item) return { ok: false, reason: "not-found" };
  const out = await resolveFetched(env, item);
  // The id asked answered as another one (a merged work, a duplicate, a port):
  // keep the asked id too, so the next lookup of it is a read and not a fetch.
  if (out.ok && out.via !== id) await rememberAlias(env.DB, source, type, id, out.id);
  return out.ok ? { ok: true, id: out.id, created: out.created } : out;
}

/**
 * Store a fetched title. `via` is the provider id the item ended up stored
 * under for the ASKED source, which differs from the asked id when the title
 * was followed somewhere else.
 */
async function resolveFetched(
  env: Env,
  fetched: SourceItem,
): Promise<{ ok: true; id: string; created: boolean; via: string } | { ok: false; reason: "bad-request" | "not-found" | "budget" | "provider" | "rate-limited" }> {
  let item = fetched;
  // A Hardcover book's identity is its Open Library work, when Open Library
  // has one (docs/decisions.md, 2026-10-17): asked by the book's ISBNs, the
  // work is resolved as itself and the Hardcover link attached to it, so the
  // item carries both and a later Open Library resolve finds the same row.
  // Only a book Open Library has no edition of is created under Hardcover's id.
  // Open Library being down answers the Hardcover id on its own: a wishlist
  // tap must not wait for a second provider.
  if (item.source === "hardcover") {
    const olId = await openLibraryWorkByIsbn(item.rawData?.isbns ?? []).catch(() => null);
    if (olId) {
      const work = await resolveItem(env, "openlibrary", "book", olId);
      if (work.ok) {
        await linkSourceToItem(env.DB, work.id, item);
        return { ...work, via: item.sourceId };
      }
    }
  }

  // An IGDB port or edition opens its main game: IGDB keeps each console port
  // and each "Gold Edition" as a game of its own, often with the same name and
  // year, and holding both made one game two titles (66 folded on 2026-10-15).
  // Search already leaves them out; this covers a link that names one.
  const main = item.source === "igdb" ? mainGameId(item.rawData) : null;
  if (main) {
    const heldMain = await findByProviderId(env.DB, "igdb", "game", main);
    if (heldMain) return { ok: true, id: heldMain, created: false, via: main };
    try {
      item = (await fetchFromProvider(env, "igdb", "game", main)) ?? item;
    } catch (e) {
      // The port itself was fetched fine. Better the port than nothing.
      console.warn("resolve_main_game_failed", { id: fetched.sourceId, main, error: e instanceof Error ? e.message : String(e) });
    }
  }

  // browsed = 1: a title somebody opened is not yet a title somebody acted on,
  // and only acted-on rows belong in the scoring pool every device shares.
  const res = await upsertMediaItem(env.DB, item, { browsed: 1 });
  return { ok: true, id: res.id, created: res.created, via: item.sourceId };
}

// ── Looking up many at once ──────────────────────────────────────────────────

export const LOOKUP_MAX = 2000;
/** At most this many refs when the answer carries facets (about 2 KB a title): a home page's cards, not a library. */
export const LOOKUP_FACETS_MAX = 300;

export interface ProviderRef {
  source: string;
  type: string;
  id: string;
}

/** Validate a lookup body. Returns null when it is not a list of plausible refs. */
export function parseRefs(body: unknown): ProviderRef[] | null {
  const refs = (body as { refs?: unknown } | null)?.refs;
  if (!Array.isArray(refs) || refs.length === 0 || refs.length > LOOKUP_MAX) return null;
  const out: ProviderRef[] = [];
  for (const r of refs) {
    if (!r || typeof r !== "object") return null;
    const { source, type, id } = r as Record<string, unknown>;
    // Wider than resolve's two sources on purpose: a Trakt or Steam id can be
    // looked up (the seeded catalog holds those links) even though only TMDB and
    // IGDB can be fetched.
    if (typeof source !== "string" || !/^[a-z]{2,16}$/.test(source)) return null;
    if (typeof type !== "string" || !TYPES.has(type)) return null;
    const sid = typeof id === "number" ? String(id) : id;
    if (typeof sid !== "string" || !/^[A-Za-z0-9_.:-]{1,64}$/.test(sid)) return null;
    out.push({ source, type, id: sid });
  }
  return out;
}

/**
 * Which of these provider ids the catalog already holds, as a JSON string:
 * `{"found":[{source,type,id,mediaItemId},…],"missing":[{source,type,id},…]}`.
 *
 * This is what a client sync calls instead of resolve-per-title. A Trakt
 * library is a thousand ids of which nearly all are held; one statement and N
 * primary-key reads answer that, with no provider call and no write. Only the
 * `missing` ones are worth a resolve each.
 */
export async function lookupRefsJson(db: D1Database, refs: ProviderRef[], opts: { facets?: boolean } = {}): Promise<string> {
  // With `facets`, each held title also carries its raw facets (the catalog
  // copy's own shape, item_doc), so a card the device's copy lacks is scored
  // from everything it carries and not from its genres, which weigh nothing
  // (2026-11-07). One more primary-key read per held title.
  const withFacets = !!opts.facets;
  const row = await first<{ found: string | null; missing: string | null }>(
    db,
    `SELECT
       json_group_array(json_object('source', s, 'type', t, 'id', sid, 'mediaItemId', mid, 'slug', slug${withFacets ? ", 'facets', json(facets)" : ""})) FILTER (WHERE mid IS NOT NULL) found,
       json_group_array(json_object('source', s, 'type', t, 'id', sid)) FILTER (WHERE mid IS NULL) missing
       FROM (SELECT x.s, x.t, x.sid, x.mid, m.slug slug${withFacets ? ", d.facets facets" : ""}
               FROM (SELECT j.value ->> 'source' s, j.value ->> 'type' t, j.value ->> 'id' sid,
                            -- An id that answered as another one (migration 0004). COALESCE
                            -- stops at its first non-NULL, so the alias is read for a miss only.
                            COALESCE(l.media_item_id,
                              (SELECT a.media_item_id FROM provider_aliases a
                                WHERE a.source = j.value ->> 'source' AND a.source_id = j.value ->> 'id' AND a.media_type = j.value ->> 'type')) mid
                       FROM json_each(?1) j
                       LEFT JOIN media_links l
                         ON l.source = j.value ->> 'source' AND l.source_id = j.value ->> 'id' AND l.media_type = j.value ->> 'type') x
               -- The slug, so a card links /{type}/{slug} and not /item/{id} (SM80).
               -- One primary-key read per held title.
               LEFT JOIN media_items m ON m.id = x.mid${withFacets ? `
               LEFT JOIN item_doc d ON d.media_item_id = x.mid` : ""})`,
    [JSON.stringify(refs)],
  );
  return `{"found":${row?.found ?? "[]"},"missing":${row?.missing ?? "[]"}}`;
}

/**
 * The game an IGDB port (game_type 11) or edition (version_parent) belongs to,
 * or null. Only those two: a DLC, an expansion, a remaster or a remake also
 * has a parent_game, and each of those is a work of its own.
 */
export function mainGameId(g: any): string | null {
  const id = g?.version_parent ?? (g?.game_type === 11 ? g?.parent_game : null);
  return Number.isInteger(id) && id > 0 && id !== g.id ? String(id) : null;
}

/**
 * One provider detail call. Null means the provider answered and has no such
 * title, or (Hardcover) its day's budget is spent: a refresh treats both as a
 * failure and keeps the stored copy.
 */
export async function fetchFromProvider(env: Env, source: ResolveSource, type: MediaType, id: string): Promise<SourceItem | null> {
  if (source === "tmdb") {
    try {
      if (type === "movie") {
        const d = await getTmdbMovie(Number(id));
        if (!d?.id || !d?.title) return null;
        return { source: "tmdb", sourceId: String(d.id), type: "movie", title: d.title, releaseDate: d.release_date || null, rawData: d };
      }
      const d = await getTmdbShow(Number(id));
      if (!d?.id || !d?.name) return null;
      return { source: "tmdb", sourceId: String(d.id), type: "show", title: d.name, releaseDate: d.first_air_date || null, rawData: d };
    } catch (e) {
      // tmdbGet throws "TMDB error: 404 /movie/…" for an id that does not exist.
      // That is an answer, not an outage.
      if (e instanceof Error && /TMDB error: 404/.test(e.message)) return null;
      throw e;
    }
  }

  if (source === "openlibrary") {
    const w = await getOpenLibraryWork(id);
    if (!w?.title) return null;
    // A merged work answers under its new id: that one is stored, so the next lookup finds it.
    return { source: "openlibrary", sourceId: w.id, type: "book", title: w.title, releaseDate: bookDate(w), rawData: w };
  }

  if (source === "hardcover") {
    useHardcover(env);
    // Every Hardcover call spends Hardcover's daily budget first, and with it
    // gone this answers nothing, as the shelves do (audit, 2026-11-22).
    if (!(await spendHardcover(env))) return null;
    const b = await getHardcoverBook(id);
    if (!b) return null;
    // Stored under the id that answered: a duplicate was followed to its canonical book.
    return { source: "hardcover", sourceId: String(b.id), type: "book", title: b.title, releaseDate: b.releaseDate, rawData: b };
  }

  if (source === "bgg") {
    useBggToken(env);
    const t = await getBggThing(id);
    if (!t) return null;
    return { source: "bgg", sourceId: t.id, type: "boardgame", title: t.name, releaseDate: t.year ? String(t.year) : null, rawData: t };
  }

  useSharedIgdbToken(env);
  // A Steam app is the IGDB game IGDB's external_games names for it. The item
  // is stored under IGDB's id, so the caller keeps the app id as an alias.
  const igdbId = source === "steam" ? await igdbGameIdForSteamApp(Number(id)) : Number(id);
  if (!igdbId) return null;
  const g = await getIgdbGame(igdbId);
  if (!g?.id || !g?.name) return null;
  return { source: "igdb", sourceId: String(g.id), type: "game", title: g.name, releaseDate: igdbReleaseDate(g), rawData: g };
}
