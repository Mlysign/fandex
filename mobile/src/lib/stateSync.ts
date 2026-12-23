// Keeping the device's copy of YOUR rows in step with the Worker's.
//
// Unlike the catalog this is not a delta. The Worker answers a cheap question
// first (how many rows of each kind, and when the newest changed), and if that
// matches what the device saw last time, nothing is fetched. If it differs, the
// device pulls everything and replaces its copy.
//
// ⚠️ THE PRUNE INVARIANT, in its smallest form. The replace DELETES the old
// rows, so it must only ever run on a pull that finished. Every page is fetched
// into memory first, and the delete and the inserts are one transaction. A
// request that fails throws out of the fetch loop before anything local is
// touched, and the library on the device stays exactly as it was. A pull that
// "returned what it had so far" would turn a dropped connection into a
// half-empty library.

import type { SQLiteDatabase } from 'expo-sqlite';
import { api, stateWritesSentSoFar, type EpisodeStateRow, type ItemStateRow, type StateCounts, type StateWrite, type VoteRow } from '~/lib/api';
import { KEPT_FILMOGRAPHY_LIKE } from '~/lib/filmography';
import { getMeta, setMeta, inTransaction, OWN_GAINS_KEY, PULL_FIT_KEY, KEPT_RECOMMENDED_KEY, KEPT_POOL_KEY, KEPT_CALIBRATION_KEY, REC_TITLE_CUTS_KEY, TRAKT_PLAYS_SENT_KEY } from '~/lib/db';

/**
 * One signature per kind of row, so a change to one kind pulls that kind only.
 * A single signature over all three made every rating re-download every
 * episode row the account holds (12,000 and more for a Trakt library).
 */
const KINDS = ['items', 'episodes', 'hidden', 'follows', 'votes'] as const;
type Kind = (typeof KINDS)[number];
const signatureKey = (k: Kind) => `state_signature_${k}`;
/** The single signature used before 2026-10-23. Cleared on sign-out with the others. */
const OLD_SIGNATURE_KEY = 'state_signature';
/** A runaway guard. The Worker pages at 3,000 rows; no account is this many pages. */
const MAX_PAGES = 200;

export interface StateSyncResult {
  /** False when the Worker's answer matched what the device already holds. */
  changed: boolean;
  items: number;
  episodes: number;
  hidden: number;
  follows: number;
  votes: number;
}

/** The pull outlived the session it was started for (a sign-out, another account). Nothing was written. */
export class StaleSync extends Error {
  constructor() {
    super('The session changed while syncing');
    this.name = 'StaleSync';
  }
}

function signature(c: StateCounts, k: Kind): string {
  return `${c[k]}:${c[`${k}UpdatedAt`]}`;
}

async function allItems(): Promise<ItemStateRow[]> {
  const out: ItemStateRow[] = [];
  let after: { mediaItemId: string; source: string; relation: string } | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await api.stateItems(after);
    out.push(...res.rows);
    if (res.done || !res.rows.length) return out;
    const last = res.rows[res.rows.length - 1];
    after = { mediaItemId: last.mediaItemId, source: last.source, relation: last.relation };
  }
  throw new Error('state pull did not finish');
}

async function allEpisodes(): Promise<EpisodeStateRow[]> {
  const out: EpisodeStateRow[] = [];
  let after: { mediaItemId: string; season: number; episode: number } | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await api.stateEpisodes(after);
    out.push(...res.rows);
    if (res.done || !res.rows.length) return out;
    const last = res.rows[res.rows.length - 1];
    after = { mediaItemId: last.mediaItemId, season: last.season, episode: last.episode };
  }
  throw new Error('state pull did not finish');
}

async function allVotes(): Promise<VoteRow[]> {
  const out: VoteRow[] = [];
  let after: { mediaItemId: string; tag: string } | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await api.stateVotes(after);
    out.push(...res.rows);
    if (res.done || !res.rows.length) return out;
    const last = res.rows[res.rows.length - 1];
    after = { mediaItemId: last.mediaItemId, tag: last.tag };
  }
  throw new Error('state pull did not finish');
}

