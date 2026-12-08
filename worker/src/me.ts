// "Your rows": the per-user state a signed-in client reads and writes.
//
// The client is the one that talks to Trakt and TMDB now, so it is also the one
// that knows what a sync found. It writes the RESULT here, and this is the only
// place it is kept across devices. Game ratings and wishlists have no provider
// home at all, which is the reason accounts exist (docs/app-plan.md).
//
// ⚠️ THE PRUNE INVARIANT LIVES ON THE CLIENT NOW. This API takes explicit
// upserts and explicit deletes and never infers one from the other: there is no
// "replace everything from source X" call. A sync that failed half way sends
// nothing, and nothing is deleted. A server-side replace would turn a client's
// failed pull into a wiped library, which is the bug the invariant is about.
//
// Rows travel to SQLite as ONE JSON parameter and are expanded there with
// json_each. A statement may bind at most 100 values and an invocation may run
// at most 50 queries, so a row-per-statement write would cap a request at a few
// dozen rows.

import { normalizeCountry } from "@/lib/countries";
import { capFrom, refund, spend, spendOrGiveBack } from "./budget";
import { first, run } from "./d1";
import type { Env } from "./env";
import { addToPoolCountSql, dropStateCounts, type StateKind } from "./keptCounts";

export const MAX_ROWS_PER_WRITE = 2000;
export const STATE_PAGE_DEFAULT = 3000;
export const STATE_PAGE_MAX = 4000;
/** User-state row writes allowed per UTC day, across everyone. See budget.ts. */
export const DEFAULT_DAILY_USER_WRITE_CAP = 40_000;
/**
 * One account's share of that. Room for a first Trakt sync of a large library
 * (the biggest account holds ~12,400 episode rows), and less than half the
 * global cap, so one account can never leave the rest with nothing.
 */
export const DEFAULT_DAILY_USER_WRITE_CAP_PER_USER = 15_000;
/**
 * Rows one account may READ from its own state in a UTC day (audit D2): the
 * paged item and episode pulls, hidden titles, follows, counts and the export.
 * The largest library on 2026-12-08 was 2,832 item rows and 13,596 episode
 * rows, so this is about twelve full pulls of it; an ordinary start reads only
 * the counts. Without it a loop on the pull could spend the 5 million rows a
 * day D1 allows everybody. `DAILY_USER_READ_CAP_PER_USER` overrides it.
 */
export const DEFAULT_DAILY_USER_READ_CAP_PER_USER = 200_000;
/**
 * New titles one account may put into the shared pool in a UTC day (audit
 * D11). The largest library held 2,832 titles on 2026-12-08, so a first import
 * of it fits. `DAILY_PROMOTIONS_PER_USER` overrides it.
 */
export const DEFAULT_DAILY_PROMOTIONS_PER_USER = 5_000;

/** Where a state read reports how many rows it answered with, for the account's read allowance. */
export interface RowsOut { n: number }

const RELATIONS = new Set(["wishlist", "library", "ignored"]);
const SOURCES = new Set(["trakt", "tmdb", "steam", "rawg", "igdb", "letterboxd", "local", "openlibrary", "hardcover", "bgg"]);
const MEDIA_TYPES = new Set(["game", "movie", "show", "book", "boardgame"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class BadRequest extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequest";
  }
}

// ── Profile and preferences ──────────────────────────────────────────────────

export async function profileJson(db: D1Database, userId: string): Promise<string | null> {
  const [user, identities] = await db.batch<{ j: string | null }>([
    db.prepare(
      `SELECT json_object('id', id, 'createdAt', created_at, 'country', country,
              'platforms', CASE WHEN json_valid(platforms) THEN json(platforms) END,
              'mediaTypes', CASE WHEN json_valid(media_types) THEN json(media_types) END) j
         FROM users WHERE id = ?`,
    ).bind(userId),
    db.prepare(
      `SELECT json_group_array(json_object('provider', provider, 'displayName', display_name, 'avatarUrl', avatar_url)) j
         FROM (SELECT provider, display_name, avatar_url FROM user_identities WHERE user_id = ? ORDER BY created_at)`,
    ).bind(userId),
  ]);
  const u = user.results?.[0]?.j;
  if (!u) return null;
  return `{"user":${u},"identities":${identities.results?.[0]?.j ?? "[]"}}`;
}

