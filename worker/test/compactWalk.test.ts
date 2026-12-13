import { beforeEach, describe, expect, it } from "vitest";
import { parseStored } from "@/lib/sources/compact";
import { kvGet, kvSet } from "../src/budget";
import { upsertMediaItem } from "../src/catalog/ingest";
import { COMPACT_GO_KEY, runCompactStep, sameJson } from "../src/compactWalk";
import { db, env, movieItem, wipe } from "./helpers";

// The walk that packs the TMDB records stored before 2026-12-13 (compactWalk.ts).

const provider = (id: number, name: string) => ({ provider_id: id, provider_name: name, logo_path: `/${id}.png` });
const link = (iso: string) => `https://www.themoviedb.org/movie/1-film/watch?locale=${iso}`;
const old = (id: number) => ({
  id, title: `Film ${id}`,
  "watch/providers": { results: {
    DE: { flatrate: [provider(8, "Netflix"), provider(9, "Prime")], offerType: "flatrate", link: link("DE") },
    US: { flatrate: [provider(8, "Netflix")], offerType: "flatrate", link: link("US") },
    GB: { flatrate: [provider(8, "Netflix")], offerType: "flatrate", link: link("GB") },
  } },
  release_dates: { results: [{ iso_3166_1: "DE", release_dates: [{ certification: "12", descriptors: [], iso_639_1: "", note: "", release_date: "2020-01-01T00:00:00.000Z", type: 3 }] }] },
});
/** A link as it was stored before: the record's plain text. */
const storeOld = async (id: number, data: unknown = old(id)) => {
  const item = await upsertMediaItem(db, movieItem({ id, title: `Film ${id}` }));
  await db.prepare("UPDATE media_links SET raw_data = ? WHERE source = 'tmdb' AND source_id = ?").bind(JSON.stringify(data), String(id)).run();
  return item;
};
const textOf = async (id: number) => (await db.prepare("SELECT raw_data FROM media_links WHERE source = 'tmdb' AND source_id = ?").bind(String(id)).first<{ raw_data: string }>())!.raw_data;

beforeEach(wipe);

describe("packing the records already stored", () => {
  it("waits for a word", async () => {
    await storeOld(1);
    expect(await runCompactStep(env)).toBeNull();
    expect(await textOf(1)).toBe(JSON.stringify(old(1)));
  });

  it("writes each record smaller, and it reads back as the record it was", async () => {
    await storeOld(1);
    await storeOld(2);
    await kvSet(db, COMPACT_GO_KEY, "1");
    const run = await runCompactStep(env, 10);
    expect(run).toMatchObject({ packed: 2, mismatch: 0, asIs: 0, done: false });
    const text = await textOf(1);
    expect(text.length).toBeLessThan(JSON.stringify(old(1)).length);
    expect(run!.saved).toBe(2 * (JSON.stringify(old(1)).length - text.length));
    expect(parseStored(text)).toEqual(old(1));
    // Past the last one it parks, and a later run does nothing.
    expect(await runCompactStep(env, 10)).toMatchObject({ packed: 0, done: true });
    expect(await runCompactStep(env, 10)).toMatchObject({ packed: 0, done: true });
  });

  it("goes a few a run from where it stopped, and leaves alone what is packed or cannot be", async () => {
    await storeOld(1);
    // Stored since: already packed by the write itself.
    await upsertMediaItem(db, movieItem({ id: 2, title: "Film 2" }));
    const packedAlready = await textOf(2);
    // A shape the packed form cannot say in either field.
    const odd = { id: 3, "watch/providers": { results: { DE: { flatrate: [{ provider_id: 8 }], offerType: "flatrate", link: link("DE") } } }, release_dates: { results: [{ iso_3166_1: "DE", release_dates: [{ type: 3 }] }] } };
    await storeOld(3, odd);
    await db.prepare("UPDATE media_links SET raw_data = 'not json' WHERE source_id = '2' AND 1 = 0").run();
    await kvSet(db, COMPACT_GO_KEY, "1");
    expect(await runCompactStep(env, 2)).toMatchObject({ packed: 1, asIs: 1 });
    expect(await runCompactStep(env, 2)).toMatchObject({ packed: 0, asIs: 1 });
    expect(await textOf(2)).toBe(packedAlready);
    expect(await textOf(3)).toBe(JSON.stringify(odd));
    expect(await kvGet(db, "compact_cursor")).toBe(JSON.stringify(["3", "movie"]));
  });

  it("sameJson tells a changed value, a missing key and a reordered list apart from a reordered object", () => {
    expect(sameJson({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 })).toBe(true);
    expect(sameJson({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameJson({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(sameJson({ a: "" }, { a: null })).toBe(false);
    expect(sameJson([], {})).toBe(false);
  });
});
