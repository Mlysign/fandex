import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetBreakers } from "@/lib/http";
import { kvGet, kvSet } from "../src/budget";
import { upsertMediaItem } from "../src/catalog/ingest";
import { DB_SIZE_KEY, LANE, SIZE_STOP_DEEP } from "../src/intake";
import { POPULAR_FEEDS, runDeepFeedStep, runPopularFeedStep, runSeriesFeedStep } from "../src/intakeFeeds";
import { count, db, env, movieItem, wipe } from "./helpers";

// The lists that feed intake (src/intakeFeeds.ts): one provider call a run, and
// a failed call never moves a cursor past what it did not read.

function providers(routes: Record<string, () => Response>) {
  const calls: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    for (const [needle, respond] of Object.entries(routes)) if (url.includes(needle)) return respond();
    throw new Error(`unexpected provider call: ${url}`);
  });
  return calls;
}
const queued = () => db.prepare("SELECT source_id, media_type, lane FROM intake_queue ORDER BY lane, rank").all<{ source_id: string; media_type: string; lane: number }>().then((r) => r.results);
const trending = (ids: number[]) => () => Response.json({ results: ids.map((id) => ({ id, title: `Film ${id}`, release_date: "2026-01-01", poster_path: "/p.jpg", genre_ids: [] })) });

beforeEach(async () => {
  await wipe();
  __resetBreakers();
});
afterEach(() => vi.restoreAllMocks());

