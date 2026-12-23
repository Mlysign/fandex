// The scheduled half of the Worker. One trigger, every ten minutes, doing a
// small bounded slice each time.
//
// "A daily job" is not a shape that exists here: a cron run gets the same 10 ms
// of CPU and the same 50 queries a request does. So each job is a state machine
// with its cursor in the kv table, and a run does a few steps and stops. 144
// runs a day at a couple of steps each is where the throughput comes from.
//
// Four jobs. The calendar's is in calendar.ts; the other three are here:
//
//   1. THE NIGHTLY EXPORT. D1 is the only copy of the user tables and of the
//      hand-made taxonomy, so once per UTC day every table that cannot be
//      rebuilt from a provider is written to R2 as JSON. Time Travel covers
//      seven days; this covers "the database is gone".
//   2. THE TMDB REFRESH. TMDB's terms cap how long a stored copy may go
//      unrefreshed at six months, so the oldest TMDB links are refetched well
//      inside that. IGDB is deliberately NOT refreshed on a timer: its licence
//      question is open and picking a number would be answering it.
//   3. TITLES THAT ARE NOT OUT YET. Their dates move, so the pool's upcoming
//      TMDB titles are refetched daily when near and weekly when far, with
//      whatever the refresh above leaves of a run.

import { ProviderUnavailableError } from "@/lib/http";
import { getIgdbCollections, igdbConfigured } from "@/lib/sources/igdb";
import { bookDate, getOpenLibraryWork } from "@/lib/sources/openlibrary";
import { PROJECTION_VERSION } from "@/lib/sources/project";
import { getSteamStoreTags, getSteamTagMap } from "@/lib/sources/steam";
import { getTmdbMovie, getTmdbShow, getTmdbShowSeasons } from "@/lib/sources/tmdb";
import { peopleForGames, type WikidataGamePeople } from "@/lib/sources/wikidata";
import { kvGet, kvSet } from "./budget";
import { LOAD_KEEP_DAYS, recordDbSize } from "./load";
import { monthKey, runCalendarStep, runStoredMonthsFeedStep, SERVABLE_MONTHS, shiftMonth } from "./calendar";
import { all, nowSeconds, utcDay } from "./d1";
import type { Env } from "./env";
import { DERIVE_VERSION } from "./catalog/derive";
import { rederiveItem, upsertMediaItem } from "./catalog/ingest";
import { seasonRowsFromTmdb, storeShowSeasons } from "./catalog/seasons";
import { useSharedIgdbToken } from "./catalog/resolve";
import { runBaselineStep } from "./baseline";
import { runSweepStep, runUpcomingRefreshStep, runViewRefreshStep } from "./freshness";
import { runHardcoverWalkStep } from "./hardcoverWalk";
import { DB_SIZE_KEY, INTAKE_GAMES_KEY, intakeHousekeeping, LANE, runIntakeStep, seenHousekeeping } from "./intake";
import { runDeepFeedStep, runPopularFeedStep, runSeriesFeedStep, runSeriesNamesFeedStep } from "./intakeFeeds";
import { runCompactStep } from "./compactWalk";
import { runPaceStep } from "./moodPace";
import { foldVoteAliases, runCorrectionsStep } from "./votes";
import { runOpenLibraryTitlesStep } from "./openLibraryTitles";

// ── 1. The export ───────────────────────────────────────────────────────────

/**
 * Tables NOT exported, because a provider or a cron can rebuild them, or
 * because they are not data. Everything else is exported, so a table added
 * later is backed up by default rather than by somebody remembering.
 *
 * ⚠️ `kv` holds the Twitch app token. It must never be written to a bucket.
 */
const EXPORT_SKIP_TABLES = new Set([
  "item_doc", "franchise_members", "calendar_month", "show_seasons", "show_episodes",
  "kv", "daily_budget", "d1_migrations", "intake_queue",
]);
/**
 * Columns left out of an exported table: the provider blobs, which are
 * refetchable and 90% of the bytes, and a user's kept state counts. The export
 * pages across runs ten minutes apart, so a kept count could be written out
 * before the rows it counts and restored as a count of something else. Left
 * out, it restores as NULL, which means "count again".
 */
const EXPORT_SKIP_COLUMNS: Record<string, Set<string>> = {
  media_links: new Set(["raw_data"]),
  users: new Set(["counted_items", "counted_episodes", "counted_hidden"]),
};

const EXPORT_CURSOR_KEY = "export_cursor";
const EXPORT_CHUNK_ROWS = 1000;
/** Chunks per run. Each is one query and one R2 write. */
const EXPORT_CHUNKS_PER_RUN = 6;
/** Days an unfinished export is carried before it is dropped for a fresh one. */
const EXPORT_GIVE_UP_DAYS = 3;
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

interface ExportCursor {
  day: string;
  tables: string[];
  table: number;
  /** Rows of this table written so far. It names the next part, and the restore walks the parts by it. */
  offset: number;
  /** The last key written, so the next chunk starts after it. Null at a table's start. */
  after?: KeyValue[] | null;
  done: boolean;
  rows: number;
}

type KeyValue = string | number;

/**
 * The columns a table is paged by: its primary key for a WITHOUT ROWID table
 * (NOT NULL by construction there), its rowid otherwise.
 *
 * A chunk starts AFTER the last key written, never at an OFFSET. An offset is
 * read past, not jumped to, so chunk k of a table cost k chunks of rows and the
 * whole table cost the square of its size: 109,000 rows read on 2026-10-15 to
 * export 12,000 episode rows, and D1 Free stops every query past 5 million a day.
 */
async function exportKey(db: D1Database, table: string, info: { name: string; pk: number }[]): Promise<string[]> {
  const row = await db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").bind(table).first<{ sql: string }>();
  if (!/WITHOUT\s+ROWID/i.test(row?.sql ?? "")) return ["rowid"];
  return info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
}

export async function exportTables(db: D1Database): Promise<string[]> {
  const rows = await all<{ name: string }>(
    db,
    `SELECT name FROM sqlite_master
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'
      ORDER BY name`,
  );
  return rows.map((r) => r.name).filter((n) => IDENTIFIER.test(n) && !EXPORT_SKIP_TABLES.has(n));
}