/**
 * `stillCurrent` is asked before anything local is written, inside the
 * transaction: a pull started for one session must not land after a sign-out
 * cleared the device, or after another account signed in. It throws StaleSync.
 */
export async function syncState(
  db: SQLiteDatabase,
  force = false,
  stillCurrent?: () => boolean,
  opts: { reuseRecentCheck?: boolean } = {},
): Promise<StateSyncResult> {
  const asked = Date.now();
  const writes = stateWritesSentSoFar();
  const recent = opts.reuseRecentCheck && !force && lastCheck && asked - lastCheck.at < RECENT_CHECK_MS && lastCheck.writes === writes ? lastCheck.counts : null;
  const counts = recent ?? await api.stateCounts();
  const result = await pullIfChanged(db, counts, force, stillCurrent);
  // Only a check that went through stands for the next caller, timed from
  // when it was asked, never from when it landed.
  if (!recent) lastCheck = { at: asked, writes, counts };
  return result;
}

/**
 * The last answer to "how many rows of each kind", for a caller that runs
 * right behind another check. A start asked it up to three times in a second:
 * the plain pull, then again at the head of the Trakt sync and of the Steam
 * sync (the free plan's 100,000 requests a day, item pf-start). Reused only
 * where a caller asks for it (`reuseRecentCheck`), only for RECENT_CHECK_MS,
 * and dropped by any state write this device sends (`stateWritesSentSoFar`),
 * by every local write and by signing out: `applyLocalWrite`
 * leaves the signatures stale on purpose so the next check pulls the truth,
 * and a reused answer would skip that pull.
 */
let lastCheck: { at: number; writes: number; counts: StateCounts } | null = null;
const RECENT_CHECK_MS = 10_000;

/** For tests: a fresh start's view. */
export function forgetRecentCheck(): void {
  lastCheck = null;
}

