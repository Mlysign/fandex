// What the Worker spent of Cloudflare's daily limits, and who asked for it
// (migration 0011, the App page's "Server" section).
//
// Cloudflare's own numbers say how much of a day was spent and never by whom.
// So the Worker counts for itself: every D1 answer carries `rows_read` and
// `rows_written`, which are the numbers D1 bills by, and the entry points know
// whether a cron trigger or a request is running. The database handed to a run
// is wrapped (`meteredDb`), so every query of that run is counted without any
// call site knowing.
//
// A count costs no row write when it happens. Tallies gather in the isolate
// and are written at most every FLUSH_MS, one row per kind of caller. An
// isolate that is evicted loses what it had not written, at most FLUSH_MS of
// it, so a day can read a little under Cloudflare's figure and never over.

import { all, utcDay } from "./d1";
import type { Env } from "./env";

/**
 * Who a run is charged to: the requestors of docs/data-fetch, as far as the
 * server can tell them apart.
 *
 * - `cron`: a cron trigger.
 * - `build`: the nightly site build, which names itself in its User-Agent.
 * - `user`: a request that carries a sign-in token. The grammar's User (a tap)
 *   and App (a start, a sync) together: nothing in a request says which.
 * - `other`: a request with no token. People without an account, and strangers.
 *
 * Decided by headers alone: checking the token would cost the read this is
 * trying to count. Anybody can claim to be the build, which only moves their
 * rows to another colour.
 */
export type Who = "cron" | "build" | "user" | "other";

/** What the site build sends as its User-Agent (mobile/web/build.mjs). */
export const BUILD_AGENT = "fandex-build";

export function whoAsks(request: Request): Who {
  if (request.headers.get("User-Agent") === BUILD_AGENT) return "build";
  return request.headers.has("Authorization") ? "user" : "other";
}

/** Cloudflare's free plan, per UTC day (docs/worker.md, "Limits"). */
export const DAILY_LIMITS = { requests: 100_000, rowsRead: 5_000_000, rowsWritten: 100_000 } as const;

const FLUSH_MS = 5 * 60_000;
/** Tallies one kind of caller may write down per UTC day, across every isolate. */
export const MAX_FLUSHES_PER_DAY = 2_000;
/** Days of rows kept (cron.ts drops the rest). The page's longest range. */
export const LOAD_KEEP_DAYS = 90;

interface Tally { requests: number; read: number; written: number; dirty: boolean }

/** `day|who` to what is waiting to be written. At most a few keys: three callers, a day or two. */
const pending = new Map<string, Tally>();
let lastFlush = 0;
/** `day|who` this isolate has seen pass MAX_FLUSHES_PER_DAY. */
const capped = new Set<string>();

/** For tests: a fresh isolate's view. */
export function forgetLoad(): void {
  pending.clear();
  capped.clear();
  lastFlush = 0;
}

function tally(who: Who): Tally {
  const key = `${utcDay()}|${who}`;
  let t = pending.get(key);
  if (!t) {
    t = { requests: 0, read: 0, written: 0, dirty: false };
    pending.set(key, t);
  }
  return t;
}

/** One request or one cron run. */
export function countInvocation(who: Who): void {
  const t = tally(who);
  t.requests += 1;
  t.dirty = true;
}

function addMeta(who: Who, meta: { rows_read?: number; rows_written?: number } | undefined): void {
  const read = meta?.rows_read ?? 0;
  const written = meta?.rows_written ?? 0;
  if (!(read > 0) && !(written > 0)) return;
  const t = tally(who);
  if (read > 0) t.read += read;
  if (written > 0) t.written += written;
  t.dirty = true;
}

// ── The wrapped database ─────────────────────────────────────────────────────

class MeteredStatement {
  constructor(readonly real: D1PreparedStatement, private readonly who: Who) {}

  bind(...values: unknown[]): MeteredStatement {
    return new MeteredStatement(this.real.bind(...values), this.who);
  }

