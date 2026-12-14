// How much of somebody's work there is: the count behind a person's completion,
// on their page and on their Insights row alike.
//
// The catalog copy holds what somebody acted on, so counted against it alone a
// director read 100%, 4 of 4, over a page listing twenty films (Ti West,
// 2026-12-14). TMDB's credits are that person's films and shows by id, so the
// released ones the device does not hold join the count. Both screens go
// through `beyondOwn`, so they cannot disagree on a number.
//
// A person's credits are the same for everybody and are kept a week per person
// (lib/keptAnswer.ts). WHICH people a device kept follows from its library, so
// unlike the other kept answers these are forgotten at sign-out (`clearState`).

import type { SQLiteDatabase } from 'expo-sqlite';
import { readKept, writeKept } from '~/lib/keptAnswer';
import { titleIndex, type TitleLike } from '~/lib/titleIdentity';

/** One film or show of somebody's at TMDB: what matching it to a held title needs, and its date. */
export interface FilmCredit { type: string; sourceId: string; title: string; releaseDate: string | null }

export const slimCredit = (c: { type: string; sourceId?: string; title: string; releaseDate: string | null }): FilmCredit =>
  ({ type: c.type, sourceId: c.sourceId ?? '', title: c.title, releaseDate: c.releaseDate });

/**
 * The provider's titles that join a person's count beyond the device's own: TMDB's, out on or
 * before `today` (nobody can have seen the rest), and not one the device already holds
 * (lib/titleIdentity.ts). `all` is then `own.length` plus this list's length.
 */
export function beyondOwn<T extends TitleLike & { source?: string; releaseDate?: string | null }>(
  own: readonly TitleLike[], provider: readonly T[], today: string,
): T[] {
  const held = titleIndex(own);
  return provider.filter((c) => c.source === 'tmdb' && !!c.releaseDate && c.releaseDate <= today && !held.has(c));
}

/** `beyondOwn` for kept credits, which are all TMDB's. */
export function creditsBeyondOwn(own: readonly TitleLike[], credits: readonly FilmCredit[], today: string): number {
  return beyondOwn(own, credits.map((c) => ({ ...c, source: 'tmdb' })), today).length;
}

/** The meta keys of every kept filmography, for `clearState`. */
export const KEPT_FILMOGRAPHY_LIKE = 'kept:film:%';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const nameOf = (key: string) => `film:${key}`;

export const readFilmography = async (db: SQLiteDatabase, key: string): Promise<FilmCredit[] | null> =>
  (await readKept<FilmCredit[]>(db, nameOf(key), '', WEEK))?.value ?? null;

export const keepFilmography = (db: SQLiteDatabase, key: string, credits: readonly FilmCredit[]): Promise<void> =>
  writeKept(db, nameOf(key), '', credits);

/**
 * Run `work` over `items`, at most `width` at a time. Each failure is the item's own:
 * `work` is expected to catch. Stops taking new items once `stopped()` says so.
 */
export async function inLanes<T>(items: readonly T[], width: number, work: (item: T) => Promise<void>, stopped: () => boolean = () => false): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length && !stopped()) await work(items[next++]);
  }));
}