/** One step of the export. Returns what it did, for the log and the tests. */
export async function runExportStep(env: Env, now = Date.now()): Promise<{ wrote: number; done: boolean; day: string; rowsRead: number }> {
  const day = utcDay(now);
  const raw = await kvGet(env.DB, EXPORT_CURSOR_KEY);
  let cursor: ExportCursor | null = null;
  try { cursor = raw ? (JSON.parse(raw) as ExportCursor) : null; } catch { cursor = null; }

  // An export still running when the day turns is FINISHED, under its own day,
  // before the next one starts. Starting over at midnight meant a database too
  // large to export in one day (about 860,000 rows at this pace) was never
  // exported again, without a word. One that has made no headway for
  // EXPORT_GIVE_UP_DAYS is dropped, so a chunk that cannot be read does not
  // block every later night.
  const stale = !!cursor && cursor.day < utcDay(now - EXPORT_GIVE_UP_DAYS * 86_400_000);
  if (cursor && !cursor.done && cursor.day !== day) {
    console.warn(stale ? "export_abandoned" : "export_overran", { started: cursor.day, today: day, table: cursor.tables[cursor.table], rows: cursor.rows });
  }
  if (!cursor || stale || (cursor.done && cursor.day !== day)) {
    cursor = { day, tables: await exportTables(env.DB), table: 0, offset: 0, done: false, rows: 0 };
  }
  if (cursor.done) return { wrote: 0, done: true, day, rowsRead: 0 };
  // The folder the parts go to: the day the export STARTED.
  const exportDay = cursor.day;
  // A cursor saved by the offset version, part-way into a table: start that
  // table again. Its parts are overwritten under the same names.
  if (cursor.offset > 0 && !cursor.after) cursor.offset = 0;

  let wrote = 0;
  let rowsRead = 0;
  const next = (c: ExportCursor) => { c.table++; c.offset = 0; c.after = null; };
  for (let i = 0; i < EXPORT_CHUNKS_PER_RUN && cursor.table < cursor.tables.length; i++) {
    const table = cursor.tables[cursor.table];
    const info = await all<{ name: string; pk: number }>(env.DB, `PRAGMA table_info("${table}")`);
    const cols = info
      .map((c) => c.name)
      .filter((c) => IDENTIFIER.test(c) && !EXPORT_SKIP_COLUMNS[table]?.has(c));
    const key = cols.length ? await exportKey(env.DB, table, info) : [];
    if (!cols.length || !key.length || !key.every((k) => IDENTIFIER.test(k))) { next(cursor); continue; }

    const fields = cols.map((c) => `'${c}', "${c}"`).join(", ");
    const keyCols = key.map((k) => `"${k}"`).join(", ");
    const keyOut = key.map((k, j) => `"${k}" AS _rr_k${j}`).join(", ");
    const after = cursor.after?.length === key.length ? cursor.after : null;
    const where = after
      ? key.length === 1 ? `WHERE ${keyCols} > ?2` : `WHERE (${keyCols}) > (${key.map((_, j) => `?${j + 2}`).join(", ")})`
      : "";
    // `k` is the chunk's last key: the subquery hands rows over in key order
    // and the aggregate keeps them in that order. Measured on D1 (2026-10-15),
    // a chunk of 1,000 reads 1,001 rows this way. Numbering the rows with a
    // window read 3,002, and an ORDER BY inside the aggregate 2,001: D1 counts
    // every row that passes through a temporary table.
    const sql =
      `SELECT json_group_array(json_object(${fields})) j, COUNT(*) n,
              json_group_array(json_array(${key.map((_, j) => `_rr_k${j}`).join(", ")})) ->> '$[#-1]' k
         FROM (SELECT *, ${keyOut} FROM "${table}" ${where} ORDER BY ${keyCols} LIMIT ?1)`;
    // A chunk is ONE aggregated string and D1 caps a value at 2 MB. A table of
    // short rows fits a thousand; one holding long reviews may not, and a chunk
    // that cannot be read would stall the export on the same key forever. So
    // a failed read is retried smaller rather than skipped.
    let chunk: Record<string, unknown> | null = null;
    let size = EXPORT_CHUNK_ROWS;
    for (;;) {
      try {
        const res = await env.DB.prepare(sql).bind(size, ...(after ?? [])).all<Record<string, unknown>>();
        rowsRead += res.meta.rows_read ?? 0;
        chunk = res.results[0] ?? null;
        break;
      } catch (e) {
        if (size <= 1) throw e;
        size = Math.max(1, Math.floor(size / 10));
      }
    }
    const n = Number(chunk?.n ?? 0);

    if (n > 0 || cursor.offset === 0) {
      const part = String(cursor.offset).padStart(8, "0");
      await env.BACKUPS.put(`d1/${exportDay}/${table}-${part}.json`, typeof chunk?.j === "string" ? chunk.j : "[]", {
        httpMetadata: { contentType: "application/json" },
      });
      wrote++;
      cursor.rows += n;
    }
    if (n < size) next(cursor);
    else {
      cursor.offset += n;
      cursor.after = JSON.parse(String(chunk!.k)) as KeyValue[];
    }
  }

  if (cursor.table >= cursor.tables.length) {
    cursor.done = true;
    // The manifest is written LAST, so its presence means the day is complete.
    // A restore that finds no manifest knows it is looking at half an export.
    await env.BACKUPS.put(
      `d1/${exportDay}/manifest.json`,
      JSON.stringify({ day: exportDay, completedAt: new Date(now).toISOString(), tables: cursor.tables, rows: cursor.rows }),
      { httpMetadata: { contentType: "application/json" } },
    );
    wrote++;
  }
  await kvSet(env.DB, EXPORT_CURSOR_KEY, JSON.stringify(cursor));
  return { wrote, done: cursor.done, day: exportDay, rowsRead };
}

// ── 2. The TMDB refresh ─────────────────────────────────────────────────────

/** Refetch a TMDB link once it is this old. Six months is the cap; this leaves a month of slack. */
export const TMDB_REFRESH_AFTER_DAYS = 150;
/** Links per run. One provider call and one parse-merge-derive each, which is most of a run's CPU. */
const REFRESH_PER_RUN = 2;

/** A link whose refresh failed becomes due again after this long. */
const REFRESH_RETRY_SECONDS = 7 * 86_400;
const REFRESH_SKIP_KEY = "tmdb_refresh_skip";
const REFRESH_SKIP_MAX = 200;
/** TMDB's cap on an unrefreshed copy (API Terms §1.C). A failure past it is logged as overdue. */
const TMDB_RETENTION_DAYS = 180;
const REFRESH_IDLE_KEY = "tmdb_refresh_idle";
/** How long to stop looking after a scan finds nothing due. */
const REFRESH_IDLE_SECONDS = 6 * 3600;

interface DueLink { source_id: string; media_type: string }

/** Fetch one TMDB title again and store it. Throws when TMDB has nothing usable, with the stored row untouched. */
async function refetchTmdbLink(env: Env, link: DueLink): Promise<void> {
  const d = link.media_type === "movie"
    ? await getTmdbMovie(Number(link.source_id))
    : await getTmdbShow(Number(link.source_id));
  const title = link.media_type === "movie" ? d?.title : d?.name;
  if (!d?.id || !title) throw new Error("empty payload");
  await upsertMediaItem(env.DB, {
    source: "tmdb", sourceId: String(d.id), type: link.media_type as "movie" | "show", title,
    releaseDate: (link.media_type === "movie" ? d.release_date : d.first_air_date) || null, rawData: d,
  }, CRON_UPSERT);
}

/**
 * A refresh stores what it is given under the id that answered, and when that
 * is a title nobody holds yet it creates one. That title was not acted on, so
 * it goes in as browsed, outside the scoring pool every device shares.
 */
const CRON_UPSERT = { browsed: 1 } as const;