  /**
   * D1's own `first` hands back a row and no `meta`, so the rows are asked for
   * and the first one is returned, which is what D1 does inside: the same
   * query, the same rows read.
   */
  async first<T = unknown>(column?: string): Promise<T | null> {
    const res = await this.real.all<Record<string, unknown>>();
    addMeta(this.who, res.meta);
    const row = res.results?.[0];
    if (!row) return null;
    if (column === undefined) return row as T;
    if (!(column in row)) throw new Error(`D1_COLUMN_NOTFOUND: Column not found (${column})`);
    return row[column] as T;
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const res = await this.real.run<T>();
    addMeta(this.who, res.meta);
    return res;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const res = await this.real.all<T>();
    addMeta(this.who, res.meta);
    return res;
  }

  /** `raw` gives no `meta`. Nothing in the Worker uses it; it would go uncounted. */
  raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
    return (this.real.raw as (o?: unknown) => Promise<T[]>)(options);
  }
}

/** Where a wrapped database keeps the one it wraps. */
const BARE = Symbol("bare");
const bare = (db: D1Database): D1Database => (db as unknown as { [BARE]?: D1Database })[BARE] ?? db;

const unwrap = (s: D1PreparedStatement): D1PreparedStatement =>
  s instanceof MeteredStatement ? s.real : s;

/**
 * `db`, with every query's rows counted for `who`. Statements it prepares are
 * wrappers, so they go into this database's `batch` and never into the bare
 * one's: an entry point wraps once and hands only the wrapped one on.
 */
export function meteredDb(db: D1Database, who: Who): D1Database {
  const wrapped = {
    [BARE]: db,
    prepare: (sql: string) => new MeteredStatement(db.prepare(sql), who),
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results = await db.batch<T>(statements.map(unwrap));
      for (const r of results) addMeta(who, r.meta);
      return results;
    },
    // Neither is used by the Worker, and neither says what it read.
    exec: (query: string) => db.exec(query),
    dump: () => db.dump(),
    withSession: (...args: Parameters<D1Database["withSession"]>) => db.withSession(...args),
  };
  return wrapped as unknown as D1Database;
}

// ── Writing it down ──────────────────────────────────────────────────────────

/** True when the tallies are due to be written. The first run of an isolate is: it may be its only one. */
export function loadFlushDue(): boolean {
  return Date.now() - lastFlush >= FLUSH_MS;
}

/**
 * Write what is waiting, one row per caller and day. It goes to the bare
 * database, wrapped or not as `given` is: what the write cost is added by
 * hand to the tally it was written for. Returns the rows written. Never throws.
 */
export async function flushLoad(given: D1Database): Promise<number> {
  const db = bare(given);
  lastFlush = Date.now();
  let rows = 0;
  for (const [key, t] of [...pending.entries()]) {
    if (!t.dirty) {
      // Only the cost of an earlier write is left: not worth another one.
      if (key.slice(0, 10) !== utcDay()) pending.delete(key);
      continue;
    }
    if (capped.has(key)) {
      pending.delete(key);
      continue;
    }
    const cut = key.indexOf("|");
    const sent = { requests: t.requests, read: t.read, written: t.written };
    t.requests = 0;
    t.read = 0;
    t.written = 0;
    t.dirty = false;
    try {
      const res = await db.prepare(
        `INSERT INTO load_daily (day, who, requests, rows_read, rows_written, flushes) VALUES (?, ?, ?, ?, ?, 1)
         ON CONFLICT(day, who) DO UPDATE SET
           requests = requests + excluded.requests, rows_read = rows_read + excluded.rows_read,
           rows_written = rows_written + excluded.rows_written, flushes = flushes + 1
         RETURNING flushes`,
      ).bind(key.slice(0, cut), key.slice(cut + 1), sent.requests, sent.read, sent.written).all<{ flushes: number }>();
      rows += 1;
      // What this write cost, kept for the next one without asking for it.
      t.read += res.meta?.rows_read ?? 0;
      t.written += res.meta?.rows_written ?? 0;
      if ((res.results?.[0]?.flushes ?? 0) >= MAX_FLUSHES_PER_DAY) capped.add(key);
    } catch (e) {
      // Not written: it stays counted here and goes out with the next write.
      t.requests += sent.requests;
      t.read += sent.read;
      t.written += sent.written;
      t.dirty = true;
      console.warn("load_flush_failed", { error: e instanceof Error ? e.message : String(e) });
    }
  }
  return rows;
}

