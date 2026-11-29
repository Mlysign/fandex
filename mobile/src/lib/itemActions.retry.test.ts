// A rating retried after the save to Fandex failed must not log a second play
// on Trakt (the launch audit's one unsafe failure, 2026-11-22).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const posts: string[] = [];
const writeState = vi.fn();

vi.mock('expo-crypto', () => ({}));
vi.mock('~/lib/storage', () => ({ secretGet: vi.fn(), secretSet: vi.fn(), secretDelete: vi.fn() }));
vi.mock('~/lib/api', () => ({ api: { writeState: (...a: unknown[]) => writeState(...a) } }));
vi.mock('~/lib/stateSync', () => ({ applyLocalWrite: vi.fn(async () => undefined) }));
vi.mock('~/lib/trakt', () => ({
  loadTraktTokens: vi.fn(async () => ({})),
  traktAccessToken: vi.fn(async () => 'token'),
  traktMissed: () => false,
  traktPost: vi.fn(async (path: string) => { posts.push(path); return {}; }),
}));
vi.mock('~/lib/db', () => ({
  TRAKT_PLAYS_SENT_KEY: 'trakt_plays_sent',
  getMeta: async (db: { meta: Map<string, string> }, key: string) => db.meta.get(key) ?? null,
  setMeta: async (db: { meta: Map<string, string> }, key: string, value: string) => { db.meta.set(key, value); },
}));

import { livePlaysSent, PLAY_SENT_TTL_S, rateItem, removeFromLibrary, type ActionTarget, type HeldRow } from './itemActions';

const film: ActionTarget = { id: 'film-1', type: 'movie', sources: [{ source: 'trakt', sourceId: '481' }] };

/** A device that holds `rows` for the film and a meta table. */
function device(rows: HeldRow[] = []) {
  return {
    meta: new Map<string, string>(),
    getAllAsync: async () => rows,
    getFirstAsync: async () => ({ n: 0 }),
  };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const asDb = (d: ReturnType<typeof device>) => d as any;
const plays = () => posts.filter((p) => p === '/sync/history').length;

beforeEach(() => {
  posts.length = 0;
  writeState.mockReset();
});

describe('a rating retried after Fandex refused the save', () => {
  it('sends the play to Trakt once, however often it is retried', async () => {
    const d = device();
    writeState.mockRejectedValue(new Error('budget-exhausted'));
    await expect(rateItem(asDb(d), film, 8)).rejects.toThrow();
    await expect(rateItem(asDb(d), film, 8)).rejects.toThrow();
    writeState.mockResolvedValue({});
    await rateItem(asDb(d), film, 8);
    expect(plays()).toBe(1);
    // The rating itself goes each time: Trakt keeps one rating per title.
    expect(posts.filter((p) => p === '/sync/ratings').length).toBe(3);
  });

  it('forgets the note once the save is through', async () => {
    const d = device();
    writeState.mockRejectedValueOnce(new Error('offline'));
    await expect(rateItem(asDb(d), film, 8)).rejects.toThrow();
    expect(JSON.parse(d.meta.get('trakt_plays_sent')!)).toHaveProperty('film-1');
    writeState.mockResolvedValue({});
    await rateItem(asDb(d), film, 8);
    expect(JSON.parse(d.meta.get('trakt_plays_sent')!)).toEqual({});
  });

  it('logs a play again after the title was taken out of the library', async () => {
    const d = device();
    writeState.mockRejectedValueOnce(new Error('offline'));
    await expect(rateItem(asDb(d), film, 8)).rejects.toThrow();
    writeState.mockResolvedValue({});
    await removeFromLibrary(asDb(d), film);
    await rateItem(asDb(d), film, 8);
    expect(plays()).toBe(2);
  });

  it('writes nothing down when the save works first time', async () => {
    const d = device();
    writeState.mockResolvedValue({});
    await rateItem(asDb(d), film, 8);
    expect(plays()).toBe(1);
    expect(JSON.parse(d.meta.get('trakt_plays_sent')!)).toEqual({});
  });
});

describe('the notes of plays sent', () => {
  it('drops a note older than two days and anything unreadable', () => {
    const now = 1_800_000_000;
    expect(livePlaysSent(JSON.stringify({ a: now - 10, b: now - PLAY_SENT_TTL_S - 1, c: 'x' }), now)).toEqual({ a: now - 10 });
    expect(livePlaysSent('not json', now)).toEqual({});
    expect(livePlaysSent(null, now)).toEqual({});
  });
});
