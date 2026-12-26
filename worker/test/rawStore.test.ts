import { beforeEach, describe, expect, it, vi } from "vitest";
import { linkSourceToItem, rederiveItem, upsertMediaItem } from "../src/catalog/ingest";
import { pickRaw, RAW_SWEEP_PAGE, runRawSweepStep, withRaw } from "../src/catalog/rawStore";
import { itemDetailJson } from "../src/catalog/read";
import type { Env } from "../src/env";
import { count, db, env, gameItem, movieItem, rawText, wipe } from "./helpers";

beforeEach(wipe);

const inMain = () => db.prepare("SELECT raw_data, raw_size FROM media_links").first<{ raw_data: string; raw_size: number | null }>();
const itemRow = (id: string) =>
  db.prepare("SELECT id, type, slug, created_at FROM media_items WHERE id = ?").bind(id).first<{ id: string; type: string; slug: string | null; created_at: number }>();
const mergedOf = async (id: string) => JSON.parse((await db.prepare("SELECT merged FROM item_doc WHERE media_item_id = ?").bind(id).first<string>("merged"))!);

/** The row as it was before the split, or as a seed or a restore leaves it: its text in the main database and nothing in the raw one. */
async function putBack(source: string, id: string): Promise<string> {
  const text = await rawText(source, id);
  await db.prepare("UPDATE media_links SET raw_data = ?, raw_size = NULL WHERE source = ? AND source_id = ?").bind(text, source, id).run();
  await env.RAW.prepare("DELETE FROM link_raw WHERE source = ? AND source_id = ?").bind(source, id).run();
  return text;
}

/** `env` whose raw database refuses every call. */
const rawDown = { ...env, RAW: { prepare: () => { throw new Error("raw is down"); }, batch: async () => { throw new Error("raw is down"); } } as unknown as D1Database } as Env;

