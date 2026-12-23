// A title's moods and pace on the server (docs/mood-picker.md, migration 0014).
//
//   pace   follows from the title's length (src/lib/pace.ts), so it is worked
//          out here: with every write of a title (catalog/ingest.ts), and by a
//          walk over the titles stored before the rule or under an older one.
//   moods  are judged outside and arrive as SQL (scripts/mood-sweep/).
//
// A device reads both for the whole pool from one kept answer, like the
// baseline list, so a change to either moves no title's `updated_at` and no
// device downloads its catalog again.

import { PACE_VERSION, paceOf } from "@/lib/pace";
import type { Facet } from "@/lib/facets";
import { MOOD_PACE_JSON_KEY, type Pace } from "@/lib/moodPace";
import type { DerivedItem } from "./catalog/derive";
import { weakEtag } from "./catalog/read";
import { kvGet, kvSet } from "./budget";
import { all, first, stmt } from "./d1";
import type { Env } from "./env";

const MOOD_PACE_JSON_SECONDS = 6 * 3600;

const tagKeys = (facets: readonly Pick<Facet, "kind" | "key">[]) => facets.filter((f) => f.kind === "tag").map((f) => f.key);

/** The pace of a title as it is being derived. */
export function paceOfDerived(d: DerivedItem): Pace | null {
  const { type, sources } = d.vectorBase;
  const m = d.merged;
  return paceOf({
    type,
    tmdbId: sources.find((s) => s.source === "tmdb")?.sourceId,
    tags: tagKeys(d.facets),
    runtimeMinutes: m.runtimeMinutes, episodeCount: m.episodeCount, seasonCount: m.seasonCount, pageCount: m.pageCount,
    timeToBeat: m.timeToBeat, playtimeHours: m.playtimeHours, playTimeMinutes: m.playTimeMinutes,
  });
}

/** Store a title's pace. Writes no row where nothing changes, and never touches one the community or a hand set. */
export const paceStatement = (db: D1Database, id: string, pace: Pace | null): D1PreparedStatement =>
  pace === null
    ? stmt(db, "UPDATE item_mood_pace SET pace = NULL WHERE media_item_id = ? AND pace_source = 'auto' AND pace IS NOT NULL", [id])
    : stmt(db,
      `INSERT INTO item_mood_pace (media_item_id, pace) VALUES (?, ?)
       ON CONFLICT(media_item_id) DO UPDATE SET pace = excluded.pace
        WHERE pace_source = 'auto' AND pace IS NOT excluded.pace`,
      [id, pace]);

// ── The walk ─────────────────────────────────────────────────────────────────

const PACE_CURSOR_KEY = "pace_cursor";
const paceDone = () => `done:${PACE_VERSION}`;
/** Titles a run works out: one read of 25 docs and at most 25 row writes, so about 20,000 writes a day while it lasts. */
export const PACE_PER_RUN = 25;

interface PaceRow {
  id: string; type: string; facets: string; tmdb: string | null;
  runtime: number | null; episodes: number | null; seasons: number | null; pages: number | null; play: number | null; hours: number | null; beat: string | null;
}

/**
 * Every stored title's pace, once per PACE_VERSION, in key order. It parks
 * itself when it is through; raising the version starts it again. A title
 * outside the pool is walked too: it can join later without being written.
 */
export async function runPaceStep(env: Env, batch = PACE_PER_RUN): Promise<{ walked: number }> {
  const raw = await kvGet(env.DB, PACE_CURSOR_KEY);
  if (raw === paceDone()) return { walked: 0 };
  // "version:id". A cursor another version left starts from the beginning.
  const mark = `${PACE_VERSION}:`;
  const after = raw?.startsWith(mark) ? raw.slice(mark.length) : "";
  const at = (field: string) => `json_extract(d.merged, '$.${field}')`;
  const rows = await all<PaceRow>(
    env.DB,
    `SELECT d.media_item_id id, json_extract(d.vector, '$.type') type, d.facets,
            (SELECT s.value ->> 'sourceId' FROM json_each(d.vector, '$.sources') s WHERE s.value ->> 'source' = 'tmdb' LIMIT 1) tmdb,
            ${at("runtimeMinutes")} runtime, ${at("episodeCount")} episodes, ${at("seasonCount")} seasons, ${at("pageCount")} pages,
            ${at("playTimeMinutes")} play, ${at("playtimeHours")} hours, ${at("timeToBeat")} beat
       FROM item_doc d WHERE d.media_item_id > ? ORDER BY d.media_item_id LIMIT ?`,
    [after, batch],
  );
  if (!rows.length) {
    await kvSet(env.DB, PACE_CURSOR_KEY, paceDone());
    await env.DB.prepare("DELETE FROM kv WHERE key = ?").bind(MOOD_PACE_JSON_KEY).run();
    return { walked: 0 };
  }
  await env.DB.batch(rows.map((r) => paceStatement(env.DB, r.id, paceOf({
    type: r.type, tmdbId: r.tmdb, tags: tagKeys(JSON.parse(r.facets) as Facet[]),
    runtimeMinutes: r.runtime, episodeCount: r.episodes, seasonCount: r.seasons, pageCount: r.pages,
    playTimeMinutes: r.play, playtimeHours: r.hours, timeToBeat: r.beat ? JSON.parse(r.beat) : null,
  }))));
  await kvSet(env.DB, PACE_CURSOR_KEY, mark + rows[rows.length - 1].id);
  return { walked: rows.length };
}

// ── The answer ───────────────────────────────────────────────────────────────

/**
 * GET /v1/catalog/mood-pace: every pool title that has a mood or a pace, as
 * `{"groups":[[pace, moods, [id, …]], …]}` with either half null where it is
 * not known. Grouped because the ids are nearly all of its size: about 40
 * bytes a title, against a kv value's 2 MB.
 *
 * Kept in kv for six hours; building it reads the table and one item row each.
 */
export async function moodPaceJson(db: D1Database, mayBuild: () => Promise<boolean>): Promise<{ body: string; etag: string } | null> {
  // Kept as "etag\nbody", so a read splits a string and parses nothing.
  const kept = await kvGet(db, MOOD_PACE_JSON_KEY);
  if (kept) {
    const cut = kept.indexOf("\n");
    return { etag: kept.slice(0, cut), body: kept.slice(cut + 1) };
  }
  if (!(await mayBuild())) return null;
  // The join order is written out: from the small table into the items, never a scan of every title.
  const row = await first<{ body: string | null }>(
    db,
    `SELECT json_object('groups', json_group_array(json_array(pace, moods, json(ids)))) body
       FROM (SELECT pace, moods, json_group_array(id) ids
               FROM (SELECT f.media_item_id id, f.pace, NULLIF(f.moods, '') moods
                       FROM item_mood_pace f CROSS JOIN media_items m ON m.id = f.media_item_id
                      WHERE m.browsed = 0 AND (f.pace IS NOT NULL OR f.moods <> '')
                      ORDER BY f.media_item_id)
              GROUP BY pace, moods)`,
  );
  const body = row?.body ?? '{"groups":[]}';
  const etag = await weakEtag(body);
  await kvSet(db, MOOD_PACE_JSON_KEY, `${etag}\n${body}`, MOOD_PACE_JSON_SECONDS);
  return { body, etag };
}
