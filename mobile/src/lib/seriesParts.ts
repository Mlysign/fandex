// Which part of a series a card is, and the order a series is shown in
// (Nils, 2026-11-29: a franchise rail said neither which titles are the main
// ones nor which comes first, and a card prints no title).
//
// A card says its place in the type chip, where a new season says "Season 3":
// "Part 2" for a numbered part, and for what sits beside the parts its kind,
// "Novella", "Short story", "Spin-off". A rail then reads left to right as the
// parts 1, 2, 3, then what a provider placed between them, then everything
// else oldest first.
//
// Only what a provider states is printed:
//   • a book's place is Hardcover's (`seriesPart` on a series answer's card);
//   • a film's number is its place in its TMDB collection by release date;
//   • a film is a spin-off when it was attached to the franchise by hand, has
//     no collection of its own, and the franchise has a numbered film series.
// A game gets nothing: IGDB's collections mix main games and side games and
// give no order, so a number there would be a guess.

import type { CardItem } from '~/lib/cards';

/** A book's place as the Worker sends it (src/lib/sources/hardcoverPure.ts, `SeriesPart`). */
export interface SeriesPart { position: number | null; kind: 'main' | 'novella' | 'short' | 'collection' | 'side' }

export interface CardPart {
  /** What the card's chip says: "Part 2", "Novella". */
  label: string;
  /** 0 a numbered part, 1 placed between two parts, 2 beside the series with no place. */
  rank: 0 | 1 | 2;
  /** Where it sorts within its rank: the part's number, or the position between two. */
  order: number;
}

const SIDE_LABEL: Record<Exclude<SeriesPart['kind'], 'main'>, string> = {
  novella: 'Novella', short: 'Short story', collection: 'Collection', side: 'Side story',
};

/** A numbered part: "Part 2". */
export const numberedPart = (n: number): CardPart => ({ label: `Part ${n}`, rank: 0, order: n });

/** A film attached to a franchise beside its numbered films. */
export const SPIN_OFF: CardPart = { label: 'Spin-off', rank: 2, order: 0 };

/** A book's place in its series as a card says it, or undefined for an answer that carries none. */
export function bookPart(p: SeriesPart | null | undefined): CardPart | undefined {
  if (!p || typeof p !== 'object') return undefined;
  if (p.kind === 'main' && typeof p.position === 'number') return numberedPart(p.position);
  const label = SIDE_LABEL[p.kind as Exclude<SeriesPart['kind'], 'main'>];
  if (!label) return undefined;
  return typeof p.position === 'number' ? { label, rank: 1, order: p.position } : { label, rank: 2, order: 0 };
}

/**
 * The number of each film in a collection: its place by release date, 1 first.
 * A film with no date yet has no number, and neither has any film when two
 * dated ones share a day and the order between them is not known.
 */
export function releaseOrderNumbers(parts: readonly { sourceId: string; releaseDate: string | null }[]): Map<string, number> {
  const dated = parts.filter((p) => !!p.releaseDate).sort((a, b) => a.releaseDate!.localeCompare(b.releaseDate!));
  const out = new Map<string, number>();
  if (dated.some((p, i) => i > 0 && p.releaseDate === dated[i - 1].releaseDate)) return out;
  dated.forEach((p, i) => out.set(p.sourceId, i + 1));
  return out;
}

const oldestFirst = (a: CardItem, b: CardItem) => {
  const da = a.releaseDate; const db = b.releaseDate;
  if (!da && !db) return a.title.localeCompare(b.title);
  if (!da) return 1;
  if (!db) return -1;
  return da.localeCompare(db) || a.title.localeCompare(b.title);
};

/**
 * A series in the order it is read: the numbered parts, then what sits between
 * them by position, then everything else oldest first with the undated last.
 * With no part on any card this is plain oldest first.
 */
export function orderByPart<T extends CardItem>(cards: readonly T[]): T[] {
  const rank = (c: CardItem) => (c.part ? Math.min(c.part.rank, 2) : 2);
  return [...cards].sort((a, b) => {
    const ra = rank(a); const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra < 2) return (a.part!.order - b.part!.order) || oldestFirst(a, b);
    return oldestFirst(a, b);
  });
}

/** What a title's own page says about its place, under the rail's title: "This is part 2." */
export function ownPartNote(p: CardPart | null | undefined): string | undefined {
  if (!p) return undefined;
  if (p.rank === 0) return `This is part ${p.order}.`;
  const a = /^[aeiou]/i.test(p.label) ? 'an' : 'a';
  return `This is ${a} ${p.label.toLowerCase()}.`;
}
