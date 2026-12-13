import { describe, expect, it } from 'vitest';
import type { PopularPerson } from '~/components/PersonCard';
import { peoplePool } from '~/lib/popularPeople';

const person = (key: string, topType: string): PopularPerson => ({ key, name: key, href: `/person/${key}`, portraitUrl: null, titleCount: 3, topRole: 'director', topType });
const all = [person('film-a', 'movie'), person('film-b', 'movie'), person('game-a', 'game')];
const byType = {
  movie: [person('film-a', 'movie'), person('film-b', 'movie'), person('both', 'movie')],
  game: [person('game-a', 'game'), person('both', 'game')],
  book: [person('author-a', 'book')],
};
const keys = (shown: string[], pools: typeof byType | null = byType) => peoplePool(all, pools, shown).people.map((p) => p.key);

describe('peoplePool', () => {
  it('is the one pool while every medium that has people is showing', () => {
    expect(peoplePool(all, byType, ['game', 'movie', 'show', 'book', 'boardgame'])).toEqual({ people: all, narrowed: false });
    // Board games credit nobody, so turning them off narrows nothing.
    expect(peoplePool(all, byType, ['game', 'movie', 'book']).narrowed).toBe(false);
  });

  it('is one medium\'s own people when only that medium shows', () => {
    expect(keys(['game'])).toEqual(['game-a', 'both']);
    expect(keys(['book'])).toEqual(['author-a']);
  });

  it('takes two media in turn by rank, and a person in both once', () => {
    expect(keys(['game', 'movie'])).toEqual(['film-a', 'game-a', 'film-b', 'both']);
  });

  it('is empty and says it is filtered when the showing media credit nobody', () => {
    expect(peoplePool(all, byType, ['boardgame'])).toEqual({ people: [], narrowed: true });
  });

  it('falls back to the one pool, unfiltered, without the per-medium file', () => {
    expect(peoplePool(all, null, ['game'])).toEqual({ people: all, narrowed: false });
    expect(peoplePool(all, {}, ['game'])).toEqual({ people: all, narrowed: false });
  });
});
