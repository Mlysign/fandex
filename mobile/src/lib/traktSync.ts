// Trakt, synced from the device.
//
// The device pulls what Trakt holds for the person, works out which catalog
// title each entry is, compares that with the account's Trakt rows, and sends
// the Worker the difference as explicit upserts and explicit deletes.
//
// ⚠️ THE PRUNE INVARIANT LIVES HERE NOW. A row is deleted because Trakt's answer
// no longer contains it, so the answer has to be whole and it has to be right:
//
//   • every Trakt list is read to its last page, and one failed page throws out
//     of the pull before anything is compared (trakt.ts → traktList);
//   • the comparison is against the Worker's rows, fetched fresh first, and a
//     failure there throws too;
//   • a title that could not be matched to the catalog THIS run (the Worker was
//     rate limited, or a provider was down) blocks every delete for the run;
//   • a run that would delete more than a tenth of what the account holds is
//     refused outright. A pull that came back short for a reason nobody
//     anticipated looks exactly like that.
//
// Only rows whose source is "trakt" are ever touched. A title Steam or TMDB
// also holds keeps those rows whatever Trakt says.

import type { SQLiteDatabase } from 'expo-sqlite';
import {
  api, ApiError,
  type EpisodeStateKey, type EpisodeStateUpsert, type ItemStateKey, type ItemStateUpsert, type ProviderRef,
} from '~/lib/api';
import { getMeta, setMeta } from '~/lib/db';
import { traktIds } from '~/lib/itemActions';
import { StaleSync, syncState } from '~/lib/stateSync';
import { TraktAuthError, traktAccessToken, traktGet, traktList, traktPost } from '~/lib/trakt';

const SYNCED_AT_KEY = 'trakt_synced_at';
/** Rows per write. The Worker takes 2,000; this leaves room. */
const WRITE_CHUNK = 1500;
/** Refs per lookup. Two refs per title (its Trakt id and its TMDB id). */
const LOOKUP_CHUNK = 2000;
/** New titles fetched per run. The Worker allows 30 fetches a minute; the rest wait for the next run. */
const MAX_RESOLVES_PER_RUN = 25;

type Kind = 'movie' | 'show';

export interface PulledTitle {
  type: Kind;
  traktId: number;
  tmdbId: number | null;
}
export interface PulledLibraryTitle extends PulledTitle {
  /** 1-10, or null when watched and not rated. */
  rating: number | null;
  /** Unix seconds: when it was rated, else when it was last watched. */
  reviewedAt: number | null;
}
export interface PulledEpisode { season: number; episode: number; watchedAt: number | null }

export interface TraktPull {
  library: PulledLibraryTitle[];
  wishlist: PulledTitle[];
  /**
   * Keyed by the show's Trakt id. Undefined when this run did not read the
   * episode history (the site's status file switched it off, pf-status): it
   * says NOTHING about episodes, so no episode row is added or deleted. An
   * empty map is an answer: Trakt holds no episodes for these shows.
   */
  episodesByShow: Map<number, PulledEpisode[]> | undefined;
}

/** The seven Trakt lists a sync reads, as Trakt answers them. */
export interface RawTraktPull {
  watchedMovies: unknown[];
  watchedShows: unknown[];
  ratedMovies: unknown[];
  ratedShows: unknown[];
  watchlistMovies: unknown[];
  watchlistShows: unknown[];
  /** Undefined when the run left the episode history out. Never `[]` for that. */
  episodeHistory: unknown[] | undefined;
}

// Trakt's payloads are read field by field. A shape that is not what is
// expected yields nothing for that entry, never a guess.
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null);

