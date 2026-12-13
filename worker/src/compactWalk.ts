// The stored TMDB records written before 2026-12-13, packed in place
// (src/lib/sources/compact.ts). A new record is packed as it is written; this
// walk goes through the ones already there, once, in key order, a few a run,
// and parks for good past the last one.
//
// Nothing is asked of TMDB: a record is read, packed and written back. It is
// written only when unpacking the new text gives back exactly the record that
// was read, compared value by value here, on every record, and only if the
// stored text is still the one that was read. A record that does not come back
// the same is left as it is and counted, which is a bug to look at, never data
// lost.
//
// One row write a record, about 5,500 in all. It waits for a word, like the
// re-derive: the kv key `compact_go` set to "1".

import { isPackedText, parseStored, storedJson } from "@/lib/sources/compact";
import { kvGet, kvSet } from "./budget";
import { all } from "./d1";
import type { Env } from "./env";

export const COMPACT_GO_KEY = "compact_go";
const COMPACT_CURSOR_KEY = "compact_cursor";
const COMPACT_DONE = "done";
/** Records a run packs. Each is parsed twice and written once: kept small for the run's 10 ms of CPU. */
export const COMPACT_PER_RUN = 8;

/** True when two JSON values are the same, key order aside. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const y = b as unknown[];
    return a.length === y.length && a.every((v, i) => sameJson(v, y[i]));
  }
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => Object.prototype.hasOwnProperty.call(y, k) && sameJson(x[k], y[k]));
}

export interface CompactRun { packed: number; asIs: number; mismatch: number; saved: number; done: boolean }

/** Null when not asked for; else what the run did. `saved` is characters. */
export async function runCompactStep(env: Env, perRun = COMPACT_PER_RUN): Promise<CompactRun | null> {
  if ((await kvGet(env.DB, COMPACT_GO_KEY)) !== "1") return null;
  const raw = await kvGet(env.DB, COMPACT_CURSOR_KEY);
  const out: CompactRun = { packed: 0, asIs: 0, mismatch: 0, saved: 0, done: false };
  if (raw === COMPACT_DONE) return { ...out, done: true };
  let after: [string, string] = ["", ""];
  try {
    const c = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(c) && c.length === 2 && c.every((x) => typeof x === "string")) after = c as [string, string];
  } catch { /* from the start */ }

  // The primary key from the cursor on: the rows it returns and no others.
  const rows = await all<{ source_id: string; media_type: string; raw_data: string }>(
    env.DB,
    `SELECT source_id, media_type, raw_data FROM media_links
      WHERE source = 'tmdb' AND (source_id, media_type) > (?1, ?2)
      ORDER BY source_id, media_type LIMIT ?3`,
    [...after, perRun],
  );
  if (!rows.length) {
    await kvSet(env.DB, COMPACT_CURSOR_KEY, COMPACT_DONE);
    return { ...out, done: true };
  }
  const writes: D1PreparedStatement[] = [];
  for (const row of rows) {
    if (isPackedText(row.raw_data)) { out.asIs++; continue; }
    let original: unknown;
    let text: string;
    try {
      original = JSON.parse(row.raw_data);
      text = storedJson("tmdb", original);
    } catch {
      // Text that is not JSON derives as empty everywhere else. Left alone.
      out.asIs++;
      continue;
    }
    if (text.length >= row.raw_data.length) { out.asIs++; continue; }
    if (!sameJson(parseStored(text), original)) {
      out.mismatch++;
      console.error("compact_mismatch", { id: row.source_id, type: row.media_type });
      continue;
    }
    // Only over the text that was read: a refresh that landed meanwhile wrote its own packed record.
    writes.push(env.DB.prepare(
      "UPDATE media_links SET raw_data = ?1 WHERE source = 'tmdb' AND source_id = ?2 AND media_type = ?3 AND raw_data = ?4",
    ).bind(text, row.source_id, row.media_type, row.raw_data));
    out.packed++;
    out.saved += row.raw_data.length - text.length;
  }
  if (writes.length) await env.DB.batch(writes);
  const last = rows[rows.length - 1];
  await kvSet(env.DB, COMPACT_CURSOR_KEY, JSON.stringify([last.source_id, last.media_type]));
  return out;
}
