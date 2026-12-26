// The providers' raw answers, in a database of their own (`RAW`, fandex-raw).
//
// D1 Free holds 500 MB in one database and refuses every write past it, a
// person's rating included. The raw answers were a third of the main one and
// nothing a client reads, so they moved out (2026-12-26). This module is the
// only place that knows where a text lives; everything else hands it links.
//
// Two databases share no transaction, so the order is the guard:
//
//   • a text is stored HERE FIRST, then the main batch writes the link and what
//     was derived from it. A run cut short in between leaves a newer text (the
//     next write derives from it) or a text no link names (the sweep below
//     drops it), and never a link without its text.
//   • `RAW` failing THROWS. A missing answer read as an empty one would derive
//     an empty title over a good one.
//
// A text still in media_links.raw_data wins over the one here: a row that has
// not moved yet, or one a seed or a restore put there. The next write of the
// link moves it, and scripts/move-raw.mjs moves all of them.
//
// SQL that reads INSIDE the texts runs here by key: the main database says
// which links (the pool's, an item's), RAW reads them. Never a list of texts
// into the Worker: a run has 10 ms of CPU.

import { kvGet, kvSet } from "../budget";
import { all, nowSeconds, run } from "../d1";
import type { Env } from "../env";

export type Stores = Pick<Env, "DB" | "RAW">;

export interface LinkKey { source: string; source_id: string; media_type: string }

export const linkKeyOf = (l: LinkKey) => `${l.source}:${l.media_type}:${l.source_id}`;

/** From a list of `[source, source_id, media_type]` in ?1 inward, by primary key: one row read a link. */
const FROM_KEYS = `json_each(?1) j CROSS JOIN link_raw r
    ON r.source = j.value ->> 0 AND r.source_id = j.value ->> 1 AND r.media_type = j.value ->> 2`;

/** Store one link's text. Before the main batch that writes the link, never after it. */
export async function storeRaw(raw: D1Database, link: LinkKey, text: string): Promise<void> {
  await raw.prepare(
    `INSERT INTO link_raw (source, source_id, media_type, raw_data, stored_at) VALUES (?, ?, ?, ?, unixepoch())
     ON CONFLICT(source, source_id, media_type) DO UPDATE SET raw_data = excluded.raw_data, stored_at = excluded.stored_at`,
  ).bind(link.source, link.source_id, link.media_type, text).run();
}

/**
 * The same links with their text in `raw_data`. One query, or none when every
 * text is still in the main row. A link nobody holds a text for keeps "" (a
 * restore without this database): the caller decides what that means.
 */
export async function withRaw<T extends LinkKey & { raw_data: string }>(raw: D1Database, links: T[]): Promise<T[]> {
  const moved = links.filter((l) => !l.raw_data);
  if (!moved.length) return links;
  const rows = await all<LinkKey & { raw_data: string }>(
    raw,
    `SELECT r.source, r.source_id, r.media_type, r.raw_data FROM ${FROM_KEYS}`,
    [JSON.stringify(moved.map((l) => [l.source, l.source_id, l.media_type]))],
  );
  const texts = new Map(rows.map((r) => [linkKeyOf(r), r.raw_data]));
  return links.map((l) => (l.raw_data ? l : { ...l, raw_data: texts.get(linkKeyOf(l)) ?? "" }));
}

/**
 * Of one source's links, the first `limit` in the order given whose text meets
 * `where`, with `select` read out of it in SQL (`r.raw_data`). For the walks: a
 * page of ids from the main database, the few that are due from here. `binds`
 * are ?3 and on.
 *
 * No ORDER BY: CROSS JOIN fixes the list as the outer loop, so rows come in its
 * order and the scan stops at the limit, where a sort would read every text.
 */
