// A person's completion counts the filmography, the same on their page and on
// their Insights row (2026-12-14: Ti West read 4 of 4 over a page of twenty films).
import { describe, expect, it, vi } from 'vitest';
import type { SQLiteDatabase } from 'expo-sqlite';
import { beyondOwn, creditsBeyondOwn, inLanes, KEPT_FILMOGRAPHY_LIKE, keepFilmography, readFilmography, type FilmCredit } from './filmography';
import { creditsFor, peopleToAsk, pageKeyOf, ASK_AT_MOST } from './useFilmographyCounts';
import type { FacetRec } from './recommend';

function device() {
  const meta = new Map<string, string>();
  const db = {
    meta,
    getFirstAsync: async (_sql: string, [key]: string[]) => (meta.has(key) ? { value: meta.get(key) } : null),
    runAsync: async (_sql: string, [key, value]: string[]) => { meta.set(key, value); },
  };
  return db as unknown as SQLiteDatabase & { meta: Map<string, string> };
}

const TODAY = '2026-12-14';
const credit = (sourceId: string, title: string, releaseDate: string | null, type = 'movie'): FilmCredit => ({ type, sourceId, title, releaseDate });
const WEST = [
  credit('760104', 'X', '2022-03-17'), credit('949423', 'Pearl', '2022-09-16'), credit('1023922', 'MaXXXine', '2024-07-04'),
  credit('44000', 'The House of the Devil', '2009-10-30'), credit('1', 'A film still to come', '2027-05-01'), credit('2', 'An undated one', null),
];

describe('the titles beyond the device\'s own', () => {
  it('are the released ones the device does not hold, matched by provider id and by name and year', () => {
    const own = [
      { id: 'a', type: 'movie', title: 'X', releaseDate: '2022-05-19', links: ['tmdb:760104'] },
      // Held without a TMDB link, and dated a year later in the device's country: still the same film.
      { id: 'b', type: 'movie', title: 'Pearl', releaseDate: '2023-06-01', worldDate: '2022-09-16' },
      { id: 'c', type: 'book', title: 'A book of his', releaseDate: '2020-01-01' },
    ];
    expect(creditsBeyondOwn(own, WEST, TODAY)).toBe(2);
    expect(beyondOwn(own, WEST.map((c) => ({ ...c, source: 'tmdb' })), TODAY).map((c) => c.title)).toEqual(['MaXXXine', 'The House of the Devil']);
  });

  it('never count a title of another provider, an unreleased one or an undated one', () => {
    const cards = [
      { type: 'book', title: 'A novel', releaseDate: '2010-01-01', source: 'openlibrary', sourceId: 'OL1W' },
      { type: 'movie', title: 'Out today', releaseDate: TODAY, source: 'tmdb', sourceId: '9' },
      { type: 'movie', title: 'Out tomorrow', releaseDate: '2026-12-15', source: 'tmdb', sourceId: '10' },
      { type: 'movie', title: 'No date', releaseDate: null, source: 'tmdb', sourceId: '11' },
    ];
    expect(beyondOwn([], cards, TODAY).map((c) => c.title)).toEqual(['Out today']);
  });

  it('does not take a show for a film of the same id', () => {
    const own = [{ id: 'a', type: 'movie', title: 'Something else', releaseDate: '1999-01-01', links: ['tmdb:386'] }];
    expect(creditsBeyondOwn(own, [credit('386', 'SpongeBob', '1999-05-01', 'show')], TODAY)).toBe(1);
  });
});

describe('a kept filmography', () => {
  it('is asked for once and read from the device after that', async () => {
    const db = device();
    const ask = vi.fn(async () => WEST);
    expect(await creditsFor(db, 'ti west', ask)).toEqual(WEST);
    expect(await creditsFor(db, 'ti west', ask)).toEqual(WEST);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(await readFilmography(db, 'ti west')).toEqual(WEST);
  });

  it('keeps nothing when TMDB may not be asked, and throws when it fails', async () => {
    const db = device();
    expect(await creditsFor(db, 'ti west', async () => null)).toBeNull();
    await expect(creditsFor(db, 'ti west', async () => { throw new Error('TMDB answered 500'); })).rejects.toThrow('500');
    expect(db.meta.size).toBe(0);
  });

  it('sits under the keys a sign-out deletes', async () => {
    const db = device();
    await keepFilmography(db, 'ti west', WEST);
    const prefix = KEPT_FILMOGRAPHY_LIKE.replace('%', '');
    expect([...db.meta.keys()].every((k) => k.startsWith(prefix))).toBe(true);
  });
});

describe('the people a list asks about', () => {
  const rec = (key: string, n: number, kind = 'person') => ({ id: `${kind}|${key}`, kind, key, n, picked: n } as unknown as FacetRec);

  it('are its people only, the ones on the most titles first, and never more than the cap', () => {
    const list = [rec('a tag', 99, 'tag'), rec('few', 1), rec('many', 9), ...Array.from({ length: ASK_AT_MOST + 5 }, (_, i) => rec(`p${i}`, 3))];
    const asked = peopleToAsk(list);
    expect(asked).toHaveLength(ASK_AT_MOST);
    expect(asked[0].key).toBe('many');
    expect(asked.some((p) => p.kind !== 'person' || p.key === 'few')).toBe(false);
  });

  it('are asked by the key their page asks by', () => {
    expect(pageKeyOf({ key: 'ti west' })).toBe('ti west');
  });
});

describe('running in lanes', () => {
  it('runs every item, a few at a time, and stops taking new ones when told', async () => {
    let running = 0;
    let most = 0;
    const done: number[] = [];
    await inLanes([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      done.push(n);
    });
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(most).toBe(3);
    const few: number[] = [];
    await inLanes([1, 2, 3, 4], 1, async (n) => { few.push(n); }, () => few.length >= 2);
    expect(few).toEqual([1, 2]);
  });
});
