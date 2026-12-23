// The on-device database. One SQLite file, opened once by <SQLiteProvider> in
// the root layout; everything else reaches it through useSQLiteContext().
//
// What lives here is the device's COPY of two things the Worker owns: the
// scoring pool (so search, browse and the Fandex Score work with no network)
// and, later, the signed-in user's rows. Neither is the source of truth. The
// whole file can be deleted and the next sync rebuilds it.
//
// The Up Next widget will read this same file from Kotlin, which is the reason
// it is SQLite and not a JSON blob in key-value storage.

import type { SQLiteDatabase } from 'expo-sqlite';
import { PROVIDER_LINKS_COLUMN } from '~/lib/titleIdentity';
import type { MediaType } from '~/lib/api';

export const DATABASE_NAME = 'fandex.db';

/**
 * The newest step below. Bump it IN THE SAME EDIT that adds the step, and never
 * edit a step that has shipped.
 *
 * ⚠️ 0.3.18 added step 8 (facet_follow) and left this at 7, so every device
 * already at 7 returned early and never made the table: every state pull, Trakt
 * sync and Steam sync then failed on "no such table: facet_follow" (found on
 * Nils's phone, 2026-10-26). `src/lib/mobileDbSchema.test.ts` now fails when the two differ.
 */
export const SCHEMA_VERSION = 10;

