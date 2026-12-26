// Intake: storing the titles the server's own lists name, before anybody opens
// them (migration 0013, docs/data-fetch, 2026-12-13).
//
// A card on the calendar or on Home carries a provider id and nothing the
// score can read: genres weigh 0. Until now the title behind it was stored
// only when somebody opened it, so 31 of 175 calendar cards over four months
// had a score. Feeders put the ids their lists name into `intake_queue` with a
// lane; one step on the every-minute trigger takes the next few and stores
// each through the same resolve a device's open uses.
//
// What it stores is a HELD title (`browsed = 1`): full facets, answered by
// /v1/lookup, on no phone and with no page on fandex.org. A person acting on
// it moves it to the pool, as before. `media_items.intake_lane` remembers
// which lane stored it, which is what keeps it fresh and decides when it may
// be dropped (freshness.ts, cron.ts housekeeping).
//
// The budgets, in the order they bind:
//   • The database's size. D1 Free holds 500 MB in one database and refuses
//     every write past it, an account's rating included. Lanes 5 and 6 stop at
//     350 MB, lane 4 at 375, everything at 400: 50 MB lower since the raw
//     answers moved out (2026-12-26), so that room is the libraries'. Read from the day's
//     housekeeping (`DB_SIZE_KEY`): a day's intake is at most about 30 MB.
//   • Its own daily budget of titles (`DAILY_INTAKE_CAP`), about a fifth of
//     the day's row writes, never the users' `fetch`.
//   • Three titles a run, two when one is a game, on every other minute: a run
//     may make 50 queries and a new title takes about a dozen.
// `INTAKE_OFF=1` parks it without a deploy, and `WALKS_OFF=1` parks the whole
// trigger it runs on.

import { capFrom, kvGet, kvSet, spend } from "./budget";
import { resolveItem, validResolveTarget } from "./catalog/resolve";
import { all, stmt } from "./d1";
import type { Env } from "./env";

/** The lanes, lowest first. A title a higher lane wants is asked for at the higher lane. */
export const LANE = { screen: 1, calendar: 2, popular: 3, seen: 4, series: 5, deep: 6 } as const;
export type Lane = (typeof LANE)[keyof typeof LANE];
/** Added to a row's lane while it waits out a failed fetch, so the step's read never meets it. */
export const PARKED = 100;

/** The database's size as of the last daily housekeeping (cron.ts), in kv. */
export const DB_SIZE_KEY = "db_size_bytes";
/** Past this, lanes 5 and 6 (series, new and classics) stop. */
export const SIZE_STOP_DEEP = 350_000_000;
/** Past this, lane 4 (seen by people) stops too. */
export const SIZE_STOP_SEEN = 375_000_000;
/** Past this nothing is taken: the last 100 MB is for people's libraries. Also where the size warning sits (cron.ts). */
export const SIZE_STOP_ALL = 400_000_000;

/** Titles a run stores. About a dozen queries each, against 50 a run. */
export const INTAKE_PER_RUN = 3;
/** Titles a day: about 12 row writes each, a fifth of D1 Free's 100,000. */
export const DEFAULT_DAILY_INTAKE_CAP = 1600;
/** A fetch that failed is tried again after this long… */
export const INTAKE_RETRY_SECONDS = 3 * 86_400;
/** …this many times in all. After that, and for a title the provider does not have, the row stays parked so a list naming it again does not ask again. */
export const INTAKE_TRIES = 3;
export const INTAKE_GIVE_UP_SECONDS = 90 * 86_400;
const INTAKE_IDLE_KEY = "intake_idle";
/** With nothing to take, or the day's budget spent, the step costs one kv read for this long. */
const INTAKE_IDLE_SECONDS = 600;
/** Set when intake stored a game, so the day's housekeeping starts the Steam and Wikidata walks over for it. */
export const INTAKE_GAMES_KEY = "intake_games";

export interface IntakeRef { source: string; id: string; type: string }

/** The highest lane the database's size still allows, or 0 for none. */
export function laneCeiling(dbBytes: number): number {
  if (dbBytes >= SIZE_STOP_ALL) return 0;
  if (dbBytes >= SIZE_STOP_SEEN) return LANE.popular;
  if (dbBytes >= SIZE_STOP_DEEP) return LANE.seen;
  return LANE.deep;
}

/**
 * Put the refs the catalog does not hold into the queue, in the order given.
 * One statement: the list goes in as JSON, a ref already held is left out by a
 * primary-key probe, and a ref already waiting moves up to this lane when it
 * is the more urgent one. A parked row stays parked. Returns the rows written.
 */