describe("where a provider's answer lives", () => {
  it("is the raw database, with its length beside the link", async () => {
    await upsertMediaItem(env, movieItem());
    const text = await rawText("tmdb", "603");
    expect(JSON.parse(text).title).toBe("The Matrix");
    expect(await inMain()).toEqual({ raw_data: "", raw_size: text.length });
  });

  it("is the main database for a row that has not moved, and the next write moves it with nothing lost", async () => {
    const { id } = await upsertMediaItem(env, movieItem());
    await putBack("tmdb", "603");
    // An older copy left in the raw database does not win over it.
    await env.RAW.prepare("INSERT INTO link_raw (source, source_id, media_type, raw_data) VALUES ('tmdb', '603', 'movie', '{\"id\":603,\"title\":\"Stale\"}')").run();
    expect(JSON.parse((await itemDetailJson(env, { id }, "DE"))!).merged.title).toBe("The Matrix");
    expect(await rederiveItem(env, (await itemRow(id))!)).toBe(true);
    expect((await mergedOf(id)).title).toBe("The Matrix");

    const sparse = movieItem({ vote_count: 26000 });
    delete sparse.rawData.credits;
    await upsertMediaItem(env, sparse);
    const moved = JSON.parse(await rawText("tmdb", "603"));
    expect(moved.vote_count).toBe(26000);
    expect(moved.credits.cast[0].name).toBe("Keanu Reeves");
    expect((await inMain())!.raw_data).toBe("");
  });

  it("reads every text of an item in one query, and none when all are still in the main rows", async () => {
    const prepare = vi.fn((sql: string) => env.RAW.prepare(sql));
    const raw = { prepare } as unknown as D1Database;
    await upsertMediaItem(env, movieItem());
    const link = { source: "tmdb", source_id: "603", media_type: "movie" };
    const [here, gone] = await withRaw(raw, [{ ...link, raw_data: "" }, { ...link, source_id: "9", raw_data: "" }]);
    expect(here.raw_data).toBe(await rawText("tmdb", "603"));
    expect(gone.raw_data).toBe("");
    expect(prepare).toHaveBeenCalledTimes(1);
    await withRaw(raw, [{ ...link, raw_data: "{}" }]);
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it("makes five queries of a refresh, however many sources the title has", async () => {
    const { id } = await upsertMediaItem(env, movieItem());
    await linkSourceToItem(env, id, { source: "trakt", sourceId: "481", type: "movie", title: "The Matrix", releaseDate: null, rawData: { title: "The Matrix", ids: { trakt: 481, tmdb: 603 } } });
    let calls = 0;
    const counted = (d: D1Database) => ({
      prepare: (sql: string) => { const s = d.prepare(sql); return { bind: (...v: unknown[]) => { const b = s.bind(...v) as any; for (const m of ["first", "run", "all"]) { const real = b[m].bind(b); b[m] = (...a: unknown[]) => { calls++; return real(...a); }; } return b; } }; },
      batch: (s: D1PreparedStatement[]) => { calls++; return d.batch(s); },
    }) as unknown as D1Database;
    await upsertMediaItem({ DB: counted(env.DB), RAW: counted(env.RAW) }, movieItem({ vote_count: 1 }));
    expect(calls).toBe(5);
  });
});

describe("a raw database that fails", () => {
  it("fails the write and leaves the title as it was", async () => {
    const { id } = await upsertMediaItem(env, movieItem());
    const before = await mergedOf(id);
    await expect(upsertMediaItem(rawDown, movieItem({ title: "Changed" }))).rejects.toThrow("raw is down");
    await expect(rederiveItem(rawDown, (await itemRow(id))!)).rejects.toThrow("raw is down");
    expect(await mergedOf(id)).toEqual(before);
    // And a new title is not created without its answer.
    await expect(upsertMediaItem(rawDown, gameItem())).rejects.toThrow("raw is down");
    expect(await count("media_items")).toBe(1);
  });

  it("still answers a title's page in another country, from the stored record", async () => {
    const { id } = await upsertMediaItem(env, movieItem());
    expect(JSON.parse((await itemDetailJson(rawDown, { id }, "DE"))!).merged.title).toBe("The Matrix");
  });

  it("never derives a title from a text that is nowhere", async () => {
    const { id } = await upsertMediaItem(env, movieItem());
    await env.RAW.prepare("DELETE FROM link_raw").run();
    expect(await rederiveItem(env, (await itemRow(id))!)).toBe(false);
    expect((await mergedOf(id)).title).toBe("The Matrix");
    expect(JSON.parse((await itemDetailJson(env, { id }, "DE"))!).merged.title).toBe("The Matrix");
  });
});

describe("pickRaw", () => {
  it("answers in the order asked and reads no text past the limit", async () => {
    const put = env.RAW.prepare("INSERT INTO link_raw (source, source_id, media_type, raw_data) VALUES ('igdb', ?, 'game', ?)");
    await env.RAW.batch(Array.from({ length: 50 }, (_, i) => put.bind(String(100 + i), JSON.stringify({ n: i }))));
    let read = 0;
    const metered = { prepare: (sql: string) => ({ bind: (...v: unknown[]) => ({ all: async () => { const r = await env.RAW.prepare(sql).bind(...v).all(); read = r.meta.rows_read; return r; } }) }) } as unknown as D1Database;
    const ids = Array.from({ length: 50 }, (_, i) => String(149 - i));
    const got = await pickRaw<{ n: number }>(metered, { source: "igdb", media_type: "game" }, ids,
      { select: "json_extract(r.raw_data, '$.n') AS n", where: "json_extract(r.raw_data, '$.n') < ?3" }, 2, [48]);
    expect(got).toEqual([{ source_id: "147", n: 47 }, { source_id: "146", n: 46 }]);
    // Four texts and their list entries.
    expect(read).toBeLessThanOrEqual(10);
  });
});

describe("the sweep of texts no link names", () => {
  const HOUR = 3600;
  const now = Math.floor(Date.now() / 1000);

  it("drops a deleted title's text, keeps a held one's and one just stored, and rests after its lap", async () => {
    const film = await upsertMediaItem(env, movieItem());
    await upsertMediaItem(env, gameItem());
    await db.prepare("DELETE FROM media_items WHERE id = ?").bind(film.id).run();
    // Within the hour it may belong to a link still being written.
    expect(await runRawSweepStep(env, now)).toEqual({ read: 2, dropped: 0 });
    expect(await runRawSweepStep(env, now)).toBeNull();
    await db.prepare("DELETE FROM kv WHERE key = 'raw_sweep_idle'").run();
    expect(await runRawSweepStep(env, now + 2 * HOUR)).toEqual({ read: 2, dropped: 1 });
    await expect(rawText("tmdb", "603")).rejects.toThrow();
    expect(await rawText("igdb", "1942")).toContain("Witcher");
  });

  it("goes on from where it stopped, and drops nothing when the main database does not answer", async () => {
    const put = env.RAW.prepare("INSERT INTO link_raw (source, source_id, media_type, raw_data, stored_at) VALUES ('igdb', ?, 'game', '{}', 1)");
    await env.RAW.batch(Array.from({ length: RAW_SWEEP_PAGE + 5 }, (_, i) => put.bind(String(1000 + i))));
    const broken = { ...env, DB: { prepare: (sql: string) => { if (sql.includes("media_links")) throw new Error("down"); return env.DB.prepare(sql); } } as unknown as D1Database };
    await expect(runRawSweepStep(broken, now)).rejects.toThrow("down");
    expect(await runRawSweepStep(env, now)).toEqual({ read: RAW_SWEEP_PAGE, dropped: RAW_SWEEP_PAGE });
    expect(await runRawSweepStep(env, now)).toEqual({ read: 5, dropped: 5 });
  });
});
