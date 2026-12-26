import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { MOOD_PACE_JSON_KEY } from "@/lib/moodPace";
import { PACE_VERSION } from "@/lib/pace";
import { kvGet } from "../src/budget";
import { upsertMediaItem } from "../src/catalog/ingest";
import { moodPaceJson, runPaceStep } from "../src/moodPace";
import worker from "../src/index";
import { count, db, env, movieItem, showItem, wipe } from "./helpers";

// Moods and pace (migration 0014, src/moodPace.ts): pace follows every write of
// a title, a walk brings the older ones along, and a device reads one list.

const yes = async () => true;
const rowOf = (id: string) => db.prepare("SELECT moods, moods_source, pace, pace_source FROM item_mood_pace WHERE media_item_id = ?").bind(id)
  .first<{ moods: string | null; moods_source: string; pace: string | null; pace_source: string }>();
const alone = { belongs_to_collection: null, external_ids: {} };
const film = (id: number, runtime: number, over: Record<string, unknown> = {}) => movieItem({ id, title: `Film ${id}`, runtime, ...alone, ...over });

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`https://api.test${path}`, init), env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

beforeEach(wipe);

describe("a title's pace", () => {
  it("is stored with the title, by the shared rule", async () => {
    const one = await upsertMediaItem(env, film(9001, 100));
    const saga = await upsertMediaItem(env, movieItem()); // The Matrix: a film of 2 h 16, a story of 9 h 11
    expect((await rowOf(one.id))!.pace).toBe("sitting");
    expect(await rowOf(saga.id)).toEqual({ moods: null, moods_source: "auto", pace: "weekend", pace_source: "auto" });
  });

  it("moves when the length does, and goes when the length goes", async () => {
    const { id } = await upsertMediaItem(env, film(9001, 100));
    await upsertMediaItem(env, film(9001, 80));
    expect((await rowOf(id))!.pace).toBe("bite");
    await upsertMediaItem(env, film(9001, 0));
    expect((await rowOf(id))!.pace).toBeNull();
  });

  it("stores no row for a title with no length", async () => {
    await upsertMediaItem(env, showItem());
    expect(await count("item_mood_pace")).toBe(0);
  });

  it.each(["community", "hand"])("never replaces what the %s said, on a write or on the walk", async (source) => {
    const { id } = await upsertMediaItem(env, film(9001, 100));
    await db.prepare("UPDATE item_mood_pace SET pace = 'lost', pace_source = ?").bind(source).run();
    await upsertMediaItem(env, film(9001, 80));
    await upsertMediaItem(env, film(9001, 0));
    await runPaceStep(env);
    expect(await rowOf(id)).toMatchObject({ pace: "lost", pace_source: source });
  });

  it("goes with the title", async () => {
    const { id } = await upsertMediaItem(env, film(9001, 100));
    await db.prepare("DELETE FROM media_items WHERE id = ?").bind(id).run();
    expect(await count("item_mood_pace")).toBe(0);
  });
});

