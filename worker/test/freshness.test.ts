import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetBreakers } from "@/lib/http";
import { upsertMediaItem } from "../src/catalog/ingest";
import { REFETCH_SOURCES } from "../src/catalog/resolve";
import {
  DEFAULT_DAILY_VIEW_REFRESH_CAP, noteItemViewed, runSweepStep, runUpcomingRefreshStep, runViewRefreshStep, SWEEP_AFTER_DAYS, SWEEP_PAGE, VIEW_REFRESH_AFTER_DAYS,
} from "../src/freshness";
import { db, env, gameItem, igdbGame, movieItem, tmdbMovie, wipe } from "./helpers";

// 2026-10-04, 03:17 UTC.
const NOW = Math.floor(Date.parse("2026-10-04T03:17:00Z") / 1000);
const DAY = 86_400;
const daysAgo = (n: number) => NOW - n * DAY;

const film = (id: number, release_date: string | null) =>
  movieItem({ id, title: `Film ${id}`, release_date, belongs_to_collection: null, external_ids: {} });
const answer = (id: number, over: Record<string, unknown> = {}) =>
  () => Response.json(tmdbMovie({ id, title: `Film ${id}`, belongs_to_collection: null, external_ids: {}, ...over }));

const WORK = "OL15358691W";
const book = (releaseDate: string | null) => ({
  source: "openlibrary" as const, sourceId: WORK, type: "book" as const, title: "The Way of Kings", releaseDate,
  rawData: { id: WORK, key: `/works/${WORK}`, title: "The Way of Kings", author_name: ["Brandon Sanderson"], first_publish_year: 2010, language: ["eng"] },
});
const bookAnswers = (publishDate = "2026-10-30") => ({
  [`/works/${WORK}/editions.json`]: () => Response.json({ size: 1, entries: [{ languages: [{ key: "/languages/eng" }], publish_date: publishDate }] }),
  [`/works/${WORK}.json`]: () => Response.json({ key: `/works/${WORK}`, title: "The Way of Kings", subjects: ["Fantasy"] }),
  "/search.json": () => Response.json({ docs: [book(null).rawData] }),
});

const age = (source: string, sourceId: string, at: number) =>
  db.prepare("UPDATE media_links SET last_synced = ? WHERE source = ? AND source_id = ?").bind(at, source, sourceId).run();
const syncedAt = async (source: string, sourceId: string) =>
  (await db.prepare("SELECT last_synced FROM media_links WHERE source = ? AND source_id = ?").bind(source, sourceId).first<{ last_synced: number }>())!.last_synced;
/** Forget the day's list of upcoming titles and the park, as a new day would. */
const newRun = () => db.prepare("DELETE FROM kv WHERE key IN ('upcoming_set', 'upcoming_idle', 'sweep_idle')").run();

function providers(routes: Record<string, () => Response>): string[] {
  const calls: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    for (const [needle, respond] of Object.entries(routes)) if (url.includes(needle)) return respond();
    throw new Error(`unexpected provider call: ${url}`);
  });
  return calls;
}

beforeEach(async () => {
  await wipe();
  __resetBreakers();
});
afterEach(() => vi.restoreAllMocks());

describe("which sources are kept fresh", () => {
  it("is every source a title can be fetched from, so a new one is kept fresh with no other change", () => {
    expect([...REFETCH_SOURCES].sort()).toEqual(["bgg", "hardcover", "igdb", "openlibrary", "tmdb"]);
  });
});

