import { describe, expect, it } from 'vitest';
import type { MediaType } from '@/types';
import type { CardItem } from '~/lib/cards';
import { bookPart, numberedPart, orderByPart, ownPartNote, releaseOrderNumbers, SPIN_OFF, type CardPart } from '~/lib/seriesParts';

const card = (title: string, releaseDate: string | null, part?: CardPart, type: MediaType = 'book'): CardItem => ({
  key: title, id: title, type, title, releaseDate, posterUrl: null, communityScore: null, communityVotes: 0, ...(part ? { part } : {}),
});

describe("a title's part in its series", () => {
  it('says a numbered part by its number and everything beside the parts by its kind', () => {
    expect(bookPart({ position: 2, kind: 'main' })).toEqual({ label: 'Part 2', rank: 0, order: 2 });
    expect(bookPart({ position: 3.5, kind: 'novella' })).toEqual({ label: 'Novella', rank: 1, order: 3.5, kind: 'novella' });
    expect(bookPart({ position: 0.5, kind: 'short' })?.label).toBe('Short story');
    expect(bookPart({ position: 0.2, kind: 'side' })?.label).toBe('Side story');
    expect(bookPart({ position: null, kind: 'collection' })).toEqual({ label: 'Collection', rank: 2, order: 0, kind: 'collection' });
    // An answer from a Worker before 2026-11-29 carries none, and a kind this app does not know prints nothing.
    expect(bookPart(undefined)).toBeUndefined();
    expect(bookPart({ position: 1, kind: 'prequel' } as never)).toBeUndefined();
  });

  it('numbers the films of a collection by release date, and none when the order is not known', () => {
    // Star Wars at TMDB: the 1977 film is part 1, The Phantom Menace (1999) part 4.
    const saga = [
      { sourceId: '1893', releaseDate: '1999-05-19' }, { sourceId: '11', releaseDate: '1977-05-25' },
      { sourceId: '1891', releaseDate: '1980-05-20' }, { sourceId: '1892', releaseDate: '1983-05-25' },
      { sourceId: 'x', releaseDate: null },
    ];
    expect([...releaseOrderNumbers(saga)]).toEqual([['11', 1], ['1891', 2], ['1892', 3], ['1893', 4]]);
    // Two films on one day: which is first is not known, so nothing is numbered.
    expect(releaseOrderNumbers([{ sourceId: 'a', releaseDate: '2003-10-10' }, { sourceId: 'b', releaseDate: '2003-10-10' }]).size).toBe(0);
  });

  it('orders a rail as a series is read: the parts, what sits between them, then the rest oldest first', () => {
    // Mistborn as Hardcover places it (2026-11-29), with a game and an undated title beside the books.
    const rail = [
      card('The Lost Metal', '2022-11-15', numberedPart(7)),
      card('Secret History', '2016-01-26', bookPart({ position: 3.5, kind: 'novella' })),
      card('Mistborn game', '2027-01-01', undefined, 'game'),
      card('The Final Empire', '2006-07-17', numberedPart(1)),
      card('The Eleventh Metal', '2012-04-10', bookPart({ position: 0.5, kind: 'short' })),
      card('Undated', null),
      card('Collected Tales', '2018-05-29', bookPart({ position: null, kind: 'collection' })),
      card('The Well of Ascension', '2007-08-21', numberedPart(2)),
    ];
    expect(orderByPart(rail).map((c) => c.title)).toEqual([
      'The Final Empire', 'The Well of Ascension', 'The Lost Metal',
      'The Eleventh Metal', 'Secret History',
      'Collected Tales', 'Mistborn game', 'Undated',
    ]);
    // No part anywhere: plain oldest first.
    expect(orderByPart([card('b', '2001-01-01'), card('a', '1999-01-01'), card('c', null)]).map((c) => c.title)).toEqual(['a', 'b', 'c']);
    // A spin-off sits with the rest, by its date.
    expect(orderByPart([card('Rogue One', '2016-12-16', SPIN_OFF, 'movie'), card('Star Wars', '1977-05-25', numberedPart(1), 'movie'), card('Holiday Special', '1978-11-17', undefined, 'movie')]).map((c) => c.title))
      .toEqual(['Star Wars', 'Holiday Special', 'Rogue One']);
  });

  it("says a title's own place under the rail's title", () => {
    expect(ownPartNote(numberedPart(2))).toBe('This is part 2.');
    expect(ownPartNote(bookPart({ position: 2.5, kind: 'novella' }))).toBe('This is a novella.');
    expect(ownPartNote(SPIN_OFF)).toBe('This is a spin-off.');
    expect(ownPartNote(undefined)).toBeUndefined();
  });
});
