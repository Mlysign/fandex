// The lists that feed intake besides the calendar (src/intake.ts): what is
// popular right now, asked of each provider once a UTC day.
//
// These are the lists Home's "Popular right now" shows. The phone asks TMDB
// for its half itself and the Worker serves the games and books from the edge
// cache, so until now nothing on the server knew which titles they named. One
// list a run, with the day's place kept in kv: a run parses one provider page
// and writes one statement, and a provider that fails is asked again on the
// next run, three times, before the day moves on without it.
//
// The first page of each list is on a screen today, so it goes in the first
// lane; the second page, and the upcoming games most waited for, are the
// popular lane.

import { fetchTmdbTrending } from "@/lib/discoverFeed";
import { ENGLISH_ONLY } from "@/lib/sources/bookPure";
import { discoverIgdbUpcoming } from "@/lib/sources/igdb";
import { discoverTmdbByVotes, getTmdbCollection } from "@/lib/sources/tmdb";
import { trendingOpenLibrary } from "@/lib/sources/openlibrary";
import { kvGet, kvSet } from "./budget";
import { useSharedIgdbToken } from "./catalog/resolve";
import { all, first, utcDay } from "./d1";
import type { Env } from "./env";
import { DB_SIZE_KEY, enqueue, LANE, laneCeiling, type IntakeRef, type Lane } from "./intake";

const POPULAR_FEED_KEY = "popular_feed";
const DAY = 86_400;
/** The same window as Home's "Popular right now" for games (index.ts, RECENT_GAME_DAYS). */
const RECENT_GAME_DAYS = 60;
/** How far ahead the most-waited-for games are asked for: the calendar lane's reach and a little. */
const UPCOMING_GAME_DAYS = 180;
const TRIES_PER_LIST = 3;

type Feed = { name: string; lane: Lane; fetch: (env: Env, now: number) => Promise<IntakeRef[]> };

const tmdb = (type: "movie" | "show", page: number) => async (): Promise<IntakeRef[]> =>
  (await fetchTmdbTrending(type, page)).map((c) => ({ source: "tmdb", id: String(c.rawId), type }));

const games = (from: number, to: number, sort: "total_rating_count" | "hypes") => async (env: Env, now: number): Promise<IntakeRef[]> => {
  useSharedIgdbToken(env);
  const rows = await discoverIgdbUpcoming(now + from * DAY, now + to * DAY, 40, 0, sort, "card");
  return rows.filter((g) => g?.id).map((g) => ({ source: "igdb", id: String(g.id), type: "game" }));
};

/** In this order, one a run. */
export const POPULAR_FEEDS: Feed[] = [
  { name: "tmdb_movies_1", lane: LANE.screen, fetch: tmdb("movie", 1) },
  { name: "tmdb_shows_1", lane: LANE.screen, fetch: tmdb("show", 1) },
  { name: "igdb_recent", lane: LANE.screen, fetch: games(-RECENT_GAME_DAYS, 0, "total_rating_count") },
  {
    name: "openlibrary_trending", lane: LANE.screen,
    fetch: async () => (await trendingOpenLibrary("weekly", 40, ENGLISH_ONLY)).map((b) => ({ source: b.source, id: b.sourceId, type: "book" })),
  },
  { name: "tmdb_movies_2", lane: LANE.popular, fetch: tmdb("movie", 2) },
  { name: "tmdb_shows_2", lane: LANE.popular, fetch: tmdb("show", 2) },
  { name: "igdb_awaited", lane: LANE.popular, fetch: games(0, UPCOMING_GAME_DAYS, "hypes") },
];

type Place = { day: string; i: number; tries: number };