// ── The database's size ──────────────────────────────────────────────────────

/** D1 Free's ceiling for one database (docs/worker.md, "Limits"). */
export const DB_SIZE_LIMIT_BYTES = 500_000_000;

/**
 * One row for `day`: the size D1 reports for the main database and for the raw
 * one, and the bytes in the main one's two columns that held most of it. The
 * provider answers read near 0 once they have moved out (catalog/rawStore.ts).
 * The two sums read every row of `media_links` and `item_doc` once: 28,375 rows
 * and under half a second on the live database (measured 2026-12-13), which is
 * why this runs once a day and nowhere else.
 */
export async function recordDbSize({ DB: db, RAW: rawDb }: Pick<Env, "DB" | "RAW">, day: string, totalBytes: number): Promise<void> {
  if (!(totalBytes > 0)) return;
  const [raw, doc, second] = await Promise.all([
    db.prepare("SELECT SUM(LENGTH(CAST(raw_data AS BLOB))) AS b FROM media_links").first<{ b: number | null }>(),
    db.prepare(
      "SELECT SUM(LENGTH(CAST(vector AS BLOB)) + LENGTH(CAST(facets AS BLOB)) + LENGTH(CAST(merged AS BLOB))) AS b FROM item_doc",
    ).first<{ b: number | null }>(),
    // Any query's answer carries its database's size.
    rawDb.prepare("SELECT 1").all(),
  ]);
  await db.prepare(
    `INSERT INTO db_size_daily (day, total_bytes, raw_bytes, doc_bytes, raw_db_bytes) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET total_bytes = excluded.total_bytes, raw_bytes = excluded.raw_bytes, doc_bytes = excluded.doc_bytes, raw_db_bytes = excluded.raw_db_bytes`,
  ).bind(day, Math.floor(totalBytes), raw?.b ?? 0, doc?.b ?? 0, second.meta.size_after ?? null).run();
}

// ── The admin page ───────────────────────────────────────────────────────────

export type LoadSnapshot = {
  days: number;
  limits: typeof DAILY_LIMITS;
  /** Tallies one kind of caller may write per day. A row at it stopped counting that day. */
  maxFlushes: number;
  /** One row per day and caller that did anything, oldest day first. */
  rows: { day: string; who: string; requests: number; rowsRead: number; rowsWritten: number; flushes: number }[];
  /** The database's size per day, oldest first. The parts are null for a day they were not measured on. */
  size: { limitBytes: number; rows: { day: string; totalBytes: number; rawBytes: number | null; docBytes: number | null; /** The raw database, null before it existed. */ rawDbBytes: number | null }[] };
};

export async function loadSnapshot(db: D1Database, days: number, now = Date.now()): Promise<LoadSnapshot> {
  const range = Math.min(Math.max(days, 7), LOAD_KEEP_DAYS);
  // `range` days ending today.
  const since = utcDay(now - (range - 1) * 86_400_000);
  const rows = await all<LoadSnapshot["rows"][number]>(
    db,
    `SELECT day, who, requests, rows_read AS rowsRead, rows_written AS rowsWritten, flushes
       FROM load_daily WHERE day >= ? ORDER BY day, who`,
    [since],
  );
  const size = await all<LoadSnapshot["size"]["rows"][number]>(
    db,
    "SELECT day, total_bytes AS totalBytes, raw_bytes AS rawBytes, doc_bytes AS docBytes, raw_db_bytes AS rawDbBytes FROM db_size_daily WHERE day >= ? ORDER BY day",
    [since],
  );
  return { days: range, limits: DAILY_LIMITS, maxFlushes: MAX_FLUSHES_PER_DAY, rows, size: { limitBytes: DB_SIZE_LIMIT_BYTES, rows: size } };
}
