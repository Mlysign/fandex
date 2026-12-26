import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetBreakers } from "@/lib/http";
import { forgetExhausted, kvGet, kvSet, spent } from "../src/budget";
import { feedIntake } from "../src/calendar";
import { upsertMediaItem } from "../src/catalog/ingest";
import { DROP_INTAKE_AFTER_DAYS, runHousekeepingStep } from "../src/cron";
import {
  DB_SIZE_KEY, enqueue, INTAKE_GAMES_KEY, INTAKE_TRIES, intakeHousekeeping, LANE, laneCeiling, PARKED, runIntakeStep,
  SIZE_STOP_ALL, SIZE_STOP_DEEP, SIZE_STOP_SEEN,
} from "../src/intake";
import { poolSize } from "../src/keptCounts";
import { count, db, env, movieItem, tmdbMovie, wipe } from "./helpers";

// Intake (migration 0013, src/intake.ts): the titles a list names are stored
// before anybody opens them, outside the pool, under budgets of their own.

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

const movie = (id: number, title = `Film ${id}`) => () => Response.json(tmdbMovie({ id, title, belongs_to_collection: null, external_ids: {} }));
const queued = () => db.prepare("SELECT source_id, lane, rank, tries, not_before FROM intake_queue ORDER BY lane, rank").all<{ source_id: string; lane: number; rank: number; tries: number; not_before: number }>().then((r) => r.results);
const ref = (id: number | string) => ({ source: "tmdb", id: String(id), type: "movie" });

beforeEach(async () => {
  await wipe();
  __resetBreakers();
  forgetExhausted();
});
afterEach(() => vi.restoreAllMocks());

describe("the queue", () => {
  it("takes only what the catalog does not hold, once, in the order given", async () => {
    await upsertMediaItem(env, movieItem({ id: 603 }), { browsed: 1 });
    expect(await enqueue(db, LANE.calendar, [ref(603), ref(11), ref(12), ref(11), { source: "nope", id: "1", type: "movie" }])).toBe(2);
    expect((await queued()).map((r) => [r.source_id, r.lane, r.rank])).toEqual([["11", 2, 1], ["12", 2, 2]]);
  });

  it("moves a waiting title up to a more urgent lane, never down, and leaves a parked one parked", async () => {
    await enqueue(db, LANE.deep, [ref(11), ref(12)]);
    await db.prepare("UPDATE intake_queue SET lane = lane + ? WHERE source_id = '12'").bind(PARKED).run();
    await enqueue(db, LANE.screen, [ref(11), ref(12)]);
    await enqueue(db, LANE.popular, [ref(11)]);
    expect((await queued()).map((r) => [r.source_id, r.lane])).toEqual([["11", 1], ["12", LANE.deep + PARKED]]);
  });

  it("reads the rows it returns and no others", async () => {
    await enqueue(db, LANE.deep, Array.from({ length: 60 }, (_, i) => ref(1000 + i)));
    const res = await db.prepare("SELECT source, source_id FROM intake_queue INDEXED BY idx_intake_next WHERE lane <= ?1 ORDER BY lane, rank LIMIT ?2").bind(6, 3).all();
    expect(res.results).toHaveLength(3);
    expect(res.meta.rows_read).toBeLessThanOrEqual(6);
  });
});

describe("the size budget", () => {
  it("stops the deep lanes first, then what people saw, then everything", () => {
    expect(laneCeiling(267_000_000)).toBe(6);
    expect(laneCeiling(SIZE_STOP_DEEP)).toBe(4);
    expect(laneCeiling(SIZE_STOP_SEEN)).toBe(3);
    expect(laneCeiling(SIZE_STOP_ALL)).toBe(0);
  });

  it("takes nothing from a lane the size has closed", async () => {
    await enqueue(db, LANE.deep, [ref(11)]);
    await enqueue(db, LANE.screen, [ref(12)]);
    await kvSet(db, DB_SIZE_KEY, String(SIZE_STOP_DEEP + 1));
    const calls = providers({ "/3/movie/12": movie(12) });
    expect(await runIntakeStep(env)).toMatchObject({ stored: 1 });
    expect(calls.some((u) => u.includes("/3/movie/11"))).toBe(false);
    expect((await queued()).map((r) => r.source_id)).toEqual(["11"]);
  });

  it("takes nothing at all past the last stop", async () => {
    await enqueue(db, LANE.screen, [ref(12)]);
    await kvSet(db, DB_SIZE_KEY, String(SIZE_STOP_ALL));
    const calls = providers({});
    expect(await runIntakeStep(env)).toMatchObject({ full: true, stored: 0 });
    expect(calls).toHaveLength(0);
  });
});