function unix(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const ms = Date.parse(v);
  return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

function titleOf(entry: unknown, kind: Kind): PulledTitle | null {
  const ids = obj(obj(obj(entry)[kind]).ids);
  const traktId = int(ids.trakt);
  return traktId == null ? null : { type: kind, traktId, tmdbId: int(ids.tmdb) };
}

/**
 * Turn Trakt's seven answers into what the account should hold.
 *
 * The same reading the site's adapter made (src/lib/sources/adapters/trakt.ts):
 * the library is what was WATCHED, a rating decorates a watched title and does
 * not put an unwatched one in the library, and the episode history is an event
 * log folded to one row per episode with the latest play. Season 0 (specials)
 * is left out, as it always was, so "next episode" never lands on a special.
 */
export function foldTraktPull(raw: RawTraktPull): TraktPull {
  const ratings = (list: unknown[], kind: Kind) => {
    const map = new Map<number, { rating: number | null; ratedAt: number | null }>();
    for (const r of list) {
      const t = titleOf(r, kind);
      if (t) map.set(t.traktId, { rating: int(obj(r).rating), ratedAt: unix(obj(r).rated_at) });
    }
    return map;
  };

  const library: PulledLibraryTitle[] = [];
  const watched = (list: unknown[], kind: Kind, rated: ReturnType<typeof ratings>) => {
    for (const e of list) {
      const t = titleOf(e, kind);
      if (!t) continue;
      const r = rated.get(t.traktId);
      library.push({ ...t, rating: r?.rating ?? null, reviewedAt: r?.ratedAt ?? unix(obj(e).last_watched_at) });
    }
  };
  watched(raw.watchedMovies, 'movie', ratings(raw.ratedMovies, 'movie'));
  watched(raw.watchedShows, 'show', ratings(raw.ratedShows, 'show'));

  const wishlist: PulledTitle[] = [];
  for (const e of raw.watchlistMovies) { const t = titleOf(e, 'movie'); if (t) wishlist.push(t); }
  for (const e of raw.watchlistShows) { const t = titleOf(e, 'show'); if (t) wishlist.push(t); }

  if (raw.episodeHistory === undefined) return { library, wishlist, episodesByShow: undefined };
  const byShow = new Map<number, Map<string, PulledEpisode>>();
  for (const h of raw.episodeHistory) {
    const showId = int(obj(obj(obj(h).show).ids).trakt);
    const ep = obj(obj(h).episode);
    const season = int(ep.season);
    const episode = int(ep.number);
    if (showId == null || season == null || season === 0 || episode == null) continue;
    const watchedAt = unix(obj(h).watched_at);
    const forShow = byShow.get(showId) ?? new Map<string, PulledEpisode>();
    const key = `${season}:${episode}`;
    const prev = forShow.get(key);
    if (!prev || (watchedAt ?? 0) > (prev.watchedAt ?? 0)) forShow.set(key, { season, episode, watchedAt });
    byShow.set(showId, forShow);
  }
  const episodesByShow = new Map<number, PulledEpisode[]>();
  for (const [showId, eps] of byShow) episodesByShow.set(showId, [...eps.values()]);

  return { library, wishlist, episodesByShow };
}

/**
 * Titles Trakt holds both as rated and on the watchlist. Fandex's rule is that
 * rating a title takes it off the wishlist (itemActions.ts), and Trakt does not
 * apply it to a rating made on its own site. Nils, 2026-10-15: "always keep
 * Trakt and Fandex in sync", so the sync takes these off Trakt's watchlist and
 * never puts them on the Fandex wishlist (SM63).
 */
export function ratedButWishlisted(pull: TraktPull): PulledTitle[] {
  const rated = new Set(pull.library.filter((t) => t.rating != null).map(titleKey));
  return pull.wishlist.filter((t) => rated.has(titleKey(t)));
}

// ── The comparison ───────────────────────────────────────────────────────────

export interface LocalItemRow {
  mediaItemId: string;
  relation: string;
  status: string | null;
  rating: number | null;
  review: string | null;
  reviewedAt: number | null;
}
export interface LocalEpisodeRow extends EpisodeStateKey { watchedAt: number | null; sources: string[] }

export interface TraktPlan {
  itemUpserts: ItemStateUpsert[];
  itemDeletes: ItemStateKey[];
  episodeUpserts: EpisodeStateUpsert[];
  episodeDeletes: EpisodeStateKey[];
  /** Trakt entries with no catalog title: no TMDB id to fetch by, or TMDB has no such title. */
  unmatched: number;
}

/** A run that would delete too much. Nothing was written. */
export class TraktSyncRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TraktSyncRefused';
  }
}

const titleKey = (t: { type: string; traktId: number }) => `${t.type}:${t.traktId}`;
const sameNumber = (a: number | null, b: number | null) => (a == null || b == null ? a == b : Math.abs(a - b) < 0.001);

/**
 * What to send the Worker so the account's Trakt rows match the pull.
 *
 * `ids` maps a title (`movie:123`, by Trakt id) to its catalog item. `deferred`
 * is how many titles could not be matched for a reason that may pass (see the
 * header): any at all and nothing is deleted this run.
 */