export interface PrefsPatch {
  country?: string | null;
  platforms?: string[] | null;
  mediaTypes?: string[] | null;
}

/**
 * Validate a preferences patch. A key that is ABSENT is left alone; a key that
 * is null clears the preference, which means "not configured" and yields
 * everything. "Owns nothing" and "uses no media type" are deliberately
 * inexpressible: an empty list is stored as null.
 *
 * ⚠️ These are DISPLAY preferences. They filter what a person sees and must
 * never reach a sync, a snapshot or the Fandex Score. Nothing server-side reads
 * them; they are stored so every device shows the same thing.
 */
export function parsePrefs(body: unknown): PrefsPatch {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequest("Expected an object");
  const b = body as Record<string, unknown>;
  const out: PrefsPatch = {};

  if ("country" in b) {
    if (b.country === null) out.country = null;
    else {
      const c = typeof b.country === "string" ? normalizeCountry(b.country) : null;
      if (!c) throw new BadRequest("Unsupported country");
      out.country = c;
    }
  }
  if ("platforms" in b) {
    if (b.platforms === null) out.platforms = null;
    else {
      if (!Array.isArray(b.platforms) || b.platforms.length > 300) throw new BadRequest("platforms must be a list");
      const list = b.platforms.filter((p): p is string => typeof p === "string" && p.length > 0 && p.length <= 80);
      if (list.length !== b.platforms.length) throw new BadRequest("platforms must be short strings");
      out.platforms = list.length ? [...new Set(list)] : null;
    }
  }
  if ("mediaTypes" in b) {
    if (b.mediaTypes === null) out.mediaTypes = null;
    else {
      if (!Array.isArray(b.mediaTypes)) throw new BadRequest("mediaTypes must be a list");
      const list = b.mediaTypes.filter((t): t is string => typeof t === "string" && MEDIA_TYPES.has(t));
      if (list.length !== b.mediaTypes.length) throw new BadRequest("Unknown media type");
      out.mediaTypes = list.length ? [...new Set(list)] : null;
    }
  }
  return out;
}

export async function writePrefs(db: D1Database, userId: string, patch: PrefsPatch): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [];
  if ("country" in patch) { sets.push("country = ?"); params.push(patch.country); }
  if ("platforms" in patch) { sets.push("platforms = ?"); params.push(patch.platforms ? JSON.stringify(patch.platforms) : null); }
  if ("mediaTypes" in patch) { sets.push("media_types = ?"); params.push(patch.mediaTypes ? JSON.stringify(patch.mediaTypes) : null); }
  if (!sets.length) return;
  await run(db, `UPDATE users SET ${sets.join(", ")} WHERE id = ?`, [...params, userId]);
}

// ── Reading state ────────────────────────────────────────────────────────────

function pageLimit(raw: string | null): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.min(STATE_PAGE_MAX, Math.floor(n)) : STATE_PAGE_DEFAULT;
}

/**
 * One page of the user's item state, in primary-key order, as a JSON string.
 * A page shorter than `limit` is the last. The cursor is the key of the last
 * row the client received, which it already holds.
 */
