// Votes on a title's tags (docs/community-votes.md, migration 0015).
//
//   a vote       PUT /v1/me/state {votes}      saved, counted and settled in one
//                                              batch; the answer has the counts
//   the result   item_corrections              applied to the title by the cron
//                                              (runCorrectionsStep), because a
//                                              derive is more CPU than a request has
//   the person   GET /v1/me/state/votes        their own votes, for the device
//   everybody    GET /v1/items/{id}/votes      counts only, never who
//
// THE RULE IS IN ONE PLACE, SETTLE_SQL: a tag is confirmed or removed once that
// side leads by VOTES_TO_CHANGE and holds two thirds of the votes, and goes back
// when the votes are level. A row an admin set ('hand') is never settled.
//
// Counts are always recounted from the votes, so a retry, a second device or an
// erased account cannot make them drift.

import { tagKey } from "@/lib/facets";
import { VOTES_TO_CHANGE, type TagState, type TagTally } from "@/lib/tagVotes";
import { capFrom, spend } from "./budget";
import { rederiveItem } from "./catalog/ingest";
import { all, stmt } from "./d1";
import type { Env } from "./env";
import { BadRequest, type RowsOut } from "./me";

/** Votes one account may cast or change in a UTC day. `DAILY_VOTES_PER_USER` overrides it. */
export const DEFAULT_DAILY_VOTES_PER_USER = 100;
/** And everybody together: about six row writes each, 15,000 of the 100,000 a day. A budget of its own, so votes never stop a rating. */
export const DEFAULT_DAILY_VOTES_CAP = 2_500;
/** Votes in one request. The app sends one; a request reads two title records a vote. */
export const MAX_VOTES_PER_WRITE = 10;
/** Votes in one page of a person's own. */
export const VOTES_PAGE = 2_000;

/** Voting is switched on with `TAG_VOTES=1` once the privacy policy names it. Read at call time. */
export const tagVotesOn = (env: Pick<Env, "TAG_VOTES">): boolean => env.TAG_VOTES === "1";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

// ── What a request asks for ──────────────────────────────────────────────────

export interface VoteWrite {
  mediaItemId: string;
  tag: string;
  /** Null takes the vote back. */
  vote: 1 | -1 | null;
  /** A title that carries the tag, when `mediaItemId` does not: how a tag is shown to exist (knownTags). */
  seenOn?: string;
}

function itemAndTag(v: unknown): { mediaItemId: string; tag: string } {
  if (!isObj(v)) throw new BadRequest("Each vote must be an object");
  if (typeof v.mediaItemId !== "string" || !UUID.test(v.mediaItemId)) throw new BadRequest("mediaItemId must be an item id");
  const tag = typeof v.tag === "string" ? tagKey(v.tag) : "";
  if (!tag || tag.length > 100) throw new BadRequest("tag is required");
  return { mediaItemId: v.mediaItemId.toLowerCase(), tag };
}

/** `{set: [{mediaItemId, tag, vote, seenOn?}], remove: [{mediaItemId, tag}]}`, or a refusal. */
export function parseVotes(body: unknown): VoteWrite[] {
  if (!isObj(body)) throw new BadRequest("votes must be an object");
  const set = body.set ?? [], remove = body.remove ?? [];
  if (!Array.isArray(set) || !Array.isArray(remove)) throw new BadRequest("votes.set and votes.remove must be lists");
  if (set.length + remove.length === 0) throw new BadRequest("Nothing to write");
  if (set.length + remove.length > MAX_VOTES_PER_WRITE) throw new BadRequest(`At most ${MAX_VOTES_PER_WRITE} votes per request`);
  return [
    ...remove.map((v): VoteWrite => ({ ...itemAndTag(v), vote: null })),
    ...set.map((v): VoteWrite => {
      const at = itemAndTag(v);
      const { vote, seenOn } = v as Record<string, unknown>;
      if (vote !== 1 && vote !== -1) throw new BadRequest("vote must be 1 or -1");
      if (seenOn !== undefined && (typeof seenOn !== "string" || !UUID.test(seenOn))) throw new BadRequest("seenOn must be an item id");
      return { ...at, vote, ...(seenOn ? { seenOn: seenOn.toLowerCase() } : {}) };
    }),
  ];
}