export async function migrate(db: SQLiteDatabase): Promise<void> {
  // Two connections write this file: the app's, and the one the widget's
  // background tick opens (headless.ts). Without a wait, a write that meets the
  // other's transaction fails at once with "database is locked", and a tick
  // that has already reached Trakt would then report failure. Set on every
  // open, before anything else, because it is per connection.
  await db.execAsync('PRAGMA busy_timeout = 8000');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version >= SCHEMA_VERSION) return;

  if (version < 1) {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS catalog (
        id TEXT PRIMARY KEY NOT NULL,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        norm_title TEXT NOT NULL,
        slug TEXT,
        poster_url TEXT,
        release_date TEXT,
        year INTEGER,
        community_score INTEGER,
        community_votes INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        vector TEXT NOT NULL,
        facets TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_catalog_type_votes ON catalog(type, community_votes DESC);
      CREATE INDEX IF NOT EXISTS idx_catalog_norm ON catalog(norm_title);

      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `);
    await stamp(db, (version = 1));
  }

  if (version < 2) {
    // The signed-in user's rows, as the Worker holds them. A copy: the Worker is
    // the truth, and stateSync.ts replaces these wholesale when they differ.
    // No user id column. One device holds one account's rows, and signing out
    // empties these tables.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS item_state (
        media_item_id TEXT NOT NULL,
        source TEXT NOT NULL,
        relation TEXT NOT NULL,
        status TEXT,
        rating REAL,
        review TEXT,
        reviewed_at INTEGER,
        added_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (media_item_id, source, relation)
      );
      CREATE INDEX IF NOT EXISTS idx_item_state_relation ON item_state(relation, added_at DESC);

      CREATE TABLE IF NOT EXISTS episode_state (
        media_item_id TEXT NOT NULL,
        season INTEGER NOT NULL,
        episode INTEGER NOT NULL,
        watched_at INTEGER,
        sources TEXT NOT NULL,
        PRIMARY KEY (media_item_id, season, episode)
      );

      CREATE TABLE IF NOT EXISTS hidden_item (
        media_item_id TEXT PRIMARY KEY NOT NULL,
        hidden_at INTEGER NOT NULL
      );
    `);
    await stamp(db, (version = 2));
  }

  if (version < 3) {
    // What Trakt says is next for each show you are part way through. One row
    // per show that has been asked about; a null season means "caught up".
    // `watched_count` is how many of the show's episodes were ticked when Trakt
    // was asked, so a tick since then is what makes the row stale.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS up_next (
        media_item_id TEXT PRIMARY KEY NOT NULL,
        season INTEGER,
        episode INTEGER,
        title TEXT,
        aired_at INTEGER,
        last_watched_at INTEGER,
        watched_count INTEGER NOT NULL,
        checked_at INTEGER NOT NULL
      );
    `);
    await stamp(db, (version = 3));
  }

  if (version < 4) {
    // Where each title can be played or watched, as the providers name it. One
    // row per title: a game's platforms (grp 'p') or a film's or show's
    // streaming services in one country (grp 's'). Replaced whole by
    // lib/platforms.ts; which country and which day is in `meta`.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS item_platform (
        media_item_id TEXT PRIMARY KEY NOT NULL,
        grp TEXT NOT NULL,
        names TEXT NOT NULL
      );
    `);
    await stamp(db, (version = 4));
  }

  if (version < 5) {
    // Not a schema change. Up next stored "caught up" for every show a catalog
    // start-over had not refilled yet, without asking Trakt (upNext.ts,
    // watchedShows). Those rows cannot be told apart from true ones, so every
    // caught-up row is asked about once more.
    await db.execAsync('DELETE FROM up_next WHERE season IS NULL');
    await stamp(db, (version = 5));
  }

  if (version < 6) {
    // When the episode Trakt named as next airs, while that is still to come.
    // Up next asks about the show again once it passes (upNext.ts).
    await db.execAsync('ALTER TABLE up_next ADD COLUMN next_air_at INTEGER');
    await stamp(db, (version = 6));
  }

  if (version < 7) {
    // A film's date in the country this device is set to (lib/localDates.ts).
    // `world_date` keeps the catalog's one date; `release_date`, which every
    // screen reads, becomes the local one as the answers arrive.
    await db.execAsync(`
      ALTER TABLE catalog ADD COLUMN world_date TEXT;
      UPDATE catalog SET world_date = release_date;
      CREATE TABLE IF NOT EXISTS regional_date (
        region TEXT NOT NULL,
        media_item_id TEXT NOT NULL,
        date TEXT,
        checked_at INTEGER NOT NULL,
        PRIMARY KEY (region, media_item_id)
      ) WITHOUT ROWID;
    `);
    await stamp(db, (version = 7));
  }

  if (version < 8) {
    // What you follow or avoid, for the score's pull axis (lib/fandexScore.ts):
    // a tag, person, studio or franchise by the score's facet id. Pulled from
    // the Worker with your other rows (lib/stateSync.ts).
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS facet_follow (
        facet_id TEXT PRIMARY KEY NOT NULL,
        mode TEXT NOT NULL,
        label TEXT NOT NULL,
        followed_at INTEGER NOT NULL
      );
    `);
    await stamp(db, (version = 8));
  }

  if (version < 9) {
    // The Trakt id of a show the catalog knows only by its TMDB id, as Trakt
    // answered it (upNext.ts, traktShowId). A null `trakt_id` is "Trakt had no
    // such show at checked_at", asked again a week later. Not per account, so
    // a sign-out keeps it. Most pool shows have no Trakt link (1,415 of 1,706
    // on 2026-11-02), and Up next stored each one as caught up without asking
    // Trakt, so every caught-up row is asked about once more, as in step 5.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS trakt_show (
        tmdb_id INTEGER PRIMARY KEY NOT NULL,
        trakt_id INTEGER,
        checked_at INTEGER NOT NULL
      );
      DELETE FROM up_next WHERE season IS NULL;
    `);
    await stamp(db, (version = 9));
  }

  if (version < 10) {
    // Your votes on titles' tags (docs/community-votes.md), pulled from the
    // Worker with your other rows (lib/stateSync.ts). The Fandex Score reads
    // them for you alone: your yes counts a tag in full, your no takes it out.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS item_vote (
        media_item_id TEXT NOT NULL,
        tag_key TEXT NOT NULL,
        label TEXT NOT NULL,
        vote INTEGER NOT NULL,
        PRIMARY KEY (media_item_id, tag_key)
      ) WITHOUT ROWID;
    `);
    await stamp(db, (version = 10));
  }
}

/**
 * Record that a step has run. Called by the step itself, with its own number.
 *
 * ⚠️ Never stamp SCHEMA_VERSION at the end of migrate(). The first version of
 * this file did, and a build that had the constant bumped but not yet the step
 * (a hot reload between two saves was enough) marked the database as version 2
 * without creating a single table. Every later start then skipped the step and
 * every query on the missing tables failed. A version number has to mean "this
 * step ran", which only the step can know.
 */
async function stamp(db: SQLiteDatabase, version: number): Promise<void> {
  await db.execAsync(`PRAGMA user_version = ${version}`);
}

/**
 * The pull model's last fit (ScoreProvider), kept so a start does not fit
 * again. Derived from the account's rows, so signing out forgets it
 * (stateSync.ts `clearState`).
 */
export const PULL_FIT_KEY = 'pull_fit';

/**
 * Where a title's recommendation label changes step (lib/RecommendProvider.tsx):
 * the cut-offs last placed over the titles you have not touched, kept so a
 * start draws the same seals before the catalog copy is gone through again.
 * Yours, so a sign-out forgets it (lib/stateSync.ts `clearState`).
 */
export const REC_TITLE_CUTS_KEY = 'rec_title_cuts';

/**
 * Your own gains (fandexScore.ts `fitGains`), fitted after every rebuild and
 * kept so the next start scores with them from the first frame. Derived from
 * the account's ratings, so signing out forgets it (stateSync.ts `clearState`).
 */
export const OWN_GAINS_KEY = 'own_gains';

/**
 * The same gains under the account they were fitted for, which signing out
 * keeps: signing back in then scores with them from the first rebuild, where
 * the shared ones made Home reshuffle a minute later (Nils, 2026-11-07). Two
 * numbers, no title or rating. Deleting the account removes its row
 * (AuthProvider `deleteAccount`).
 */
export const ownGainsAccountKey = (userId: string) => `own_gains:${userId}`;

/**
 * Titles whose play this device sent to Trakt while the save to Fandex after it
 * failed (itemActions.ts `rateItem`): a retry reads it and does not send the
 * play again. The account's, so a sign-out forgets it (stateSync.ts `clearState`).
 */
export const TRAKT_PLAYS_SENT_KEY = 'trakt_plays_sent';

/**
 * The Recommended rail last drawn (useHomeRails.ts), shown on the next start
 * while the catalog copy is scored again: that pass is 3.5 s on the Pixel 8,
 * and Home drew an empty rail all that time (2026-12-05). Only for the same
 * six-hour slot, types and size, which draw the same rail. The account's, so a
 * sign-out forgets it (stateSync.ts `clearState`).
 */
export const KEPT_RECOMMENDED_KEY = 'kept_recommended';
/**
 * The catalog copy's scores as last worked out (CandidatePoolProvider.tsx), with
 * what they were worked out from: the profile's fingerprint and the copy's. A
 * start that changes neither reads them back instead of scoring every title
 * again, which was 3.3 s of the phone's one thread on each start (2026-12-13).
 * The account's, so a sign-out forgets it (stateSync.ts `clearState`).
 */
export const KEPT_POOL_KEY = 'kept_pool';
/** The score's check against your own ratings (ScoreProvider.tsx), kept under the profile's fingerprint the same way. The account's. */
export const KEPT_CALIBRATION_KEY = 'kept_calibration';

/** What the catalog copy's scores depend on besides the profile: how many titles it holds and the size of their facets. One pass, no row parsed. */
export async function catalogFacetsPrint(db: SQLiteDatabase): Promise<string> {
  const row = await db.getFirstAsync<{ n: number; f: number | null }>('SELECT COUNT(*) AS n, SUM(LENGTH(facets)) AS f FROM catalog');
  return `${row?.n ?? 0}.${row?.f ?? 0}`;
}

export async function getMeta(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setMeta(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

// ── Catalog reads ────────────────────────────────────────────────────────────

export interface CatalogRow {
  id: string;
  type: MediaType;
  title: string;
  slug: string | null;
  poster_url: string | null;
  release_date: string | null;
  /** The worldwide date, where the query read it; `release_date` is the device country's. */
  world_date?: string | null;
  year: number | null;
  community_score: number | null;
  community_votes: number;
  /** 1 for a DLC, bundle, mod, season or pack (the vector's `addon`), else null. */
  addon?: number | null;
  /** Its provider ids, "source:sourceId" apart by spaces, where the query read them (`PROVIDER_LINKS_COLUMN`). */
  links?: string | null;
}

const CARD_COLUMNS = `id, type, title, slug, poster_url, release_date, world_date, year, community_score, community_votes, json_extract(vector, '$.addon') AS addon, ${PROVIDER_LINKS_COLUMN}`;

/** Which of these ids the catalog copy holds. */
export async function catalogHas(db: SQLiteDatabase, ids: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const rows = await db.getAllAsync<{ id: string }>(`SELECT id FROM catalog WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk);
    for (const r of rows) out.add(r.id);
  }
  return out;
}

