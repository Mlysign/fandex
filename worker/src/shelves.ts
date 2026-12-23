// Books (Open Library, plus Hardcover) and board games (BoardGameGeek): search,
// what is popular, and a facet page's titles, as the app's provider cards (2026-10-17).
//
//   GET /v1/search/books?q&region     Open Library search, plus Hardcover's for what it lacks
//   GET /v1/search/boardgames?q       BGG search (with statistics)
//   GET /v1/browse/books?region       Open Library's weekly trending
//   GET /v1/browse/boardgames         BGG's hot list
//   GET /v1/facet/books?kind&q&region a subject's, an author's, a publisher's or a series' books
//
// `region` on a books route is the country set in Settings: a books answer
// shows English and that country's languages (bookPure.ts, `bookLanguagesFor`).
//   GET /v1/features                  which optional types and sources are switched on
//
// Nothing here writes to D1 or reads it, bar the Hardcover budget: an answer is
// a provider call, cached at the edge, the way /v1/search/games is. An empty
// answer is never cached (a hiccup must not pin "nothing" for the TTL). Board
// games answer 503 `not-configured` while the Worker has no BGG token: BGG's
// terms require a registered application (src/lib/sources/bgg.ts).
//
// Hardcover (src/lib/sources/hardcover.ts, since 2026-10-17) is a SECOND
// source for two of these, never the first: search and a series' books. Its
// cards are merged behind Open Library's by ISBN or by title and author
// (bookPure.ts, mergeBookCards), so a book both know is Open Library's, and a
// book only Hardcover knows (one announced and not yet out) still appears.
// Without `HARDCOVER_TOKEN` the answers are exactly what they were before.

import {
  authorOpenLibrary, publisherOpenLibrary, searchOpenLibrary, seriesOpenLibrary, subjectOpenLibrary, trendingOpenLibrary,
} from "@/lib/sources/openlibrary";
import { bookLanguagesFor, mergeBookCards, orderSeriesCards, stripIsbns, type BookCard } from "@/lib/sources/bookPure";
import { titleLanguagesFor } from "@/lib/titles";
import {
  AUTHOR_SERIES_HARDCOVER_REQUESTS, authorSeriesHardcover, hardcoverConfigured, SEARCH_HARDCOVER_REQUESTS, searchHardcover, SERIES_HARDCOVER_REQUESTS, seriesHardcover,
} from "@/lib/sources/hardcover";
import { bggConfigured, BggNotConfigured, hotBgg, searchBgg, setBggToken } from "@/lib/sources/bgg";
import type { Env } from "./env";
import { tagVotesOn } from "./votes";
import { hardcoverHalf, useHardcover } from "./hardcover";
import { allow, cachedAnswer, clientIp, error, json } from "./http";

interface ShelfCtx {
  env: Env;
  request: Request;
  url: URL;
  defer: (p: Promise<unknown>) => void;
}

/** Point the BGG module at this Worker's secret. Cheap; called on any path that may reach BGG. */
export function useBggToken(env: Env): void {
  setBggToken(() => env.BGG_TOKEN);
}

const HOUR = 3600;
/** Bumped when what a shelf answers changes (a filter, a field), so a day-old cached answer is not served under the new rules. */
const CACHE_VERSION = 7; // 7: a series in reading order with each book's place, no strays beside it (2026-11-29). 3: Hardcover's cards behind Open Library's in search and series; authors on every card. 4: one card per book, no summaries (2026-10-23). 5: English plus the region's languages, an audiobook work folded into its book (2026-11-03). 6: a translation's work folded into its book, titled in the region's language (2026-11-21)

/** When a cached answer was made, in ms, so a stale one can be told from a fresh one. */
const MADE_AT = "X-Fandex-Made-At";

/**
 * Answer from the edge cache, or run `load`, cache a non-empty answer for `ttl` seconds and answer.
 *
 * With `staleFor`, an answer older than `ttl` is still served for that many
 * seconds more while a fresh one is fetched behind it. For what Home waits on:
 * Open Library's trending took 2.5 to 6.5 s on a miss, and Home's first start
 * of the day paid it (2026-12-05).
 */