describe("the walk", () => {
  it("works out every stored title once, a few a run, with the moods left alone", async () => {
    const saga = await upsertMediaItem(env, movieItem());
    for (const n of [1, 2]) await upsertMediaItem(env, film(9000 + n, 80));
    // Outside the pool: walked too, since it can join without being written.
    await upsertMediaItem(env, film(9003, 100), { browsed: 1 });
    await db.prepare("UPDATE item_mood_pace SET pace = NULL, moods = 'twist'").run();

    expect(await runPaceStep(env, 3)).toEqual({ walked: 3 });
    expect(await runPaceStep(env, 3)).toEqual({ walked: 1 });
    expect(await runPaceStep(env, 3)).toEqual({ walked: 0 });
    expect(await kvGet(db, "pace_cursor")).toBe(`done:${PACE_VERSION}`);
    expect(await count("item_mood_pace", "pace = 'bite'")).toBe(2);
    expect(await count("item_mood_pace", "pace = 'sitting'")).toBe(1);
    // The TMDB id is read back out of the stored vector, so a saga is found here as on a write.
    expect(await rowOf(saga.id)).toMatchObject({ pace: "weekend", moods: "twist" });
  });

  it("starts again for a newer rule", async () => {
    await upsertMediaItem(env, film(9001, 100));
    await db.prepare("UPDATE item_mood_pace SET pace = 'bite'").run();
    await db.prepare("INSERT INTO kv (key, value) VALUES ('pace_cursor', 'done:0')").run();
    await runPaceStep(env);
    expect(await count("item_mood_pace", "pace = 'sitting'")).toBe(1);
  });

  it("writes no row where the answer is the stored one", async () => {
    await upsertMediaItem(env, film(9001, 100));
    const res = await db.prepare(
      `INSERT INTO item_mood_pace (media_item_id, pace) SELECT media_item_id, 'sitting' FROM item_doc WHERE true
       ON CONFLICT(media_item_id) DO UPDATE SET pace = excluded.pace WHERE pace_source = 'auto' AND pace IS NOT excluded.pace`,
    ).run();
    expect(res.meta.changes).toBe(0);
  });
});

describe("GET /v1/catalog/mood-pace", () => {
  it("lists the pool's titles by what they share, and nothing that says nothing", async () => {
    const a = await upsertMediaItem(env, film(9001, 100));
    const b = await upsertMediaItem(env, film(9002, 110));
    const judged = await upsertMediaItem(env, showItem());
    const none = await upsertMediaItem(env, film(9004, 80));
    await upsertMediaItem(env, film(9005, 80), { browsed: 1 });
    await db.batch([
      db.prepare("INSERT INTO item_mood_pace (media_item_id, moods) VALUES (?, 'excite,away')").bind(judged.id),
      // Judged and suited to no mood: its pace still counts, its moods say nothing.
      db.prepare("UPDATE item_mood_pace SET moods = '' WHERE media_item_id = ?").bind(none.id),
    ]);
    const res = await call("/v1/catalog/mood-pace");
    expect(res.status).toBe(200);
    const { groups } = (await res.json()) as { groups: [string | null, string | null, string[]][] };
    expect(groups).toHaveLength(3);
    expect(groups).toContainEqual(["sitting", null, [a.id, b.id].sort()]);
    expect(groups).toContainEqual([null, "excite,away", [judged.id]]);
    expect(groups).toContainEqual(["bite", null, [none.id]]);
  });

  it("answers a device that has it with a 304, off the kept copy", async () => {
    await upsertMediaItem(env, film(9001, 100));
    const etag = (await call("/v1/catalog/mood-pace")).headers.get("etag")!;
    expect(await kvGet(db, MOOD_PACE_JSON_KEY)).toContain(etag);
    expect((await call("/v1/catalog/mood-pace", { headers: { "If-None-Match": etag } })).status).toBe(304);
  });

  it("is an empty list before anything is known, and is not built when it may not be", async () => {
    expect(await moodPaceJson(db, async () => false)).toBeNull();
    expect((await moodPaceJson(db, yes))!.body).toBe('{"groups":[]}');
  });

  it("answers another method with a 405", async () => {
    expect((await call("/v1/catalog/mood-pace", { method: "POST" })).status).toBe(405);
  });
});

describe("a title's own page", () => {
  it("carries its moods and pace, and null where nothing is known", async () => {
    const { id } = await upsertMediaItem(env, film(9001, 100));
    await db.prepare("UPDATE item_mood_pace SET moods = 'scare,twist' WHERE media_item_id = ?").bind(id).run();
    expect((await (await call(`/v1/items/${id}`)).json() as any).moodPace).toEqual({ pace: "sitting", moods: "scare,twist" });
    const show = await upsertMediaItem(env, showItem());
    expect((await (await call(`/v1/items/${show.id}`)).json() as any).moodPace).toBeNull();
  });
});