// ── Which tag is meant, and does it exist ────────────────────────────────────

/** A vote's tag as it is stored: the bundle's main key and the name a provider gives it. */
interface KnownTag { mediaItemId: string; tag: string; label: string }

/**
 * The stored tag of each ask, in order, or null where the title does not exist
 * or nothing carries the tag. Never free text: a name comes from a title's own
 * record (the one voted on, or `seenOn`) or from a vote that passed this
 * check before, never from the request.
 */
async function knownTags(db: D1Database, asks: { mediaItemId: string; tag: string; seenOn?: string }[]): Promise<(KnownTag | null)[]> {
  const json = JSON.stringify(asks);
  const [resolved, spellings, docs] = await db.batch([
    stmt(db,
      `WITH asks AS (
         SELECT j.key i, j.value ->> 'mediaItemId' item, COALESCE(a.canonical_key, j.value ->> 'tag') tag
           FROM json_each(?1) j LEFT JOIN tag_alias a ON a.alias_key = j.value ->> 'tag')
       SELECT i, tag, EXISTS (SELECT 1 FROM media_items m WHERE m.id = item) found,
              COALESCE((SELECT t.label FROM item_vote_tally t WHERE t.media_item_id = item AND t.kind = 'tag' AND t.tag_key = tag),
                       (SELECT c.label FROM item_corrections c WHERE c.media_item_id = item AND c.kind = 'tag' AND c.tag_key = tag)) label
         FROM asks ORDER BY i`, [json]),
    stmt(db,
      `SELECT canonical_key tag, alias_key alias FROM tag_alias WHERE canonical_key IN (
         SELECT COALESCE(a.canonical_key, j.value ->> 'tag') FROM json_each(?1) j LEFT JOIN tag_alias a ON a.alias_key = j.value ->> 'tag')`, [json]),
    stmt(db,
      `SELECT media_item_id id, json_extract(merged, '$.tags') tags, json_extract(merged, '$.keywords') keywords, facets
         FROM item_doc WHERE media_item_id IN (
           SELECT j.value ->> 'mediaItemId' FROM json_each(?1) j UNION SELECT j.value ->> 'seenOn' FROM json_each(?1) j)`, [json]),
  ]);
  const names = new Map<string, Map<string, string>>();
  for (const d of docs.results as { id: string; tags: string | null; keywords: string | null; facets: string }[]) {
    const own = new Map<string, string>();
    for (const f of JSON.parse(d.facets) as { kind: string; key: string; label: string }[]) if (f.kind === "tag") own.set(f.key, f.label);
    for (const raw of [d.tags, d.keywords]) for (const t of raw ? (JSON.parse(raw) as string[]) : []) if (!own.has(tagKey(t))) own.set(tagKey(t), t);
    names.set(d.id, own);
  }
  const aliases = new Map<string, string[]>();
  for (const a of spellings.results as { tag: string; alias: string }[]) aliases.set(a.tag, [...(aliases.get(a.tag) ?? []), a.alias]);

  return (resolved.results as { tag: string; found: number; label: string | null }[]).map((r, i) => {
    const ask = asks[i];
    if (!r.found) return null;
    let label = r.label;
    for (const at of [ask.mediaItemId, ask.seenOn]) {
      for (const key of [r.tag, ...(aliases.get(r.tag) ?? [])]) label ??= (at && names.get(at)?.get(key)) || null;
    }
    return label ? { mediaItemId: ask.mediaItemId, tag: r.tag, label } : null;
  });
}

// ── The statements ───────────────────────────────────────────────────────────

/** `?1` is the touched tags as JSON, `[[item, tag, label], …]`. */
const AT = "media_item_id = j.value ->> 0 AND kind = 'tag' AND tag_key = j.value ->> 1";

