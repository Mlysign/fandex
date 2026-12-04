import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-crypto', () => ({}));
vi.mock('~/lib/storage', () => ({ secretGet: vi.fn(), secretSet: vi.fn(), secretDelete: vi.fn() }));

import {
  episodePushBody, foldTraktPull, missedShows, planEpisodePush, planTraktSync, ratedButWishlisted, ratedWishlistLeftovers, TraktSyncRefused,
  type LocalEpisodeRow, type LocalItemRow, type RawTraktPull, type TraktPull,
} from './traktSync';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';

const empty: RawTraktPull = {
  watchedMovies: [], watchedShows: [], ratedMovies: [], ratedShows: [], watchlistMovies: [], watchlistShows: [], episodeHistory: [],
};
const movie = (trakt: number, tmdb: number | null = trakt + 1000) => ({ movie: { ids: { trakt, tmdb } } });
const show = (trakt: number, tmdb: number | null = trakt + 1000) => ({ show: { ids: { trakt, tmdb } } });
const play = (showId: number, season: number, number: number, at: string) => ({
  watched_at: at, show: { ids: { trakt: showId } }, episode: { season, number },
});

describe('reading what Trakt answered', () => {
  it('makes the library from what was watched, and decorates it with ratings', () => {
    const pull = foldTraktPull({
      ...empty,
      watchedMovies: [{ ...movie(1), last_watched_at: '2026-01-02T00:00:00.000Z' }, { ...movie(2), last_watched_at: '2026-01-03T00:00:00.000Z' }],
      ratedMovies: [{ ...movie(1), rating: 8, rated_at: '2026-02-01T00:00:00.000Z' }, { ...movie(9), rating: 3, rated_at: '2026-02-01T00:00:00.000Z' }],
    });
    expect(pull.library).toEqual([
      { type: 'movie', traktId: 1, tmdbId: 1001, rating: 8, reviewedAt: Date.parse('2026-02-01T00:00:00.000Z') / 1000 },
      { type: 'movie', traktId: 2, tmdbId: 1002, rating: null, reviewedAt: Date.parse('2026-01-03T00:00:00.000Z') / 1000 },
    ]);
    // Rated and never watched is not in the library, as on the site.
    expect(pull.library.some((t) => t.traktId === 9)).toBe(false);
  });

  it('folds the play log to one row per episode, the latest play, and drops specials', () => {
    const pull = foldTraktPull({
      ...empty,
      episodeHistory: [
        play(5, 1, 1, '2025-01-01T00:00:00.000Z'),
        play(5, 1, 1, '2026-01-01T00:00:00.000Z'),
        play(5, 0, 1, '2026-01-01T00:00:00.000Z'),
        play(5, 1, 2, '2025-06-01T00:00:00.000Z'),
      ],
    });
    expect(pull.episodesByShow?.get(5)).toEqual([
      { season: 1, episode: 1, watchedAt: Date.parse('2026-01-01T00:00:00.000Z') / 1000 },
      { season: 1, episode: 2, watchedAt: Date.parse('2025-06-01T00:00:00.000Z') / 1000 },
    ]);
  });

  it('keeps a history that was not read apart from one that was empty', () => {
    expect(foldTraktPull({ ...empty, episodeHistory: undefined }).episodesByShow).toBeUndefined();
    expect(foldTraktPull(empty).episodesByShow).toEqual(new Map());
  });

  it('skips an entry with no Trakt id instead of guessing', () => {
    const pull = foldTraktPull({ ...empty, watchedMovies: [{ movie: { ids: {} } }, { nonsense: true }, null], watchlistShows: [show(3)] });
    expect(pull.library).toEqual([]);
    expect(pull.wishlist).toEqual([{ type: 'show', traktId: 3, tmdbId: 1003 }]);
  });
});

const lib = (traktId: number, type: 'movie' | 'show' = 'movie', rating: number | null = 8, reviewedAt: number | null = 100) =>
  ({ type, traktId, tmdbId: null, rating, reviewedAt });
const localItem = (mediaItemId: string, over: Partial<LocalItemRow> = {}): LocalItemRow =>
  ({ mediaItemId, relation: 'library', status: 'watched', rating: 8, review: null, reviewedAt: 100, ...over });
const localEp = (mediaItemId: string, season: number, episode: number, over: Partial<LocalEpisodeRow> = {}): LocalEpisodeRow =>
  ({ mediaItemId, season, episode, watchedAt: 50, sources: ['trakt'], ...over });
const pullOf = (over: Partial<TraktPull>): TraktPull => ({ library: [], wishlist: [], episodesByShow: new Map(), ...over });