describe("titles that are not out yet", () => {
  it("refetches one coming out soon after a day, one further out after a week, and one undated after a month", async () => {
    await upsertMediaItem(db, film(1, "2026-10-30")); // near
    await upsertMediaItem(db, film(2, "2027-07-01")); // far
    await upsertMediaItem(db, film(3, null));         // no date
    for (const id of ["1", "2", "3"]) await age("tmdb", id, daysAgo(2));

    const calls = providers({ "/3/movie/1?": answer(1, { release_date: "2026-10-30" }) });
    expect(await runUpcomingRefreshStep(env, 2, NOW)).toEqual({ refreshed: 1, failed: 0 });
    expect(calls.every((u) => u.includes("/3/movie/1?"))).toBe(true);

    await newRun();
    await age("tmdb", "2", daysAgo(8));
    await age("tmdb", "3", daysAgo(8));
    providers({ "/3/movie/2?": answer(2, { release_date: "2027-07-01" }) });
    // The undated one is a week old, not a month: only the far one.
    expect(await runUpcomingRefreshStep(env, 2, NOW)).toEqual({ refreshed: 1, failed: 0 });

    await newRun();
    await age("tmdb", "3", daysAgo(31));
    providers({ "/3/movie/3?": answer(3, { release_date: null }) });
    expect(await runUpcomingRefreshStep(env, 2, NOW)).toEqual({ refreshed: 1, failed: 0 });
  });

  it("fetches a title once more on its release day, ahead of everything else, however fresh yesterday's copy was", async () => {
    await upsertMediaItem(db, film(1, "2026-10-04")); // out today
    await upsertMediaItem(db, film(2, "2026-10-20")); // near, and older
    await age("tmdb", "1", NOW - 6 * 3600);  // fetched yesterday evening
    await age("tmdb", "2", daysAgo(5));

    const calls = providers({ "/3/movie/1?": answer(1, { release_date: "2026-10-04" }), "/3/movie/2?": answer(2, { release_date: "2026-10-20" }) });
    expect(await runUpcomingRefreshStep(env, 1, NOW)).toEqual({ refreshed: 1, failed: 0 });
    expect(calls[0]).toContain("/3/movie/1?");
    expect(await syncedAt("tmdb", "1")).toBeGreaterThanOrEqual(NOW);

    // Fetched today already: not again today.
    await newRun();
    const again = providers({ "/3/movie/2?": answer(2, { release_date: "2026-10-20" }) });
    expect(await runUpcomingRefreshStep(env, 2, NOW + 3600)).toEqual({ refreshed: 1, failed: 0 });
    expect(again.some((u) => u.includes("/3/movie/1?"))).toBe(false);
  });

  it("keeps a book coming out soon fresh too, not only films and shows", async () => {
    await upsertMediaItem(db, book("2026-10-30"));
    await age("openlibrary", WORK, daysAgo(2));
    const calls = providers(bookAnswers());
    expect(await runUpcomingRefreshStep(env, 2, NOW)).toEqual({ refreshed: 1, failed: 0 });
    expect(calls.some((u) => u.includes(`/works/${WORK}.json`))).toBe(true);
    expect(await syncedAt("openlibrary", WORK)).toBeGreaterThanOrEqual(NOW);
  });

  it("leaves alone what is long out and what nobody acted on, and parks when nothing is due", async () => {
    await upsertMediaItem(db, film(1, "2024-05-01"));
    await upsertMediaItem(db, film(2, "2026-10-30"), { browsed: 1 });
    await db.prepare("UPDATE media_links SET last_synced = ?").bind(daysAgo(100)).run();
    const calls = providers({});
    expect(await runUpcomingRefreshStep(env, 2, NOW)).toEqual({ refreshed: 0, failed: 0 });
    expect(calls).toEqual([]);
    expect(await db.prepare("SELECT 1 x FROM kv WHERE key = 'upcoming_idle'").first()).not.toBeNull();
  });

  it("after a failed fetch keeps the copy and its age, and passes the title over for three days", async () => {
    await upsertMediaItem(db, film(1, "2026-10-30"));
    await upsertMediaItem(db, film(2, "2026-11-06"));
    await age("tmdb", "1", daysAgo(50));
    await age("tmdb", "2", daysAgo(2));
    providers({ "/3/movie/1?": () => new Response("{}", { status: 404 }) });
    expect(await runUpcomingRefreshStep(env, 1, NOW)).toEqual({ refreshed: 0, failed: 1 });
    expect(await syncedAt("tmdb", "1")).toBe(daysAgo(50));

    await newRun();
    const calls = providers({ "/3/movie/2?": answer(2, { release_date: "2026-11-06" }) });
    expect(await runUpcomingRefreshStep(env, 1, NOW)).toEqual({ refreshed: 1, failed: 0 });
    expect(calls.every((u) => u.includes("/3/movie/2?"))).toBe(true);
  });

  it("reads only the day's list of upcoming titles after the first run, never the whole table", async () => {
    await upsertMediaItem(db, film(1, "2026-10-30"));
    await age("tmdb", "1", NOW - 3600);
    providers({});
    await runUpcomingRefreshStep(env, 2, NOW);
    const list = await db.prepare("SELECT value FROM kv WHERE key = 'upcoming_set'").first<{ value: string }>();
    expect(JSON.parse(list!.value)).toEqual([["tmdb", "1", "movie"]]);
  });
});