export function planTraktSync(input: {
  pull: TraktPull;
  ids: Map<string, string>;
  deferred: number;
  localItems: LocalItemRow[];
  localEpisodes: LocalEpisodeRow[];
}): TraktPlan {
  const { pull, ids, deferred, localItems, localEpisodes } = input;
  let unmatched = 0;

  const wanted = new Map<string, ItemStateUpsert>();
  const want = (t: PulledTitle, relation: 'library' | 'wishlist', fields: Pick<ItemStateUpsert, 'status' | 'rating' | 'reviewedAt'>) => {
    const mediaItemId = ids.get(titleKey(t));
    if (!mediaItemId) { unmatched++; return; }
    const key = `${mediaItemId}|${relation}`;
    const prev = wanted.get(key);
    // Two Trakt entries can be one catalog title. Keep the one that carries a rating.
    if (prev && (prev.rating != null || fields.rating == null)) return;
    wanted.set(key, { mediaItemId, source: 'trakt', relation, review: null, ...fields });
  };
  for (const t of pull.library) want(t, 'library', { status: 'watched', rating: t.rating, reviewedAt: t.reviewedAt });
  const leaving = new Set(ratedButWishlisted(pull).map(titleKey));
  for (const t of pull.wishlist) if (!leaving.has(titleKey(t))) want(t, 'wishlist', { status: null, rating: null, reviewedAt: null });

  const local = new Map(localItems.map((r) => [`${r.mediaItemId}|${r.relation}`, r]));
  const itemUpserts: ItemStateUpsert[] = [];
  for (const [key, row] of wanted) {
    const have = local.get(key);
    if (have && have.status === row.status && sameNumber(have.rating, row.rating) && sameNumber(have.reviewedAt, row.reviewedAt)) continue;
    // A review is not something Trakt's lists carry. Whatever the row holds stays.
    itemUpserts.push({ ...row, review: have?.review ?? null });
  }
  const itemDeletes: ItemStateKey[] = [];
  for (const [key, row] of local) {
    if (wanted.has(key)) continue;
    if (row.relation !== 'library' && row.relation !== 'wishlist') continue;
    itemDeletes.push({ mediaItemId: row.mediaItemId, source: 'trakt', relation: row.relation });
  }

  // A run that did not read the episode history says nothing about episodes:
  // none added, and above all none deleted (the prune invariant).
  const { episodesByShow } = pull;
  if (episodesByShow === undefined) {
    if (deferred > 0) return { itemUpserts, itemDeletes: [], episodeUpserts: [], episodeDeletes: [], unmatched };
    refuseTooManyItemDeletes(itemDeletes.length, localItems.length);
    return { itemUpserts, itemDeletes, episodeUpserts: [], episodeDeletes: [], unmatched };
  }

  // Episodes belong to a show in the library. A show Trakt lists as watched
  // with no history is authoritative too: it has no episodes.
  const wantedEpisodes = new Map<string, EpisodeStateKey & { watchedAt: number | null }>();
  for (const t of pull.library) {
    if (t.type !== 'show') continue;
    const mediaItemId = ids.get(titleKey(t));
    if (!mediaItemId) continue;
    for (const e of episodesByShow.get(t.traktId) ?? []) {
      const key = `${mediaItemId}|${e.season}|${e.episode}`;
      const prev = wantedEpisodes.get(key);
      if (!prev || (e.watchedAt ?? 0) > (prev.watchedAt ?? 0)) {
        wantedEpisodes.set(key, { mediaItemId, season: e.season, episode: e.episode, watchedAt: e.watchedAt });
      }
    }
  }
  const localEps = new Map(localEpisodes.map((r) => [`${r.mediaItemId}|${r.season}|${r.episode}`, r]));
  const episodeUpserts: EpisodeStateUpsert[] = [];
  for (const [key, row] of wantedEpisodes) {
    const have = localEps.get(key);
    if (have && have.sources.includes('trakt') && sameNumber(have.watchedAt, row.watchedAt)) continue;
    episodeUpserts.push({ ...row, sources: [...new Set([...(have?.sources ?? []), 'trakt'])] });
  }
  const episodeDeletes: EpisodeStateKey[] = [];
  for (const [key, row] of localEps) {
    if (wantedEpisodes.has(key)) continue;
    // Only a row Trakt alone vouches for. One the person ticked in Fandex stays.
    if (row.sources.length !== 1 || row.sources[0] !== 'trakt') continue;
    episodeDeletes.push({ mediaItemId: row.mediaItemId, season: row.season, episode: row.episode });
  }

  if (deferred > 0) return { itemUpserts, itemDeletes: [], episodeUpserts, episodeDeletes: [], unmatched };

  refuseTooManyItemDeletes(itemDeletes.length, localItems.length);
  const traktOnlyEpisodes = localEpisodes.filter((r) => r.sources.length === 1 && r.sources[0] === 'trakt').length;
  if (tooMany(episodeDeletes.length, traktOnlyEpisodes, 100)) {
    throw new TraktSyncRefused(
      `Trakt's answer is missing ${episodeDeletes.length} of the ${traktOnlyEpisodes} episodes this account holds from it. Nothing was changed.`,
    );
  }
  return { itemUpserts, itemDeletes, episodeUpserts, episodeDeletes, unmatched };
}