describe('working out what to send', () => {
  it('sends nothing when the account already matches Trakt', () => {
    const plan = planTraktSync({
      pull: pullOf({ library: [lib(1), lib(2, 'show')], episodesByShow: new Map([[2, [{ season: 1, episode: 1, watchedAt: 50 }]]]) }),
      ids: new Map([['movie:1', A], ['show:2', B]]),
      deferred: 0,
      localItems: [localItem(A), localItem(B)],
      localEpisodes: [localEp(B, 1, 1)],
    });
    expect(plan).toEqual({ itemUpserts: [], itemDeletes: [], episodeUpserts: [], episodeDeletes: [], unmatched: 0 });
  });

  it('upserts a new title and a changed rating, and keeps a review the row already holds', () => {
    const plan = planTraktSync({
      pull: pullOf({ library: [lib(1, 'movie', 9), lib(2)], wishlist: [{ type: 'movie', traktId: 3, tmdbId: null }] }),
      ids: new Map([['movie:1', A], ['movie:2', B], ['movie:3', C]]),
      deferred: 0,
      localItems: [localItem(A, { review: 'Loved it' })],
      localEpisodes: [],
    });
    expect(plan.itemUpserts).toEqual([
      { mediaItemId: A, source: 'trakt', relation: 'library', status: 'watched', rating: 9, reviewedAt: 100, review: 'Loved it' },
      { mediaItemId: B, source: 'trakt', relation: 'library', status: 'watched', rating: 8, reviewedAt: 100, review: null },
      { mediaItemId: C, source: 'trakt', relation: 'wishlist', status: null, rating: null, reviewedAt: null, review: null },
    ]);
    expect(plan.itemDeletes).toEqual([]);
  });

  it('deletes a row Trakt no longer lists', () => {
    const many = Array.from({ length: 30 }, (_, i) => `00000000-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`);
    const plan = planTraktSync({
      pull: pullOf({ library: many.map((_, i) => lib(100 + i)) }),
      ids: new Map(many.map((id, i) => [`movie:${100 + i}`, id])),
      deferred: 0,
      localItems: [...many.map((id) => localItem(id)), localItem(A, { relation: 'wishlist', status: null, rating: null, reviewedAt: null })],
      localEpisodes: [],
    });
    expect(plan.itemDeletes).toEqual([{ mediaItemId: A, source: 'trakt', relation: 'wishlist' }]);
  });

  it('deletes nothing while any title is still waiting to be matched', () => {
    const plan = planTraktSync({
      pull: pullOf({ library: [lib(1)] }),
      ids: new Map([['movie:1', A]]),
      deferred: 1,
      localItems: [localItem(A), localItem(B)],
      localEpisodes: [localEp(B, 1, 1)],
    });
    expect(plan.itemDeletes).toEqual([]);
    expect(plan.episodeDeletes).toEqual([]);
  });

  it('refuses a run that would delete most of the library, which is what a short pull looks like', () => {
    const held = Array.from({ length: 200 }, (_, i) => localItem(`00000000-0000-4000-8000-0000000002${String(i).padStart(2, '0')}`));
    expect(() => planTraktSync({ pull: pullOf({}), ids: new Map(), deferred: 0, localItems: held, localEpisodes: [] }))
      .toThrow(TraktSyncRefused);
  });

  it('refuses a run that would delete most of the episodes', () => {
    const eps = Array.from({ length: 2000 }, (_, i) => localEp(A, 1, i + 1));
    expect(() => planTraktSync({
      pull: pullOf({ library: [lib(1, 'show')] }), ids: new Map([['show:1', A]]), deferred: 0,
      localItems: [localItem(A)], localEpisodes: eps,
    })).toThrow(TraktSyncRefused);
  });

  it('adds new episodes, removes un-watched ones, and leaves an episode ticked in Fandex alone', () => {
    const plan = planTraktSync({
      pull: pullOf({ library: [lib(1, 'show')], episodesByShow: new Map([[1, [{ season: 1, episode: 1, watchedAt: 50 }, { season: 1, episode: 3, watchedAt: 70 }]]]) }),
      ids: new Map([['show:1', A]]),
      deferred: 0,
      localItems: [localItem(A)],
      localEpisodes: [localEp(A, 1, 1), localEp(A, 1, 2), localEp(A, 2, 1, { sources: ['local'] }), localEp(A, 2, 2, { sources: ['local', 'trakt'] })],
    });
    expect(plan.episodeUpserts).toEqual([{ mediaItemId: A, season: 1, episode: 3, watchedAt: 70, sources: ['trakt'] }]);
    expect(plan.episodeDeletes).toEqual([{ mediaItemId: A, season: 1, episode: 2 }]);
  });

  it('touches no episode when the run left the history out, and still syncs the titles', () => {
    // The status file switched episodes off: the history says nothing, so the
    // 2,000 episodes Trakt alone vouches for must all stay.
    const eps = Array.from({ length: 2000 }, (_, i) => localEp(A, 1, i + 1));
    const plan = planTraktSync({
      pull: pullOf({ library: [lib(1, 'show'), lib(2, 'movie', 9)], episodesByShow: undefined }),
      ids: new Map([['show:1', A], ['movie:2', B]]), deferred: 0,
      localItems: [localItem(A), localItem(C)], localEpisodes: eps,
    });
    expect(plan.episodeUpserts).toEqual([]);
    expect(plan.episodeDeletes).toEqual([]);
    expect(plan.itemUpserts.map((r) => r.mediaItemId)).toEqual([B]);
    expect(plan.itemDeletes).toEqual([{ mediaItemId: C, source: 'trakt', relation: 'library' }]);
  });

  it('still refuses a short pull of titles when the history was left out', () => {
    const held = Array.from({ length: 200 }, (_, i) => localItem(`00000000-0000-4000-8000-0000000002${String(i).padStart(2, '0')}`));
    expect(() => planTraktSync({ pull: pullOf({ episodesByShow: undefined }), ids: new Map(), deferred: 0, localItems: held, localEpisodes: [] }))
      .toThrow(TraktSyncRefused);
  });

  it('counts a Trakt entry with no catalog title, and writes nothing for it', () => {
    const plan = planTraktSync({ pull: pullOf({ library: [lib(1), lib(2)] }), ids: new Map([['movie:1', A]]), deferred: 0, localItems: [localItem(A)], localEpisodes: [] });
    expect(plan.unmatched).toBe(1);
    expect(plan.itemUpserts).toEqual([]);
  });

  it('never touches a relation it does not manage', () => {
    const plan = planTraktSync({
      pull: pullOf({ library: [lib(1)] }), ids: new Map([['movie:1', A]]), deferred: 0,
      localItems: [localItem(A), localItem(B, { relation: 'ignored' })], localEpisodes: [],
    });
    expect(plan.itemDeletes).toEqual([]);
  });
});