export async function itemStateJson(db: D1Database, userId: string, q: URLSearchParams, rows?: RowsOut): Promise<string> {
  const limit = pageLimit(q.get("limit"));
  const row = await first<{ j: string | null; n: number }>(
    db,
    `SELECT json_group_array(json_object('mediaItemId', media_item_id, 'source', source, 'relation', relation,
            'status', status, 'rating', rating, 'review', review, 'reviewedAt', reviewed_at,
            'addedAt', added_at, 'updatedAt', updated_at)) j, COUNT(*) n
       FROM (SELECT * FROM user_item_state
              WHERE user_id = ?1 AND (media_item_id, source, relation) > (?2, ?3, ?4)
              ORDER BY media_item_id, source, relation
              LIMIT ?5)`,
    [userId, q.get("afterItem") ?? "", q.get("afterSource") ?? "", q.get("afterRelation") ?? "", limit],
  );
  if (rows) rows.n = row?.n ?? 0;
  return `{"rows":${row?.j ?? "[]"},"limit":${limit},"done":${(row?.n ?? 0) < limit}}`;
}

export async function episodeStateJson(db: D1Database, userId: string, q: URLSearchParams, rows?: RowsOut): Promise<string> {
  const limit = pageLimit(q.get("limit"));
  const afterSeason = Number(q.get("afterSeason") ?? -1);
  const afterEpisode = Number(q.get("afterEpisode") ?? -1);
  const row = await first<{ j: string | null; n: number }>(
    db,
    `SELECT json_group_array(json_object('mediaItemId', media_item_id, 'season', season_number,
            'episode', episode_number, 'watchedAt', watched_at,
            'sources', CASE WHEN json_valid(sources) THEN json(sources) ELSE json('[]') END)) j, COUNT(*) n
       FROM (SELECT * FROM user_episode_state
              WHERE user_id = ?1 AND (media_item_id, season_number, episode_number) > (?2, ?3, ?4)
              ORDER BY media_item_id, season_number, episode_number
              LIMIT ?5)`,
    [userId, q.get("afterItem") ?? "", Number.isFinite(afterSeason) ? afterSeason : -1,
     Number.isFinite(afterEpisode) ? afterEpisode : -1, limit],
  );
  if (rows) rows.n = row?.n ?? 0;
  return `{"rows":${row?.j ?? "[]"},"limit":${limit},"done":${(row?.n ?? 0) < limit}}`;
}

export async function hiddenJson(db: D1Database, userId: string, rows?: RowsOut): Promise<string> {
  const row = await first<{ j: string | null; n: number }>(
    db,
    `SELECT json_group_array(json_object('mediaItemId', media_item_id, 'hiddenAt', hidden_at)) j, COUNT(*) n
       FROM (SELECT media_item_id, hidden_at FROM user_hidden_items WHERE user_id = ? ORDER BY hidden_at DESC LIMIT 5000)`,
    [userId],
  );
  if (rows) rows.n = row?.n ?? 0;
  return `{"rows":${row?.j ?? "[]"}}`;
}

/** What you follow or avoid (migration 0007), as the device's sync pulls it. */
export async function followsJson(db: D1Database, userId: string, rows?: RowsOut): Promise<string> {
  const row = await first<{ j: string | null; n: number }>(
    db,
    `SELECT json_group_array(json_object('facetId', facet_id, 'mode', mode, 'label', label, 'followedAt', followed_at)) j, COUNT(*) n
       FROM (SELECT facet_id, mode, label, followed_at FROM user_facet_follows WHERE user_id = ? ORDER BY followed_at DESC LIMIT 5000)`,
    [userId],
  );
  if (rows) rows.n = row?.n ?? 0;
  return `{"rows":${row?.j ?? "[]"}}`;
}

/**
 * How many follows a user holds and when the newest changed, for the counts
 * the device compares before a pull. Counted live: the table holds a handful
 * of rows per user, so a kept count (keptCounts.ts) would cost more than it saves.
 */
export async function followsCount(db: D1Database, userId: string): Promise<{ follows: number; followsUpdatedAt: number }> {
  const row = await first<{ n: number; newest: number | null }>(db, "SELECT COUNT(*) n, MAX(followed_at) newest FROM user_facet_follows WHERE user_id = ?", [userId]);
  return { follows: row?.n ?? 0, followsUpdatedAt: row?.newest ?? 0 };
}