export async function catalogCount(db: SQLiteDatabase): Promise<number> {
  return (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM catalog'))?.n ?? 0;
}

export async function catalogCounts(db: SQLiteDatabase): Promise<Record<string, number>> {
  const rows = await db.getAllAsync<{ type: string; n: number }>('SELECT type, COUNT(*) n FROM catalog GROUP BY type');
  return Object.fromEntries(rows.map((r) => [r.type, r.n]));
}

/** The pool, most-voted first. "Popularity" in Fandex IS the vote count. */
export async function browseCatalog(
  db: SQLiteDatabase,
  type: string | null,
  limit: number,
  offset: number,
): Promise<CatalogRow[]> {
  return type
    ? db.getAllAsync<CatalogRow>(
        `SELECT ${CARD_COLUMNS} FROM catalog WHERE type = ? ORDER BY community_votes DESC, id LIMIT ? OFFSET ?`,
        [type, limit, offset],
      )
    : db.getAllAsync<CatalogRow>(
        `SELECT ${CARD_COLUMNS} FROM catalog ORDER BY community_votes DESC, id LIMIT ? OFFSET ?`,
        [limit, offset],
      );
}

// ── Your rows ────────────────────────────────────────────────────────────────

export interface ShelfRow extends CatalogRow {
  /** Your score, 0-10: the average across the providers that hold one. Null when unrated. */
  rating: number | null;
  /** Unix seconds: when the title was first added, on any provider. */
  added_at: number;
  /** watched | played | owned, as one of the providers holding the title reports it. */
  status: string | null;
  /** Comma-separated providers that hold this title for you. */
  sources: string;
}

export type ShelfSort = 'added' | 'rating' | 'title';

/**
 * A relation's titles, one row per title however many providers hold it.
 *
 * The same folding the site's `user_library` view did: the rating is the
 * AVERAGE of the per-provider ratings above zero, the added date is the
 * EARLIEST. A title in the state rows that the device's catalog copy does not
 * hold yet is left out rather than shown as a blank row; the next catalog sync
 * brings it in, because writing state for a title puts it in the pool.
 */
export async function shelf(
  db: SQLiteDatabase,
  relation: 'library' | 'wishlist',
  type: string | null,
  sort: ShelfSort,
  limit: number,
  offset: number,
): Promise<ShelfRow[]> {
  const order =
    sort === 'rating' ? 'rating IS NULL, rating DESC, c.community_votes DESC'
    : sort === 'title' ? 'c.norm_title'
    : 'added_at DESC';
  return db.getAllAsync<ShelfRow>(
    `SELECT c.id, c.type, c.title, c.slug, c.poster_url, c.release_date, c.year, c.community_score, c.community_votes,
            ROUND(AVG(CASE WHEN s.rating > 0 THEN s.rating END), 1) AS rating,
            MIN(s.added_at) AS added_at,
            MAX(s.status) AS status,
            GROUP_CONCAT(s.source) AS sources
       FROM item_state s JOIN catalog c ON c.id = s.media_item_id
      WHERE s.relation = ? ${type ? 'AND c.type = ?' : ''}
      GROUP BY c.id
      ORDER BY ${order}, c.id
      LIMIT ? OFFSET ?`,
    type ? [relation, type, limit, offset] : [relation, limit, offset],
  );
}

export async function shelfCounts(db: SQLiteDatabase): Promise<{ library: number; wishlist: number; missing: number }> {
  const rows = await db.getAllAsync<{ relation: string; n: number; held: number }>(
    `SELECT s.relation, COUNT(DISTINCT s.media_item_id) n,
            COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN s.media_item_id END) held
       FROM item_state s LEFT JOIN catalog c ON c.id = s.media_item_id
      WHERE s.relation IN ('library', 'wishlist')
      GROUP BY s.relation`,
  );
  const by = Object.fromEntries(rows.map((r) => [r.relation, r]));
  return {
    library: by.library?.held ?? 0,
    wishlist: by.wishlist?.held ?? 0,
    // Titles you hold that the catalog copy has not caught up with.
    missing: rows.reduce((n, r) => n + (r.n - r.held), 0),
  };
}

/** Everything this device knows about your relationship to one title. */
let writes: Promise<unknown> = Promise.resolve();

/**
 * A write transaction, one at a time.
 *
 * expo-sqlite's `withTransactionAsync` is a BEGIN and a COMMIT on the one shared
 * connection, with nothing stopping a second caller from starting in between.
 * The catalog download and the pull of your rows both use one, and when they
 * overlap the second BEGIN fails, its ROLLBACK cancels the FIRST caller's work,
 * and that one then fails with "cannot rollback - no transaction is active".
 * On the screen that was "Could not refresh your library" over 0 titles, in any
 * tab that was still downloading the catalog. Every transaction goes through
 * here, so they queue instead.
 */
export function inTransaction(db: SQLiteDatabase, task: () => Promise<void>): Promise<void> {
  const run = writes.then(() => db.withTransactionAsync(task));
  writes = run.catch(() => undefined);
  return run;
}

export async function itemStateFor(db: SQLiteDatabase, id: string): Promise<{
  inLibrary: boolean; inWishlist: boolean; rating: number | null; status: string | null;
  /** Which accounts report the status ("watched on Trakt"). */
  statusSources: string[];
  /** Each account's own rating, for the breakdown under the stars. */
  ratings: { source: string; rating: number }[];
  /** Unix seconds: when it was rated, else watched. */
  reviewedAt: number | null;
  review: string | null;
}> {
  const rows = await db.getAllAsync<{ source: string; relation: string; rating: number | null; status: string | null; review: string | null; reviewed_at: number | null }>(
    'SELECT source, relation, rating, status, review, reviewed_at FROM item_state WHERE media_item_id = ?',
    [id],
  );
  const library = rows.filter((r) => r.relation === 'library');
  const ratings = library.filter((r) => r.rating != null && r.rating > 0).map((r) => ({ source: r.source, rating: r.rating as number }));
  const status = library.find((r) => r.status)?.status ?? null;
  return {
    inLibrary: library.length > 0,
    inWishlist: rows.some((r) => r.relation === 'wishlist'),
    rating: ratings.length ? Math.round((ratings.reduce((a, r) => a + r.rating, 0) / ratings.length) * 10) / 10 : null,
    status,
    statusSources: status ? library.filter((r) => r.status === status).map((r) => r.source) : [],
    ratings,
    reviewedAt: library.reduce<number | null>((max, r) => (r.reviewed_at != null && (max == null || r.reviewed_at > max) ? r.reviewed_at : max), null),
    review: library.find((r) => r.review)?.review ?? null,
  };
}

/**
 * Titles containing the term, on the device, no network. An exact title match
 * comes first whatever its vote count (the site's rule, decided 2026-09-02),
 * then titles that start with the term, then the rest by votes.
 */
export async function searchCatalog(db: SQLiteDatabase, normTerm: string, limit = 20): Promise<CatalogRow[]> {
  if (!normTerm) return [];
  // LIKE wildcards in the user's own text would match everything.
  const escaped = normTerm.replace(/[\\%_]/g, (c) => `\\${c}`);
  return db.getAllAsync<CatalogRow>(
    `SELECT ${CARD_COLUMNS} FROM catalog
      WHERE norm_title LIKE ? ESCAPE '\\'
      ORDER BY (norm_title = ?) DESC, (norm_title LIKE ? ESCAPE '\\') DESC, community_votes DESC, id
      LIMIT ?`,
    [`%${escaped}%`, normTerm, `${escaped}%`, limit],
  );
}

/** These titles as cards, in no particular order. A title the copy does not hold is absent. */
export async function catalogCardsById(db: SQLiteDatabase, ids: string[]): Promise<CatalogRow[]> {
  const out: CatalogRow[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    out.push(...await db.getAllAsync<CatalogRow>(`SELECT ${CARD_COLUMNS} FROM catalog WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk));
  }
  return out;
}

/**
 * Every title you picked (your library, your wishlist), with whether you hold it and the rating you gave:
 * the average of the per-provider scores above zero, as the Library list reads it.
 */
export async function pickStates(db: SQLiteDatabase): Promise<Map<string, { held: boolean; rating: number | null }>> {
  const rows = await db.getAllAsync<{ id: string; held: number; rating: number | null }>(
    `SELECT media_item_id AS id, MAX(CASE WHEN relation = 'library' THEN 1 ELSE 0 END) AS held,
            AVG(CASE WHEN relation = 'library' AND rating > 0 THEN rating END) AS rating
       FROM item_state WHERE relation IN ('library', 'wishlist') GROUP BY media_item_id`,
  );
  return new Map(rows.map((r) => [r.id, { held: !!r.held, rating: r.rating }]));
}

/**
 * Every title on the device, as cards. A few hundred kilobytes for the whole
 * pool, which is what lets Search filter and sort it without paging: a filter
 * over one page of a list only finds what has already been scrolled past.
 */
export async function catalogCards(db: SQLiteDatabase): Promise<CatalogRow[]> {
  return db.getAllAsync<CatalogRow>(`SELECT ${CARD_COLUMNS} FROM catalog`);
}

/**
 * What "Recommended for you" may choose from: every title the catalog copy
 * holds that is not in your library (watched, played or read). A wishlisted
 * title stays: being recommended what you already want is confirmation, not
 * noise, up to two a rail (lib/homeFeed.ts). What you hid is taken out by the
 * caller (lib/hidden.ts). A DLC, bundle or pack is not a recommendation.
 */
export async function catalogCandidates(db: SQLiteDatabase): Promise<CatalogRow[]> {
  return db.getAllAsync<CatalogRow>(
    `SELECT ${CARD_COLUMNS} FROM catalog c
      WHERE NOT EXISTS (SELECT 1 FROM item_state s WHERE s.media_item_id = c.id AND s.relation = 'library')
        AND json_extract(c.vector, '$.addon') IS NULL`,
  );
}