export async function runTmdbRefreshStep(env: Env, now = nowSeconds()): Promise<{ refreshed: number; failed: number }> {
  // The scan below reads every TMDB link to find the oldest, and D1 bills each
  // one as a row read. Running it 144 times a day to learn "nothing is due" 144
  // times would be most of the Worker's read traffic, so an empty scan parks
  // the job for a few hours. One row read per run instead of a few thousand.
  if (await kvGet(env.DB, REFRESH_IDLE_KEY)) return { refreshed: 0, failed: 0 };

  const cutoff = now - TMDB_REFRESH_AFTER_DAYS * 86_400;
  let skip: Record<string, number> = {};
  try { skip = JSON.parse((await kvGet(env.DB, REFRESH_SKIP_KEY)) ?? "{}") ?? {}; } catch { skip = {}; }
  for (const [key, until] of Object.entries(skip)) if (!(until > now)) delete skip[key];
  const skipped = Object.keys(skip).length;
  const stale = (await all<{ source_id: string; media_type: string; last_synced: number }>(
    env.DB,
    `SELECT source_id, media_type, last_synced FROM media_links
      WHERE source = 'tmdb' AND last_synced < ? AND media_type IN ('movie', 'show')
      ORDER BY last_synced LIMIT ?`,
    [cutoff, REFRESH_PER_RUN + skipped],
  )).filter((l) => !skip[`${l.media_type}:${l.source_id}`]).slice(0, REFRESH_PER_RUN);
  if (!stale.length) {
    await kvSet(env.DB, REFRESH_IDLE_KEY, "1", REFRESH_IDLE_SECONDS);
    return { refreshed: 0, failed: 0 };
  }

  let refreshed = 0;
  let failed = 0;
  for (const link of stale) {
    try {
      await refetchTmdbLink(env, link);
      refreshed++;
    } catch (e) {
      // A failed refresh must never overwrite a stored blob with nothing, so the
      // row keeps its data. It is set aside for a week, though: the scan takes
      // the OLDEST links, and a title TMDB has deleted would otherwise sit at
      // the front and block every run behind it forever.
      // ⚠️ Set aside in kv, NOT by moving `last_synced`. That column is the
      // stored copy's age and TMDB's six-month cap counts from it; stamping a
      // failed copy as fresh hid it from this job for good (2026-10-23 review).
      failed++;
      skip[`${link.media_type}:${link.source_id}`] = now + REFRESH_RETRY_SECONDS;
      const ageDays = Math.floor((now - link.last_synced) / 86_400);
      console.warn(ageDays >= TMDB_RETENTION_DAYS ? "tmdb_retention_overdue" : "tmdb_refresh_failed", {
        id: link.source_id, type: link.media_type, ageDays, error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  if (failed) {
    const kept = Object.entries(skip).sort((a, b) => b[1] - a[1]).slice(0, REFRESH_SKIP_MAX);
    await kvSet(env.DB, REFRESH_SKIP_KEY, JSON.stringify(Object.fromEntries(kept)));
  }
  return { refreshed, failed };
}

// ── 3. Titles that are not out yet ──────────────────────────────────────────
//
// Every source since 2026-11-29, with the sweep and the refresh on view:
// src/freshness.ts. Until then this was TMDB's alone.

// ── 2b. Books stored before their series was read ───────────────────────────
//
// A book's series is read off its Open Library editions since 2026-10-17
// (src/lib/sources/openlibrary.ts), and only when the book is fetched. The 181
// books fetched before that carry no series, so their pages show none and the
// score has no franchise for them (Nils, same day: "i still dont see the
// franchise on the books pages"). Every Open Library link last synced before
// the fix is fetched again once, a couple per run, sharing the run's fetch
// slots. Self-terminating: a refetch moves the link past the cutoff.

/** The moment the series fix was deployed. A link synced after it already carries what this gives. */
export const OPENLIBRARY_REFETCH_BEFORE = 1792241100;
const OL_REFETCH_IDLE_KEY = "ol_refetch_idle";

/** Fetch one book again and store it. Throws when Open Library has nothing usable, with the stored row untouched. */
async function refetchOpenLibraryLink(db: Env["DB"], sourceId: string, now: number): Promise<void> {
  const w = await getOpenLibraryWork(sourceId);
  if (!w?.title) throw new Error("empty payload");
  await upsertMediaItem(db, { source: "openlibrary", sourceId: w.id, type: "book", title: w.title, releaseDate: bookDate(w), rawData: w }, CRON_UPSERT);
  // A work Open Library merged into another answers under the new id, and the
  // upsert stored that one. The old link must still move past the cutoff, or
  // it is due again every run.
  if (w.id !== sourceId) {
    await db.prepare("UPDATE media_links SET last_synced = ? WHERE source = 'openlibrary' AND source_id = ?").bind(now, sourceId).run();
  }
}

export async function runOpenLibraryRefetchStep(env: Env, slots: number, now = nowSeconds()): Promise<{ refreshed: number; failed: number }> {
  if (slots <= 0) return { refreshed: 0, failed: 0 };
  if (await kvGet(env.DB, OL_REFETCH_IDLE_KEY)) return { refreshed: 0, failed: 0 };

  // A book whose search row already named its series (54 of 235 on 2026-10-17) has nothing to gain.
  const due = await all<{ source_id: string }>(
    env.DB,
    `SELECT source_id FROM media_links
      WHERE source = 'openlibrary' AND last_synced < ? AND raw_data NOT LIKE '%"series_name":[%'
      ORDER BY last_synced LIMIT ?`,
    [OPENLIBRARY_REFETCH_BEFORE, slots],
  );
  if (!due.length) {
    await kvSet(env.DB, OL_REFETCH_IDLE_KEY, "1", REFRESH_IDLE_SECONDS);
    return { refreshed: 0, failed: 0 };
  }

  let refreshed = 0;
  let failed = 0;
  for (const link of due) {
    try {
      await refetchOpenLibraryLink(env.DB, link.source_id, now);
      refreshed++;
    } catch (e) {
      // The stored row keeps its data (the TMDB step's rule), and the link is
      // moved past the cutoff so a book Open Library deleted cannot block the
      // ones behind it. Its series stays unknown, as it was.
      failed++;
      await env.DB.prepare("UPDATE media_links SET last_synced = ? WHERE source = 'openlibrary' AND source_id = ?")
        .bind(OPENLIBRARY_REFETCH_BEFORE, link.source_id).run();
      console.warn("ol_refetch_failed", { id: link.source_id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { refreshed, failed };
}

// ── 2c. Games stored before their IGDB collections were asked for ────────────
//
// A game's IGDB franchise is broad: the 2001 film tie-ins and Hogwarts Legacy
// are both "Harry Potter". Its collections are the series inside it, asked for
// since 2026-10-18 (src/lib/sources/igdb.ts) and carried on the franchise
// facet as `series` (src/lib/facets.ts). The 2,788 games stored before that
// carry none. This walks them once in source-id order, a batch per run: one
// IGDB call for the batch, then each game stored again with its collections
// merged in, which re-derives its facets and moves it in the delta sync.
// Self-terminating: past the last id it parks for good.

/** Games a run stores again. A re-derive is the CPU; one IGDB call answers them all. */
export const IGDB_COLLECTIONS_PER_RUN = 8;
const IGDB_COLLECTIONS_CURSOR_KEY = "igdb_collections_cursor";
const IGDB_COLLECTIONS_DONE = "done";

export async function runIgdbCollectionsStep(env: Env, batch = IGDB_COLLECTIONS_PER_RUN): Promise<{ refreshed: number; missing: number }> {
  const cursor = await kvGet(env.DB, IGDB_COLLECTIONS_CURSOR_KEY);
  if (cursor === IGDB_COLLECTIONS_DONE) return { refreshed: 0, missing: 0 };
  // Switched off or without credentials, nothing moves: the walk waits for IGDB.
  if (!igdbConfigured()) return { refreshed: 0, missing: 0 };

  // The primary key is (source, source_id, media_type), so this reads from the cursor on.
  const due = await all<{ source_id: string; title: string; release_date: string | null }>(
    env.DB,
    `SELECT source_id, title, release_date FROM media_links
      WHERE source = 'igdb' AND source_id > ? AND media_type = 'game' AND raw_data NOT LIKE '%"collections":%'
      ORDER BY source_id LIMIT ?`,
    [cursor ?? "", batch],
  );
  if (!due.length) {
    await kvSet(env.DB, IGDB_COLLECTIONS_CURSOR_KEY, IGDB_COLLECTIONS_DONE);
    return { refreshed: 0, missing: 0 };
  }

  useSharedIgdbToken(env);
  // A throw here leaves the cursor where it was: the batch is asked again next run.
  const found = new Map((await getIgdbCollections(due.map((d) => Number(d.source_id)))).map((g) => [String(g.id), g.collections]));
  let refreshed = 0;
  let missing = 0;
  for (const link of due) {
    const collections = found.get(link.source_id);
    // A game IGDB no longer has keeps what it had; its series stays unknown.
    if (!collections) { missing++; continue; }
    await upsertMediaItem(env.DB, {
      source: "igdb", sourceId: link.source_id, type: "game", title: link.title, releaseDate: link.release_date,
      // Merged over the stored payload (mergeRawData): only `collections` is new.
      rawData: { id: Number(link.source_id), collections },
    }, CRON_UPSERT);
    refreshed++;
  }
  await kvSet(env.DB, IGDB_COLLECTIONS_CURSOR_KEY, due[due.length - 1].source_id);
  return { refreshed, missing };
}

// ── 2e. Steam's voted tags onto the pool's games ────────────────────────────
//
// The score's data fixes (2026-10-25, docs/fandex-score.md §3.9): a game's
// voted tier was empty on this stack, because nothing fetched Steam's store.
// This walks the pool's IGDB games that point at a Steam page (1,313 of 2,675
// on 2026-10-25) once, a few per run: one GetItems call for the batch, then
// each game stored again with `steamTags` and `steamAppId` merged onto its
// IGDB payload (mergeRawData, as `collections` were), which re-derives its
// facets and moves it in the delta sync. A game Steam does not answer for is
// stored with `steamTags: []`, so the walk moves past it. Self-terminating.
// Not a new link row: a Steam link would also bring Steam's header image in as
// the backdrop (BACKDROP_PRIORITY), a visual change a tag fix has no business making.

/** Games a run stores again. A re-derive each is the CPU; one Steam call answers them all. */
export const STEAM_TAGS_PER_RUN = 6;
const STEAM_TAGS_CURSOR_KEY = "steam_tags_cursor";
const STEAM_TAGS_DONE = "done";
/** Steam's tag id → name list, about 450 rows, kept a week. */
const STEAM_TAG_MAP_KEY = "steam_tag_map";
const STEAM_TAG_MAP_SECONDS = 7 * 86_400;
const STEAM_APP_PATH = "store.steampowered.com/app/";

export async function runSteamTagsStep(env: Env, batch = STEAM_TAGS_PER_RUN): Promise<{ tagged: number; empty: number; missing: number }> {
  const none = { tagged: 0, empty: 0, missing: 0 };
  if (!env.STEAM_API_KEY) return none;
  const cursor = await kvGet(env.DB, STEAM_TAGS_CURSOR_KEY);
  if (cursor === STEAM_TAGS_DONE) return none;

  // The pool's IGDB games from the cursor on that name a Steam page (in their
  // websites, or through a Steam link of the old stack) and carry no answer yet.
  // The app id is cut out of the blob in SQL, so no blob leaves the database.
  const due = await all<{ source_id: string; media_item_id: string; title: string; release_date: string | null; url_tail: string | null; steam_id: string | null }>(
    env.DB,
    `SELECT g.source_id, g.media_item_id, g.title, g.release_date,
            CASE WHEN instr(g.raw_data, ?3) > 0 THEN substr(g.raw_data, instr(g.raw_data, ?3) + ?4, 12) END AS url_tail,
            (SELECT s.source_id FROM media_links s WHERE s.media_item_id = g.media_item_id AND s.source = 'steam' LIMIT 1) AS steam_id
       FROM media_links g JOIN media_items mi ON mi.id = g.media_item_id
      WHERE g.source = 'igdb' AND g.media_type = 'game' AND g.source_id > ?1 AND (mi.browsed = 0 OR mi.intake_lane IS NOT NULL)
        AND g.raw_data NOT LIKE '%"steamTags"%'
        AND (instr(g.raw_data, ?3) > 0 OR EXISTS (SELECT 1 FROM media_links s WHERE s.media_item_id = g.media_item_id AND s.source = 'steam'))
      ORDER BY g.source_id LIMIT ?2`,
    [cursor ?? "", batch, STEAM_APP_PATH, STEAM_APP_PATH.length],
  );
  if (!due.length) {
    await kvSet(env.DB, STEAM_TAGS_CURSOR_KEY, STEAM_TAGS_DONE);
    return none;
  }
  const games = due.map((d) => {
    const fromUrl = Number(/^\d+/.exec(d.url_tail ?? "")?.[0]);
    const appid = fromUrl > 0 ? fromUrl : Number(d.steam_id) > 0 ? Number(d.steam_id) : null;
    return { ...d, appid };
  });

  let tagMap: Record<number, string> | null = null;
  try { tagMap = JSON.parse((await kvGet(env.DB, STEAM_TAG_MAP_KEY)) ?? "null"); } catch { tagMap = null; }
  if (!tagMap) {
    tagMap = await getSteamTagMap(env.STEAM_API_KEY);
    await kvSet(env.DB, STEAM_TAG_MAP_KEY, JSON.stringify(tagMap), STEAM_TAG_MAP_SECONDS);
  }
  // A throw here leaves the cursor where it was: the batch is asked again next run.
  const found = await getSteamStoreTags(env.STEAM_API_KEY, games.map((g) => g.appid).filter((a): a is number => a !== null), tagMap);

  const out = { ...none };
  for (const g of games) {
    const hit = g.appid !== null ? found.get(g.appid) : undefined;
    const steamTags = hit?.tags ?? [];
    await upsertMediaItem(env.DB, {
      source: "igdb", sourceId: g.source_id, type: "game", title: g.title, releaseDate: g.release_date,
      // Merged over the stored payload (mergeRawData): only these two keys are new.
      rawData: { id: Number(g.source_id), steamAppId: g.appid, steamTags },
    }, CRON_UPSERT);
    if (!hit) out.missing++; else if (steamTags.length) out.tagged++; else out.empty++;
  }
  await kvSet(env.DB, STEAM_TAGS_CURSOR_KEY, due[due.length - 1].source_id);
  return out;
}

// ── 2g. A game's people from Wikidata ───────────────────────────────────────
//
// The score's data fix c (2026-10-25, docs/fandex-score.md §3.9): IGDB has no
// credits, so no game had a person facet. This walks the pool's IGDB games
// once, a few per run: one SPARQL request for the batch, joined on the Steam
// app id (P1733, from `steamAppId` where the Steam walk stored one, else the
// IGDB websites) and the IGDB slug (P5794), then each game stored again with
// `wikidata` merged onto its IGDB payload (sources/wikidata.ts,
// WikidataGamePeople), which re-derives its facets. A game Wikidata does not
// know is stored with empty lists, so the walk moves past it. Self-terminating.
// After the Steam walk in a run, so a game asked here already carries its app id.

/** Games a run stores again. One SPARQL request answers them all; a re-derive each is the CPU. */
export const WIKIDATA_PEOPLE_PER_RUN = 6;
const WIKIDATA_PEOPLE_CURSOR_KEY = "wikidata_people_cursor";
const WIKIDATA_PEOPLE_DONE = "done";

export async function runWikidataPeopleStep(env: Env, batch = WIKIDATA_PEOPLE_PER_RUN): Promise<{ known: number; unknown: number; people: number }> {
  const none = { known: 0, unknown: 0, people: 0 };
  const cursor = await kvGet(env.DB, WIKIDATA_PEOPLE_CURSOR_KEY);
  if (cursor === WIKIDATA_PEOPLE_DONE) return none;

  // The app id and the slug are cut out of the blob in SQL, so no blob leaves the database.
  const due = await all<{ source_id: string; title: string; release_date: string | null; slug_tail: string | null; app_tail: string | null; url_tail: string | null }>(
    env.DB,
    `SELECT g.source_id, g.title, g.release_date,
            CASE WHEN instr(g.raw_data, '"slug":"') > 0 THEN substr(g.raw_data, instr(g.raw_data, '"slug":"') + 8, 120) END AS slug_tail,
            CASE WHEN instr(g.raw_data, '"steamAppId":') > 0 THEN substr(g.raw_data, instr(g.raw_data, '"steamAppId":') + 13, 12) END AS app_tail,
            CASE WHEN instr(g.raw_data, ?3) > 0 THEN substr(g.raw_data, instr(g.raw_data, ?3) + ?4, 12) END AS url_tail
       FROM media_links g JOIN media_items mi ON mi.id = g.media_item_id
      WHERE g.source = 'igdb' AND g.media_type = 'game' AND g.source_id > ?1 AND (mi.browsed = 0 OR mi.intake_lane IS NOT NULL)
        AND g.raw_data NOT LIKE '%"wikidata":%'
      ORDER BY g.source_id LIMIT ?2`,
    [cursor ?? "", batch, STEAM_APP_PATH, STEAM_APP_PATH.length],
  );
  if (!due.length) {
    await kvSet(env.DB, WIKIDATA_PEOPLE_CURSOR_KEY, WIKIDATA_PEOPLE_DONE);
    return none;
  }
  const games = due.map((d) => {
    const slug = /^[a-z0-9-]+/.exec(d.slug_tail ?? "")?.[0] ?? null;
    const app = Number(/^\d+/.exec(d.app_tail ?? "")?.[0]) || Number(/^\d+/.exec(d.url_tail ?? "")?.[0]) || null;
    return { ...d, slug, appId: app ? String(app) : null };
  });

  // A throw here leaves the cursor where it was: the batch is asked again next run.
  const found = await peopleForGames({
    appIds: games.map((g) => g.appId).filter((a): a is string => a !== null),
    slugs: games.map((g) => g.slug).filter((s): s is string => s !== null),
  });

  const out = { ...none };
  for (const g of games) {
    const hit = (g.appId ? found.get(`steam:${g.appId}`) : undefined) ?? (g.slug ? found.get(`igdb:${g.slug}`) : undefined);
    const wikidata: WikidataGamePeople = hit ?? { qid: null, directors: [], designers: [], writers: [] };
    await upsertMediaItem(env.DB, {
      source: "igdb", sourceId: g.source_id, type: "game", title: g.title, releaseDate: g.release_date,
      // Merged over the stored payload (mergeRawData): only `wikidata` is new.
      rawData: { id: Number(g.source_id), wikidata },
    }, CRON_UPSERT);
    if (hit) { out.known++; out.people += hit.directors.length + hit.designers.length + hit.writers.length; } else out.unknown++;
  }
  await kvSet(env.DB, WIKIDATA_PEOPLE_CURSOR_KEY, due[due.length - 1].source_id);
  return out;
}

// ── 2f. The pool under an older DERIVE_VERSION ───────────────────────────────
//
// A doc is derived when its item is written and never again on its own
// (catalog/derive.ts). A bump that changes the FACETS, as version 4 does,
// therefore reaches a device only as rows happen to be rewritten, which for
// most of the pool is never. This walks every pool item whose doc is behind,
// a few per run, deriving it again from the links it has (no provider call),
// which moves it in the delta sync. Priced before it runs: three row writes an
// item (the item row, its pool index, the doc), about 14,000 for the pool of
// 2026-10-25, over about three days of runs. So it waits for a word: the kv
// key `rederive_go` set to the version to walk for. Self-terminating per version.

/** Items a run derives again. One read batch, one write batch and a derive each. */
export const REDERIVE_PER_RUN = 10;
export const REDERIVE_GO_KEY = "rederive_go";
const REDERIVE_CURSOR_KEY = "rederive_cursor";
const rederiveDone = () => `done:${DERIVE_VERSION}`;

/** Null when not asked for this version; else what the run did. */
export async function runRederiveStep(env: Env, batch = REDERIVE_PER_RUN): Promise<{ rederived: number; skipped: number } | null> {
  if ((await kvGet(env.DB, REDERIVE_GO_KEY)) !== String(DERIVE_VERSION)) return null;
  const raw = await kvGet(env.DB, REDERIVE_CURSOR_KEY);
  if (raw === rederiveDone()) return { rederived: 0, skipped: 0 };
  // A cursor is [id, version]. One left by another version starts the walk from the beginning.
  let after = "";
  try {
    const c = raw && !raw.startsWith("done") ? (JSON.parse(raw) as [string, number]) : null;
    if (c && c[1] === DERIVE_VERSION) after = c[0];
  } catch { /* from the start */ }

  const due = await all<{ id: string; type: string; slug: string | null; created_at: number }>(
    env.DB,
    `SELECT mi.id, mi.type, mi.slug, mi.created_at
       FROM media_items mi JOIN item_doc d ON d.media_item_id = mi.id
      WHERE (mi.browsed = 0 OR mi.intake_lane IS NOT NULL) AND mi.id > ? AND d.derive_version < ?
      ORDER BY mi.id LIMIT ?`,
    [after, DERIVE_VERSION, batch],
  );
  if (!due.length) {
    await kvSet(env.DB, REDERIVE_CURSOR_KEY, rederiveDone());
    return { rederived: 0, skipped: 0 };
  }
  let rederived = 0;
  let skipped = 0;
  for (const row of due) {
    if (await rederiveItem(env.DB, row)) rederived++; else skipped++;
  }
  await kvSet(env.DB, REDERIVE_CURSOR_KEY, JSON.stringify([due[due.length - 1].id, DERIVE_VERSION]));
  return { rederived, skipped };
}

// ── 2d. TMDB links stored under an older projection ─────────────────────────
//
// A blob is stored projected (src/lib/sources/project.ts), and what a projection
// dropped can only come back from TMDB. v4 (2026-10-23) keeps every writer job,
// so an adapted author (Stephen King on The Shining) gets a writer facet; the
// 1,698 TMDB links stored before it carry no such crew. This walks them once in
// key order, a few per run, and parks for good past the last one. Only TMDB:
// v4 changed nothing for any other source.

/** Links a run fetches again. One TMDB call and one re-derive each. */
export const PROJECTION_REFRESH_PER_RUN = 4;
const PROJECTION_CURSOR_KEY = "tmdb_projection_cursor";
/** The cursor's "finished", per version: a later bump finds a different value and walks again by itself. */
const projectionDone = () => `done:${PROJECTION_VERSION}`;

export async function runProjectionRefreshStep(env: Env, batch = PROJECTION_REFRESH_PER_RUN): Promise<{ refreshed: number; failed: number }> {
  const raw = await kvGet(env.DB, PROJECTION_CURSOR_KEY);
  if (raw === projectionDone()) return { refreshed: 0, failed: 0 };
  // A cursor is [source_id, media_type, version]. One left by another version,
  // or that version's "done", starts the walk from the beginning.
  let after: [string, string] = ["", ""];
  try {
    const c = raw && !raw.startsWith("done") ? (JSON.parse(raw) as [string, string, number]) : null;
    if (c && c[2] === PROJECTION_VERSION) after = [c[0], c[1]];
  } catch { /* from the start */ }

  // The primary key is (source, source_id, media_type): a row-value seek from the cursor.
  const due = await all<DueLink>(
    env.DB,
    `SELECT source_id, media_type FROM media_links
      WHERE source = 'tmdb' AND (source_id, media_type) > (?, ?) AND media_type IN ('movie', 'show')
        AND projection_version < ?
      ORDER BY source_id, media_type LIMIT ?`,
    [after[0], after[1], PROJECTION_VERSION, batch],
  );
  if (!due.length) {
    await kvSet(env.DB, PROJECTION_CURSOR_KEY, projectionDone());
    return { refreshed: 0, failed: 0 };
  }

  let refreshed = 0;
  let failed = 0;
  for (const link of due) {
    try {
      await refetchTmdbLink(env, link);
      refreshed++;
    } catch (e) {
      // The stored row keeps what it had. The walk moves past it: the retention
      // refresh retries a title TMDB still has, at its own pace.
      failed++;
      console.warn("tmdb_projection_refresh_failed", { id: link.source_id, type: link.media_type, error: e instanceof Error ? e.message : String(e) });
    }
  }
  const last = due[due.length - 1];
  await kvSet(env.DB, PROJECTION_CURSOR_KEY, JSON.stringify([last.source_id, last.media_type, PROJECTION_VERSION]));
  return { refreshed, failed };
}

// ── 2f. Seasons for the shows that have none ────────────────────────────────
//
// Only the seeded shows had `show_seasons` rows: nothing on this stack wrote
// the table until 2026-10-30, so every show resolved later (The Legend of
// Korra) opened on "Fandex has no episode list for this show yet". Ingest now
// stores the seasons of every TMDB show it is given (catalog/seasons.ts); this
// walks the TMDB shows stored before that, once, in key order, one small
// `/tv/{id}` call each. Self-terminating: past the last id it parks for good.

/** Shows a run asks TMDB about. One call and two queries each. */
export const SHOW_SEASONS_PER_RUN = 6;
const SHOW_SEASONS_CURSOR_KEY = "show_seasons_cursor";
const SHOW_SEASONS_DONE = "done";
/**
 * The primary key is (source, source_id, media_type), so this reads from the
 * cursor on; each candidate costs one primary-key probe of show_seasons. The
 * plan and the rows read are asserted in test/seasons.test.ts.
 */
export const SHOW_SEASONS_DUE_SQL =
  `SELECT l.source_id, l.media_item_id FROM media_links l
    WHERE l.source = 'tmdb' AND l.source_id > ? AND l.media_type = 'show'
      AND NOT EXISTS (SELECT 1 FROM show_seasons s WHERE s.media_item_id = l.media_item_id)
    ORDER BY l.source_id LIMIT ?`;

export async function runShowSeasonsStep(env: Env, batch = SHOW_SEASONS_PER_RUN): Promise<{ stored: number; empty: number; failed: number }> {
  const result = { stored: 0, empty: 0, failed: 0 };
  const cursor = await kvGet(env.DB, SHOW_SEASONS_CURSOR_KEY);
  if (cursor === SHOW_SEASONS_DONE) return result;

  const due = await all<{ source_id: string; media_item_id: string }>(env.DB, SHOW_SEASONS_DUE_SQL, [cursor ?? "", batch]);
  if (!due.length) {
    await kvSet(env.DB, SHOW_SEASONS_CURSOR_KEY, SHOW_SEASONS_DONE);
    return result;
  }

  let last: string | null = null;
  for (const link of due) {
    let rows;
    try {
      rows = seasonRowsFromTmdb(await getTmdbShowSeasons(link.source_id)) ?? [];
    } catch (e) {
      // TMDB looks down: stop here, and this show is asked again next run.
      if (e instanceof ProviderUnavailableError) break;
      // Anything else is about this one show (a 404 is a show TMDB deleted).
      // The walk moves past it; the retention refresh stores its seasons if
      // TMDB still has it.
      result.failed++;
      last = link.source_id;
      console.warn("show_seasons_fetch_failed", { id: link.source_id, error: e instanceof Error ? e.message : String(e) });
      continue;
    }
    if (rows.length) {
      await storeShowSeasons(env.DB, link.media_item_id, rows);
      result.stored++;
    } else {
      result.empty++;
    }
    last = link.source_id;
  }
  if (last !== null) await kvSet(env.DB, SHOW_SEASONS_CURSOR_KEY, last);
  return result;
}

// ── 4. Housekeeping ─────────────────────────────────────────────────────────
//
// Two tables only ever grew. `daily_budget` gains a row per kind per day, and
// one per account per day since the per-account write share (me.ts).
// `calendar_month` keeps every month and region ever built, and the calendar
// step scans it each run. Once a UTC day, a couple of DELETEs.

/** Days of spending counters kept. Health and the logs only ever read today's. */
export const BUDGET_KEEP_DAYS = 30;
const HOUSEKEEPING_KEY = "housekeeping_day";

/**
 * A title fetched because somebody opened it, and never acted on, is dropped
 * once nobody has fetched or refreshed it for this long (audit D10). Before,
 * resolve only ever grew the catalog. Its media_links (the raw provider
 * answers, most of the bytes), doc, ids and seasons go with it by cascade.
 */
export const DROP_BROWSED_AFTER_DAYS = 90;
/** At most this many a day: each takes its cascade's rows with it, episodes included. */
export const DROP_BROWSED_PER_DAY = 100;
/**
 * Past this the day's housekeeping logs an error, which Cloudflare's logs keep.
 * D1 Free holds 500 MB in ONE database (5 GB is the account's total, over ten
 * databases), so the warning sits where the catalog's own growth is meant to
 * stop: the last 100 MB is for people's libraries.
 */
export const DB_SIZE_WARN_BYTES = 400_000_000;
export { DB_SIZE_KEY };
/**
 * A title intake stored for a list (lanes 1 to 4, src/intake.ts) and nobody
 * opened is dropped after this long without a fetch or a refresh. It is
 * refreshed while it is not out yet and for a month after (freshness.ts), so
 * this is about five months after its release. Under 150 days on purpose: at
 * 150 the TMDB retention refresh fetches it again and it would never go.
 * Series parts and classics (lanes 5 and 6) are never dropped.
 */
export const DROP_INTAKE_AFTER_DAYS = 120;

export async function runHousekeepingStep(env: Env, now = Date.now()): Promise<{ budgetRows: number; months: number; dropped: number; dbBytes: number } | null> {
  const day = utcDay(now);
  if ((await kvGet(env.DB, HOUSEKEEPING_KEY)) === day) return null;
  const month = monthKey(new Date(now));
  const [budget, , months, dropped] = await env.DB.batch([
    env.DB.prepare("DELETE FROM daily_budget WHERE day < ?").bind(utcDay(now - BUDGET_KEEP_DAYS * 86_400_000)),
    env.DB.prepare("DELETE FROM load_daily WHERE day < ?").bind(utcDay(now - LOAD_KEEP_DAYS * 86_400_000)),
    // Outside what a request may ask for, so nobody can be served it again.
    env.DB.prepare("DELETE FROM calendar_month WHERE month < ? OR month > ?")
      .bind(shiftMonth(month, -SERVABLE_MONTHS), shiftMonth(month, SERVABLE_MONTHS)),
    // ⚠️ The cascade would take any user's row with the title, so a title any
    // account holds, watched an episode of or hid stays, browsed or not. So do
    // the baseline's titles and an admin's IP override, which do not cascade.
    env.DB.prepare(
      `DELETE FROM media_items WHERE id IN (
         SELECT m.id FROM media_items m
          WHERE m.browsed = 1 AND (m.intake_lane IS NULL OR m.intake_lane < 5)
            AND m.updated_at < CASE WHEN m.intake_lane IS NULL THEN ?1 ELSE ?3 END
            -- Opened again lately: a view queues a refresh, which stamps the link.
            AND NOT EXISTS (SELECT 1 FROM media_links l WHERE l.media_item_id = m.id
                               AND l.last_synced >= CASE WHEN m.intake_lane IS NULL THEN ?1 ELSE ?3 END)
            AND NOT EXISTS (SELECT 1 FROM user_item_state s WHERE s.media_item_id = m.id)
            AND NOT EXISTS (SELECT 1 FROM user_episode_state e WHERE e.media_item_id = m.id)
            AND NOT EXISTS (SELECT 1 FROM user_hidden_items h WHERE h.media_item_id = m.id)
            AND NOT EXISTS (SELECT 1 FROM user_item_votes v WHERE v.media_item_id = m.id)
            AND NOT EXISTS (SELECT 1 FROM item_corrections c WHERE c.media_item_id = m.id)
            AND NOT EXISTS (SELECT 1 FROM baseline_items b WHERE b.media_item_id = m.id)
            AND NOT EXISTS (SELECT 1 FROM item_ip_override o WHERE o.media_item_id = m.id)
          LIMIT ?2)`,
    ).bind(Math.floor(now / 1000) - DROP_BROWSED_AFTER_DAYS * 86_400, DROP_BROWSED_PER_DAY, Math.floor(now / 1000) - DROP_INTAKE_AFTER_DAYS * 86_400),
  ]);
  // Intake's queue: parked rows whose wait is over. And the games it stored since
  // yesterday get Steam's tags and Wikidata's people: those walks parked once they
  // were through, so they start over, as they do when the baseline walk ends.
  try {
    await env.DB.batch([...intakeHousekeeping(env.DB, Math.floor(now / 1000)), seenHousekeeping(env.DB, Math.floor(now / 1000))]);
    if (await kvGet(env.DB, INTAKE_GAMES_KEY)) {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM kv WHERE key IN (?, ?, ?)").bind(INTAKE_GAMES_KEY, STEAM_TAGS_CURSOR_KEY, WIKIDATA_PEOPLE_CURSOR_KEY),
      ]);
    }
  } catch (e) {
    console.warn("intake_housekeeping_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // Votes on a tag that has since joined a bundle (votes.ts).
  try {
    const moved = await foldVoteAliases(env.DB);
    if (moved) console.log("vote_aliases_folded", { moved });
  } catch (e) {
    console.warn("vote_aliases_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  const dbBytes = dropped.meta.size_after ?? 0;
  if (dbBytes > DB_SIZE_WARN_BYTES) console.error("db_size_high", { dbBytes, warnAt: DB_SIZE_WARN_BYTES });
  await kvSet(env.DB, DB_SIZE_KEY, String(dbBytes), 2 * 86_400);
  // The day's point on the size chart. Its own try: a chart must never stop the housekeeping.
  try {
    await recordDbSize(env.DB, day, dbBytes);
  } catch (e) {
    console.warn("db_size_record_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  await kvSet(env.DB, HOUSEKEEPING_KEY, day, 2 * 86_400);
  return { budgetRows: budget.meta.changes ?? 0, months: months.meta.changes ?? 0, dropped: dropped.meta.changes ?? 0, dbBytes };
}

// ── The trigger ─────────────────────────────────────────────────────────────

/**
 * The launch-day switch for the cron: with WALKS_OFF set to "1" every walk and
 * refresh that reads or writes the catalog in the background sits out, so the
 * day's rows are the users'. Read at call time, set with `wrangler secret put`,
 * no deploy. Each walk keeps its cursor, so deleting the secret picks up where
 * it stopped. The backup, housekeeping and the calendar's lists keep running.
 */
export function walksOff(env: Pick<Env, "WALKS_OFF">): boolean {
  return env.WALKS_OFF === "1";
}

export async function runScheduled(env: Env): Promise<void> {
  try {
    const hk = await runHousekeepingStep(env);
    if (hk && (hk.budgetRows || hk.months)) console.log("housekeeping_step", hk);
  } catch (e) {
    console.error("housekeeping_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // Independent: a failure in one must not starve the other.
  let exporting = false;
  try {
    const ex = await runExportStep(env);
    exporting = ex.wrote > 0;
    if (ex.wrote) console.log("export_step", ex);
  } catch (e) {
    exporting = true;
    console.error("export_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  if (walksOff(env)) {
    // The calendar is what people open; everything else below can wait a day.
    try {
      const cal = await runCalendarStep(env);
      if (cal.built) console.log("calendar_step", cal);
    } catch (e) {
      console.error("calendar_step_failed", { error: e instanceof Error ? e.message : String(e) });
    }
    return;
  }
  // The two refreshes share the run's fetches, the retention one first.
  let slots = REFRESH_PER_RUN;
  try {
    const rf = await runTmdbRefreshStep(env);
    slots -= rf.refreshed + rf.failed;
    if (rf.refreshed || rf.failed) console.log("tmdb_refresh_step", rf);
  } catch (e) {
    slots = 0;
    console.error("tmdb_refresh_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The books stored before their series was read, until none are left; then
  // this costs one kv read a run.
  try {
    const ol = await runOpenLibraryRefetchStep(env, slots);
    slots -= ol.refreshed + ol.failed;
    if (ol.refreshed || ol.failed) console.log("ol_refetch_step", ol);
  } catch (e) {
    console.error("ol_refetch_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  try {
    const up = await runUpcomingRefreshStep(env, slots);
    if (up.refreshed || up.failed) console.log("upcoming_step", up);
  } catch (e) {
    console.error("upcoming_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The cards of the stored months on screen, for intake, once an hour (calendar.ts).
  try {
    const sm = await runStoredMonthsFeedStep(env);
    if (sm) console.log("stored_months_feed_step", sm);
  } catch (e) {
    console.error("stored_months_feed_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // What is popular right now, for intake: one provider list a run until the day's are through, then one kv read.
  try {
    const pf = await runPopularFeedStep(env);
    if (pf) console.log("popular_feed_step", pf);
  } catch (e) {
    console.error("popular_feed_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // Intake's two slow lanes (intakeFeeds.ts): the rest of a film series the pool holds a part of,
  // and each medium's most seen titles from the top down. One provider call a run each, and
  // both rest once the database passes the size where those lanes close.
  try {
    const sf = await runSeriesFeedStep(env);
    if (sf && (sf.asked || sf.done)) console.log("series_feed_step", sf);
  } catch (e) {
    console.error("series_feed_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  try {
    const sn = await runSeriesNamesFeedStep(env);
    if (sn && (sn.asked || sn.done || sn.wait)) console.log("series_names_step", sn);
  } catch (e) {
    console.error("series_names_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  try {
    const df = await runDeepFeedStep(env);
    if (df) console.log("deep_feed_step", df);
  } catch (e) {
    console.error("deep_feed_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // Last, because it is the heaviest: three provider pages to parse and rank.
  // If a run is going to hit its CPU ceiling, it should be after the backup.
  try {
    const cal = await runCalendarStep(env);
    if (cal.built) console.log("calendar_step", cal);
  } catch (e) {
    console.error("calendar_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The games stored before their collections were asked for, until none are
  // left. After everything else: a run of it measured 59 and 113 ms of CPU on
  // 2026-10-18, past the free plan's 10, so if a run is ever cut short it is
  // this one. A cut batch is safe to repeat: a stored game leaves the query.
  // ⚠️ An invocation may run 50 D1 queries. The export's chunks take about
  // twenty and a batch of games three each, so the walk sits out the runs the
  // export is working in rather than finding the ceiling half way.
  if (exporting) return;
  // The TMDB links stored under an older projection, until none are left.
  try {
    const pr = await runProjectionRefreshStep(env);
    if (pr.refreshed || pr.failed) console.log("tmdb_projection_step", pr);
  } catch (e) {
    console.error("tmdb_projection_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The TMDB shows with no seasons stored, until none are left; then one kv read a run.
  try {
    const ss = await runShowSeasonsStep(env);
    if (ss.stored || ss.empty || ss.failed) console.log("show_seasons_step", ss);
  } catch (e) {
    console.error("show_seasons_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  try {
    const ic = await runIgdbCollectionsStep(env);
    if (ic.refreshed || ic.missing) console.log("igdb_collections_step", ic);
  } catch (e) {
    console.error("igdb_collections_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The pool's games without Steam's voted tags yet, until none are left; then one kv read a run.
  try {
    const st = await runSteamTagsStep(env);
    if (st.tagged || st.empty || st.missing) console.log("steam_tags_step", st);
  } catch (e) {
    console.error("steam_tags_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The pool's games Wikidata has not been asked about, until none are left; then one kv read a run.
  try {
    const wp = await runWikidataPeopleStep(env);
    if (wp.known || wp.unknown) console.log("wikidata_people_step", wp);
  } catch (e) {
    console.error("wikidata_people_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The pool under an older derive version, once asked for (REDERIVE_GO_KEY); otherwise one kv read a run.
  try {
    const rd = await runRederiveStep(env);
    if (rd && (rd.rederived || rd.skipped)) console.log("rederive_step", rd);
  } catch (e) {
    console.error("rederive_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
}

// ── The every-minute trigger ────────────────────────────────────────────────
//
// Added 2026-10-26 for the baseline walk (src/baseline.ts): a run may make 50
// queries and a new title takes a dozen, so the throughput comes from the
// number of runs. While the walk has titles left it takes the whole run; after
// that the run tags pool games (Steam, Wikidata), so the games the walk added
// get their tags in hours rather than days, fills the seasons of shows stored
// without them, and links Open Library books to Hardcover. Each of those walks parks itself
// when it is through, after which a run here costs a few kv reads.

export async function runFastScheduled(env: Env, scheduledTime = Date.now()): Promise<void> {
  // The ten-minute trigger runs in these minutes. Two runs reading one cursor would do one batch twice.
  if (new Date(scheduledTime).getUTCMinutes() % 10 === 0) return;
  // Everything this trigger does is a walk or a refresh.
  if (walksOff(env)) return;
  // The titles somebody opened whose copy is a month old (freshness.ts): first, so
  // the next visit sees the fresh copy within minutes. One fetch a run.
  try {
    const vr = await runViewRefreshStep(env, 1);
    if (vr.refreshed || vr.failed) console.log("view_refresh_step", vr);
  } catch (e) {
    console.error("view_refresh_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // What people voted reaches the titles (votes.ts), ahead of the walks that end the run. One read while nothing waits.
  try {
    const cs = await runCorrectionsStep(env);
    if (cs.applied || cs.retried) console.log("corrections_step", cs);
  } catch (e) {
    console.error("corrections_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  try {
    const b = await runBaselineStep(env);
    if (b && (b.in || b.missing || b.failed)) console.log("baseline_step", b);
    if (b && !b.done && !b.budget) return;
  } catch (e) {
    console.error("baseline_step_failed", { error: e instanceof Error ? e.message : String(e) });
    return;
  }
  // Intake (src/intake.ts): the titles the lists name and the catalog lacks, on
  // every other minute. A run that stored any ends there, as the baseline walk's
  // did: three resolves are most of a run's 50 queries. The even minutes are the
  // walks' below, so a long catch-up never parks the sweep.
  // ⚠️ A title on a screen today (lane 1) does not wait for the odd minute: 320 calendar cards
  // took four and a half hours at every other minute (2026-12-13). The even minute takes lane 1
  // only, so the walks lose their turn just while a screen is missing titles.
  const odd = new Date(scheduledTime).getUTCMinutes() % 2 === 1;
  {
    try {
      const it = odd ? await runIntakeStep(env) : await runIntakeStep(env, undefined, undefined, LANE.screen);
      if (it && (it.stored || it.held || it.missing || it.failed || it.budget || it.full)) console.log("intake_step", it);
      if (it && (it.stored || it.held || it.missing || it.failed)) return;
    } catch (e) {
      console.error("intake_step_failed", { error: e instanceof Error ? e.message : String(e) });
      return;
    }
  }
  try {
    const st = await runSteamTagsStep(env);
    if (st.tagged || st.empty || st.missing) console.log("steam_tags_step", st);
  } catch (e) {
    console.error("steam_tags_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  try {
    const wp = await runWikidataPeopleStep(env);
    if (wp.known || wp.unknown) console.log("wikidata_people_step", wp);
  } catch (e) {
    console.error("wikidata_people_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  try {
    const ss = await runShowSeasonsStep(env);
    if (ss.stored || ss.empty || ss.failed) console.log("show_seasons_step", ss);
  } catch (e) {
    console.error("show_seasons_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The titles not out yet, the ones intake holds for a list included (freshness.ts):
  // one more fetch a run on top of the ten-minute trigger's two, since there are
  // several hundred of them now. One kv read while nothing is due.
  try {
    const up = await runUpcomingRefreshStep(env, 1);
    if (up.refreshed || up.failed) console.log("upcoming_step", up);
  } catch (e) {
    console.error("upcoming_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // Hardcover's genres, tags and moods onto the Open Library books (hardcoverWalk.ts).
  // Behind its own share of Hardcover's day; parks for a day after each pass.
  try {
    const hw = await runHardcoverWalkStep(env);
    if (hw.titles || hw.linked || hw.absent || hw.failed) console.log("hardcover_walk_step", hw);
  } catch (e) {
    console.error("hardcover_walk_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The Open Library books stored before their titles per language, once each (openLibraryTitles.ts).
  try {
    const ot = await runOpenLibraryTitlesStep(env);
    if (ot && (ot.titled || ot.failed)) console.log("ol_titles_step", ot);
  } catch (e) {
    console.error("ol_titles_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The TMDB refetch and the re-derive ride here too while they have work (2026-11-21):
  // on the ten-minute trigger alone a version bump took nine days to reach the pool.
  // Smaller batches than there: this run already makes a few dozen queries. The
  // two triggers never share a minute, so a cursor is never read twice at once.
  try {
    const pr = await runProjectionRefreshStep(env, FAST_PROJECTION_REFRESH_PER_RUN);
    if (pr.refreshed || pr.failed) console.log("tmdb_projection_step", pr);
  } catch (e) {
    console.error("tmdb_projection_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  try {
    const rd = await runRederiveStep(env, FAST_REDERIVE_PER_RUN);
    if (rd && (rd.rederived || rd.skipped)) console.log("rederive_step", rd);
  } catch (e) {
    console.error("rederive_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The pace of titles stored before the rule, or under an older one (moodPace.ts). One kv read a run once it is through.
  try {
    const pc = await runPaceStep(env);
    if (pc.walked) console.log("pace_step", pc);
  } catch (e) {
    console.error("pace_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // The TMDB records stored before they were packed (compactWalk.ts), once asked for; otherwise one kv read a run.
  try {
    const cp = await runCompactStep(env);
    if (cp && (cp.packed || cp.mismatch)) console.log("compact_step", cp);
  } catch (e) {
    console.error("compact_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  // Every pool title once its copy is 90 days old, whatever the source (freshness.ts). One fetch a run.
  try {
    const sw = await runSweepStep(env, 1);
    if (sw.refreshed || sw.failed) console.log("sweep_step", sw);
  } catch (e) {
    console.error("sweep_step_failed", { error: e instanceof Error ? e.message : String(e) });
  }
}

/** The fast trigger's share of the two walks: about 4,300 TMDB links and 7,200 titles a day. */
const FAST_PROJECTION_REFRESH_PER_RUN = 3;
const FAST_REDERIVE_PER_RUN = 5;