describe("the sweep", () => {
  it("fetches a pool title again once its copy is 90 days old, and none sooner", async () => {
    await upsertMediaItem(db, film(1, "2020-01-01"));
    await upsertMediaItem(db, film(2, "2020-01-01"));
    await age("tmdb", "1", daysAgo(SWEEP_AFTER_DAYS + 1));
    await age("tmdb", "2", daysAgo(SWEEP_AFTER_DAYS - 1));
    const calls = providers({ "/3/movie/1?": answer(1, { release_date: "2020-01-01" }) });
    expect(await runSweepStep(env, 1, NOW)).toMatchObject({ refreshed: 1, failed: 0 });
    expect(calls.every((u) => u.includes("/3/movie/1?"))).toBe(true);
  });

  it("walks the links a page at a time, takes up the rest of a page next run, and rests after a lap with nothing due", async () => {
    for (let id = 1; id <= 3; id++) await upsertMediaItem(db, film(id, "2020-01-01"));
    await db.prepare("UPDATE media_links SET last_synced = ?").bind(daysAgo(SWEEP_AFTER_DAYS + 5)).run();
    providers({ "/3/movie/": answer(1, { release_date: "2020-01-01" }) });
    // One fetch a run: three runs for three due titles. The lap that found them does not rest at its
    // end; the next lap finds nothing and does.
    for (let run = 0; run < 3; run++) expect((await runSweepStep(env, 1, NOW)).refreshed).toBe(1);
    const idle = () => db.prepare("SELECT 1 x FROM kv WHERE key = 'sweep_idle'").first();
    let runs = 0;
    for (; runs < 30 && !(await idle()); runs++) {
      const r = await runSweepStep(env, 1, NOW);
      expect(r.refreshed).toBe(0);
      expect(r.read).toBeLessThanOrEqual(SWEEP_PAGE);
    }
    expect(await idle()).not.toBeNull();
    // A lap past every source: a run each for the rest of the first lap and every source of the second.
    expect(runs).toBeGreaterThan(REFETCH_SOURCES.length);
  });

  it("rebuilds a title a restore brought back bare: no blob, no doc, its age set to 0 (restore-drill.mjs)", async () => {
    await upsertMediaItem(db, film(1, "2020-01-01"));
    const id = (await db.prepare("SELECT media_item_id FROM media_links WHERE source = 'tmdb' AND source_id = '1'").first<{ media_item_id: string }>())!.media_item_id;
    // As the nightly export leaves it, and the restore's step 2b sets its age.
    await db.prepare("UPDATE media_links SET raw_data = '', last_synced = 0").run();
    await db.prepare("DELETE FROM item_doc").run();

    providers({ "/3/movie/1?": answer(1, { release_date: "2020-01-01", overview: "Back again." }) });
    expect(await runSweepStep(env, 1, NOW)).toMatchObject({ refreshed: 1, failed: 0 });
    const link = await db.prepare("SELECT raw_data, last_synced FROM media_links WHERE source = 'tmdb' AND source_id = '1'").first<{ raw_data: string; last_synced: number }>();
    expect(link!.raw_data).toContain("Back again.");
    expect(link!.last_synced).toBeGreaterThanOrEqual(NOW);
    expect(await db.prepare("SELECT 1 x FROM item_doc WHERE media_item_id = ?").bind(id).first()).not.toBeNull();
  });

  it("leaves a title nobody acted on to the refresh on view", async () => {
    await upsertMediaItem(db, film(1, "2020-01-01"), { browsed: 1 });
    await age("tmdb", "1", daysAgo(200));
    const calls = providers({});
    expect((await runSweepStep(env, 1, NOW)).refreshed).toBe(0);
    expect(calls).toEqual([]);
  });
});