async function cached(c: ShelfCtx, key: string, ttl: number, limiter: string, load: () => Promise<unknown[]>, staleFor = 0): Promise<Response> {
  const cacheKey = new Request(`https://cache.fandex.internal/v${CACHE_VERSION}/${key}`);
  const hit = await caches.default.match(cacheKey);
  const keep = (response: Response) => c.defer(caches.default.put(cacheKey, new Response(response.clone().body, {
    headers: { ...Object.fromEntries(response.headers), "Cache-Control": `public, max-age=${ttl + staleFor}`, [MADE_AT]: String(Date.now()) },
  })));
  if (hit) {
    const madeAt = Number(hit.headers.get(MADE_AT));
    if (staleFor && madeAt && Date.now() - madeAt > ttl * 1000) {
      // Refreshed behind the answer; a failure keeps the stale one until it ages out.
      c.defer(load().then((results) => { if (results.length) keep(json({ results }, 200)); }).catch(() => undefined));
    }
    return cachedAnswer(hit, `public, max-age=${Math.min(ttl, HOUR)}`);
  }
  if (!(await allow(c.env.RL_RESOLVE, `${limiter}:${clientIp(c.request)}`))) return error(429, "rate-limited");
  let results: unknown[];
  try {
    results = await load();
  } catch (e) {
    if (e instanceof BggNotConfigured) return error(503, "not-configured", "Board games are not switched on yet.");
    console.warn("shelf_failed", { key, error: e instanceof Error ? e.message : String(e) });
    return error(502, "provider-unavailable");
  }
  const response = json({ results }, 200, { "Cache-Control": `public, max-age=${Math.min(ttl, HOUR)}` });
  if (results.length) keep(response);
  return response;
}

/**
 * Open Library's answer with Hardcover's behind it. Open Library is asked
 * first and in full; an Open Library failure still answers when Hardcover
 * has something, and is the route's failure when it does not.
 */
async function bothBookSources(env: Env, kind: string, units: number, ol: () => Promise<BookCard[]>, hc: () => Promise<BookCard[]>): Promise<BookCard[]> {
  let olError: unknown = null;
  const [primary, secondary] = await Promise.all([
    ol().catch((e) => { olError = e; return [] as BookCard[]; }),
    hardcoverHalf(env, kind, units, hc),
  ]);
  const merged = mergeBookCards(primary, secondary);
  if (olError && !merged.length) throw olError;
  return merged;
}

/**
 * The languages a books answer shows: English and the caller's country's
 * (`?region=`, the country set in Settings; bookPure.ts, `bookLanguagesFor`).
 * The cache key holds the languages, not the country, so every English-only
 * country shares one answer. No region is English alone, as before.
 */
const bookLanguages = (c: ShelfCtx) => bookLanguagesFor(c.url.searchParams.get("region"));
/** The same country's languages, best first, as a card is titled in them (src/lib/titles.ts, 2026-11-21). */
const titleLanguages = (c: ShelfCtx) => titleLanguagesFor(c.url.searchParams.get("region"));
const langKey = (langs: string[]) => `lang=${langs.join("+")}`;

const query = (c: ShelfCtx) => (c.url.searchParams.get("q") ?? "").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);

