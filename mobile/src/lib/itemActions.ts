// What a person can do to a title from the app: rate it, wishlist it, take it
// out of the library.
//
// The order is always the same. Trakt first, when Trakt is the title's home;
// then the Worker; then the device's own copy. A step that fails stops the ones
// after it, so the device never shows a change the account does not have, and
// the account never holds a rating Trakt would undo at the next sync.
//
// The rules are the site's (src/app/api/library/route.ts), kept on purpose:
//   • rating a title puts it in the library as watched or played;
//   • the rating shown is the AVERAGE of the per-provider rows, so a new rating
//     is written to every row that already carries one, not only to its home;
//   • rating a title takes it off the wishlist;
//   • clearing a rating keeps the title in the library.
//
// Films and shows live on Trakt when this device is signed in to it. Games have
// no provider that takes a rating, so theirs live in Fandex alone (source
// "local"), which is the reason accounts exist.

import type { SQLiteDatabase } from 'expo-sqlite';
import type { TagTally } from '@/lib/tagVotes';
import { api, type ItemStateKey, type ItemStateUpsert, type MediaType, type StateWrite } from '~/lib/api';
import { getMeta, setMeta, TRAKT_PLAYS_SENT_KEY } from '~/lib/db';
import { applyLocalVote, applyLocalWrite } from '~/lib/stateSync';
import { loadTraktTokens, traktAccessToken, traktMissed, traktPost } from '~/lib/trakt';

export interface ActionTarget {
  id: string;
  type: MediaType;
  /** The provider ids the catalog holds for the title. */
  sources: { source: string; sourceId: string }[];
}

export interface HeldRow {
  source: string;
  relation: string;
  status: string | null;
  rating: number | null;
  review: string | null;
}

/**
 * Rows this app may write or delete. Steam's are Steam's: an owned game stays
 * owned whatever is tapped here, and its wishlist is edited on Steam.
 */
const isOurs = (source: string) => source !== 'steam';

/** How Trakt should find the title: its own id when the catalog holds one, else TMDB's. */
export function traktIds(target: Pick<ActionTarget, 'sources'>): { trakt: number } | { tmdb: number } | null {
  const of = (source: string) => {
    const id = Number(target.sources.find((s) => s.source === source)?.sourceId);
    return Number.isInteger(id) && id > 0 ? id : null;
  };
  const trakt = of('trakt');
  if (trakt != null) return { trakt };
  const tmdb = of('tmdb');
  return tmdb != null ? { tmdb } : null;
}

const traktKey = (type: MediaType) => (type === 'movie' ? 'movies' : 'shows');

/** Only films and shows live on Trakt. A game, a book or a board game is saved here alone. */
export const onTrakt = (type: MediaType) => type === 'movie' || type === 'show';

/** The status a rated title gets: watched, read or played. */
export function statusFor(type: MediaType): string {
  return type === 'movie' || type === 'show' ? 'watched' : type === 'book' ? 'read' : 'played';
}

/**
 * Whether a new rating also logs a play on Trakt (`/sync/history` with the
 * title). Trakt keeps "rated" and "watched" apart, and the library is what was
 * watched, so a rated film nobody logged would leave the library at the next sync.
 *
 * ⚠️ Never for a show with episodes ticked. A whole show sent to the history is
 * EVERY aired episode watched: rating Scavengers Reign after four episodes put
 * all twelve on Trakt, and Up next called the show caught up (2026-11-18). The
 * ticks already make the show watched on Trakt. A show rated with none ticked
 * is taken as seen through, as a film is.
 */
export function ratingLogsPlay(type: MediaType, rows: HeldRow[], tickedEpisodes: number): boolean {
  if (rows.some((r) => r.source === 'trakt' && r.relation === 'library')) return false;
  return !(type === 'show' && tickedEpisodes > 0);
}

/**
 * How long a sent play is remembered. Fandex refuses saves until its daily
 * limits reset at the latest, so two days covers any outage; after that the
 * note is dropped, so a title taken off Trakt elsewhere can be logged again.
 */
export const PLAY_SENT_TTL_S = 2 * 24 * 60 * 60;

/** Title id to the second its play went to Trakt. */
export type PlaysSent = Record<string, number>;

/** The notes still young enough to count. Pure. */
export function livePlaysSent(raw: string | null, now: number): PlaysSent {
  let parsed: unknown = null;
  try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
  const out: PlaysSent = {};
  if (parsed && typeof parsed === 'object') {
    for (const [id, at] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof at === 'number' && now - at < PLAY_SENT_TTL_S) out[id] = at;
    }
  }
  return out;
}

async function playsSent(db: SQLiteDatabase, now: number): Promise<PlaysSent> {
  return livePlaysSent(await getMeta(db, TRAKT_PLAYS_SENT_KEY), now);
}

/** Drop a title's note. Reads first: nearly always there is nothing to write. */
async function forgetPlaySent(db: SQLiteDatabase, id: string, now: number): Promise<void> {
  const sent = await playsSent(db, now);
  if (!(id in sent)) return;
  delete sent[id];
  await setMeta(db, TRAKT_PLAYS_SENT_KEY, JSON.stringify(sent));
}