/** A run that would delete more than a tenth of what the account holds (at least 20) is refused. */
const tooMany = (deletes: number, held: number, floor: number) => deletes > Math.max(floor, Math.floor(held / 10));
function refuseTooManyItemDeletes(deletes: number, held: number): void {
  if (tooMany(deletes, held, 20)) {
    throw new TraktSyncRefused(`Trakt's answer is missing ${deletes} of the ${held} titles this account holds from it. Nothing was changed.`);
  }
}

// ── Running it ───────────────────────────────────────────────────────────────

export interface TraktSyncResult {
  /** True when the run only worked out what it would do. */
  dryRun: boolean;
  library: number;
  wishlist: number;
  episodes: number;
  itemsChanged: number;
  itemsRemoved: number;
  episodesChanged: number;
  episodesRemoved: number;
  /** Titles fetched into the catalog for the first time. */
  newTitles: number;
  /** Titles waiting for the next run because the Worker would not fetch more this minute. */
  deferred: number;
  unmatched: number;
  /** Rated titles taken off Trakt's watchlist this run (SM63). */
  watchlistTidied: number;
  /** Rated titles' wishlist rows from other sources removed this run. */
  wishlistTidied?: number;
  /** Episodes ticked without Trakt and sent to it this run. */
  episodesSent?: number;
  /**
   * True when the Worker held rows this device did not (a rating made on
   * another device), pulled before the comparison. The lists need re-reading
   * then even if Trakt itself changed nothing (SM77).
   */
  rowsPulled?: boolean;
  /** Trakt said nothing moved since the last full run, so nothing was pulled. */
  unchanged?: boolean;
  /** The site's status file had the episode history left out of this run. */
  episodesLeftOut?: boolean;
}

async function pullTrakt(accessToken: string, withEpisodes: boolean): Promise<TraktPull> {
  // One Promise.all on purpose: any of the seven failing rejects the lot, before
  // a single row is compared. Without episodes the history is not asked for at
  // all, and stays undefined: "says nothing", never "none".
  const [watchedMovies, watchedShows, ratedMovies, ratedShows, watchlistMovies, watchlistShows, episodeHistory] = await Promise.all([
    traktList('/sync/watched/movies', accessToken),
    traktList('/sync/watched/shows?extended=noseasons', accessToken),
    traktList('/sync/ratings/movies', accessToken),
    traktList('/sync/ratings/shows', accessToken),
    traktList('/sync/watchlist/movies', accessToken),
    traktList('/sync/watchlist/shows', accessToken),
    withEpisodes ? traktList('/sync/history/episodes', accessToken) : Promise.resolve(undefined),
  ]);
  return foldTraktPull({ watchedMovies, watchedShows, ratedMovies, ratedShows, watchlistMovies, watchlistShows, episodeHistory });
}

/**
 * Which catalog item each pulled title is. Held titles are answered by one
 * lookup per 1,000; a title nobody holds is fetched by its TMDB id, a few per
 * run. Throws when the lookup itself fails: an unknown mapping must not be
 * mistaken for "not in the catalog".
 */
async function matchTitles(titles: PulledTitle[]): Promise<{ ids: Map<string, string>; newTitles: number; deferred: number }> {
  const unique = new Map<string, PulledTitle>();
  for (const t of titles) if (!unique.has(titleKey(t))) unique.set(titleKey(t), t);

  const refs: ProviderRef[] = [];
  for (const t of unique.values()) {
    refs.push({ source: 'trakt', type: t.type, id: String(t.traktId) });
    if (t.tmdbId != null) refs.push({ source: 'tmdb', type: t.type, id: String(t.tmdbId) });
  }
  const held = new Map<string, string>();
  for (let i = 0; i < refs.length; i += LOOKUP_CHUNK) {
    const res = await api.lookup(refs.slice(i, i + LOOKUP_CHUNK));
    for (const f of res.found) held.set(`${f.source}:${f.type}:${f.id}`, f.mediaItemId);
  }

  const ids = new Map<string, string>();
  const toFetch: PulledTitle[] = [];
  for (const t of unique.values()) {
    const id = held.get(`trakt:${t.type}:${t.traktId}`) ?? (t.tmdbId != null ? held.get(`tmdb:${t.type}:${t.tmdbId}`) : undefined);
    if (id) ids.set(titleKey(t), id);
    else if (t.tmdbId != null) toFetch.push(t);
  }

  let newTitles = 0;
  let deferred = 0;
  for (let i = 0; i < toFetch.length; i++) {
    const t = toFetch[i];
    if (i >= MAX_RESOLVES_PER_RUN) { deferred = toFetch.length - i; break; }
    try {
      const res = await api.resolve('tmdb', t.type, String(t.tmdbId));
      ids.set(titleKey(t), res.id);
      if (res.created) newTitles++;
    } catch (e) {
      // TMDB has no such title: that is an answer, and the entry stays unmatched.
      if (e instanceof ApiError && e.code === 'not-found') continue;
      // Rate limited, out of budget, provider down, offline: all may pass. Stop
      // asking, and let the plan hold back its deletes.
      deferred = toFetch.length - i;
      break;
    }
  }
  return { ids, newTitles, deferred };
}