// ── Writing state ────────────────────────────────────────────────────────────

interface ItemKey { mediaItemId: string; source: string; relation: string }
interface ItemRow extends ItemKey {
  status: string | null;
  rating: number | null;
  review: string | null;
  reviewedAt: number | null;
  addedAt: number | null;
}
interface EpisodeKey { mediaItemId: string; season: number; episode: number }
interface EpisodeRow extends EpisodeKey {
  watchedAt: number | null;
  sources: string;
}

/** A follow or an avoid of a tag, person, studio or franchise, by the score's facet id (migration 0007). */
interface FollowRow { facetId: string; mode: "follow" | "avoid"; label: string }

export interface StateWrite {
  itemUpserts: ItemRow[];
  itemDeletes: ItemKey[];
  episodeUpserts: EpisodeRow[];
  episodeDeletes: EpisodeKey[];
  hide: string[];
  unhide: string[];
  followSets: FollowRow[];
  followRemoves: string[];
}

const list = (v: unknown, name: string): unknown[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new BadRequest(`${name} must be a list`);
  return v;
};
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const uuid = (v: unknown, name: string): string => {
  if (typeof v !== "string" || !UUID.test(v)) throw new BadRequest(`${name} must be an item id`);
  return v.toLowerCase();
};
const optInt = (v: unknown, name: string): number | null => {
  if (v === undefined || v === null) return null;
  if (typeof v !== "number" || !Number.isFinite(v)) throw new BadRequest(`${name} must be a number`);
  return Math.floor(v);
};
const smallInt = (v: unknown, name: string): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 100_000) throw new BadRequest(`${name} must be a whole number`);
  return v;
};

function itemKey(v: unknown): ItemKey {
  if (!isObj(v)) throw new BadRequest("Each item row must be an object");
  const source = v.source;
  const relation = v.relation;
  if (typeof source !== "string" || !SOURCES.has(source)) throw new BadRequest("Unknown source");
  if (typeof relation !== "string" || !RELATIONS.has(relation)) throw new BadRequest("Unknown relation");
  return { mediaItemId: uuid(v.mediaItemId, "mediaItemId"), source, relation };
}

function itemRow(v: unknown): ItemRow {
  const key = itemKey(v);
  const o = v as Record<string, unknown>;
  let rating: number | null = null;
  if (o.rating !== undefined && o.rating !== null) {
    // 0-10, the scale every provider's score is stored on.
    if (typeof o.rating !== "number" || !Number.isFinite(o.rating) || o.rating < 0 || o.rating > 10) {
      throw new BadRequest("rating must be between 0 and 10");
    }
    rating = o.rating;
  }
  const text = (x: unknown, name: string, max: number): string | null => {
    if (x === undefined || x === null) return null;
    if (typeof x !== "string" || x.length > max) throw new BadRequest(`${name} is too long`);
    return x;
  };
  return {
    ...key,
    status: text(o.status, "status", 40),
    rating,
    review: text(o.review, "review", 20_000),
    reviewedAt: optInt(o.reviewedAt, "reviewedAt"),
    addedAt: optInt(o.addedAt, "addedAt"),
  };
}

function episodeKey(v: unknown): EpisodeKey {
  if (!isObj(v)) throw new BadRequest("Each episode row must be an object");
  return {
    mediaItemId: uuid(v.mediaItemId, "mediaItemId"),
    season: smallInt(v.season, "season"),
    episode: smallInt(v.episode, "episode"),
  };
}

function episodeRow(v: unknown): EpisodeRow {
  const key = episodeKey(v);
  const o = v as Record<string, unknown>;
  const sources = o.sources === undefined || o.sources === null ? ["local"] : o.sources;
  if (!Array.isArray(sources) || sources.length > 8 || !sources.every((s) => typeof s === "string" && SOURCES.has(s))) {
    throw new BadRequest("sources must be a list of known sources");
  }
  return { ...key, watchedAt: optInt(o.watchedAt, "watchedAt"), sources: JSON.stringify(sources) };
}