export const RECOUNT_SQL = `
  INSERT INTO item_vote_tally (media_item_id, kind, tag_key, label, up, down)
  SELECT j.value ->> 0, 'tag', j.value ->> 1, j.value ->> 2,
         (SELECT COUNT(*) FROM user_item_votes WHERE ${AT} AND vote = 1),
         (SELECT COUNT(*) FROM user_item_votes WHERE ${AT} AND vote = -1)
    FROM json_each(?1) j WHERE true
  ON CONFLICT(media_item_id, kind, tag_key) DO UPDATE SET up = excluded.up, down = excluded.down`;

/** The rule (see the header). Two thirds is written with whole numbers. */
export const SETTLE_SQL = `
  INSERT INTO item_corrections (media_item_id, kind, tag_key, label, state, source, pending, updated_at)
  SELECT media_item_id, kind, tag_key, label, next, 'community', 1, unixepoch()
    FROM (SELECT t.media_item_id, t.kind, t.tag_key, t.label, COALESCE(c.state, 'none') was,
                 CASE WHEN t.up - t.down >= ${VOTES_TO_CHANGE} AND t.up * 3 >= (t.up + t.down) * 2 THEN 'confirmed'
                      WHEN t.down - t.up >= ${VOTES_TO_CHANGE} AND t.down * 3 >= (t.up + t.down) * 2 THEN 'removed'
                      WHEN c.state = 'confirmed' AND t.up > t.down THEN 'confirmed'
                      WHEN c.state = 'removed' AND t.down > t.up THEN 'removed'
                      ELSE 'none' END next
            FROM json_each(?1) j
           CROSS JOIN item_vote_tally t ON t.media_item_id = j.value ->> 0 AND t.kind = 'tag' AND t.tag_key = j.value ->> 1
            LEFT JOIN item_corrections c ON c.media_item_id = t.media_item_id AND c.kind = t.kind AND c.tag_key = t.tag_key
           WHERE c.source IS NOT 'hand')
   WHERE next <> was
  ON CONFLICT(media_item_id, kind, tag_key) DO UPDATE SET
    state = excluded.state, source = excluded.source, label = excluded.label, pending = pending + 1, updated_at = excluded.updated_at`;

const DROP_EMPTY_TALLIES_SQL = `
  DELETE FROM item_vote_tally WHERE up = 0 AND down = 0
     AND (media_item_id, kind, tag_key) IN (SELECT j.value ->> 0, 'tag', j.value ->> 1 FROM json_each(?1) j)`;

const TALLIES_SQL = `
  SELECT j.value ->> 0 mediaItemId, j.value ->> 1 tag, j.value ->> 2 label,
         COALESCE(t.up, 0) up, COALESCE(t.down, 0) down, COALESCE(c.state, 'none') state
    FROM json_each(?1) j
    LEFT JOIN item_vote_tally t ON t.media_item_id = j.value ->> 0 AND t.kind = 'tag' AND t.tag_key = j.value ->> 1
    LEFT JOIN item_corrections c ON c.media_item_id = j.value ->> 0 AND c.kind = 'tag' AND c.tag_key = j.value ->> 1
   ORDER BY j.key`;

// ── A person's votes ─────────────────────────────────────────────────────────

export type SavedVote = TagTally & { mediaItemId: string };
export type VoteResult = { ok: true; votes: SavedVote[] } | { ok: false; reason: "budget" };