describe("a game's refresh", () => {
  const withKey = { ...env, STEAM_API_KEY: "test-steam-key" };
  const steamPage = { websites: [{ type: 13, url: "https://store.steampowered.com/app/239160/Thief" }] };
  /** The sweep walks one source at a time, TMDB first: run it until it has reached the games and taken one. */
  const sweepToGames = async (e: typeof env) => {
    for (let run = 0; run < 10; run++) {
      const r = await runSweepStep(e, 1, NOW);
      if (r.refreshed || r.failed) return r;
    }
    return { refreshed: 0, failed: 0, read: 0 };
  };
  const stored = async () => JSON.parse((await db.prepare("SELECT raw_data FROM media_links WHERE source = 'igdb' AND source_id = '101'").first<{ raw_data: string }>())!.raw_data);

  /** IGDB answers the game afresh (with no Steam tags of its own); Steam answers with `tags`, or fails. */
  function igdbAndSteam(tags: number[] | "down"): string[] {
    const calls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      calls.push(url);
      if (url.includes("id.twitch.tv")) return Response.json({ access_token: "t", expires_in: 5_000_000 });
      if (url.includes("api.igdb.com/v4/games")) return Response.json([igdbGame({ id: 101, name: "Thief", ...steamPage })]);
      if (tags === "down" && url.includes("steampowered")) return new Response("down", { status: 500 });
      if (url.includes("GetTagList")) return Response.json({ response: { tags: [{ tagid: 19, name: "Action" }, { tagid: 4182, name: "Steampunk" }, { tagid: 1663, name: "FPS" }] } });
      if (url.includes("GetItems")) return Response.json({ response: { store_items: [{ appid: 239160, name: "Thief", tags: (tags as number[]).map((tagid, i) => ({ tagid, weight: 100 - i })) }] } });
      throw new Error(`unexpected provider call: ${url}`);
    });
    return calls;
  }

  it("asks Steam for the game's tags again, and they ride in the same write", async () => {
    await upsertMediaItem(db, gameItem({ id: 101, name: "Thief", ...steamPage, steamAppId: 239160, steamTags: ["Action"], wikidata: { directors: ["Someone"] } }));
    await age("igdb", "101", daysAgo(SWEEP_AFTER_DAYS + 1));
    const calls = igdbAndSteam([4182, 19, 1663]);
    expect((await sweepToGames(withKey)).refreshed).toBe(1);
    expect(calls.some((u) => u.includes("GetItems"))).toBe(true);
    const raw = await stored();
    expect(raw.steamTags).toEqual(["Steampunk", "Action", "FPS"]);
    // What IGDB does not send is kept: the Wikidata people the walk added.
    expect(raw.wikidata).toEqual({ directors: ["Someone"] });
  });

  it("keeps the stored Steam tags when Steam does not answer, and the IGDB half still lands", async () => {
    await upsertMediaItem(db, gameItem({ id: 101, name: "Thief", ...steamPage, steamAppId: 239160, steamTags: ["Action"] }));
    await age("igdb", "101", daysAgo(SWEEP_AFTER_DAYS + 1));
    igdbAndSteam("down");
    expect(await sweepToGames(withKey)).toMatchObject({ refreshed: 1, failed: 0 });
    expect((await stored()).steamTags).toEqual(["Action"]);
    expect(await syncedAt("igdb", "101")).toBeGreaterThanOrEqual(NOW);
  });

  it("asks Steam nothing without a key", async () => {
    await upsertMediaItem(db, gameItem({ id: 101, name: "Thief", ...steamPage, steamTags: ["Action"] }));
    await age("igdb", "101", daysAgo(SWEEP_AFTER_DAYS + 1));
    const calls = igdbAndSteam([4182]);
    expect((await sweepToGames({ ...env, STEAM_API_KEY: undefined })).refreshed).toBe(1);
    expect(calls.some((u) => u.includes("steampowered"))).toBe(false);
    expect((await stored()).steamTags).toEqual(["Action"]);
  });
});

describe("the refresh on view", () => {
  it("queues a title whose copy is a month old when its page is opened, and the next run fetches it", async () => {
    const { id } = await upsertMediaItem(db, film(1, "2020-01-01"), { browsed: 1 });
    await age("tmdb", "1", daysAgo(VIEW_REFRESH_AFTER_DAYS + 1));
    expect(await noteItemViewed(env, id, NOW)).toBe(true);
    // A second view of the same title queues nothing more and writes nothing.
    expect(await noteItemViewed(env, id, NOW)).toBe(false);

    const calls = providers({ "/3/movie/1?": answer(1, { release_date: "2020-01-01" }) });
    expect(await runViewRefreshStep(env, 1, NOW)).toEqual({ refreshed: 1, failed: 0 });
    expect(calls.some((u) => u.includes("/3/movie/1?"))).toBe(true);
    expect(await syncedAt("tmdb", "1")).toBeGreaterThanOrEqual(NOW);
    expect(await runViewRefreshStep(env, 1, NOW)).toEqual({ refreshed: 0, failed: 0 });
  });

  it("queues nothing for a fresh copy", async () => {
    const { id } = await upsertMediaItem(db, film(1, "2020-01-01"));
    await age("tmdb", "1", daysAgo(VIEW_REFRESH_AFTER_DAYS - 1));
    expect(await noteItemViewed(env, id, NOW)).toBe(false);
  });

  it("queues no more than the day's cap", async () => {
    const ids: string[] = [];
    for (let n = 1; n <= 3; n++) ids.push((await upsertMediaItem(db, film(n, "2020-01-01"))).id);
    await db.prepare("UPDATE media_links SET last_synced = ?").bind(daysAgo(60)).run();
    const capped = { ...env, DAILY_VIEW_REFRESH_CAP: "2" };
    expect(await noteItemViewed(capped, ids[0], NOW)).toBe(true);
    expect(await noteItemViewed(capped, ids[1], NOW)).toBe(true);
    expect(await noteItemViewed(capped, ids[2], NOW)).toBe(false);
    expect(DEFAULT_DAILY_VIEW_REFRESH_CAP).toBe(300);
  });

  it("drops a title another job fetched while it waited, without asking the provider", async () => {
    const { id } = await upsertMediaItem(db, film(1, "2020-01-01"));
    await age("tmdb", "1", daysAgo(40));
    await noteItemViewed(env, id, NOW);
    await age("tmdb", "1", NOW);
    const calls = providers({});
    expect(await runViewRefreshStep(env, 1, NOW)).toEqual({ refreshed: 0, failed: 0 });
    expect(calls).toEqual([]);
  });
});
