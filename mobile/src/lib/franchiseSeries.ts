// A franchise page split into its series: one carousel per provider series,
// everything else in the grid under them (Nils, 2026-10-18).
//
// A series is what one provider filed together, cut to one medium: Open
// Library's "Harry Potter" books, TMDB's "Harry Potter Collection" films,
// IGDB's "Harry Potter" games. The key is the provider's own franchise key
// before the taxonomy bundled it, so "The Dark Knight" films are their own
// series on the Batman page. A title attached to the franchise by hand has no
// such key and goes in the grid, as on the item page (AGENTS.md: a hand attach
// belongs in "More from", never in a series rail).
//
// IGDB's franchise is broad: every Harry Potter game, tie-ins and Hogwarts
// Legacy alike, is one franchise there. So for a game the series is IGDB's
// collection, carried on the franchise facet as `series` since 2026-10-18:
// the tie-ins are "Harry Potter", the LEGO games "Lego Harry Potter", and
// Hogwarts Legacy is in none, so it goes in the grid.

import { ipDisplayLabel, ipKey } from '@/lib/facets';
import type { CardItem } from '~/lib/cards';
import { orderByPart } from '~/lib/seriesParts';
import { titleIndex } from '~/lib/titleIdentity';
import { t } from '~/lib/i18n/core';

/** Fewer titles than this is not a series. The item page's series rail starts at three too. */
export const SERIES_MIN = 3;

/** How a medium is named in a series' title: "Harry Potter books". */
const SERIES_OF = (name: string, type: string): string =>
  type === 'movie' ? t('{name} films', { name }) : type === 'show' ? t('{name} shows', { name }) : type === 'game' ? t('{name} games', { name })
  : type === 'book' ? t('{name} books', { name }) : type === 'boardgame' ? t('{name} board games', { name }) : `${name} ${type}`;
/** Series that start the same year: the source before the screen, the screen before the game. */
const MEDIA_ORDER = ['book', 'movie', 'show', 'game', 'boardgame'];

export interface SeriesKey { key: string; label: string }
export interface Series { id: string; label: string; items: CardItem[] }

/**
 * The series one franchise facet puts a title in. A game's IGDB collections
 * when they are known ([] for a game in none); otherwise the franchise as the
 * provider named it, which for a film, a book or a game stored before
 * collections were asked for is the series.
 */
export function seriesOfFacet(f: { key: string; label: string; series?: string[] }): SeriesKey[] {
  if (!Array.isArray(f.series)) return [{ key: f.key, label: f.label }];
  return f.series.map((name) => ({ key: ipKey(name), label: name })).filter((s) => !!s.key);
}

/**
 * Which cards make a series, and which are left for the grid.
 *
 * `seriesOf` answers each card's provider franchise keys that belong to this
 * page (the canonical key or a name bundled into it). A card the device does
 * not hold has none; `fromProviders` says it came from the page's provider
 * question, which asks by the franchise's own name, so it joins that name's
 * series of its medium.
 *
 * A card in two series goes in the bigger one. A page that would be one
 * carousel and an empty grid stays a grid.
 */
export function splitSeries(input: {
  cards: CardItem[];
  seriesOf: (c: CardItem) => SeriesKey[] | undefined;
  /** The page's canonical key and its name as shown. */
  franchiseKey: string;
  franchiseLabel: string;
}): { series: Series[]; rest: CardItem[] } {
  const { cards, seriesOf, franchiseKey, franchiseLabel } = input;
  const own = (c: CardItem): SeriesKey[] => seriesOf(c) ?? [{ key: franchiseKey, label: franchiseLabel }];
  const group = (c: CardItem, k: SeriesKey) => `${k.key}|${c.type}`;

  const size = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const c of cards) {
    for (const k of new Map(own(c).map((x) => [group(c, x), x])).values()) {
      const g = group(c, k);
      size.set(g, (size.get(g) ?? 0) + 1);
      if (!labels.has(g)) labels.set(g, k.key === franchiseKey ? franchiseLabel : ipDisplayLabel(k.label || k.key));
    }
  }

  const members = new Map<string, CardItem[]>();
  for (const c of cards) {
    let best: string | null = null;
    for (const k of own(c)) {
      const g = group(c, k);
      const n = size.get(g) ?? 0;
      // Ties go to the page's own name.
      if (!best || n > (size.get(best) ?? 0) || (n === size.get(best) && k.key === franchiseKey)) best = g;
    }
    if (!best) continue;
    const list = members.get(best);
    if (list) list.push(c); else members.set(best, [c]);
  }

  const series: Series[] = [];
  for (const [g, list] of members) {
    // Counted toward here is not kept here: a card in two series went to the bigger one.
    if (list.length < SERIES_MIN) continue;
    const type = g.slice(g.lastIndexOf('|') + 1);
    // In the order a series is read: its numbered parts, then what sits between them, then the rest oldest first.
    series.push({ id: g, label: SERIES_OF(labels.get(g) ?? '', type), items: orderByPart(list) });
  }
  const grouped = new Set(series.flatMap((s) => s.items));
  // The grid keeps the order it was given: the page's sort.
  const rest = cards.filter((c) => !grouped.has(c));
  if (series.length === 1 && !rest.length) return { series: [], rest: cards };

  // The series that started first comes first. Its oldest title, which a series in part order need not open with.
  const start = (s: Series) => s.items.map((c) => c.releaseDate?.slice(0, 4)).filter((y): y is string => !!y).sort()[0] ?? '9999';
  const medium = (s: Series) => MEDIA_ORDER.indexOf(s.items[0]?.type ?? '');
  series.sort((a, b) => start(a).localeCompare(start(b)) || medium(a) - medium(b));
  return { series, rest };
}
/**
 * An author's page split into its series (2026-11-29): one carousel per series
 * the Worker named for the author, in the Worker's order (best known first),
 * each in reading order; every other card stays in the grid.
 *
 * `cards` are the page's cards as it shows them now, narrowed and sorted, the
 * series' own cards among them. A series' card is found on the page by title
 * identity, so the page's card stands in the rail: the held one, with your
 * rating on it. A card is in one rail only, the first that names it, and two
 * cards make a rail.
 */
export function authorSeriesRails(cards: CardItem[], named: readonly { name: string; cards: readonly CardItem[] }[]): { series: Series[]; rest: CardItem[] } {
  const onPage = titleIndex(cards);
  const used = new Set<CardItem>();
  const series: Series[] = [];
  for (const s of named) {
    const items: CardItem[] = [];
    for (const c of s.cards) {
      const hit = onPage.find(c);
      if (!hit || used.has(hit) || items.includes(hit)) continue;
      items.push(hit);
    }
    if (items.length < 2) continue;
    for (const c of items) used.add(c);
    // No credit line in a rail: the device's cards say "Author" and the provider's say nothing, so a
    // rail of both had cards of two heights. The page is the author's; the line said nothing new.
    series.push({ id: `series:${s.name}`, label: s.name, items: orderByPart(items).map((c) => (c.role ? { ...c, role: null } : c)) });
  }
  return { series, rest: cards.filter((c) => !used.has(c)) };
}