/** Save votes, recount their tags and settle the result, in one batch. */
export async function applyVotes(env: Env, userId: string, writes: VoteWrite[]): Promise<VoteResult> {
  const db = env.DB;
  const known = await knownTags(db, writes);
  if (known.some((k) => !k)) throw new BadRequest("Unknown title or tag");
  // Two spellings of one tag are one vote: the later one stands.
  const votes = new Map<string, KnownTag & { vote: 1 | -1 | null }>();
  writes.forEach((w, i) => {
    const k = known[i] as KnownTag;
    votes.set(`${k.mediaItemId}|${k.tag}`, { ...k, vote: w.vote });
  });
  const list = [...votes.values()];
  if (!(await spend(db, `votes:${userId}`, capFrom(env.DAILY_VOTES_PER_USER, DEFAULT_DAILY_VOTES_PER_USER), list.length))
    || !(await spend(db, "votes", capFrom(env.DAILY_VOTES_CAP, DEFAULT_DAILY_VOTES_CAP), list.length))) {
    return { ok: false, reason: "budget" };
  }

  const touched = JSON.stringify(list.map((v) => [v.mediaItemId, v.tag, v.label]));
  const results = await db.batch([
    stmt(db,
      `DELETE FROM user_item_votes WHERE (media_item_id, kind, tag_key, user_id) IN (
         SELECT j.value ->> 'mediaItemId', 'tag', j.value ->> 'tag', ?2 FROM json_each(?1) j)`,
      [JSON.stringify(list.filter((v) => v.vote === null)), userId]),
    stmt(db,
      `INSERT INTO user_item_votes (media_item_id, kind, tag_key, user_id, vote)
       SELECT j.value ->> 'mediaItemId', 'tag', j.value ->> 'tag', ?2, j.value ->> 'vote' FROM json_each(?1) j WHERE true
       ON CONFLICT(media_item_id, kind, tag_key, user_id) DO UPDATE SET vote = excluded.vote, updated_at = excluded.updated_at
        WHERE vote <> excluded.vote`,
      [JSON.stringify(list.filter((v) => v.vote !== null)), userId]),
    stmt(db, RECOUNT_SQL, [touched]),
    // Before the empty counts go: a result is taken back on them.
    stmt(db, SETTLE_SQL, [touched]),
    stmt(db, DROP_EMPTY_TALLIES_SQL, [touched]),
    stmt(db, "UPDATE users SET votes_rev = votes_rev + 1 WHERE id = ?", [userId]),
    stmt(db, TALLIES_SQL, [touched]),
  ]);
  return { ok: true, votes: results[6].results as SavedVote[] };
}

/** The person's own votes, a page in key order: `after` is the last row's `[item, tag]`. */
export async function votesJson(db: D1Database, userId: string, q: URLSearchParams, rows?: RowsOut): Promise<string> {
  const item = q.get("afterItem") ?? "", tag = q.get("afterTag") ?? "";
  const page = await all<{ mediaItemId: string; tag: string; label: string; vote: number }>(
    db,
    `SELECT v.media_item_id mediaItemId, v.tag_key tag, COALESCE(t.label, v.tag_key) label, v.vote
       FROM user_item_votes v INDEXED BY idx_votes_user
       LEFT JOIN item_vote_tally t ON t.media_item_id = v.media_item_id AND t.kind = v.kind AND t.tag_key = v.tag_key
      WHERE v.user_id = ?1 AND (v.media_item_id, v.kind, v.tag_key) > (?2, 'tag', ?3) AND v.kind = 'tag'
      ORDER BY v.media_item_id, v.kind, v.tag_key LIMIT ?4`,
    [userId, item, tag, VOTES_PAGE],
  );
  if (rows) rows.n = page.length * 3;
  return JSON.stringify({ rows: page, done: page.length < VOTES_PAGE });
}

// ── One title's counts ───────────────────────────────────────────────────────

/** Every tag of a title somebody voted on or an admin settled. Counts only: who voted is nobody's to read. */
export async function itemVotesJson(db: D1Database, id: string): Promise<string> {
  const tags = await all<TagTally>(
    db,
    `SELECT t.tag_key tag, t.label, t.up, t.down, COALESCE(c.state, 'none') state
       FROM item_vote_tally t
       LEFT JOIN item_corrections c ON c.media_item_id = t.media_item_id AND c.kind = t.kind AND c.tag_key = t.tag_key
      WHERE t.media_item_id = ?1 AND t.kind = 'tag' AND (t.up > 0 OR t.down > 0 OR c.state <> 'none')
     UNION ALL
     SELECT c.tag_key, c.label, 0, 0, c.state FROM item_corrections c
      WHERE c.media_item_id = ?1 AND c.kind = 'tag' AND c.state <> 'none'
        AND NOT EXISTS (SELECT 1 FROM item_vote_tally t WHERE t.media_item_id = c.media_item_id AND t.kind = c.kind AND t.tag_key = c.tag_key)`,
    [id],
  );
  return JSON.stringify({ tags });
}