async function localTraktRows(db: SQLiteDatabase): Promise<{ items: LocalItemRow[]; episodes: LocalEpisodeRow[] }> {
  const items = await db.getAllAsync<{
    media_item_id: string; relation: string; status: string | null; rating: number | null; review: string | null; reviewed_at: number | null;
  }>("SELECT media_item_id, relation, status, rating, review, reviewed_at FROM item_state WHERE source = 'trakt'");
  const episodes = await db.getAllAsync<{ media_item_id: string; season: number; episode: number; watched_at: number | null; sources: string }>(
    'SELECT media_item_id, season, episode, watched_at, sources FROM episode_state',
  );
  return {
    items: items.map((r) => ({
      mediaItemId: r.media_item_id, relation: r.relation, status: r.status, rating: r.rating, review: r.review, reviewedAt: r.reviewed_at,
    })),
    episodes: episodes.map((r) => {
      let sources: string[] = [];
      try { const s: unknown = JSON.parse(r.sources); if (Array.isArray(s)) sources = s.filter((x): x is string => typeof x === 'string'); } catch { /* no sources */ }
      return { mediaItemId: r.media_item_id, season: r.season, episode: r.episode, watchedAt: r.watched_at, sources };
    }),
  };
}

// ── Ticks made without Trakt, sent to it ─────────────────────────────────────
//
// A device with no Trakt sign-in saves an episode tick to Fandex alone, source
// `local` (upNext.ts). Once the account syncs Trakt, those ticks are sent there,
// so the two agree. It ADDS history and deletes nothing, so the prune invariant
// is not in play; what matters is never sending a play Trakt already has, which
// would be a second play there. So it runs only after a run that matched every
// title (a show this run could not match has its Trakt episodes unmarked), on
// the device's copy as the run left it, and a show Trakt took is marked
// `trakt` at once, so it is never sent again.

type ShowIds = { trakt: number } | { tmdb: number };
export interface EpisodePush { mediaItemId: string; ids: ShowIds; episodes: LocalEpisodeRow[] }

/** Episodes per request: a big account connecting Trakt for the first time can hold thousands. */
const PUSH_CHUNK = 500;
/** A show Trakt did not know is not offered again for this long. */
const PUSH_MISSED_TTL = 7 * 86_400;
const PUSH_MISSED_KEY = 'trakt_push_missed';

/** Which shows to send, and which of their episodes. Pure, so the rule has a test. */
export function planEpisodePush(
  local: LocalEpisodeRow[],
  idsOf: (mediaItemId: string) => ShowIds | null | undefined,
  skip: ReadonlySet<string>,
): EpisodePush[] {
  const byShow = new Map<string, LocalEpisodeRow[]>();
  for (const r of local) {
    if (r.sources.includes('trakt') || r.season <= 0) continue;
    byShow.set(r.mediaItemId, [...(byShow.get(r.mediaItemId) ?? []), r]);
  }
  const out: EpisodePush[] = [];
  for (const [mediaItemId, episodes] of byShow) {
    if (skip.has(mediaItemId)) continue;
    // Undefined: not in the catalog copy yet, asked again next run. Null: no id Trakt could take.
    const ids = idsOf(mediaItemId);
    if (!ids) continue;
    out.push({ mediaItemId, ids, episodes: [...episodes].sort((a, b) => a.season - b.season || a.episode - b.episode) });
  }
  return out;
}

/** Trakt's `/sync/history` body for these shows. A tick's own time goes with it; one without lets Trakt use now. */
export function episodePushBody(shows: EpisodePush[]): { shows: unknown[] } {
  return {
    shows: shows.map((s) => {
      const seasons = new Map<number, { number: number; watched_at?: string }[]>();
      for (const e of s.episodes) {
        seasons.set(e.season, [...(seasons.get(e.season) ?? []), {
          number: e.episode,
          ...(e.watchedAt ? { watched_at: new Date(e.watchedAt * 1000).toISOString() } : {}),
        }]);
      }
      return { ids: s.ids, seasons: [...seasons].map(([number, episodes]) => ({ number, episodes })) };
    }),
  };
}

/** The shows a `/sync/history` answer lists under `not_found.shows`, by the ids they were sent with. */
export function missedShows(answer: unknown, sent: EpisodePush[]): Set<string> {
  const nf = (answer as { not_found?: { shows?: unknown } } | null)?.not_found?.shows;
  const out = new Set<string>();
  if (!Array.isArray(nf)) return out;
  for (const miss of nf) {
    const ids = (miss as { ids?: Record<string, unknown> })?.ids ?? {};
    for (const s of sent) {
      if (('trakt' in s.ids && ids.trakt === s.ids.trakt) || ('tmdb' in s.ids && ids.tmdb === s.ids.tmdb)) out.add(s.mediaItemId);
    }
  }
  return out;
}