/** Validate a state write. Throws BadRequest; never partially accepts. */
export function parseStateWrite(body: unknown): StateWrite {
  if (!isObj(body)) throw new BadRequest("Expected an object");
  const items = isObj(body.items) ? body.items : {};
  const episodes = isObj(body.episodes) ? body.episodes : {};
  const hidden = isObj(body.hidden) ? body.hidden : {};
  const follows = isObj(body.follows) ? body.follows : {};

  const w: StateWrite = {
    itemUpserts: list(items.upsert, "items.upsert").map(itemRow),
    itemDeletes: list(items.delete, "items.delete").map(itemKey),
    episodeUpserts: list(episodes.upsert, "episodes.upsert").map(episodeRow),
    episodeDeletes: list(episodes.delete, "episodes.delete").map(episodeKey),
    hide: list(hidden.add, "hidden.add").map((v) => uuid(v, "hidden.add")),
    unhide: list(hidden.remove, "hidden.remove").map((v) => uuid(v, "hidden.remove")),
    followSets: list(follows.set, "follows.set").map(followRow),
    followRemoves: list(follows.remove, "follows.remove").map((v) => facetIdOf(v, "follows.remove")),
  };
  const total = stateWriteSize(w);
  if (total === 0) throw new BadRequest("Nothing to write");
  if (total > MAX_ROWS_PER_WRITE) throw new BadRequest(`At most ${MAX_ROWS_PER_WRITE} rows per request`);
  return w;
}

/** A facet id as the score keys one: `kind|role|key`, a known kind, a role of letters, a key that is not blank. */
const FACET_ID = /^(tag|person|company|ip)\|[a-z_]{0,32}\|.{1,200}$/;
function facetIdOf(v: unknown, name: string): string {
  if (typeof v !== "string" || !FACET_ID.test(v)) throw new BadRequest(`${name} must be a facet id`);
  return v;
}
function followRow(v: unknown): FollowRow {
  if (!isObj(v)) throw new BadRequest("Each follow must be an object");
  if (v.mode !== "follow" && v.mode !== "avoid") throw new BadRequest("mode must be follow or avoid");
  if (typeof v.label !== "string" || !v.label.trim() || v.label.length > 200) throw new BadRequest("label is required");
  return { facetId: facetIdOf(v.facetId, "follows.set.facetId"), mode: v.mode, label: v.label.trim() };
}

export function stateWriteSize(w: StateWrite): number {
  // Rows, plus the text they carry. A review may be 20,000 characters, and
  // counted as one row each, reviews were a way to fill the database's 500 MB
  // in minutes, which does not reset at midnight (audit, 2026-11-22). A review
  // costs one more unit per REVIEW_CHARS_PER_UNIT characters.
  const reviewChars = w.itemUpserts.reduce((n, row) => n + (row.review?.length ?? 0), 0);
  return w.itemUpserts.length + w.itemDeletes.length + w.episodeUpserts.length +
    w.episodeDeletes.length + w.hide.length + w.unhide.length + w.followSets.length + w.followRemoves.length +
    Math.ceil(reviewChars / REVIEW_CHARS_PER_UNIT);
}
/** A save of at most this many units is a small one: a rating, a tick, a hide. Anything bigger is a sync or an import. */
export const SMALL_SAVE_MAX_UNITS = 10;
/** Units all small saves together may spend per UTC day. */
export const DEFAULT_DAILY_SMALL_SAVES_CAP = 15_000;
/** Units one account's small saves may spend per UTC day: a thousand ratings and ticks. */
export const DEFAULT_DAILY_SMALL_SAVES_PER_USER = 1_000;
/** How much review text costs as much as one row, against the day's writes. */
export const REVIEW_CHARS_PER_UNIT = 200;