// ── The cron: a result reaches the title ─────────────────────────────────────

/** Titles a run derives again: two batches and two statements each. */
export const CORRECTIONS_PER_RUN = 3;

/**
 * Derive the titles whose corrections changed. The new `updated_at` then carries
 * the title to every device with the next catalog sync, and to the website with
 * the nightly build. A correction that changed again meanwhile keeps its mark.
 */
export async function runCorrectionsStep(env: Env, batch = CORRECTIONS_PER_RUN): Promise<{ applied: number; retried: number }> {
  const due = await all<{ id: string; type: string; slug: string | null; created_at: number; seen: string }>(
    env.DB,
    `SELECT m.id, m.type, m.slug, m.created_at,
            (SELECT json_group_array(json_array(c.kind, c.tag_key, c.pending)) FROM item_corrections c WHERE c.media_item_id = m.id AND c.pending > 0) seen
       FROM (SELECT DISTINCT media_item_id FROM item_corrections INDEXED BY idx_corrections_pending WHERE pending > 0 LIMIT ?) p
      CROSS JOIN media_items m ON m.id = p.media_item_id`,
    [batch],
  );
  const out = { applied: 0, retried: 0 };
  for (const row of due) {
    // False: another writer moved the title's links in between. The next run tries again.
    if (!(await rederiveItem(env.DB, row))) { out.retried++; continue; }
    await env.DB.batch([
      stmt(env.DB,
        `UPDATE item_corrections SET pending = 0 WHERE media_item_id = ?1
            AND (kind, tag_key, pending) IN (SELECT j.value ->> 0, j.value ->> 1, j.value ->> 2 FROM json_each(?2) j)`, [row.id, row.seen]),
      stmt(env.DB, "DELETE FROM item_corrections WHERE media_item_id = ? AND state = 'none' AND source = 'community' AND pending = 0", [row.id]),
    ]);
    out.applied++;
  }
  return out;
}

// ── Votes that change their place ────────────────────────────────────────────

/**
 * The statements that move every vote and correction from one place to another:
 * a tag into the bundle it joined, or a title into the one it duplicates
 * (scripts/fold-items.mjs, regroup-items.mjs). `moves` is a SQL expression for a
 * JSON list `[[fromItem, fromTag, toItem, toTag], …]`. Where a person voted on
 * both, the newer vote stays; where both places have a correction by hand, the
 * kept place's. ⚠️ In this order, and all in one transaction.
 */
export function moveVotesSql(moves: string): string[] {
  const from = "media_item_id = j.value ->> 0 AND kind = 'tag' AND tag_key = j.value ->> 1";
  const fromKeys = `SELECT j.value ->> 0, 'tag', j.value ->> 1 FROM json_each(${moves}) j`;
  const to = `(SELECT json_group_array(json_array(j.value ->> 2, j.value ->> 3,
      COALESCE((SELECT label FROM item_vote_tally WHERE ${from}), j.value ->> 3))) FROM json_each(${moves}) j)`;
  return [
    `UPDATE users SET votes_rev = votes_rev + 1 WHERE id IN (
       SELECT v.user_id FROM json_each(${moves}) j CROSS JOIN user_item_votes v ON v.media_item_id = j.value ->> 0 AND v.kind = 'tag' AND v.tag_key = j.value ->> 1)`,
    `INSERT INTO user_item_votes (media_item_id, kind, tag_key, user_id, vote, updated_at)
       SELECT j.value ->> 2, 'tag', j.value ->> 3, v.user_id, v.vote, v.updated_at
         FROM json_each(${moves}) j CROSS JOIN user_item_votes v ON v.media_item_id = j.value ->> 0 AND v.kind = 'tag' AND v.tag_key = j.value ->> 1
        WHERE true
       ON CONFLICT(media_item_id, kind, tag_key, user_id) DO UPDATE SET vote = excluded.vote, updated_at = excluded.updated_at
        WHERE excluded.updated_at > updated_at`,
    `DELETE FROM user_item_votes WHERE (media_item_id, kind, tag_key) IN (${fromKeys})`,
    RECOUNT_SQL.replaceAll("?1", to),
    `INSERT INTO item_corrections (media_item_id, kind, tag_key, label, state, source)
       SELECT j.value ->> 2, 'tag', j.value ->> 3, c.label, c.state, c.source
         FROM json_each(${moves}) j CROSS JOIN item_corrections c ON c.media_item_id = j.value ->> 0 AND c.kind = 'tag' AND c.tag_key = j.value ->> 1
        WHERE c.source = 'hand'
       ON CONFLICT(media_item_id, kind, tag_key) DO UPDATE SET state = excluded.state, source = excluded.source, pending = pending + 1, updated_at = unixepoch()
        WHERE source <> 'hand'`,
    SETTLE_SQL.replaceAll("?1", to),
    // The old place's result is taken back by the same cron step that applies the new one.
    `UPDATE item_corrections SET state = 'none', source = 'community', pending = pending + 1 WHERE (media_item_id, kind, tag_key) IN (${fromKeys})`,
    `DELETE FROM item_vote_tally WHERE (media_item_id, kind, tag_key) IN (${fromKeys})`,
  ];
}