/** Send this account's Fandex-only ticks to Trakt. Returns how many episodes Trakt took. */
async function pushLocalEpisodes(db: SQLiteDatabase, accessToken: string, current: () => void): Promise<number> {
  const local = (await localTraktRows(db)).episodes;
  if (!local.some((r) => !r.sources.includes('trakt'))) return 0;
  const now = Math.floor(Date.now() / 1000);
  let missed: Record<string, number> = {};
  try { missed = JSON.parse((await getMeta(db, PUSH_MISSED_KEY)) ?? '{}') as Record<string, number>; } catch { /* start again */ }
  const skip = new Set(Object.entries(missed).filter(([, at]) => now - at < PUSH_MISSED_TTL).map(([id]) => id));

  const ids = new Map<string, ShowIds | null>();
  const wanted = [...new Set(local.filter((r) => !r.sources.includes('trakt')).map((r) => r.mediaItemId))];
  for (let i = 0; i < wanted.length; i += 200) {
    const chunk = wanted.slice(i, i + 200);
    const rows = await db.getAllAsync<{ id: string; vector: string }>(
      `SELECT id, vector FROM catalog WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk,
    );
    for (const r of rows) {
      let sources: { source: string; sourceId: string }[] = [];
      try { sources = (JSON.parse(r.vector) as { sources?: typeof sources }).sources ?? []; } catch { /* none */ }
      ids.set(r.id, traktIds({ sources }));
    }
  }
  const plan = planEpisodePush(local, (id) => ids.get(id), skip);

  let taken = 0;
  let batch: EpisodePush[] = [];
  const send = async () => {
    if (!batch.length) return;
    const sent = batch;
    batch = [];
    current();
    const answer = await traktPost('/sync/history', accessToken, episodePushBody(sent));
    const lost = missedShows(answer, sent);
    for (const id of lost) missed[id] = now;
    // A show Trakt took is marked at once. An episode it did not know stays
    // marked too: sent again, any it did know would be a second play.
    const upsert: EpisodeStateUpsert[] = sent.filter((s) => !lost.has(s.mediaItemId)).flatMap((s) => s.episodes.map((e) => ({
      mediaItemId: e.mediaItemId, season: e.season, episode: e.episode, watchedAt: e.watchedAt,
      sources: [...new Set([...e.sources, 'trakt'])],
    })));
    for (let i = 0; i < upsert.length; i += WRITE_CHUNK) {
      current();
      await api.writeState({ episodes: { upsert: upsert.slice(i, i + WRITE_CHUNK) } });
    }
    taken += upsert.length;
  };
  for (const show of plan) {
    if (batch.length && batch.reduce((n, s) => n + s.episodes.length, 0) + show.episodes.length > PUSH_CHUNK) await send();
    batch.push(show);
  }
  await send();
  if (Object.keys(missed).length) await setMeta(db, PUSH_MISSED_KEY, JSON.stringify(missed));
  return taken;
}

/** `current` throws once the session changed: the writes go out under whichever session `api` holds NOW. */
async function writePlan(plan: TraktPlan, current: () => void): Promise<void> {
  const chunks = <T,>(rows: T[]): T[][] => {
    const out: T[][] = [];
    for (let i = 0; i < rows.length; i += WRITE_CHUNK) out.push(rows.slice(i, i + WRITE_CHUNK));
    return out;
  };
  const write = async (w: Parameters<typeof api.writeState>[0]) => { current(); await api.writeState(w); };
  // Upserts before deletes: if the run dies half way, the account has gained
  // rows it should have, and lost none it should keep.
  for (const upsert of chunks(plan.itemUpserts)) await write({ items: { upsert } });
  for (const upsert of chunks(plan.episodeUpserts)) await write({ episodes: { upsert } });
  for (const del of chunks(plan.itemDeletes)) await write({ items: { delete: del } });
  for (const del of chunks(plan.episodeDeletes)) await write({ episodes: { delete: del } });
}

/**
 * One Trakt sync. Throws TraktAuthError when Trakt needs a new sign-in,
 * TraktSyncRefused when the run would delete too much, and whatever the network
 * threw otherwise. In every one of those cases nothing was deleted.
 */
export async function syncTrakt(
  db: SQLiteDatabase,
  opts: {
    dryRun?: boolean;
    /** False once the session this run started for is gone (a sign-out, another account). Checked before every write. */
    stillCurrent?: () => boolean;
    /** An automatic run: skip the pull when Trakt says nothing moved since the last full run. */
    skipIfUnchanged?: boolean;
    /**
     * False leaves the episode history out of this run (the site's status file,
     * `lib/siteStatus.ts`): no episode row is added, deleted or sent to Trakt,
     * and the run does not count as a full one, so the next normal run brings
     * the episodes. Default true.
     */
    episodes?: boolean;
  } = {},
): Promise<TraktSyncResult> {
  const current = () => { if (opts.stillCurrent && !opts.stillCurrent()) throw new StaleSync(); };
  const accessToken = await traktAccessToken();
  // The comparison is against the Worker's rows, so the device's copy of them
  // has to be current first.
  const rowsPulled = (await syncState(db, false, opts.stillCurrent, { reuseRecentCheck: true })).changed;

  // Trakt's own "when did anything last change". The full pull is seven lists
  // read to their last page, the episode history included, and on most runs
  // nothing moved. Asked on every run, compared only on an automatic one.
  let activity: string | null = null;
  try {
    activity = lastActivity(await traktGet('/sync/last_activities', accessToken));
  } catch (e) {
    if (e instanceof TraktAuthError) throw e;
    // Unknown: run the full pull, which says what is wrong if anything is.
  }
  if (opts.skipIfUnchanged && activity && !rowsPulled && activity === (await getMeta(db, ACTIVITY_KEY))) {
    current();
    await setMeta(db, SYNCED_AT_KEY, String(Date.now()));
    return { ...EMPTY_RESULT, dryRun: !!opts.dryRun, unchanged: true };
  }

  // The rows as they were before the slow part. An edit made on this device
  // while Trakt is read (a rating, a tick) is not in Trakt's answer yet, and
  // the plan would undo it. Any row that moved during the run is left alone
  // and settled by the next one.
  const before = await localTraktRows(db);
  const withEpisodes = opts.episodes !== false;
  const pull = await pullTrakt(accessToken, withEpisodes);
  const { ids, newTitles, deferred } = await matchTitles([...pull.library, ...pull.wishlist]);
  const local = await localTraktRows(db);
  const plan = withoutRowsChangedDuringRun(
    planTraktSync({ pull, ids, deferred, localItems: local.items, localEpisodes: local.episodes }),
    before, local,
  );
  const tidy = ratedButWishlisted(pull);

  const result: TraktSyncResult = {
    dryRun: !!opts.dryRun,
    library: pull.library.length,
    wishlist: pull.wishlist.length,
    episodes: [...(pull.episodesByShow?.values() ?? [])].reduce((n, e) => n + e.length, 0),
    episodesLeftOut: !withEpisodes,
    itemsChanged: plan.itemUpserts.length,
    itemsRemoved: plan.itemDeletes.length,
    episodesChanged: plan.episodeUpserts.length,
    episodesRemoved: plan.episodeDeletes.length,
    newTitles,
    deferred,
    unmatched: plan.unmatched,
    watchlistTidied: 0,
    rowsPulled,
  };
  if (opts.dryRun) {
    console.log('trakt_sync', JSON.stringify({ ...result, wouldTidy: tidy.length, localItems: local.items.length, localEpisodes: local.episodes.length }));
    return result;
  }

  current();
  // Take rated titles off Trakt's watchlist. A failure here is left for the next
  // run: the plan already keeps them off the Fandex wishlist either way.
  if (tidy.length) {
    const body: Record<string, { ids: { trakt: number } }[]> = {};
    for (const t of tidy) (body[`${t.type}s`] ??= []).push({ ids: { trakt: t.traktId } });
    try {
      await traktPost('/sync/watchlist/remove', accessToken, body);
      result.watchlistTidied = tidy.length;
    } catch (e) {
      console.warn('trakt_watchlist_tidy_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    }
  }
  // Counts only. What a person watched does not belong in a device log.
  console.log('trakt_sync', JSON.stringify({ ...result, localItems: local.items.length, localEpisodes: local.episodes.length }));

  const changes = result.itemsChanged + result.itemsRemoved + result.episodesChanged + result.episodesRemoved;
  if (changes > 0) {
    await writePlan(plan, current);
  }
  // A rated title on the wishlist from another source: an old TMDB row from the
  // site, or one made here before rating it elsewhere. Same rule (SM63).
  const leftovers = ratedWishlistLeftovers(await db.getAllAsync<HeldRow>('SELECT media_item_id, source, relation, rating FROM item_state'));
  if (leftovers.length) {
    current();
    await api.writeState({ items: { delete: leftovers } });
    result.wishlistTidied = leftovers.length;
  }
  // One pull after all the writes, of the kinds they touched, where there were two full ones.
  if (changes > 0 || leftovers.length) await syncState(db, false, opts.stillCurrent);
  // Ticks made without Trakt go to it now, on the copy the pull above left.
  // Not after a run that left titles unmatched: their Trakt episodes are not
  // marked yet, and sending them would be second plays. Nor after a run that
  // left the episodes out: it does not know which ones Trakt already has.
  if (deferred === 0 && withEpisodes) {
    result.episodesSent = await pushLocalEpisodes(db, accessToken, current);
    if (result.episodesSent > 0) await syncState(db, false, opts.stillCurrent);
  }
  current();
  await setMeta(db, SYNCED_AT_KEY, String(Date.now()));
  // Kept only after a run that matched everything: a run that left titles for
  // later must not let the next one skip because Trakt itself did not move. A
  // run without the episodes is not a full one either.
  if (activity && deferred === 0 && withEpisodes) await setMeta(db, ACTIVITY_KEY, activity);
  return result;
}

const ACTIVITY_KEY = 'trakt_last_activity';

const EMPTY_RESULT: TraktSyncResult = {
  dryRun: false, library: 0, wishlist: 0, episodes: 0, itemsChanged: 0, itemsRemoved: 0, episodesChanged: 0,
  episodesRemoved: 0, newTitles: 0, deferred: 0, unmatched: 0, watchlistTidied: 0, rowsPulled: false,
};

/** The stamp of Trakt's last change to anything, from /sync/last_activities, or null. */
export function lastActivity(answer: unknown): string | null {
  const all = (answer as { all?: unknown } | null)?.all;
  return typeof all === 'string' && all ? all : null;
}

/** The run outlived the session it was started for. Nothing more was written. */
export { StaleSync };

/**
 * The plan without any row that changed on this device between `before` and
 * `after`: an edit made while Trakt was being read is newer than Trakt's
 * answer, and acting on the answer would undo it. Pure, for its test.
 */
export function withoutRowsChangedDuringRun(
  plan: TraktPlan,
  before: { items: LocalItemRow[]; episodes: LocalEpisodeRow[] },
  after: { items: LocalItemRow[]; episodes: LocalEpisodeRow[] },
): TraktPlan {
  const changed = <T,>(a: T[], b: T[], key: (r: T) => string): Set<string> => {
    const was = new Map(a.map((r) => [key(r), JSON.stringify(r)]));
    const now = new Map(b.map((r) => [key(r), JSON.stringify(r)]));
    const out = new Set<string>();
    for (const [k, v] of was) if (now.get(k) !== v) out.add(k);
    for (const k of now.keys()) if (!was.has(k)) out.add(k);
    return out;
  };
  const itemKey = (r: { mediaItemId: string; relation: string }) => `${r.mediaItemId}|${r.relation}`;
  const episodeKey = (r: { mediaItemId: string; season: number; episode: number }) => `${r.mediaItemId}|${r.season}|${r.episode}`;
  const items = changed(before.items, after.items, itemKey);
  const episodes = changed(before.episodes, after.episodes, episodeKey);
  if (!items.size && !episodes.size) return plan;
  return {
    ...plan,
    itemUpserts: plan.itemUpserts.filter((r) => !items.has(itemKey(r))),
    itemDeletes: plan.itemDeletes.filter((r) => !items.has(itemKey(r))),
    episodeUpserts: plan.episodeUpserts.filter((r) => !episodes.has(episodeKey(r))),
    episodeDeletes: plan.episodeDeletes.filter((r) => !episodes.has(episodeKey(r))),
  };
}

interface HeldRow { media_item_id: string; source: string; relation: string; rating: number | null }

/**
 * Wishlist rows of rated titles that are neither Trakt's (the plan handles
 * those) nor Steam's (Steam's wishlist is edited on Steam, and this app never
 * writes a Steam row). Rating a title takes it off the wishlist (itemActions.ts);
 * this keeps that true for rows the rating did not see.
 */
export function ratedWishlistLeftovers(rows: HeldRow[]): ItemStateKey[] {
  const rated = new Set(rows.filter((r) => r.relation === 'library' && r.rating != null).map((r) => r.media_item_id));
  return rows
    .filter((r) => r.relation === 'wishlist' && rated.has(r.media_item_id) && r.source !== 'steam' && r.source !== 'trakt')
    .map((r) => ({ mediaItemId: r.media_item_id, source: r.source, relation: 'wishlist' as const }));
}

/** Unix ms of the last Trakt sync that finished, or null. */
export async function traktSyncedAt(db: SQLiteDatabase): Promise<number | null> {
  const raw = await getMeta(db, SYNCED_AT_KEY);
  return raw ? Number(raw) : null;
}

/** Signing out: the next account must not inherit this one's "synced a minute ago". */
export async function clearTraktSync(db: SQLiteDatabase): Promise<void> {
  await db.runAsync('DELETE FROM meta WHERE key = ?', [SYNCED_AT_KEY]);
}