/** Null when the day's lists are through; else the list this run asked for and how many titles it queued. */
export async function runPopularFeedStep(env: Env, now = Date.now()): Promise<{ list: string; queued: number; empty?: boolean } | null> {
  if (env.INTAKE_OFF === "1") return null;
  const day = utcDay(now);
  let place: Place = { day, i: 0, tries: 0 };
  try {
    const kept = JSON.parse((await kvGet(env.DB, POPULAR_FEED_KEY)) ?? "null") as Place | null;
    if (kept && kept.day === day) place = kept;
  } catch { /* from the start */ }
  const feed = POPULAR_FEEDS[place.i];
  if (!feed) return null;

  let refs: IntakeRef[] = [];
  try {
    refs = await feed.fetch(env, Math.floor(now / 1000));
  } catch (e) {
    console.warn("popular_feed_failed", { list: feed.name, error: e instanceof Error ? e.message : String(e) });
  }
  // An empty answer is a provider that is down as often as not: asked again, a few times.
  if (!refs.length && place.tries + 1 < TRIES_PER_LIST) {
    await kvSet(env.DB, POPULAR_FEED_KEY, JSON.stringify({ day, i: place.i, tries: place.tries + 1 }), 2 * DAY);
    return { list: feed.name, queued: 0, empty: true };
  }
  const queued = refs.length ? await enqueue(env.DB, feed.lane, refs) : 0;
  await kvSet(env.DB, POPULAR_FEED_KEY, JSON.stringify({ day, i: place.i + 1, tries: 0 }), 2 * DAY);
  return { list: feed.name, queued, ...(refs.length ? {} : { empty: true }) };
}

// ── Lane 6: the titles most people have seen ─────────────────────────────────
//
// Each medium's most voted-on titles of all time, from the top down, a page a
// run while the lane is short. This is what grows the catalog with titles a
// person is likely to have rated, where the baseline draw added random ones.
// It stops by itself: the lane is closed once the database passes
// `SIZE_STOP_DEEP`, and each medium's list ends at `DEEP_PAGES`.
//
// Films, games and shows share the runs 7 : 6 : 4 (35, 30 and 20 of the plan's
// hundred). Books are not here: Open Library has no list of its most read
// books that this code has seen the shape of, and a guessed shape proves
// nothing (src/CLAUDE.md).

const DEEP_KEY = "deep_feed";
/** The lane is topped up while fewer than this many titles wait in it. */
const DEEP_LOW_WATER = 200;
/** Pages of a medium: 500 is where TMDB's lists end; 250 pages of 40 games is 10,000. */
const DEEP_PAGES = { movie: 500, show: 500, game: 250 } as const;
/** The order the media take their turns in: 7 films, 6 games, 4 shows in every 17 runs. */
const DEEP_TURNS = ["movie", "game", "show", "movie", "game", "movie", "show", "game", "movie", "game", "show", "movie", "game", "movie", "show", "game", "movie"] as const;

type DeepPlace = { turn: number; movie: number; show: number; game: number };

/** Null when resting (switched off, the lane full, the database past its size, every list read); else what the run queued. */
export async function runDeepFeedStep(env: Env, now = Date.now()): Promise<{ medium: string; page: number; queued: number } | null> {
  if (env.INTAKE_OFF === "1") return null;
  if (laneCeiling(Number((await kvGet(env.DB, DB_SIZE_KEY)) ?? 0)) < LANE.deep) return null;
  // Counted through the index, and no further than the mark.
  const waiting = await first<{ n: number }>(env.DB, `SELECT COUNT(*) n FROM (SELECT 1 FROM intake_queue INDEXED BY idx_intake_next WHERE lane = ?1 LIMIT ?2)`, [LANE.deep, DEEP_LOW_WATER]);
  if ((waiting?.n ?? 0) >= DEEP_LOW_WATER) return null;

  let place: DeepPlace = { turn: 0, movie: 0, show: 0, game: 0 };
  try {
    const kept = JSON.parse((await kvGet(env.DB, DEEP_KEY)) ?? "null") as DeepPlace | null;
    if (kept && typeof kept.turn === "number") place = { ...place, ...kept };
  } catch { /* from the top */ }
  // The next medium whose list has pages left.
  let medium: "movie" | "show" | "game" | null = null;
  for (let i = 0; i < DEEP_TURNS.length && !medium; i++) {
    const m = DEEP_TURNS[(place.turn + i) % DEEP_TURNS.length];
    if (place[m] < DEEP_PAGES[m]) { medium = m; place.turn = (place.turn + i + 1) % DEEP_TURNS.length; }
  }
  if (!medium) return null;

  const page = place[medium] + 1;
  let refs: IntakeRef[];
  if (medium === "game") {
    useSharedIgdbToken(env);
    const rows = await discoverIgdbUpcoming(0, Math.floor(now / 1000), 40, (page - 1) * 40, "total_rating_count", "card");
    refs = rows.filter((g) => g?.id).map((g) => ({ source: "igdb", id: String(g.id), type: "game" }));
    // IGDB answers [] for a failure too: asked again next time, the page not counted.
    if (!refs.length) return { medium, page, queued: 0 };
  } else {
    // Throws on a failure, so an empty page here is the end of the list.
    refs = (await discoverTmdbByVotes(medium, page)).map((id) => ({ source: "tmdb", id: String(id), type: medium as string }));
    if (!refs.length) place[medium] = DEEP_PAGES[medium];
  }
  const queued = refs.length ? await enqueue(env.DB, LANE.deep, refs, page * 100) : 0;
  if (refs.length) place[medium] = page;
  await kvSet(env.DB, DEEP_KEY, JSON.stringify(place));
  return { medium, page, queued };
}