/**
 * The same for every vote on a title that is folded into another one, for the
 * scripts that do it. Run it before the title goes. A kept title that is derived
 * without its corrections afterwards gets them from the cron, hence the mark.
 */
export function moveTitleVotesSql(from: string, to: string): string[] {
  if (!UUID.test(from) || !UUID.test(to)) throw new Error("not an item id");
  const moves = `(SELECT json_group_array(json_array('${from}', tag_key, '${to}', tag_key)) FROM (
      SELECT tag_key FROM item_vote_tally WHERE media_item_id = '${from}' AND kind = 'tag'
      UNION SELECT tag_key FROM item_corrections WHERE media_item_id = '${from}' AND kind = 'tag' AND source = 'hand'))`;
  return [
    ...moveVotesSql(moves),
    `DELETE FROM item_corrections WHERE media_item_id = '${from}'`,
    markCorrectionsSql(to),
  ];
}

/** Have the cron put a title's corrections on again, after something derived it without them. */
export const markCorrectionsSql = (id: string): string => `UPDATE item_corrections SET pending = pending + 1 WHERE media_item_id = '${id}' AND state <> 'none'`;

/** Tags a day's housekeeping moves into their bundles. The rest wait a day. */
const FOLD_PER_DAY = 500;

/**
 * Votes stored under a tag that has since become another spelling of a bundle
 * (an admin's, or the weekly sweep's). Once a day, so neither of those has to
 * know votes exist. One read per tag with votes while there is nothing to move.
 */
export async function foldVoteAliases(db: D1Database): Promise<number> {
  const rows = await all<{ item: string; tag: string; main: string }>(
    db,
    `SELECT t.media_item_id item, t.tag_key tag, a.canonical_key main
       FROM item_vote_tally t CROSS JOIN tag_alias a ON a.alias_key = t.tag_key
      WHERE t.kind = 'tag'
      UNION
     SELECT c.media_item_id, c.tag_key, a.canonical_key
       FROM item_corrections c CROSS JOIN tag_alias a ON a.alias_key = c.tag_key
      WHERE c.kind = 'tag' AND c.source = 'hand' LIMIT ?`,
    [FOLD_PER_DAY],
  );
  if (!rows.length) return 0;
  const moves = JSON.stringify(rows.map((r) => [r.item, r.tag, r.item, r.main]));
  await db.batch(moveVotesSql("?1").map((sql) => stmt(db, sql, [moves])));
  return rows.length;
}

// ── An account that goes, or joins another ───────────────────────────────────

/**
 * The counts of one account's tags as they are without its votes: run BEFORE
 * the votes are deleted, in the same batch. `only` narrows it to the votes that
 * go (a merge's losing side); `v` is the vote. A result the votes brought about
 * stays until the next vote on that tag settles it again.
 */