describe('a title rated on Trakt and still on its watchlist (SM63)', () => {
  const pull = pullOf({
    library: [lib(1, 'movie', 7), lib(2, 'movie', null)],
    wishlist: [{ type: 'movie', traktId: 1, tmdbId: null }, { type: 'movie', traktId: 2, tmdbId: null }, { type: 'movie', traktId: 3, tmdbId: null }],
  });

  it('is found only when rated: watched and unrated stays on the watchlist', () => {
    expect(ratedButWishlisted(pull).map((t) => t.traktId)).toEqual([1]);
  });

  it('is never put on the Fandex wishlist, and leaves it if it was there', () => {
    const plan = planTraktSync({
      pull,
      ids: new Map([['movie:1', A], ['movie:2', B], ['movie:3', C]]),
      deferred: 0,
      localItems: [localItem(A), localItem(A, { relation: 'wishlist', status: null, rating: null, reviewedAt: null })],
      localEpisodes: [],
    });
    expect(plan.itemUpserts.filter((u) => u.relation === 'wishlist').map((u) => u.mediaItemId)).toEqual([B, C]);
    expect(plan.itemDeletes).toEqual([{ mediaItemId: A, source: 'trakt', relation: 'wishlist' }]);
  });
});

describe('wishlist rows of rated titles from other sources', () => {
  it('removes an old TMDB or local row, never a Steam one, and leaves Trakt to the plan', () => {
    const row = (media_item_id: string, source: string, relation: string, rating: number | null = null) => ({ media_item_id, source, relation, rating });
    expect(ratedWishlistLeftovers([
      row(A, 'trakt', 'library', 5), row(A, 'tmdb', 'wishlist'), row(A, 'steam', 'wishlist'), row(A, 'trakt', 'wishlist'),
      row(B, 'local', 'library', null), row(B, 'local', 'wishlist'),
      row(C, 'local', 'library', 8), row(C, 'local', 'wishlist'),
    ])).toEqual([
      { mediaItemId: A, source: 'tmdb', relation: 'wishlist' },
      { mediaItemId: C, source: 'local', relation: 'wishlist' },
    ]);
  });
});