async function pullIfChanged(db: SQLiteDatabase, counts: StateCounts, force: boolean, stillCurrent?: () => boolean): Promise<StateSyncResult> {
  const due: Kind[] = [];
  // A Worker older than the votes counts none and has no route for them: not asked, and nothing deleted.
  for (const k of KINDS) if (counts[k] !== undefined || k !== 'votes') if (force || (await getMeta(db, signatureKey(k))) !== signature(counts, k)) due.push(k);
  if (!due.length) {
    return { changed: false, items: counts.items, episodes: counts.episodes, hidden: counts.hidden, follows: counts.follows ?? 0, votes: counts.votes ?? 0 };
  }

  // Every kind that changed, in memory, BEFORE the first local write. See the header.
  const [items, episodes, hidden, follows, votes] = await Promise.all([
    due.includes('items') ? allItems() : null,
    due.includes('episodes') ? allEpisodes() : null,
    due.includes('hidden') ? api.stateHidden() : null,
    due.includes('follows') ? api.stateFollows() : null,
    due.includes('votes') ? allVotes() : null,
  ]);

  await inTransaction(db, async () => {
    if (stillCurrent && !stillCurrent()) throw new StaleSync();
    if (items) await db.runAsync('DELETE FROM item_state');
    if (episodes) await db.runAsync('DELETE FROM episode_state');
    if (hidden) await db.runAsync('DELETE FROM hidden_item');
    if (follows) await db.runAsync('DELETE FROM facet_follow');
    if (votes) await db.runAsync('DELETE FROM item_vote');

    const putItem = await db.prepareAsync(
      `INSERT OR REPLACE INTO item_state
         (media_item_id, source, relation, status, rating, review, reviewed_at, added_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    try {
      for (const r of items ?? []) {
        await putItem.executeAsync([
          r.mediaItemId, r.source, r.relation, r.status, r.rating, r.review, r.reviewedAt, r.addedAt, r.updatedAt,
        ]);
      }
    } finally {
      await putItem.finalizeAsync();
    }

    const putEpisode = await db.prepareAsync(
      'INSERT OR REPLACE INTO episode_state (media_item_id, season, episode, watched_at, sources) VALUES (?, ?, ?, ?, ?)',
    );
    try {
      for (const e of episodes ?? []) {
        await putEpisode.executeAsync([e.mediaItemId, e.season, e.episode, e.watchedAt, JSON.stringify(e.sources ?? [])]);
      }
    } finally {
      await putEpisode.finalizeAsync();
    }

    for (const h of hidden?.rows ?? []) {
      await db.runAsync('INSERT OR REPLACE INTO hidden_item (media_item_id, hidden_at) VALUES (?, ?)', [h.mediaItemId, h.hiddenAt]);
    }
    for (const f of follows?.rows ?? []) {
      await db.runAsync('INSERT OR REPLACE INTO facet_follow (facet_id, mode, label, followed_at) VALUES (?, ?, ?, ?)', [f.facetId, f.mode, f.label, f.followedAt]);
    }
    for (const v of votes ?? []) {
      await db.runAsync(PUT_VOTE, [v.mediaItemId, v.tag, v.label, v.vote]);
    }

    // Stored with the rows, in the same transaction. A signature that landed
    // without its rows would tell every later sync there was nothing to do.
    for (const k of due) await setMeta(db, signatureKey(k), signature(counts, k));
  });

  return {
    changed: true,
    items: items?.length ?? counts.items,
    episodes: episodes?.length ?? counts.episodes,
    hidden: hidden?.rows.length ?? counts.hidden,
    follows: follows?.rows.length ?? counts.follows ?? 0,
    votes: votes?.length ?? counts.votes ?? 0,
  };
}

const PUT_VOTE = 'INSERT OR REPLACE INTO item_vote (media_item_id, tag_key, label, vote) VALUES (?, ?, ?, ?)';

/**
 * Mirror a write the Worker has ACCEPTED into the device's copy, so the
 * screen shows it without pulling everything again.
 *
 * The stored signatures are left alone on purpose. The written kinds' no longer
 * match the Worker, so the next sync pulls those kinds and replaces this
 * approximation with the truth (the Worker's own timestamps, and anything
 * another device wrote). A kind the write did not touch is not pulled again.
 *
 * `skipped` is the Worker's count of upserts it did not store (a title it does
 * not hold). Those rows are left out here, so the screen does not show what
 * the account does not have.
 */
export async function applyLocalWrite(db: SQLiteDatabase, write: StateWrite, skipped = 0): Promise<void> {
  lastCheck = null; // the next check must ask: see lastCheck
  if (skipped > 0) return applySkippedWrite(db, write);
  const now = Math.floor(Date.now() / 1000);
  await inTransaction(db, async () => {
    for (const k of write.items?.delete ?? []) {
      await db.runAsync('DELETE FROM item_state WHERE media_item_id = ? AND source = ? AND relation = ?', [k.mediaItemId, k.source, k.relation]);
    }
    for (const r of write.items?.upsert ?? []) {
      // The same rule the Worker applies to added_at: what was sent, else what
      // the row had, else now.
      await db.runAsync(
        `INSERT INTO item_state (media_item_id, source, relation, status, rating, review, reviewed_at, added_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, (SELECT added_at FROM item_state WHERE media_item_id = ? AND source = ? AND relation = ?), ?), ?)
         ON CONFLICT(media_item_id, source, relation) DO UPDATE SET
           status = excluded.status, rating = excluded.rating, review = excluded.review,
           reviewed_at = excluded.reviewed_at, added_at = excluded.added_at, updated_at = excluded.updated_at`,
        [r.mediaItemId, r.source, r.relation, r.status, r.rating, r.review, r.reviewedAt,
         r.addedAt ?? null, r.mediaItemId, r.source, r.relation, now, now],
      );
    }
    for (const k of write.episodes?.delete ?? []) {
      await db.runAsync('DELETE FROM episode_state WHERE media_item_id = ? AND season = ? AND episode = ?', [k.mediaItemId, k.season, k.episode]);
    }
    for (const e of write.episodes?.upsert ?? []) {
      await db.runAsync(
        'INSERT OR REPLACE INTO episode_state (media_item_id, season, episode, watched_at, sources) VALUES (?, ?, ?, ?, ?)',
        [e.mediaItemId, e.season, e.episode, e.watchedAt, JSON.stringify(e.sources)],
      );
    }
    for (const id of write.hidden?.remove ?? []) {
      await db.runAsync('DELETE FROM hidden_item WHERE media_item_id = ?', [id]);
    }
    for (const id of write.hidden?.add ?? []) {
      // Not REPLACE: hiding a hidden title again must not move when it was hidden.
      await db.runAsync('INSERT OR IGNORE INTO hidden_item (media_item_id, hidden_at) VALUES (?, ?)', [id, now]);
    }
    for (const id of write.follows?.remove ?? []) {
      await db.runAsync('DELETE FROM facet_follow WHERE facet_id = ?', [id]);
    }
    for (const f of write.follows?.set ?? []) {
      await db.runAsync(
        `INSERT INTO facet_follow (facet_id, mode, label, followed_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(facet_id) DO UPDATE SET mode = excluded.mode, label = excluded.label`,
        [f.facetId, f.mode, f.label, now],
      );
    }
  });
}

/** Mirror a vote the Worker has ACCEPTED, on the same terms as `applyLocalWrite`. Null takes it back. */
export async function applyLocalVote(db: SQLiteDatabase, v: { mediaItemId: string; tag: string; label: string; vote: 1 | -1 | null }): Promise<void> {
  lastCheck = null;
  await inTransaction(db, async () => {
    if (v.vote === null) await db.runAsync('DELETE FROM item_vote WHERE media_item_id = ? AND tag_key = ?', [v.mediaItemId, v.tag]);
    else await db.runAsync(PUT_VOTE, [v.mediaItemId, v.tag, v.label, v.vote]);
  });
}

/**
 * A write the Worker stored only in part. It does not say WHICH upserts it
 * skipped, so none are mirrored: the deletes and the hidden changes are, and
 * the next pull (the written kinds' signatures no longer match) brings the
 * upserts it did keep.
 */
async function applySkippedWrite(db: SQLiteDatabase, write: StateWrite): Promise<void> {
  await applyLocalWrite(db, {
    ...write,
    items: write.items?.delete ? { delete: write.items.delete } : undefined,
    episodes: write.episodes?.delete ? { delete: write.episodes.delete } : undefined,
  });
}

/** Signing out: the device forgets the account's rows. The Worker's copy is untouched. */
export async function clearState(db: SQLiteDatabase): Promise<void> {
  lastCheck = null;
  await inTransaction(db, async () => {
    await db.runAsync('DELETE FROM item_state');
    await db.runAsync('DELETE FROM episode_state');
    await db.runAsync('DELETE FROM hidden_item');
    await db.runAsync('DELETE FROM facet_follow');
    await db.runAsync('DELETE FROM item_vote');
    for (const key of [OLD_SIGNATURE_KEY, PULL_FIT_KEY, REC_TITLE_CUTS_KEY, KEPT_RECOMMENDED_KEY, KEPT_POOL_KEY, KEPT_CALIBRATION_KEY, OWN_GAINS_KEY, TRAKT_PLAYS_SENT_KEY, ...KINDS.map(signatureKey)]) await db.runAsync('DELETE FROM meta WHERE key = ?', [key]);
    // Whose filmographies were kept follows from the library that just left (lib/filmography.ts).
    await db.runAsync('DELETE FROM meta WHERE key LIKE ?', [KEPT_FILMOGRAPHY_LIKE]);
  });
}