/** Routes under /v1 this file answers, or null for any other path. */
export async function shelves(c: ShelfCtx, method: string, a: string, b?: string, d?: string): Promise<Response | null> {
  if (method !== "GET" || d) return null;
  useBggToken(c.env);
  useHardcover(c.env);

  if (a === "features" && !b) {
    return json({ boardgames: bggConfigured(), books: true, hardcover: hardcoverConfigured(), tagVotes: tagVotesOn(c.env) }, 200, { "Cache-Control": "public, max-age=300" });
  }

  if (a === "search" && (b === "books" || b === "boardgames")) {
    const q = query(c);
    if (q.length < 2) return error(400, "bad-request", "q must be at least two characters");
    const langs = bookLanguages(c);
    const key = `search/${b}?q=${encodeURIComponent(q.toLowerCase())}${b === "books" ? `&${langKey(langs)}` : ""}`;
    return cached(c, key, HOUR, "search", () => (b === "books"
      ? bothBookSources(c.env, "search", SEARCH_HARDCOVER_REQUESTS, () => searchOpenLibrary(q, 20, langs), () => searchHardcover(q, 15, langs))
        .then((cards) => stripIsbns(cards, titleLanguages(c)).slice(0, 25))
      : searchBgg(q, 20)));
  }

  if (a === "browse" && (b === "books" || b === "boardgames")) {
    // Fresh for six hours, then served stale for up to three days while a new
    // one is fetched behind it: Home waits on this answer (2026-12-05). It was
    // keyed by the day, so the first visit after midnight paid a full miss.
    const langs = bookLanguages(c);
    return cached(c, `browse/${b}${b === "books" ? `?${langKey(langs)}` : ""}`, 6 * HOUR, "browse",
      () => (b === "books" ? trendingOpenLibrary("weekly", 40, langs).then((cards) => stripIsbns(cards, titleLanguages(c))) : hotBgg(30)),
      3 * 24 * HOUR);
  }

  if (a === "facet" && b === "books") {
    const kind = c.url.searchParams.get("kind");
    const q = query(c);
    if (!kind || !["tag", "person", "studio", "franchise", "author-series"].includes(kind) || q.length < 2) {
      return error(400, "bad-request", "kind must be tag, person, studio, franchise or author-series, q at least two characters");
    }
    if (kind === "author-series") {
      // An author's series, each in reading order: the rails of an author's page (2026-11-29).
      // `results` is a list of `{name, books}`, not of cards. Hardcover alone: Open Library
      // has no list of an author's series. Two requests whatever the author; nothing when
      // Hardcover is off, over budget or failing, which is the page without its rails.
      return cached(c, `facet/books?kind=author-series&q=${encodeURIComponent(q.toLowerCase())}`, 7 * 24 * HOUR, "facet",
        () => hardcoverHalf(c.env, "author-series", AUTHOR_SERIES_HARDCOVER_REQUESTS, async () => {
          const series = await authorSeriesHardcover(q);
          return series.map((s) => ({ ...s, books: stripIsbns(s.books) })) as unknown as BookCard[];
        }));
    }
    const langs = bookLanguages(c);
    // One card per book on every kind, not only a series: an author's audiobook work beside the book is one book (2026-11-03).
    const one = (cards: BookCard[]) => stripIsbns(mergeBookCards(cards, []), titleLanguages(c));
    const load = kind === "tag" ? () => subjectOpenLibrary(q, 40, langs).then(one)
      : kind === "person" ? () => authorOpenLibrary(q, 40, langs).then(one)
      : kind === "studio" ? () => publisherOpenLibrary(q, 40, langs).then(one)
      // A series: Hardcover holds every member in order, including the ones not
      // out yet, which is the one place Open Library's index is thinnest. Three
      // Hardcover requests (find the series, its places, then its books). The
      // numbered parts first, then what sits between them (`orderSeriesCards`);
      // each card says its place (`seriesPart`), which the app prints on it.
      : () => bothBookSources(c.env, "facet", SERIES_HARDCOVER_REQUESTS, () => seriesOpenLibrary(q, 40, langs), () => seriesHardcover(q, 60, langs))
        .then((cards) => orderSeriesCards(stripIsbns(cards, titleLanguages(c))).slice(0, 60));
    // A week, as the games' facet answers: what a subject holds barely moves.
    return cached(c, `facet/books?kind=${kind}&q=${encodeURIComponent(q.toLowerCase())}&${langKey(langs)}`, 7 * 24 * HOUR, "facet", load);
  }

  return null;
}