// ── Lane 5: the rest of a film series the pool holds a part of ───────────────
//
// A pool film names its TMDB collection. This walk goes through the pool's
// films once in key order, asks TMDB for each collection it meets the first
// time (one call, about five films), and queues its parts. Then it rests a
// week and starts over, for the collections that gained a film.
//
// Game and book series are not here yet: IGDB's collections average 78 games
// and Hardcover's series are asked for through its own daily budget, so each
// wants a count before it is switched on.

const SERIES_KEY = "series_feed";
const SERIES_IDLE_KEY = "series_feed_idle";
const SERIES_REST_SECONDS = 7 * DAY;
/** Films read a run, and collections asked for a run. */
const SERIES_PAGE = 30;
const SERIES_ASK_PER_RUN = 2;
/** Collections remembered as asked this lap. The pool held 249 on the old site. */
const SERIES_SEEN_MAX = 3000;

type SeriesPlace = { after: string; seen: number[] };

export async function runSeriesFeedStep(env: Env): Promise<{ read: number; asked: number; queued: number; done?: boolean } | null> {
  if (env.INTAKE_OFF === "1") return null;
  if (await kvGet(env.DB, SERIES_IDLE_KEY)) return null;
  if (laneCeiling(Number((await kvGet(env.DB, DB_SIZE_KEY)) ?? 0)) < LANE.series) return null;
  let place: SeriesPlace = { after: "", seen: [] };
  try {
    const kept = JSON.parse((await kvGet(env.DB, SERIES_KEY)) ?? "null") as SeriesPlace | null;
    if (kept && typeof kept.after === "string" && Array.isArray(kept.seen)) place = kept;
  } catch { /* from the start */ }

  // The pool's films from the cursor on, with the collection each names. The
  // id is read out of the record in SQL, so no record leaves the database.
  const rows = await all<{ source_id: string; cid: number | null }>(
    env.DB,
    `SELECT l.source_id, json_extract(l.raw_data, '$.belongs_to_collection.id') cid
       FROM media_links l CROSS JOIN media_items mi ON mi.id = l.media_item_id
      WHERE l.source = 'tmdb' AND l.source_id > ?1 AND l.media_type = 'movie' AND mi.browsed = 0
      ORDER BY l.source_id LIMIT ?2`,
    [place.after, SERIES_PAGE],
  );
  if (!rows.length) {
    await kvSet(env.DB, SERIES_IDLE_KEY, "1", SERIES_REST_SECONDS);
    await env.DB.prepare("DELETE FROM kv WHERE key = ?").bind(SERIES_KEY).run();
    return { read: 0, asked: 0, queued: 0, done: true };
  }
  const seen = new Set(place.seen);
  let asked = 0;
  let queued = 0;
  let last = place.after;
  for (const row of rows) {
    const cid = Number(row.cid);
    if (Number.isInteger(cid) && cid > 0 && !seen.has(cid)) {
      // The run's share is used up: this film is where the next run starts.
      if (asked >= SERIES_ASK_PER_RUN) break;
      asked++;
      try {
        const collection = await getTmdbCollection(cid);
        const refs = (collection?.parts ?? []).filter((p) => Number.isInteger(p?.id)).map((p) => ({ source: "tmdb", id: String(p.id), type: "movie" }));
        if (refs.length) queued += await enqueue(env.DB, LANE.series, refs, cid % 100_000);
        seen.add(cid);
      } catch (e) {
        // TMDB failed: the walk stops before this film and asks again next run.
        console.warn("series_feed_failed", { collection: cid, error: e instanceof Error ? e.message : String(e) });
        break;
      }
    }
    last = row.source_id;
  }
  await kvSet(env.DB, SERIES_KEY, JSON.stringify({ after: last, seen: [...seen].slice(-SERIES_SEEN_MAX) }));
  return { read: rows.length, asked, queued };
}