describe('an edit made on this device while Trakt was being read', () => {
  it('is left out of the plan, whichever way the plan would have moved it', async () => {
    const { withoutRowsChangedDuringRun } = await import('./traktSync');
    const row = (id: string, rating: number | null): LocalItemRow => ({ mediaItemId: id, relation: 'library', status: 'watched', rating, review: null, reviewedAt: 1 });
    const before = { items: [row(A, 7), row(B, 5)], episodes: [] as LocalEpisodeRow[] };
    // During the run: A was re-rated, and C was ticked.
    const after = { items: [row(A, 9), row(B, 5), row(C, null)], episodes: [] as LocalEpisodeRow[] };
    const plan = {
      itemUpserts: [{ mediaItemId: A, source: 'trakt', relation: 'library' as const, status: 'watched', rating: 7, review: null, reviewedAt: 1 },
        { mediaItemId: B, source: 'trakt', relation: 'library' as const, status: 'watched', rating: 6, review: null, reviewedAt: 1 }],
      itemDeletes: [{ mediaItemId: C, source: 'trakt', relation: 'library' as const }],
      episodeUpserts: [], episodeDeletes: [], unmatched: 0,
    };
    const out = withoutRowsChangedDuringRun(plan, before, after);
    expect(out.itemUpserts.map((u) => u.mediaItemId)).toEqual([B]);
    expect(out.itemDeletes).toEqual([]);
  });

  it('changes nothing when nothing moved', async () => {
    const { withoutRowsChangedDuringRun } = await import('./traktSync');
    const plan = { itemUpserts: [], itemDeletes: [{ mediaItemId: A, source: 'trakt', relation: 'library' as const }], episodeUpserts: [], episodeDeletes: [], unmatched: 0 };
    const same = { items: [], episodes: [] as LocalEpisodeRow[] };
    expect(withoutRowsChangedDuringRun(plan, same, same)).toBe(plan);
  });
});

describe("Trakt's last activity", () => {
  it('is the "all" stamp, or nothing', async () => {
    const { lastActivity } = await import('./traktSync');
    expect(lastActivity({ all: '2026-10-23T10:00:00.000Z', movies: {} })).toBe('2026-10-23T10:00:00.000Z');
    expect(lastActivity({})).toBeNull();
    expect(lastActivity(null)).toBeNull();
  });
});

describe('sending ticks made without Trakt to it', () => {
  const ep = (mediaItemId: string, season: number, episode: number, sources: string[], watchedAt: number | null = 1_700_000_000): LocalEpisodeRow =>
    ({ mediaItemId, season, episode, watchedAt, sources });
  const ids = new Map<string, { trakt: number } | { tmdb: number } | null>([[A, { tmdb: 84773 }], [B, { trakt: 42 }], [C, null]]);

  it('sends only what Trakt does not hold yet, show by show', () => {
    const plan = planEpisodePush([
      ep(A, 1, 2, ['local']), ep(A, 1, 1, ['local']), ep(A, 1, 3, ['trakt']), ep(A, 1, 4, ['local', 'trakt']),
      ep(B, 2, 5, ['trakt']),
    ], (id) => ids.get(id), new Set());
    expect(plan).toEqual([{ mediaItemId: A, ids: { tmdb: 84773 }, episodes: [ep(A, 1, 1, ['local']), ep(A, 1, 2, ['local'])] }]);
  });

  it('leaves out a show it cannot name, one not in the catalog copy yet, one Trakt did not know lately, and specials', () => {
    const plan = planEpisodePush([
      ep(C, 1, 1, ['local']), ep('not-in-copy', 1, 1, ['local']), ep(B, 1, 1, ['local']), ep(A, 0, 1, ['local']),
    ], (id) => ids.get(id), new Set([B]));
    expect(plan).toEqual([]);
  });

  it("writes Trakt's history body with each tick's own time", () => {
    const body = episodePushBody([{ mediaItemId: A, ids: { tmdb: 84773 }, episodes: [ep(A, 1, 1, ['local']), ep(A, 2, 1, ['local'], null)] }]);
    expect(body).toEqual({
      shows: [{
        ids: { tmdb: 84773 },
        seasons: [
          { number: 1, episodes: [{ number: 1, watched_at: new Date(1_700_000_000_000).toISOString() }] },
          { number: 2, episodes: [{ number: 1 }] },
        ],
      }],
    });
  });

  it('finds the shows Trakt listed as not found by the ids they were sent with', () => {
    const sent = [
      { mediaItemId: A, ids: { tmdb: 84773 }, episodes: [] },
      { mediaItemId: B, ids: { trakt: 42 }, episodes: [] },
    ];
    expect(missedShows({ not_found: { shows: [{ ids: { tmdb: 84773 } }], episodes: [] } }, sent)).toEqual(new Set([A]));
    expect(missedShows({ added: { episodes: 3 } }, sent)).toEqual(new Set());
  });
});