/** The rows a rating change writes. Pure, so the averaging rule has a test. */
export function ratingWrite(input: {
  target: ActionTarget;
  rows: HeldRow[];
  rating: number | null;
  /** Where a new library row goes: "trakt" when Trakt took the rating, else "local". */
  home: string;
  now: number;
}): StateWrite {
  const { target, rows, rating, home, now } = input;
  const library = rows.filter((r) => r.relation === 'library');
  const fallbackStatus = statusFor(target.type);
  const row = (source: string, have: HeldRow | undefined): ItemStateUpsert => ({
    mediaItemId: target.id,
    source,
    relation: 'library',
    // An "owned" game that gets a rating has been played.
    status: have?.status && have.status !== 'owned' ? have.status : rating != null || !have ? fallbackStatus : have.status,
    rating,
    review: have?.review ?? null,
    reviewedAt: now,
  });

  if (rating === null) {
    // Clear every row that carries a score, and nothing else: the title stays.
    const upsert = library.filter((r) => r.rating != null && isOurs(r.source)).map((r) => row(r.source, r));
    return upsert.length ? { items: { upsert } } : {};
  }

  const sources = new Set<string>([home]);
  for (const r of library) if (r.rating != null && isOurs(r.source)) sources.add(r.source);
  const upsert = [...sources].map((s) => row(s, library.find((r) => r.source === s)));
  const del: ItemStateKey[] = rows
    .filter((r) => r.relation === 'wishlist' && isOurs(r.source))
    .map((r) => ({ mediaItemId: target.id, source: r.source, relation: 'wishlist' as const }));
  return { items: { upsert, ...(del.length ? { delete: del } : {}) } };
}

async function heldRows(db: SQLiteDatabase, id: string): Promise<HeldRow[]> {
  return db.getAllAsync<HeldRow>('SELECT source, relation, status, rating, review FROM item_state WHERE media_item_id = ?', [id]);
}

/** Films and shows go to Trakt when this device can reach it. Nothing else does. */
async function traktFor(target: ActionTarget): Promise<{ token: string; ids: { trakt: number } | { tmdb: number } } | null> {
  // "Not a game" used to mean "film or show"; a book would have gone to Trakt as a show (2026-10-17).
  if (!onTrakt(target.type)) return null;
  const ids = traktIds(target);
  if (!ids || !(await loadTraktTokens())) return null;
  return { token: await traktAccessToken(), ids };
}

async function commit(db: SQLiteDatabase, write: StateWrite): Promise<void> {
  const items = write.items;
  if (!items?.upsert?.length && !items?.delete?.length) return;
  const saved = await api.writeState(write);
  await applyLocalWrite(db, write, saved?.skipped);
}