export function recountWithout(db: D1Database, userId: string, only = "true", ...params: string[]): D1PreparedStatement {
  const others = (vote: 1 | -1) => `(SELECT COUNT(*) FROM user_item_votes o WHERE o.media_item_id = item_vote_tally.media_item_id
      AND o.kind = item_vote_tally.kind AND o.tag_key = item_vote_tally.tag_key AND o.vote = ${vote} AND o.user_id <> ?1)`;
  return stmt(db,
    `UPDATE item_vote_tally SET up = ${others(1)}, down = ${others(-1)}
      WHERE (media_item_id, kind, tag_key) IN (
        SELECT v.media_item_id, v.kind, v.tag_key FROM user_item_votes v INDEXED BY idx_votes_user WHERE v.user_id = ?1 AND ${only})`,
    [userId, ...params]);
}

// ── By hand (the admin pages) ────────────────────────────────────────────────

export type HandState = TagState | "release";

export function parseHandCorrection(body: unknown): VoteWrite & { state: HandState } {
  const at = itemAndTag(body);
  const { state, seenOn } = body as Record<string, unknown>;
  if (state !== "confirmed" && state !== "removed" && state !== "none" && state !== "release") throw new BadRequest("state must be confirmed, removed, none or release");
  if (seenOn !== undefined && (typeof seenOn !== "string" || !UUID.test(seenOn))) throw new BadRequest("seenOn must be an item id");
  return { ...at, vote: null, state, ...(seenOn ? { seenOn: seenOn.toLowerCase() } : {}) };
}

/**
 * Settle a tag by hand, which no vote changes after that. 'none' holds the tag
 * as the providers have it; 'release' gives it back to the votes.
 */
export async function correctByHand(db: D1Database, c: VoteWrite & { state: HandState }): Promise<void> {
  const [known] = await knownTags(db, [c]);
  if (!known) throw new BadRequest("Unknown title or tag");
  const touched = JSON.stringify([[known.mediaItemId, known.tag, known.label]]);
  if (c.state === "release") {
    await db.batch([
      stmt(db, "UPDATE item_corrections SET state = 'none', source = 'community', pending = pending + 1, updated_at = unixepoch() WHERE media_item_id = ? AND kind = 'tag' AND tag_key = ?", [known.mediaItemId, known.tag]),
      stmt(db, SETTLE_SQL, [touched]),
    ]);
    return;
  }
  await stmt(db,
    `INSERT INTO item_corrections (media_item_id, kind, tag_key, label, state, source) VALUES (?, 'tag', ?, ?, ?, 'hand')
     ON CONFLICT(media_item_id, kind, tag_key) DO UPDATE SET state = excluded.state, source = 'hand', pending = pending + 1, updated_at = unixepoch()`,
    [known.mediaItemId, known.tag, known.label, c.state]).run();
}

/** Results shown on the admin page, newest first. */
const CORRECTIONS_LISTED = 200;
/** An account younger than this when the result came about is counted apart: three new accounts agreeing is what abuse looks like. */
const YOUNG_ACCOUNT_SECONDS = 7 * 86_400;

export async function correctionsJson(db: D1Database): Promise<string> {
  const rows = await all(
    db,
    `SELECT c.media_item_id mediaItemId, m.title, m.type, m.slug, c.tag_key tag, c.label, c.state, c.source,
            c.pending > 0 pending, c.updated_at updatedAt, COALESCE(t.up, 0) up, COALESCE(t.down, 0) down,
            (SELECT COUNT(*) FROM user_item_votes v CROSS JOIN users u ON u.id = v.user_id
              WHERE v.media_item_id = c.media_item_id AND v.kind = c.kind AND v.tag_key = c.tag_key
                AND u.created_at > c.updated_at - ${YOUNG_ACCOUNT_SECONDS}) young
       FROM (SELECT * FROM item_corrections WHERE kind = 'tag' ORDER BY updated_at DESC LIMIT ?) c
      CROSS JOIN media_items m ON m.id = c.media_item_id
       LEFT JOIN item_vote_tally t ON t.media_item_id = c.media_item_id AND t.kind = c.kind AND t.tag_key = c.tag_key
      ORDER BY c.updated_at DESC`,
    [CORRECTIONS_LISTED],
  );
  return JSON.stringify({ rows });
}