describe("the intake step", () => {
  it("an extra turn for the screen lane takes that lane only and never sends intake to rest", async () => {
    await enqueue(db, LANE.calendar, [ref(11)]);
    expect(await runIntakeStep(env, undefined, undefined, LANE.screen)).toEqual({ stored: 0, held: 0, missing: 0, failed: 0 });
    expect(await count("intake_queue")).toBe(1);
    await enqueue(db, LANE.screen, [ref(12)]);
    providers({ "/3/movie/11": movie(11, "Star Wars"), "/3/movie/12": movie(12, "Finding Nemo") });
    expect(await runIntakeStep(env, undefined, undefined, LANE.screen)).toMatchObject({ stored: 1 });
    // The ordinary turn still runs: the empty extra turn set no rest.
    expect(await runIntakeStep(env)).toMatchObject({ stored: 1 });
    expect(await count("intake_queue")).toBe(0);
  });

  it("stores a title outside the pool, remembers its lane and takes it off the queue", async () => {
    await enqueue(db, LANE.calendar, [ref(11)]);
    providers({ "/3/movie/11": movie(11, "Star Wars") });
    expect(await runIntakeStep(env)).toEqual({ stored: 1, held: 0, missing: 0, failed: 0 });
    const item = await db.prepare("SELECT browsed, intake_lane FROM media_items WHERE title = 'Star Wars'").first<{ browsed: number; intake_lane: number }>();
    expect(item).toEqual({ browsed: 1, intake_lane: LANE.calendar });
    expect(await count("intake_queue")).toBe(0);
    // Outside the pool: no device downloads it, and the pool's kept size did not move.
    expect(await poolSize(db)).toBe(0);
    // Its facets are there for /v1/lookup to answer with.
    expect(await count("item_doc")).toBe(1);
  });

  it("the most urgent lane first, three a run", async () => {
    await enqueue(db, LANE.deep, [ref(21), ref(22)]);
    await enqueue(db, LANE.screen, [ref(11), ref(12)]);
    const calls = providers({ "/3/movie/11": movie(11), "/3/movie/12": movie(12), "/3/movie/21": movie(21), "/3/movie/22": movie(22) });
    expect(await runIntakeStep(env)).toMatchObject({ stored: 3 });
    expect(calls.filter((u) => u.includes("/3/movie/")).map((u) => /movie\/(\d+)/.exec(u)![1])).toEqual(["11", "12", "21"]);
    expect((await queued()).map((r) => r.source_id)).toEqual(["22"]);
  });

  it("a title somebody opened meanwhile is not fetched again, and a list now keeps it", async () => {
    await enqueue(db, LANE.screen, [ref(603)]);
    const held = await upsertMediaItem(env, movieItem({ id: 603 }), { browsed: 1 });
    const calls = providers({});
    expect(await runIntakeStep(env)).toEqual({ stored: 0, held: 1, missing: 0, failed: 0 });
    expect(calls).toHaveLength(0);
    expect((await db.prepare("SELECT intake_lane FROM media_items WHERE id = ?").bind(held.id).first<{ intake_lane: number }>())!.intake_lane).toBe(LANE.screen);
  });

  it("never marks a pool title: the pool keeps its own", async () => {
    await enqueue(db, LANE.screen, [ref(603)]);
    const pool = await upsertMediaItem(env, movieItem({ id: 603 }));
    providers({});
    await runIntakeStep(env);
    expect((await db.prepare("SELECT browsed, intake_lane FROM media_items WHERE id = ?").bind(pool.id).first())).toEqual({ browsed: 0, intake_lane: null });
  });

  it("parks a failed fetch for three days and a missing title for good, and neither blocks the lane", async () => {
    await enqueue(db, LANE.screen, [ref(11), ref(12), ref(13)]);
    providers({ "/3/movie/11": () => new Response("down", { status: 500 }), "/3/movie/12": () => new Response("{}", { status: 404 }), "/3/movie/13": movie(13) });
    const now = 1_800_000_000;
    expect(await runIntakeStep(env, 3, now)).toEqual({ stored: 1, held: 0, missing: 1, failed: 1 });
    const rows = await queued();
    expect(rows.map((r) => [r.source_id, r.lane, r.tries])).toEqual([["11", 1 + PARKED, 1], ["12", 1 + PARKED, INTAKE_TRIES]]);
    expect(rows[0].not_before).toBe(now + 3 * 86_400);
    // The next run finds nothing it may take and rests.
    vi.restoreAllMocks();
    const calls = providers({});
    await db.prepare("DELETE FROM kv WHERE key = 'intake_idle'").run();
    expect(await runIntakeStep(env, 3, now + 60)).toEqual({ stored: 0, held: 0, missing: 0, failed: 0 });
    expect(calls).toHaveLength(0);
    // A list naming the missing one again does not ask again.
    expect(await enqueue(db, LANE.screen, [ref(12)])).toBe(0);
  });

  it("the day's tidy brings a failed one back when its wait is over and forgets one given up on after the long wait", async () => {
    await enqueue(db, LANE.screen, [ref(11), ref(12)]);
    await db.prepare("UPDATE intake_queue SET lane = lane + ?1, tries = 1, not_before = 100 WHERE source_id = '11'").bind(PARKED).run();
    await db.prepare("UPDATE intake_queue SET lane = lane + ?1, tries = ?2, not_before = 500 WHERE source_id = '12'").bind(PARKED, INTAKE_TRIES).run();
    await db.batch(intakeHousekeeping(db, 99));
    expect((await queued()).map((r) => r.lane)).toEqual([1 + PARKED, 1 + PARKED]);
    await db.batch(intakeHousekeeping(db, 100));
    expect((await queued()).map((r) => [r.source_id, r.lane])).toEqual([["11", 1], ["12", 1 + PARKED]]);
    await db.batch(intakeHousekeeping(db, 500));
    expect((await queued()).map((r) => r.source_id)).toEqual(["11"]);
  });

  it("spends its own budget and stops when the day's is gone, leaving the row in place", async () => {
    await enqueue(db, LANE.screen, [ref(11), ref(12)]);
    const calls = providers({ "/3/movie/11": movie(11), "/3/movie/12": movie(12) });
    expect(await runIntakeStep({ ...env, DAILY_INTAKE_CAP: "1" })).toMatchObject({ stored: 1, budget: true });
    expect(calls.filter((u) => u.includes("/3/movie/"))).toHaveLength(1);
    expect((await queued()).map((r) => [r.source_id, r.lane])).toEqual([["12", 1]]);
    expect(await count("daily_budget", "kind = 'intake'")).toBe(1);
    expect(await count("daily_budget", "kind = 'fetch'")).toBe(0);
  });

  it("sits out with INTAKE_OFF", async () => {
    await enqueue(db, LANE.screen, [ref(11)]);
    const calls = providers({});
    expect(await runIntakeStep({ ...env, INTAKE_OFF: "1" })).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("the calendar feeds it", () => {
  const card = (id: number) => ({ source: "tmdb", sourceId: String(id), type: "movie", title: `Film ${id}`, releaseDate: null, posterUrl: null, genres: [], voteCount: 0, voteAverage: null, popularity: null });
  const built = { stored: { partial: false, items: [card(1), card(2)] }, wide: [ref(1), ref(2), ref(3)] };

  it("a month on screen: its stored cards first, the wider list in the calendar lane", async () => {
    await feedIntake(db, "2026-12", built, new Date("2026-12-13T00:00:00Z"));
    expect((await queued()).map((r) => [r.source_id, r.lane])).toEqual([["1", 1], ["2", 1], ["3", 2]]);
  });

  it("a month three or four ahead: the calendar lane only. Further out, or longer ago, nothing", async () => {
    await feedIntake(db, "2027-04", built, new Date("2026-12-13T00:00:00Z"));
    expect((await queued()).map((r) => r.lane)).toEqual([2, 2, 2]);
    await db.prepare("DELETE FROM intake_queue").run();
    await feedIntake(db, "2027-05", built, new Date("2026-12-13T00:00:00Z"));
    await feedIntake(db, "2026-10", built, new Date("2026-12-13T00:00:00Z"));
    expect(await count("intake_queue")).toBe(0);
  });
});

describe("what the housekeeping drops", () => {
  const age = (id: string, days: number, now: number) => db.batch([
    db.prepare("UPDATE media_items SET updated_at = ?2 WHERE id = ?1").bind(id, Math.floor(now / 1000) - days * 86_400),
    db.prepare("UPDATE media_links SET last_synced = ?2 WHERE media_item_id = ?1").bind(id, Math.floor(now / 1000) - days * 86_400),
  ]);
  const lane = (id: string, n: number) => db.prepare("UPDATE media_items SET intake_lane = ? WHERE id = ?").bind(n, id).run();

  it("an opened title after 90 days, a listed one later, a series part or a classic never", async () => {
    const now = Date.UTC(2026, 11, 13);
    const opened = await upsertMediaItem(env, movieItem({ id: 1, title: "Opened" }), { browsed: 1 });
    const listed = await upsertMediaItem(env, movieItem({ id: 2, title: "Listed" }), { browsed: 1 });
    const listedOld = await upsertMediaItem(env, movieItem({ id: 3, title: "Listed long ago" }), { browsed: 1 });
    const classic = await upsertMediaItem(env, movieItem({ id: 4, title: "Classic" }), { browsed: 1 });
    await lane(listed.id, LANE.calendar);
    await lane(listedOld.id, LANE.popular);
    await lane(classic.id, LANE.deep);
    await age(opened.id, 91, now);
    await age(listed.id, 91, now);
    await age(listedOld.id, DROP_INTAKE_AFTER_DAYS + 1, now);
    await age(classic.id, 400, now);
    await kvSet(db, INTAKE_GAMES_KEY, "1");
    await kvSet(db, "steam_tags_cursor", "done");
    // `dropped` counts the cascade's rows too, so the titles left are what is checked.
    expect(await runHousekeepingStep(env, now)).not.toBeNull();
    const left = await db.prepare("SELECT title FROM media_items ORDER BY title").all<{ title: string }>();
    expect(left.results.map((r) => r.title)).toEqual(["Classic", "Listed"]);
    // The games intake stored get their tags: the walks start over.
    expect(await kvGet(db, "steam_tags_cursor")).toBeNull();
    expect(await kvGet(db, INTAKE_GAMES_KEY)).toBeNull();
  });
});

describe("seen by people (lane 4)", () => {
  const DAY = 86_400_000;
  const day1 = Date.UTC(2026, 11, 13, 9);
  const refs = [{ source: "tmdb", type: "movie", id: "901" }, { source: "tmdb", type: "show", id: "902" }];
  const rows = () => db.prepare("SELECT source_id, lane, rank FROM intake_queue ORDER BY source_id").all<{ source_id: string; lane: number; rank: number }>().then((r) => r.results);

  it("one sighting waits where the step never reads; a second day moves it into lane 4", async () => {
    const { noteSeen, SEEN_ONCE } = await import("../src/intake");
    expect(await noteSeen(env, refs, day1)).toBe(2);
    expect((await rows()).map((r) => r.lane)).toEqual([SEEN_ONCE, SEEN_ONCE]);
    // The same day again: nothing new, so nothing written and nothing spent.
    expect(await noteSeen(env, refs, day1 + 3_600_000)).toBe(0);
    expect(await spent(db, "seen")).toBe(2);
    await kvSet(db, DB_SIZE_KEY, "1000");
    expect(await runIntakeStep(env)).toMatchObject({ stored: 0 });
    // The next day only the film is seen again.
    expect(await noteSeen(env, [refs[0]], day1 + DAY)).toBe(1);
    expect((await rows()).map((r) => r.lane)).toEqual([LANE.seen, SEEN_ONCE]);
    // Seen a third time: it already waits in its lane.
    expect(await noteSeen(env, [refs[0]], day1 + 2 * DAY)).toBe(0);
  });

  it("leaves out what the catalog holds, what a list already queued and an id no provider could have", async () => {
    const { noteSeen } = await import("../src/intake");
    await upsertMediaItem(env, movieItem({ id: 901 }));
    await enqueue(db, LANE.popular, [refs[1]]);
    const wrote = await noteSeen(env, [...refs, { source: "trakt", type: "movie", id: "5" }, { source: "tmdb", type: "movie", id: "x y" }], day1);
    expect([wrote, await rows()]).toEqual([0, [{ source_id: "902", lane: LANE.popular, rank: 0 }]]);
    expect(await rows()).toEqual([{ source_id: "902", lane: LANE.popular, rank: 0 }]);
  });

  it("a list that names a sighted title takes it at the list's lane, and the day's budget stops the notes", async () => {
    const { noteSeen } = await import("../src/intake");
    await noteSeen(env, refs, day1);
    expect(await enqueue(db, LANE.calendar, [refs[0]])).toBe(1);
    expect((await rows())[0]).toMatchObject({ source_id: "901", lane: LANE.calendar });
    expect(await noteSeen({ ...env, DAILY_SEEN_CAP: "2" }, [{ source: "tmdb", type: "movie", id: "903" }], day1)).toBe(0);
    expect(await noteSeen({ ...env, INTAKE_OFF: "1" }, [{ source: "tmdb", type: "movie", id: "904" }], day1)).toBe(0);
  });

  it("a page's asked-for titles go straight into lane 4, the held and the waiting left out", async () => {
    const { noteSeen, wantTitles, WANT_PER_CALL } = await import("../src/intake");
    await kvSet(db, DB_SIZE_KEY, "1000");
    // 901 is held, 902 waits in a more urgent lane, 903 was sighted once, 904 waits in a later lane, 905 is new.
    await upsertMediaItem(env, movieItem({ id: 901 }));
    await enqueue(db, LANE.popular, [refs[1]]);
    await noteSeen(env, [{ source: "tmdb", type: "movie", id: "903" }], day1);
    await enqueue(db, LANE.deep, [{ source: "tmdb", type: "movie", id: "904" }]);
    const asked = [...refs, ...["903", "904", "905"].map((id) => ({ source: "tmdb", type: "movie", id }))];
    expect(await wantTitles(env, asked, day1)).toBe(3);
    expect(await spent(db, "want")).toBe(3);
    expect((await rows()).map((r) => [r.source_id, r.lane])).toEqual([["902", LANE.popular], ["903", LANE.seen], ["904", LANE.seen], ["905", LANE.seen]]);
    // In the page's order, behind a title seen on two days (its rank is a day, these a second).
    expect((await rows()).slice(1).map((r) => r.rank)).toEqual([0, 1, 2].map((i) => Math.floor(day1 / 1000) + i));
    // Asked again: nothing written, nothing spent.
    expect(await wantTitles(env, asked, day1)).toBe(0);
    expect(await spent(db, "want")).toBe(3);
    // Twenty a call, whatever the page sends.
    const many = Array.from({ length: 30 }, (_, i) => ({ source: "tmdb", type: "movie", id: String(2000 + i) }));
    expect(await wantTitles(env, many, day1)).toBe(WANT_PER_CALL);
  });

  it("asks for nothing past its day's budget, past the size where lane 4 stops, or switched off", async () => {
    const { wantTitles } = await import("../src/intake");
    const one = [{ source: "tmdb", type: "movie", id: "910" }];
    await kvSet(db, DB_SIZE_KEY, "1000");
    expect(await wantTitles({ ...env, INTAKE_OFF: "1" }, one, day1)).toBe(0);
    expect(await wantTitles({ ...env, DAILY_WANT_CAP: "0" }, one, day1)).toBe(0);
    await kvSet(db, DB_SIZE_KEY, String(SIZE_STOP_SEEN));
    expect(await wantTitles(env, [{ source: "tmdb", type: "movie", id: "911" }], day1)).toBe(0);
    expect(await count("intake_queue")).toBe(0);
  });

  it("a lone sighting is forgotten after thirty days", async () => {
    const { noteSeen, seenHousekeeping, SEEN_ONCE_DAYS } = await import("../src/intake");
    await noteSeen(env, refs, day1);
    await db.batch([seenHousekeeping(db, Math.floor(day1 / 1000) + SEEN_ONCE_DAYS * 86_400)]);
    expect(await count("intake_queue")).toBe(2);
    await db.batch([seenHousekeeping(db, Math.floor(day1 / 1000) + (SEEN_ONCE_DAYS + 1) * 86_400)]);
    expect(await count("intake_queue")).toBe(0);
  });
});