/** Set a rating (1-10), or clear it with null. */
export async function rateItem(db: SQLiteDatabase, target: ActionTarget, rating: number | null): Promise<void> {
  const rows = await heldRows(db, target.id);
  const trakt = await traktFor(target);
  const key = traktKey(target.type);
  const now = Math.floor(Date.now() / 1000);

  // Whether Trakt really holds the rating: it answers 201 with the title under
  // `not_found` when it cannot match the id, and a "trakt" row for that would
  // be deleted by the next sync.
  let onTraktNow = !!trakt;
  if (trakt) {
    if (rating === null) {
      await traktPost('/sync/ratings/remove', trakt.token, { [key]: [{ ids: trakt.ids }] });
    } else {
      if (traktMissed(await traktPost('/sync/ratings', trakt.token, { [key]: [{ rating, ids: trakt.ids }] }))) onTraktNow = false;
      // A second post would log a second play, and a show's would tick every
      // episode (ratingLogsPlay).
      const ticked = target.type === 'show'
        ? (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM episode_state WHERE media_item_id = ?', [target.id]))?.n ?? 0
        : 0;
      // The device's rows cannot say a play was sent when the save after it
      // failed: nothing is kept then, and a retry decided the same way and
      // sent a second play. So the send itself is written down, before the
      // Worker is asked, and forgotten once the save is through.
      const sent = await playsSent(db, now);
      if (onTraktNow && ratingLogsPlay(target.type, rows, ticked) && !(target.id in sent)) {
        await traktPost('/sync/history', trakt.token, { [key]: [{ ids: trakt.ids }] });
        await setMeta(db, TRAKT_PLAYS_SENT_KEY, JSON.stringify({ ...sent, [target.id]: now }));
      }
      if (rows.some((r) => r.source === 'trakt' && r.relation === 'wishlist')) {
        await traktPost('/sync/watchlist/remove', trakt.token, { [key]: [{ ids: trakt.ids }] });
      }
    }
  }
  await commit(db, ratingWrite({ target, rows, rating, home: onTraktNow ? 'trakt' : 'local', now }));
  // Saved: the device's own rows answer the question from here on.
  if (trakt) await forgetPlaySent(db, target.id, now);
}

/** Put a title on the wishlist, or take it off. */
export async function setWishlist(db: SQLiteDatabase, target: ActionTarget, on: boolean): Promise<void> {
  const rows = await heldRows(db, target.id);
  const trakt = await traktFor(target);
  const key = traktKey(target.type);

  if (on) {
    const onTraktNow = !!trakt && !traktMissed(await traktPost('/sync/watchlist', trakt.token, { [key]: [{ ids: trakt.ids }] }));
    await commit(db, {
      items: {
        upsert: [{
          mediaItemId: target.id, source: onTraktNow ? 'trakt' : 'local', relation: 'wishlist',
          status: null, rating: null, review: null, reviewedAt: null,
        }],
      },
    });
    return;
  }
  if (trakt && rows.some((r) => r.source === 'trakt' && r.relation === 'wishlist')) {
    await traktPost('/sync/watchlist/remove', trakt.token, { [key]: [{ ids: trakt.ids }] });
  }
  await commit(db, {
    items: {
      delete: rows.filter((r) => r.relation === 'wishlist' && isOurs(r.source))
        .map((r) => ({ mediaItemId: target.id, source: r.source, relation: 'wishlist' as const })),
    },
  });
}

/**
 * Take a title out of the library: its rating and its watched state, on Trakt
 * too. A game Steam says is owned stays owned.
 */
export async function removeFromLibrary(db: SQLiteDatabase, target: ActionTarget): Promise<void> {
  const rows = await heldRows(db, target.id);
  const trakt = await traktFor(target);
  const key = traktKey(target.type);

  if (trakt && rows.some((r) => r.source === 'trakt' && r.relation === 'library')) {
    // Both, or the next Trakt sync brings back whichever was left.
    await traktPost('/sync/ratings/remove', trakt.token, { [key]: [{ ids: trakt.ids }] });
    await traktPost('/sync/history/remove', trakt.token, { [key]: [{ ids: trakt.ids }] });
  }
  // Its play is gone from Trakt, so a later rating may log one again.
  if (trakt) await forgetPlaySent(db, target.id, Math.floor(Date.now() / 1000));
  await commit(db, {
    items: {
      delete: rows.filter((r) => r.relation === 'library' && isOurs(r.source))
        .map((r) => ({ mediaItemId: target.id, source: r.source, relation: 'library' as const })),
    },
  });
}

/**
 * Stop a title showing up in recommendations and in Up next, or let it again.
 * A display preference and nothing else: it touches neither the library nor the
 * wishlist nor any provider, and the title stays findable by name. The Worker
 * first, then the device, like every other action here.
 */
export async function setHidden(db: SQLiteDatabase, mediaItemId: string, hidden: boolean): Promise<void> {
  const write: StateWrite = { hidden: hidden ? { add: [mediaItemId] } : { remove: [mediaItemId] } };
  const saved = await api.writeState(write);
  await applyLocalWrite(db, write, saved?.skipped);
}

/**
 * Follow or avoid a tag, person, studio or franchise, or take that back
 * (`mode` null). A follow moves the score's pull axis for that facet to the
 * most anyone can seek out, an avoid to the least; neither touches how you
 * rate it (lib/fandexScore.ts). A score preference and nothing else: no
 * provider hears of it, and it never reaches a sync pull.
 */
export async function setFollow(db: SQLiteDatabase, facets: { facetId: string; label: string }[], mode: 'follow' | 'avoid' | null): Promise<void> {
  if (!facets.length) return;
  const write: StateWrite = { follows: mode ? { set: facets.map((f) => ({ facetId: f.facetId, mode, label: f.label })) } : { remove: facets.map((f) => f.facetId) } };
  const saved = await api.writeState(write);
  await applyLocalWrite(db, write, saved?.skipped);
}

/**
 * Say yes (1) or no (-1) to a tag of a title, or take it back (null), and
 * answer with the tag's new counts. It counts in your own Fandex Score at once
 * (`resolveFacets`), and for everybody once enough people agree
 * (docs/community-votes.md). Like a follow, no provider hears of it.
 *
 * `spelling` is for a tag found by searching: how the device's catalog copy
 * writes it. A title that carries it is sent along as the proof that Fandex
 * knows the tag, because only a known one can be added.
 */
export async function setTagVote(db: SQLiteDatabase, mediaItemId: string, tag: { key: string; spelling?: string }, vote: 1 | -1 | null): Promise<TagTally> {
  let seenOn: string | undefined;
  if (vote && tag.spelling) {
    // `instr`, not LIKE: a key holds `_` and `%` as themselves.
    const row = await db.getFirstAsync<{ id: string }>('SELECT id FROM catalog WHERE instr(facets, ?) > 0 LIMIT 1', [`"kind":"tag","key":${JSON.stringify(tag.spelling)}`]);
    seenOn = row?.id;
  }
  const { votes: [saved] } = await api.writeVotes(vote
    ? { set: [{ mediaItemId, tag: tag.spelling ?? tag.key, vote, ...(seenOn ? { seenOn } : {}) }] }
    : { remove: [{ mediaItemId, tag: tag.key }] });
  await applyLocalVote(db, { mediaItemId, tag: saved.tag, label: saved.label, vote });
  return saved;
}