export async function pickRaw<T>(
  raw: D1Database,
  link: { source: string; media_type: string },
  ids: string[],
  sql: { select: string; where?: string },
  limit = ids.length,
  binds: unknown[] = [],
): Promise<(T & { source_id: string })[]> {
  if (!ids.length || limit <= 0) return [];
  return all<T & { source_id: string }>(
    raw,
    `SELECT r.source_id, ${sql.select}
       FROM json_each(?1) j CROSS JOIN link_raw r
         ON r.source = '${link.source}' AND r.source_id = j.value AND r.media_type = '${link.media_type}'
      ${sql.where ? `WHERE ${sql.where}` : ""} LIMIT ?2`,
    [JSON.stringify(ids), limit, ...binds],
  );
}

/** Links a walk takes from the main database at a time, for `pickRaw` to choose from. */
export const RAW_PAGE = 500;

// ── Texts no link names any more ─────────────────────────────────────────────

/** Texts a run looks at. A lap over 31,000 is about 160 runs. */
export const RAW_SWEEP_PAGE = 200;
/** A text younger than this may belong to a link whose batch is still to come. */
export const RAW_SWEEP_MIN_AGE_SECONDS = 3600;
const RAW_SWEEP_CURSOR_KEY = "raw_sweep_cursor";
const RAW_SWEEP_IDLE_KEY = "raw_sweep_idle";
const RAW_SWEEP_IDLE_SECONDS = 7 * 86_400;

/**
 * Drop the texts whose link is gone. A title's links go with it by cascade in
 * the main database (the daily drop of unopened titles, a fold script), and no
 * cascade reaches across databases. Key order, a page a run, a week's rest
 * after each lap.
 */
export async function runRawSweepStep(env: Stores, now = nowSeconds()): Promise<{ read: number; dropped: number } | null> {
  if (await kvGet(env.DB, RAW_SWEEP_IDLE_KEY)) return null;
  let after = ["", "", ""];
  try {
    const c = JSON.parse((await kvGet(env.DB, RAW_SWEEP_CURSOR_KEY)) ?? "null") as unknown;
    if (Array.isArray(c) && c.length === 3 && c.every((x) => typeof x === "string")) after = c as string[];
  } catch { /* from the start */ }

  const page = await all<LinkKey & { stored_at: number }>(
    env.RAW,
    `SELECT source, source_id, media_type, stored_at FROM link_raw
      WHERE (source, source_id, media_type) > (?, ?, ?) ORDER BY source, source_id, media_type LIMIT ?`,
    [...after, RAW_SWEEP_PAGE],
  );
  let dropped = 0;
  if (page.length) {
    const held = new Set((await all<LinkKey>(
      env.DB,
      `SELECT l.source, l.source_id, l.media_type FROM json_each(?1) j CROSS JOIN media_links l
         ON l.source = j.value ->> 0 AND l.source_id = j.value ->> 1 AND l.media_type = j.value ->> 2`,
      [JSON.stringify(page.map((l) => [l.source, l.source_id, l.media_type]))],
    )).map(linkKeyOf));
    const cutoff = now - RAW_SWEEP_MIN_AGE_SECONDS;
    const gone = page.filter((l) => l.stored_at < cutoff && !held.has(linkKeyOf(l)));
    if (gone.length) {
      // The age again, in the statement: a link stored since the question was asked keeps its text.
      const meta = await run(
        env.RAW,
        `DELETE FROM link_raw WHERE stored_at < ?2 AND (source, source_id, media_type) IN
           (SELECT j.value ->> 0, j.value ->> 1, j.value ->> 2 FROM json_each(?1) j)`,
        [JSON.stringify(gone.map((l) => [l.source, l.source_id, l.media_type])), cutoff],
      );
      dropped = meta.changes ?? 0;
    }
  }
  if (page.length < RAW_SWEEP_PAGE) {
    await run(env.DB, "DELETE FROM kv WHERE key = ?", [RAW_SWEEP_CURSOR_KEY]);
    await kvSet(env.DB, RAW_SWEEP_IDLE_KEY, "1", RAW_SWEEP_IDLE_SECONDS);
  } else {
    const last = page[page.length - 1];
    await kvSet(env.DB, RAW_SWEEP_CURSOR_KEY, JSON.stringify([last.source, last.source_id, last.media_type]));
  }
  return { read: page.length, dropped };
}
