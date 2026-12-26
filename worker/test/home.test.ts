import { beforeEach, describe, expect, it } from "vitest";
import { upsertMediaItem } from "../src/catalog/ingest";
import { heldJson, homeJson, keepHomeList } from "../src/home";
import { db, env, movieItem, wipe } from "./helpers";

// Home's one answer and the held ids of a stored list (src/home.ts).

const NOW = new Date(Date.UTC(2026, 11, 13, 10));
const card = (id: number, type = "movie", source = "tmdb") => ({ source, sourceId: String(id), type, title: `T${id}`, releaseDate: "2026-12-20", posterUrl: "/p.jpg", genres: [], voteCount: 1, voteAverage: null, popularity: null });
const storeMonth = (region: string, month: string, ids: number[]) =>
  db.prepare("INSERT INTO calendar_month (region, month, built_at, payload) VALUES (?, ?, ?, ?)").bind(region, month, 1_700_000_000, JSON.stringify({ partial: false, items: ids.map((i) => card(i)) })).run();

beforeEach(wipe);

describe("which cards of a stored list are held", () => {
  it("names the held ones with id and slug, by type, and reads only what it must", async () => {
    const film = await upsertMediaItem(env, movieItem({ id: 11, title: "Held Film" }));
    await storeMonth("US", "2026-12", [11, 12, 13]);
    await storeMonth("DE", "2026-12", [11, 99]);
    await storeMonth("US", "2027-01", [14]);
    const held = JSON.parse(await heldJson(db, "US", ["2026-12"]));
    expect(held).toEqual([{ source: "tmdb", type: "movie", id: "11", mediaItemId: film.id, slug: expect.any(String) }]);
    expect(JSON.parse(await heldJson(db, "US", ["2025-01"]))).toEqual([]);
  });

  it("an id that answered as another one is found through its alias", async () => {
    const film = await upsertMediaItem(env, movieItem({ id: 11 }));
    await db.prepare("INSERT INTO provider_aliases (source, source_id, media_type, media_item_id) VALUES ('tmdb', '77', 'movie', ?)").bind(film.id).run();
    await storeMonth("US", "2026-12", [77]);
    expect(JSON.parse(await heldJson(db, "US", ["2026-12"]))).toMatchObject([{ id: "77", mediaItemId: film.id }]);
  });
});

describe("GET /v1/home", () => {
  it("hands over the four months, the kept lists and the held cards of all of them", async () => {
    const film = await upsertMediaItem(env, movieItem({ id: 11 }));
    const listed = await upsertMediaItem(env, movieItem({ id: 21, title: "Trending Film" }));
    await storeMonth("US", "2026-11", [1]);
    await storeMonth("US", "2026-12", [11, 12]);
    await storeMonth("US", "2027-02", [3]);
    await storeMonth("US", "2027-03", [11]);
    await keepHomeList(db, "films1", [{ source: "tmdb", sourceId: "21", type: "movie", title: "Trending Film", releaseDate: null, posterUrl: "/p.jpg", votes: 5, score: 71, genres: ["Drama"] }]);
    const body = JSON.parse((await homeJson(env, "us", "2026-12", NOW))!);
    expect(body.region).toBe("US");
    expect(Object.keys(body.months)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(body.months["2026-12"]).toMatchObject({ builtAt: 1_700_000_000, data: { partial: false } });
    expect(body.months["2026-12"].data.items).toHaveLength(2);
    // A month nobody built yet, and a list the feed has not kept: null, and the app asks for it itself.
    expect(body.months["2027-01"]).toBeNull();
    expect(body.lists.films1).toHaveLength(1);
    expect(body.lists.games).toBeNull();
    expect(body.held.map((h: { mediaItemId: string }) => h.mediaItemId).sort()).toEqual([film.id, listed.id].sort());
  });

  it("a list past its keep time is not handed over, and a month out of range is refused", async () => {
    await keepHomeList(db, "shows", [{ source: "tmdb", sourceId: "5", type: "show", title: "S", releaseDate: null, posterUrl: "/p.jpg", votes: 0, genres: [] }]);
    await db.prepare("UPDATE kv SET expires_at = 1 WHERE key = 'home_list:shows'").run();
    expect(JSON.parse((await homeJson(env, "US", "2026-12", NOW))!).lists.shows).toBeNull();
    expect(await homeJson(env, "US", "1999-01", NOW)).toBeNull();
    expect(await homeJson(env, "US", "nonsense", NOW)).toBeNull();
  });

  it("reads a few rows a card and no more", async () => {
    for (let i = 1; i <= 40; i++) await upsertMediaItem(env, movieItem({ id: i, title: `Film ${i}` }));
    await storeMonth("US", "2026-12", Array.from({ length: 80 }, (_, i) => i + 1));
    const res = await db.prepare("SELECT 1").run();
    expect(res.success).toBe(true);
    const { HELD_SQL_FOR_TEST } = await import("../src/home");
    const run = await db.prepare(HELD_SQL_FOR_TEST).bind("US", JSON.stringify(["2026-12"]), "[]").run();
    // 80 cards: a link probe each, an alias probe for the 40 not held, a title read for the 40 held, and the month's row.
    expect(run.meta.rows_read).toBeLessThan(400);
  });
});

describe("the stored months' cards reach intake", () => {
  beforeEach(wipe);

  it("queues the cards of an on-screen month nobody holds, whatever its region, and then rests an hour", async () => {
    const { runStoredMonthsFeedStep } = await import("../src/calendar");
    const now = new Date("2026-12-13T12:00:00Z");
    const month = (ids: string[]) => JSON.stringify({ partial: false, items: ids.map((id) => ({ source: "tmdb", sourceId: id, type: "movie", title: id })) });
    await db.batch([
      db.prepare("INSERT INTO calendar_month (region, month, built_at, payload) VALUES ('FR', '2026-12', 1, ?)").bind(month(["901", "902"])),
      db.prepare("INSERT INTO calendar_month (region, month, built_at, payload) VALUES ('DE', '2027-01', 1, ?)").bind(month(["902", "903"])),
      // Too far ahead to be on a screen today.
      db.prepare("INSERT INTO calendar_month (region, month, built_at, payload) VALUES ('DE', '2027-06', 1, ?)").bind(month(["999"])),
    ]);
    expect(await runStoredMonthsFeedStep(env, now)).toEqual({ queued: 3, missing: 3 });
    const rows = await db.prepare("SELECT source_id id, lane FROM intake_queue ORDER BY rank, source_id").all<{ id: string; lane: number }>();
    expect(rows.results.map((r) => r.id).sort()).toEqual(["901", "902", "903"]);
    expect(rows.results.every((r) => r.lane === 1)).toBe(true);
    expect(await runStoredMonthsFeedStep(env, now)).toBeNull();
  });
});