describe("what is popular right now", () => {
  it("asks one list a run, queues what the catalog lacks, and is through for the day after the last", async () => {
    await upsertMediaItem(env, movieItem({ id: 603 }));
    providers({ "/3/trending/movie/week": trending([603, 11, 12]) });
    const now = Date.UTC(2026, 11, 13, 10);
    expect(await runPopularFeedStep(env, now)).toEqual({ list: "tmdb_movies_1", queued: 2 });
    expect(await queued()).toEqual([{ source_id: "11", media_type: "movie", lane: LANE.screen }, { source_id: "12", media_type: "movie", lane: LANE.screen }]);
    await kvSet(db, "popular_feed", JSON.stringify({ day: "2026-12-13", i: POPULAR_FEEDS.length, tries: 0 }));
    expect(await runPopularFeedStep(env, now)).toBeNull();
    // A new day starts with the first list again.
    vi.restoreAllMocks();
    providers({ "/3/trending/movie/week": trending([13]) });
    expect(await runPopularFeedStep(env, now + 86_400_000)).toEqual({ list: "tmdb_movies_1", queued: 1 });
  });

  it("an empty answer is asked for again, three times, before the day moves on", async () => {
    providers({ "/3/trending/movie/week": () => new Response("down", { status: 500 }) });
    const now = Date.UTC(2026, 11, 13, 10);
    expect(await runPopularFeedStep(env, now)).toMatchObject({ list: "tmdb_movies_1", empty: true });
    expect(await runPopularFeedStep(env, now)).toMatchObject({ list: "tmdb_movies_1", empty: true });
    expect(await runPopularFeedStep(env, now)).toMatchObject({ list: "tmdb_movies_1", empty: true });
    expect(JSON.parse((await kvGet(db, "popular_feed"))!)).toMatchObject({ i: 1, tries: 0 });
  });

  it("sits out with INTAKE_OFF", async () => {
    const calls = providers({});
    expect(await runPopularFeedStep({ ...env, INTAKE_OFF: "1" })).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("the most seen titles, from the top down", () => {
  it("reads the next page of the medium whose turn it is and remembers the page", async () => {
    const calls = providers({ "/3/discover/movie": trending([1, 2, 3]) });
    expect(await runDeepFeedStep(env)).toEqual({ medium: "movie", page: 1, queued: 3 });
    expect(calls[0]).toContain("sort_by=vote_count.desc");
    expect(calls[0]).toContain("page=1");
    expect((await queued()).every((r) => r.lane === LANE.deep)).toBe(true);
    expect(JSON.parse((await kvGet(db, "deep_feed"))!)).toMatchObject({ movie: 1, turn: 1 });
  });

  it("a failed page is not counted as read", async () => {
    providers({ "/3/discover/movie": () => new Response("down", { status: 500 }) });
    await expect(runDeepFeedStep(env)).rejects.toThrow();
    expect(await kvGet(db, "deep_feed")).toBeNull();
  });

  it("rests while the lane is full and once the database is past its size", async () => {
    const calls = providers({});
    await kvSet(db, DB_SIZE_KEY, String(SIZE_STOP_DEEP));
    expect(await runDeepFeedStep(env)).toBeNull();
    await kvSet(db, DB_SIZE_KEY, "1000");
    await db.prepare(`INSERT INTO intake_queue (source, source_id, media_type, lane, rank)
                      SELECT 'tmdb', CAST(value AS TEXT), 'movie', ?1, value FROM json_each(?2)`).bind(LANE.deep, JSON.stringify(Array.from({ length: 200 }, (_, i) => i + 1))).run();
    expect(await runDeepFeedStep(env)).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("the rest of a film series", () => {
  const inCollection = (id: number, cid: number | null) => movieItem({ id, title: `Film ${id}`, belongs_to_collection: cid ? { id: cid, name: `Series ${cid}` } : null, external_ids: {} });

  it("asks TMDB once for each collection a pool film names and queues its parts", async () => {
    await upsertMediaItem(env, inCollection(1, 10));
    await upsertMediaItem(env, inCollection(2, 10));
    await upsertMediaItem(env, inCollection(3, null));
    // Only looked at: not the pool's, so its series is not asked for.
    await upsertMediaItem(env, inCollection(4, 20), { browsed: 1 });
    const calls = providers({ "/3/collection/10": () => Response.json({ name: "Series 10", parts: [{ id: 1 }, { id: 2 }, { id: 7 }, { id: 8 }] }) });
    expect(await runSeriesFeedStep(env)).toEqual({ read: 3, asked: 1, queued: 2 });
    expect(calls).toHaveLength(1);
    expect(await queued()).toEqual([{ source_id: "7", media_type: "movie", lane: LANE.series }, { source_id: "8", media_type: "movie", lane: LANE.series }]);
    // Past the last film it rests a week.
    expect(await runSeriesFeedStep(env)).toMatchObject({ done: true });
    expect(await runSeriesFeedStep(env)).toBeNull();
  });

  it("stops before a collection TMDB failed on, and asks again from there", async () => {
    await upsertMediaItem(env, inCollection(1, 10));
    providers({ "/3/collection/10": () => new Response("down", { status: 500 }) });
    expect(await runSeriesFeedStep(env)).toEqual({ read: 1, asked: 1, queued: 0 });
    expect(JSON.parse((await kvGet(db, "series_feed"))!)).toEqual({ after: "", seen: [] });
    expect(await count("intake_queue")).toBe(0);
  });
});

describe("most read books, and the series of games and books", () => {
  it("books take their turn in the most-seen lane, from Open Library's reading log", async () => {
    await kvSet(db, "deep_feed", JSON.stringify({ turn: 3, movie: 0, show: 0, game: 0, book: 4 }));
    const calls = providers({ "openlibrary.org/search.json": () => Response.json({ docs: [{ key: "/works/OL1W" }, { key: "/works/OL22W" }, { key: "/authors/OL3A" }] }) });
    expect(await runDeepFeedStep(env)).toEqual({ medium: "book", page: 5, queued: 2 });
    expect(calls[0]).toContain("sort=readinglog");
    expect(calls[0]).toContain("page=5");
    expect(await queued()).toEqual([{ source_id: "OL1W", media_type: "book", lane: LANE.deep }, { source_id: "OL22W", media_type: "book", lane: LANE.deep }]);
  });

  it("an answer without a list is a failure, never the end of the list", async () => {
    await kvSet(db, "deep_feed", JSON.stringify({ turn: 3, movie: 0, show: 0, game: 0, book: 4 }));
    providers({ "openlibrary.org/search.json": () => Response.json({ error: "busy" }) });
    await expect(runDeepFeedStep(env)).rejects.toThrow();
    expect(JSON.parse((await kvGet(db, "deep_feed"))!).book).toBe(4);
  });

  it("asks IGDB once for each series a pool game names and queues its most rated games", async () => {
    const { runSeriesNamesFeedStep } = await import("../src/intakeFeeds");
    const game = (id: number, series: string | null) => upsertMediaItem(env, {
      source: "igdb" as const, sourceId: String(id), type: "game" as const, title: `Game ${id}`, releaseDate: "2015-05-19",
      rawData: { id, name: `Game ${id}`, first_release_date: 1432000000, collections: [], franchises: series ? [{ name: series }] : [] },
    });
    await game(1, "The Witcher");
    await game(2, "The Witcher");
    await game(3, null);
    const calls = providers({
      "id.twitch.tv": () => Response.json({ access_token: "t", expires_in: 5000 }),
      "/v4/games": () => Response.json([{ id: 1 }, { id: 2 }, { id: 80 }, { id: 81 }]),
    });
    const run = await runSeriesNamesFeedStep(env);
    expect(run).toMatchObject({ read: 3, asked: 1, queued: 2 });
    expect(calls.filter((u) => u.includes("/v4/games"))).toHaveLength(1);
    expect(await queued()).toEqual([{ source_id: "80", media_type: "game", lane: LANE.series }, { source_id: "81", media_type: "game", lane: LANE.series }]);
    expect(await runSeriesNamesFeedStep(env)).toMatchObject({ done: true });
    expect(await runSeriesNamesFeedStep(env)).toBeNull();
  });

  it("stops before a series the provider failed on", async () => {
    const { runSeriesNamesFeedStep } = await import("../src/intakeFeeds");
    await upsertMediaItem(env, { source: "igdb" as const, sourceId: "1", type: "game" as const, title: "Game 1", releaseDate: "2015-05-19", rawData: { id: 1, name: "Game 1", collections: [], franchises: [{ name: "The Witcher" }] } });
    providers({ "id.twitch.tv": () => Response.json({ access_token: "t", expires_in: 5000 }), "/v4/games": () => new Response("down", { status: 500 }) });
    expect(await runSeriesNamesFeedStep(env)).toMatchObject({ read: 1, queued: 0 });
    expect(JSON.parse((await kvGet(db, "series_names_feed"))!)).toEqual({ after: "", seen: [] });
  });
});