export async function enqueue(db: D1Database, lane: Lane, refs: IntakeRef[], rankFrom = 0): Promise<number> {
  const seen = new Set<string>();
  const list: [string, string, string][] = [];
  for (const r of refs) {
    if (!r || !validResolveTarget(r.source, r.type, r.id)) continue;
    const key = `${r.source}:${r.type}:${r.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push([r.source, r.id, r.type]);
  }
  if (!list.length) return 0;
  const res = await db.prepare(
    `INSERT INTO intake_queue (source, source_id, media_type, lane, rank)
     SELECT j.value ->> 0, j.value ->> 1, j.value ->> 2, ?2, ?3 + j.key
       FROM json_each(?1) j
      WHERE NOT EXISTS (SELECT 1 FROM media_links l
                         WHERE l.source = j.value ->> 0 AND l.source_id = j.value ->> 1 AND l.media_type = j.value ->> 2)
     ON CONFLICT(source, source_id, media_type) DO UPDATE SET lane = excluded.lane, rank = excluded.rank
      WHERE excluded.lane < intake_queue.lane AND intake_queue.lane < ${PARKED}`,
  ).bind(JSON.stringify(list), lane, rankFrom).run();
  return res.meta.changes ?? 0;
}

export interface IntakeRun {
  stored: number;
  /** Already held when its turn came (somebody opened it meanwhile). */
  held: number;
  missing: number;
  failed: number;
  /** The day's budget is spent: the rest waits for tomorrow (UTC). */
  budget?: boolean;
  /** The database is past the size where anything is taken. */
  full?: boolean;
}

/** Null when switched off or resting; else what the run did. */
export async function runIntakeStep(env: Env, perRun = INTAKE_PER_RUN, now = Math.floor(Date.now() / 1000), onlyTo?: Lane): Promise<IntakeRun | null> {
  if (env.INTAKE_OFF === "1") return null;
  if (await kvGet(env.DB, INTAKE_IDLE_KEY)) return null;
  const out: IntakeRun = { stored: 0, held: 0, missing: 0, failed: 0 };
  const ceiling = laneCeiling(Number((await kvGet(env.DB, DB_SIZE_KEY)) ?? 0));
  if (!ceiling) {
    await kvSet(env.DB, INTAKE_IDLE_KEY, "1", INTAKE_IDLE_SECONDS);
    return { ...out, full: true };
  }
  // The index is the order: this reads the rows it returns and no others.
  let due = await all<{ source: string; source_id: string; media_type: string; lane: number; tries: number }>(
    env.DB,
    `SELECT source, source_id, media_type, lane, tries FROM intake_queue INDEXED BY idx_intake_next
      WHERE lane <= ?1 ORDER BY lane, rank LIMIT ?2`,
    [onlyTo ? Math.min(ceiling, onlyTo) : ceiling, perRun],
  );
  if (!due.length) {
    // An extra turn for the front lanes alone found nothing: the other lanes may still hold rows.
    if (!onlyTo) await kvSet(env.DB, INTAKE_IDLE_KEY, "1", INTAKE_IDLE_SECONDS);
    return out;
  }
  // A game's resolve asks IGDB and stores more: one title fewer in a run that has one.
  if (due.length === INTAKE_PER_RUN && due.some((d) => d.media_type === "game")) due = due.slice(0, INTAKE_PER_RUN - 1);

  const budget = { kind: "intake", cap: capFrom(env.DAILY_INTAKE_CAP, DEFAULT_DAILY_INTAKE_CAP) };
  let storedGame = false;
  for (const row of due) {
    const key = [row.source, row.source_id, row.media_type] as const;
    const res = await resolveItem(env, row.source, row.media_type, row.source_id, undefined, budget);
    if (!res.ok && res.reason === "budget") {
      // Not taken: the row keeps its place, and tomorrow starts with it.
      out.budget = true;
      await kvSet(env.DB, INTAKE_IDLE_KEY, "1", INTAKE_IDLE_SECONDS);
      break;
    }
    if (!res.ok) {
      const gone = res.reason === "not-found" || res.reason === "bad-request";
      const tries = gone ? INTAKE_TRIES : row.tries + 1;
      await env.DB.prepare(
        "UPDATE intake_queue SET lane = ?4, tries = ?5, not_before = ?6 WHERE source = ?1 AND source_id = ?2 AND media_type = ?3",
      ).bind(...key, row.lane + PARKED, tries, now + (tries >= INTAKE_TRIES ? INTAKE_GIVE_UP_SECONDS : INTAKE_RETRY_SECONDS)).run();
      if (gone) out.missing++;
      else out.failed++;
      continue;
    }
    // One batch: the row leaves the queue, and the title remembers the lane
    // that wanted it. Only a title outside the pool: a pool title is kept by
    // the pool's own rules. A more urgent lane wins over the one stored.
    // (`browsed > 0`, not `= 1`: keptCounts.test.ts finds every statement that
    // SETs `browsed` by that spelling, and this one never does.)
    await env.DB.batch([
      stmt(env.DB, "DELETE FROM intake_queue WHERE source = ? AND source_id = ? AND media_type = ?", [...key]),
      stmt(env.DB, "UPDATE media_items SET intake_lane = ?2 WHERE id = ?1 AND browsed > 0 AND (intake_lane IS NULL OR intake_lane > ?2)", [res.id, row.lane]),
    ]);
    if (res.created) {
      out.stored++;
      if (row.media_type === "game") storedGame = true;
    } else {
      out.held++;
    }
  }
  if (storedGame && !(await kvGet(env.DB, INTAKE_GAMES_KEY))) await kvSet(env.DB, INTAKE_GAMES_KEY, "1");
  return out;
}

/**
 * The queue's daily tidy, for the housekeeping batch: a parked row whose wait
 * is over goes back to its lane, and one given up on is forgotten once its
 * long wait is over, so a list that still names it may ask once more.
 */
export function intakeHousekeeping(db: D1Database, now: number): D1PreparedStatement[] {
  return [
    stmt(db, `DELETE FROM intake_queue WHERE lane > ${PARKED} AND tries >= ${INTAKE_TRIES} AND not_before <= ?`, [now]),
    stmt(db, `UPDATE intake_queue SET lane = lane - ${PARKED} WHERE lane > ${PARKED} AND tries < ${INTAKE_TRIES} AND not_before <= ?`, [now]),
  ];
}

/** How many rows wait in each lane, parked ones under their lane + 100: for the admin and the logs. */
export async function intakeCounts(db: D1Database): Promise<Record<string, number>> {
  const rows = await all<{ lane: number; n: number }>(db, "SELECT lane, COUNT(*) n FROM intake_queue GROUP BY lane");
  return Object.fromEntries(rows.map((r) => [String(r.lane), r.n]));
}

// ── Lane 4: seen by people ───────────────────────────────────────────────────
//
// A card the app shows and the server does not hold is asked about through
// /v1/lookup (`holdCards` in the app: search results, tag, person and studio
// pages), so the server already hears of it. `noteSeen` keeps the
// provider's id of such a title and the day, and nothing else: no account, no
// device, no address, and no search term (a lookup carries none). A
// title seen on two different days moves into lane 4 and is stored like any
// other. One sighting alone is forgotten after `SEEN_ONCE_DAYS`.
//
// A sighting waits in the queue's own table under a lane of its own, above
// every lane the step reads and below the parked ones, with the day in `rank`.
// So `enqueue` moves it up when a list names it, as it does any waiting row.

/** A title seen on one day so far. Never read by the step: every ceiling is below it. */
export const SEEN_ONCE = 50;
export const SEEN_ONCE_DAYS = 30;
/** A lookup of at most this many refs is a screen's; a longer one is a library being synced, which is stored by the sync itself. */
export const SEEN_LOOKUP_MAX = 100;
/** Refs of one lookup that are looked at: a screen of cards. */
export const SEEN_PER_CALL = 40;
/** Sightings written a day, first and second together: two row writes each. */
export const DEFAULT_DAILY_SEEN_CAP = 400;

/**
 * Note the refs of a card lookup that the catalog lacks. A read first, so a
 * lookup with nothing new writes nothing, and the day's budget is spent only
 * for what will be written. Returns the rows written.
 */
export async function noteSeen(env: Env, refs: IntakeRef[], now = Date.now()): Promise<number> {
  if (env.INTAKE_OFF === "1") return 0;
  const list: [string, string, string][] = [];
  for (const r of refs.slice(0, SEEN_PER_CALL)) if (validResolveTarget(r.source, r.type, r.id)) list.push([r.source, r.id, r.type]);
  if (!list.length) return 0;
  const day = Math.floor(now / 86_400_000);
  // Primary-key probes only: not held, and not already waiting unless it waits on an earlier day's sighting.
  const fresh = await env.DB.prepare(
    `SELECT json_group_array(json(j.value)) list, COUNT(*) n
       FROM json_each(?1) j
      WHERE NOT EXISTS (SELECT 1 FROM media_links l
                         WHERE l.source = j.value ->> 0 AND l.source_id = j.value ->> 1 AND l.media_type = j.value ->> 2)
        AND NOT EXISTS (SELECT 1 FROM intake_queue q
                         WHERE q.source = j.value ->> 0 AND q.source_id = j.value ->> 1 AND q.media_type = j.value ->> 2
                           AND (q.lane <> ${SEEN_ONCE} OR q.rank >= ?2))`,
  ).bind(JSON.stringify(list), day).first<{ list: string; n: number }>();
  if (!fresh?.n) return 0;
  if (!(await spend(env.DB, "seen", capFrom(env.DAILY_SEEN_CAP, DEFAULT_DAILY_SEEN_CAP), fresh.n))) return 0;
  const res = await env.DB.prepare(
    `INSERT INTO intake_queue (source, source_id, media_type, lane, rank)
     SELECT j.value ->> 0, j.value ->> 1, j.value ->> 2, ${SEEN_ONCE}, ?2 FROM json_each(?1) j WHERE true
     ON CONFLICT(source, source_id, media_type) DO UPDATE SET lane = ${LANE.seen}, rank = excluded.rank
      WHERE intake_queue.lane = ${SEEN_ONCE} AND intake_queue.rank < excluded.rank`,
  ).bind(fresh.list, day).run();
  return res.meta.changes ?? 0;
}

// ── Lane 4, asked for: the top of a person's or a studio's page ──────────────
//
// A director's page lists a filmography the catalog holds four titles of, and
// the rest showed an estimate until somebody opened each (Ti West, Nils,
// 2026-12-14). The app names the page's most popular titles with its lookup
// (`want`), and a signed-in open puts the ones the catalog lacks straight into
// lane 4: no second day. Signed in only, because the website is public and a
// crawler walking person pages would otherwise choose what Fandex stores; a
// signed-out open keeps the two-day rule above. Twenty a page and a daily
// budget of its own, since a full filmography of everybody opened would use up
// the database (about 19 KB a title, measured 2026-12-14). What is written is
// the same row a sighting writes: a provider's id and nothing of the caller.

/** Titles one page may ask for. */
export const WANT_PER_CALL = 20;
/** Titles asked for a day: thirty pages' worth, well under the day's intake of 1,600. */
export const DEFAULT_DAILY_WANT_CAP = 600;

/**
 * Queue the titles a page asked for that the catalog lacks, in lane 4. A read
 * first, as `noteSeen` does, so a page whose top is held or already waiting
 * writes nothing and spends nothing. Returns the rows written.
 */
export async function wantTitles(env: Env, refs: IntakeRef[], now = Date.now()): Promise<number> {
  if (env.INTAKE_OFF === "1") return 0;
  const list: [string, string, string][] = [];
  for (const r of refs.slice(0, WANT_PER_CALL)) if (validResolveTarget(r.source, r.type, r.id)) list.push([r.source, r.id, r.type]);
  if (!list.length) return 0;
  // Past the size where lane 4 stops, a row would only wait: the queue must not grow there.
  if (laneCeiling(Number((await kvGet(env.DB, DB_SIZE_KEY)) ?? 0)) < LANE.seen) return 0;
  // Primary-key probes only: not held, and not waiting in lane 4 or a more urgent one, nor parked.
  const fresh = await env.DB.prepare(
    `SELECT json_group_array(json(j.value)) list, COUNT(*) n
       FROM json_each(?1) j
      WHERE NOT EXISTS (SELECT 1 FROM media_links l
                         WHERE l.source = j.value ->> 0 AND l.source_id = j.value ->> 1 AND l.media_type = j.value ->> 2)
        AND NOT EXISTS (SELECT 1 FROM intake_queue q
                         WHERE q.source = j.value ->> 0 AND q.source_id = j.value ->> 1 AND q.media_type = j.value ->> 2
                           AND (q.lane <= ${LANE.seen} OR q.lane >= ${PARKED}))`,
  ).bind(JSON.stringify(list)).first<{ list: string; n: number }>();
  if (!fresh?.n) return 0;
  if (!(await spend(env.DB, "want", capFrom(env.DAILY_WANT_CAP, DEFAULT_DAILY_WANT_CAP), fresh.n))) return 0;
  const asked = (JSON.parse(fresh.list) as [string, string, string][]).map(([source, id, type]) => ({ source, id, type }));
  // Ranked by the second, in the page's order: behind what waits in the lane, the page's best known first.
  return enqueue(env.DB, LANE.seen, asked, Math.floor(now / 1000));
}

/** For the housekeeping batch: a single sighting that got no second one is forgotten. */
export function seenHousekeeping(db: D1Database, now: number): D1PreparedStatement {
  return stmt(db, `DELETE FROM intake_queue WHERE lane = ${SEEN_ONCE} AND rank < ?`, [Math.floor(now / 86_400) - SEEN_ONCE_DAYS]);
}