/** The titles of an item write that nobody has acted on before. `?1` is the rows, as JSON. */
const NOT_YET_IN_POOL = "browsed = 1 AND id IN (SELECT j.value ->> 'mediaItemId' FROM json_each(?1) j)";

export type StateWriteResult =
  | { ok: true; applied: Record<string, number>; skipped: number }
  | { ok: false; reason: "budget" };

/**
 * Apply a validated state write. One batch, so a request applies whole or not
 * at all.
 *
 * A row naming an item the catalog does not hold is SKIPPED, not an error: the
 * client resolves a title before it writes state for it, so a miss means a
 * stale id, and failing two thousand good rows over one stale one would make
 * every sync fragile. `skipped` reports how many, so the client can tell.
 */
export async function applyStateWrite(env: Env, userId: string, w: StateWrite): Promise<StateWriteResult> {
  const db = env.DB;
  const size = stateWriteSize(w);
  // The kinds this write was charged to, so what it did not write goes back.
  const charged: string[] = size <= SMALL_SAVE_MAX_UNITS
    ? [`small_saves:${userId}`, "small_saves"]
    : [`user_writes:${userId}`, "user_writes"];
  if (size <= SMALL_SAVE_MAX_UNITS) {
    // A rating, a tick, a hide, a follow: what a person does by hand. These
    // have a budget of their own, so the imports of a busy day cannot stop
    // them. In the rehearsal of a launch hour (2026-11-22) a dozen Trakt
    // imports spent the shared cap and every rating after that was refused.
    // Counted in rows like the other, so splitting an import into small
    // saves buys nothing: the day's small saves are bounded too.
    if (!(await spend(db, `small_saves:${userId}`, capFrom(env.DAILY_SMALL_SAVES_PER_USER, DEFAULT_DAILY_SMALL_SAVES_PER_USER), size))) {
      return { ok: false, reason: "budget" };
    }
    if (!(await spend(db, "small_saves", capFrom(env.DAILY_SMALL_SAVES_CAP, DEFAULT_DAILY_SMALL_SAVES_CAP), size))) {
      return { ok: false, reason: "budget" };
    }
  } else {
    // The account's own share first. Without it one account could spend the
    // whole day's cap in twenty full writes and leave everybody else a 503.
    if (!(await spend(db, `user_writes:${userId}`, capFrom(env.DAILY_USER_WRITE_CAP_PER_USER, DEFAULT_DAILY_USER_WRITE_CAP_PER_USER), size))) {
      return { ok: false, reason: "budget" };
    }
    if (!(await spend(db, "user_writes", capFrom(env.DAILY_USER_WRITE_CAP, DEFAULT_DAILY_USER_WRITE_CAP), size))) {
      return { ok: false, reason: "budget" };
    }
  }

  const statements: { name: string; stmt: D1PreparedStatement; sent: number }[] = [];
  // Bookkeeping that rides in the same batch and is not part of what the write
  // reports: the kept counts this write makes untrue (keptCounts.ts). `before`
  // runs ahead of the named statements and `after` behind them.
  const before: D1PreparedStatement[] = [];
  const touched: StateKind[] = [];
  if (w.itemUpserts.length || w.itemDeletes.length) touched.push("items");
  if (w.episodeUpserts.length || w.episodeDeletes.length) touched.push("episodes");
  if (w.hide.length || w.unhide.length) touched.push("hidden");
  const after = touched.length ? [dropStateCounts(db, userId, touched)] : [];

  if (w.itemDeletes.length) {
    statements.push({
      name: "itemsDeleted", sent: w.itemDeletes.length,
      stmt: db.prepare(
        `DELETE FROM user_item_state
          WHERE user_id = ?1 AND (media_item_id, source, relation) IN (
            SELECT j.value ->> 'mediaItemId', j.value ->> 'source', j.value ->> 'relation' FROM json_each(?2) j)`,
      ).bind(userId, JSON.stringify(w.itemDeletes)),
    });
  }
  if (w.itemUpserts.length) {
    const json = JSON.stringify(w.itemUpserts);
    statements.push({
      name: "itemsUpserted", sent: w.itemUpserts.length,
      // added_at: what the client says, else what the row already had, else now.
      // The client's value is the provider's own "added" time and is the truth
      // when present; a re-sync that omits it must not reset it to today.
      stmt: db.prepare(
        `INSERT INTO user_item_state
           (user_id, media_item_id, source, relation, status, rating, review, reviewed_at, added_at, updated_at)
         SELECT ?1, j.value ->> 'mediaItemId', j.value ->> 'source', j.value ->> 'relation',
                j.value ->> 'status', j.value ->> 'rating', j.value ->> 'review', j.value ->> 'reviewedAt',
                COALESCE(j.value ->> 'addedAt',
                         (SELECT x.added_at FROM user_item_state x
                           WHERE x.user_id = ?1 AND x.media_item_id = j.value ->> 'mediaItemId'
                             AND x.source = j.value ->> 'source' AND x.relation = j.value ->> 'relation'),
                         unixepoch()),
                unixepoch()
           FROM json_each(?2) j
          WHERE EXISTS (SELECT 1 FROM media_items mi WHERE mi.id = j.value ->> 'mediaItemId')
         ON CONFLICT(user_id, media_item_id, source, relation) DO UPDATE SET
           status = excluded.status, rating = excluded.rating, review = excluded.review,
           reviewed_at = excluded.reviewed_at, added_at = excluded.added_at, updated_at = excluded.updated_at`,
      ).bind(userId, json),
    });
    // Acting on a title is what puts it in the scoring pool. Bumping updated_at
    // is what makes the next delta sync carry it to every other device. One
    // account decides that for everybody, so it may do it for at most
    // DAILY_PROMOTIONS_PER_USER new titles a day (audit D11): room for the
    // first import of the largest library, and a bound on anybody filling the
    // pool. Past it the rows are still saved; the titles wait, and enter the
    // pool on a later write that names them.
    const promoting = (await first<{ n: number }>(db, `SELECT COUNT(*) n FROM media_items WHERE ${NOT_YET_IN_POOL}`, [json]))?.n ?? 0;
    // A refused promotion gives its units back, so a later, smaller one still fits.
    const mayPromote = promoting > 0
      && (await spendOrGiveBack(db, `promotions:${userId}`, capFrom(env.DAILY_PROMOTIONS_PER_USER, DEFAULT_DAILY_PROMOTIONS_PER_USER), promoting));
    if (mayPromote) {
      statements.push({
        name: "promoted", sent: 0,
        stmt: db.prepare(`UPDATE media_items SET browsed = 0, updated_at = unixepoch() WHERE ${NOT_YET_IN_POOL}`).bind(json),
      });
      // The pool is about to grow, so its kept size grows by the titles about to
      // be promoted, and only then: rating a film that is already in the pool
      // writes nothing here. It asks the promotion's own question, ahead of it,
      // while the answer is still "yes". ⚠️ A promotion that did not add to the
      // count would leave it too low, which is the one direction that is not
      // allowed (poolSize in keptCounts.ts).
      before.push(db.prepare(
        `${addToPoolCountSql(`SELECT COUNT(*) FROM media_items WHERE ${NOT_YET_IN_POOL}`)} AND EXISTS (SELECT 1 FROM media_items WHERE ${NOT_YET_IN_POOL})`,
      ).bind(json));
    }
  }
  if (w.episodeDeletes.length) {
    statements.push({
      name: "episodesDeleted", sent: w.episodeDeletes.length,
      stmt: db.prepare(
        `DELETE FROM user_episode_state
          WHERE user_id = ?1 AND (media_item_id, season_number, episode_number) IN (
            SELECT j.value ->> 'mediaItemId', j.value ->> 'season', j.value ->> 'episode' FROM json_each(?2) j)`,
      ).bind(userId, JSON.stringify(w.episodeDeletes)),
    });
  }
  if (w.episodeUpserts.length) {
    statements.push({
      name: "episodesUpserted", sent: w.episodeUpserts.length,
      stmt: db.prepare(
        `INSERT INTO user_episode_state
           (user_id, media_item_id, season_number, episode_number, watched_at, sources, updated_at)
         SELECT ?1, j.value ->> 'mediaItemId', j.value ->> 'season', j.value ->> 'episode',
                j.value ->> 'watchedAt', j.value ->> 'sources', unixepoch()
           FROM json_each(?2) j
          WHERE EXISTS (SELECT 1 FROM media_items mi WHERE mi.id = j.value ->> 'mediaItemId')
         ON CONFLICT(user_id, media_item_id, season_number, episode_number) DO UPDATE SET
           watched_at = excluded.watched_at, sources = excluded.sources, updated_at = excluded.updated_at`,
      ).bind(userId, JSON.stringify(w.episodeUpserts)),
    });
  }
  if (w.unhide.length) {
    statements.push({
      name: "unhidden", sent: w.unhide.length,
      stmt: db.prepare(
        `DELETE FROM user_hidden_items
          WHERE user_id = ?1 AND media_item_id IN (SELECT j.value FROM json_each(?2) j)`,
      ).bind(userId, JSON.stringify(w.unhide)),
    });
  }
  if (w.hide.length) {
    statements.push({
      name: "hidden", sent: w.hide.length,
      stmt: db.prepare(
        `INSERT OR IGNORE INTO user_hidden_items (user_id, media_item_id)
         SELECT ?1, j.value FROM json_each(?2) j
          WHERE EXISTS (SELECT 1 FROM media_items mi WHERE mi.id = j.value)`,
      ).bind(userId, JSON.stringify(w.hide)),
    });
  }
  // Follows are not among the kept counts: the device compares a live count (followsCount).
  if (w.followRemoves.length) {
    statements.push({
      name: "unfollowed", sent: w.followRemoves.length,
      stmt: db.prepare(
        `DELETE FROM user_facet_follows WHERE user_id = ?1 AND facet_id IN (SELECT j.value FROM json_each(?2) j)`,
      ).bind(userId, JSON.stringify(w.followRemoves)),
    });
  }
  if (w.followSets.length) {
    statements.push({
      name: "followed", sent: w.followSets.length,
      stmt: db.prepare(
        `INSERT INTO user_facet_follows (user_id, facet_id, mode, label, followed_at)
         SELECT ?1, j.value ->> 'facetId', j.value ->> 'mode', j.value ->> 'label', unixepoch() FROM json_each(?2) j
         WHERE true
         ON CONFLICT(user_id, facet_id) DO UPDATE SET mode = excluded.mode, label = excluded.label, followed_at = excluded.followed_at`,
      ).bind(userId, JSON.stringify(w.followSets)),
    });
  }

  const results = await db.batch([...before, ...statements.map((s) => s.stmt), ...after]);
  // `promoted` is answered even when the day's promotions were spent (D11).
  const applied: Record<string, number> = w.itemUpserts.length ? { promoted: 0 } : {};
  let skipped = 0;
  let unwritten = 0;
  statements.forEach((s, i) => {
    const n = results[before.length + i].meta.changes ?? 0;
    applied[s.name] = n;
    // Only the inserts can skip (an unknown item). A delete matching fewer rows
    // than it named is a row that was already gone, which is the outcome asked for.
    if (s.name === "itemsUpserted" || s.name === "episodesUpserted") skipped += Math.max(0, s.sent - n);
    unwritten += Math.max(0, s.sent - n);
  });
  // Charged up front, at what the request named; settled here at what it
  // wrote. Deletes of rows that never existed cost nothing (audit D7).
  if (unwritten > 0) await Promise.all(charged.map((kind) => refund(db, kind, unwritten)));
  return { ok: true, applied, skipped };
}
