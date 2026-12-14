import { beforeEach, describe, expect, it } from 'vitest';
import { forgetHeldFacets, attachFacets, balanceByType, cardFacets, holdCards, LOOKUP_FACETS_MAX, MAX_OWN_UPCOMING, RAIL_SIZE, recommend, tierOf, upcomingRail, type Candidate, type FeedCard, type Scored } from '~/lib/homeFeed';

/** A score as `recommend` takes one: the number that ranks, with its band as the score computes it around an average of 50 (green from 60, orange under 40). */
const scored = (n: number | null | undefined, center = 50): Scored | null => (n == null ? null : { score: n, band: n >= center + 10 ? 'high' : n <= center - 10 ? 'low' : 'usual' });

const card = (key: string, id: string | null = null, type: Candidate['type'] = 'movie'): Candidate => ({
  key, id, type, title: key, releaseDate: '2026-12-01', posterUrl: null, communityScore: null, genres: [],
});

describe('an even share of each type', () => {
  const many = (type: string, n: number) => Array.from({ length: n }, (_, i) => ({ type, key: `${type}${i}` }));

  it('deals the types in turn, each from its own ranking', () => {
    const out = balanceByType([...many('game', 40), ...many('movie', 40), ...many('book', 40)], 15, 'test', 1000);
    expect(out).toHaveLength(15);
    const count = (t: string) => out.filter((c) => c.type === t).length;
    expect(count('game')).toBe(5);
    expect(count('movie')).toBe(5);
    expect(count('book')).toBe(5);
    expect(out.slice(0, 3).map((c) => c.type).sort()).toEqual(['book', 'game', 'movie']);
  });

  it('pins nothing: the first cards change from one six-hour slot to the next, and so does the type that leads', () => {
    const ranked = [...many('game', 40), ...many('show', 40)];
    const slots = Array.from({ length: 8 }, (_, i) => balanceByType(ranked, 15, 'test', 1000 + i));
    // Metro 2039 and 3 Body Problem led the rail for weeks: each type's best was pinned and the types dealt in one order (2026-12-05).
    expect(new Set(slots.map((s) => s[0].key)).size).toBeGreaterThan(4);
    expect(new Set(slots.map((s) => s[0].type))).toEqual(new Set(['game', 'show']));
    // Within one slot it is the same rail, so Home, a title and Back show the same cards.
    expect(balanceByType(ranked, 15, 'test', 1003)).toEqual(slots[3]);
    // Consecutive slots of a cycle share nothing.
    const keys = (s: { key: string }[]) => new Set(s.map((c) => c.key));
    expect([...keys(slots[0])].filter((k) => keys(slots[1]).has(k))).toEqual([]);
  });

  it('hands a short type’s unused slots to the others', () => {
    const out = balanceByType([...many('game', 40), ...many('book', 2)], 15, 'test', 1000);
    expect(out).toHaveLength(15);
    expect(out.filter((c) => c.type === 'book')).toHaveLength(2);
    expect(out.filter((c) => c.type === 'game')).toHaveLength(13);
  });

  it('is the plain rotation when one type is all there is', () => {
    const out = balanceByType(many('game', 40), 15, 'test', 1000);
    expect(out).toHaveLength(15);
    expect(new Set(out.map((c) => c.key)).size).toBe(15);
    expect(out.every((c) => c.type === 'game')).toBe(true);
  });

  it('keeps Recommended to the types on screen before sharing', () => {
    const cards = [...Array.from({ length: 20 }, (_, i) => card(`g${i}`, null, 'game')), ...Array.from({ length: 20 }, (_, i) => card(`b${i}`, null, 'book'))];
    const out = recommend([cards], () => scored(90), () => false, 50, ['book']);
    expect(out).toHaveLength(RAIL_SIZE);
    expect(out.every((c) => c.type === 'book')).toBe(true);
  });

  it('builds Upcoming for the types on screen, soonest first', () => {
    const feed = (key: string, type: FeedCard['type'], date: string): FeedCard => ({ ...card(key, null, type), releaseDate: date, genres: [] });
    const out = upcomingRail([feed('g', 'game', '2026-12-05'), feed('m', 'movie', '2026-11-01'), feed('b', 'book', '2026-11-20')], ['movie', 'book']);
    expect(out.map((c) => c.key)).toEqual(['m', 'b']);
  });

  it('always carries your own new seasons, in date order with the popular titles', () => {
    const feed = (key: string, type: FeedCard['type'], date: string): FeedCard => ({ ...card(key, null, type), releaseDate: date, genres: [] });
    const popular = Array.from({ length: 40 }, (_, i) => feed(`p${i}`, 'movie', `2026-12-${String((i % 28) + 1).padStart(2, '0')}`));
    const rings = { ...feed('rings#s3', 'show', '2026-11-10'), season: 3 };
    const out = upcomingRail(popular, undefined, [rings]);
    expect(out).toHaveLength(RAIL_SIZE);
    expect(out[0].key).toBe('rings#s3');
    // Not on screen when shows are filtered out.
    expect(upcomingRail(popular, ['movie'], [rings]).some((c) => c.key === 'rings#s3')).toBe(false);
  });

  it('leaves room for popular titles however many of your shows return', () => {
    const feed = (key: string, type: FeedCard['type'], date: string): FeedCard => ({ ...card(key, null, type), releaseDate: date, genres: [] });
    const own = Array.from({ length: 12 }, (_, i) => feed(`own${i}`, 'show', `2026-11-${String(i + 10).padStart(2, '0')}`));
    const popular = Array.from({ length: 20 }, (_, i) => feed(`p${i}`, 'movie', '2026-12-01'));
    const out = upcomingRail(popular, undefined, own);
    expect(out.filter((c) => c.key.startsWith('own')).map((c) => c.key)).toEqual(own.slice(0, MAX_OWN_UPCOMING).map((c) => c.key));
    expect(out).toHaveLength(RAIL_SIZE);
  });
});

describe('Recommended for you', () => {
  const scores: Record<string, number | null> = { strong: 75, stronger: 80, typical: 55, weak: 30, unscored: null };
  const cards = Object.keys(scores).map((k) => card(k));
  const scoreOf = (c: Candidate) => scored(scores[c.key]);

  it('carries only titles in the green band, best first', () => {
    // The band is the score's own (`FandexScore.band`, around your average for the medium); the rail reads it, never the number.
    expect(recommend([cards], scoreOf, () => false, 50).map((c) => c.key)).toEqual(['stronger', 'strong']);
    expect(recommend([cards], (c) => scored(scores[c.key], 70), () => false, 70).map((c) => c.key)).toEqual(['stronger']);
    expect(recommend([cards], scoreOf, () => false, 50).map((c) => c.match)).toEqual([{ score: 80, band: 'high' }, { score: 75, band: 'high' }]);
  });

  it('leaves out what you already hold or hid', () => {
    expect(recommend([cards], scoreOf, (c) => c.key === 'stronger', 50).map((c) => c.key)).toEqual(['strong']);
  });

  it('holds fifteen titles on Home, and as many as the Recommendations page asks for', () => {
    const many = Array.from({ length: 40 }, (_, i) => card(`c${i}`));
    expect(recommend([many], () => scored(90), () => false, 50)).toHaveLength(RAIL_SIZE);
    expect(recommend([many], () => scored(90), () => false, 50, undefined, undefined, 30)).toHaveLength(30);
  });

  it('recommends nothing without a taste profile', () => {
    expect(recommend([cards], scoreOf, () => false, null)).toEqual([]);
  });

  it('fills from the first tier before a better score in the next, and counts a title once', () => {
    const upcoming = [card('soon', 'a'), card('later', 'b')];
    const older = [card('classic', 'c'), card('soon again', 'a')];
    const by: Record<string, number> = { soon: 70, later: 65, classic: 95, 'soon again': 99 };
    expect(recommend([upcoming, older], (c) => scored(by[c.key]), () => false, 50).map((c) => c.key)).toEqual(['soon', 'later', 'classic']);
  });

  it('puts a title in its tier by date: to come, the last year, the rest', () => {
    expect(tierOf('2026-12-01', '2026-10-17')).toBe(0);
    expect(tierOf('2026-01-10', '2026-10-17')).toBe(1);
    expect(tierOf('2025-10-17', '2026-10-17')).toBe(1);
    expect(tierOf('2025-10-16', '2026-10-17')).toBe(2);
    expect(tierOf('2024', '2026-10-17')).toBe(2);
    expect(tierOf(null, '2026-10-17')).toBe(2);
  });
});

describe('wishlisted titles in Recommended (2026-10-23)', () => {
  it('lets at most two through, the strongest ones', () => {
    const cards = ['w1', 'w2', 'w3', 'a', 'b'].map((key) => ({ key, id: key, type: 'movie' as const, releaseDate: null }));
    const score: Record<string, number> = { w1: 99, w2: 98, w3: 97, a: 90, b: 89 };
    const out = recommend([cards as never[]], (c: { key: string }) => scored(score[c.key]), () => false, 50, undefined, (c: { key: string }) => c.key.startsWith('w'));
    expect(out.map((c: { key: string }) => c.key)).toEqual(['w1', 'w2', 'a', 'b']);
  });
});

describe('Fandex facets for cards the catalog copy lacks (2026-11-07)', () => {
  beforeEach(() => forgetHeldFacets());

  it('asks once for a title and not again while the answer is kept (2026-12-13)', async () => {
    const card = () => [{ key: 'k', id: 'held', source: 'tmdb', sourceId: '7', type: 'movie' as const, title: 'T' }] as unknown as Parameters<typeof attachFacets>[0];
    let calls = 0;
    const ask = async () => { calls++; return { found: [{ source: 'tmdb', type: 'movie', id: '7', facets: [{ kind: 'tag' as const, key: 'heist', label: 'Heist' }] }] }; };
    const first = card();
    await attachFacets(first, async () => new Set(), ask);
    const second = card();
    await attachFacets(second, async () => new Set(), ask);
    expect(calls).toBe(1);
    expect(second[0].heldFacets).toEqual(first[0].heldFacets);
    expect(second[0].heldFacets?.[0].key).toBe('heist');
  });

  const card = (id: string | null, sourceId: string, genres: string[] = []) =>
    ({ key: `tmdb:show:${sourceId}`, id, source: 'tmdb', sourceId, type: 'show', title: sourceId, releaseDate: null, posterUrl: null, communityScore: null, genres }) as FeedCard;
  const facet = (key: string) => ({ kind: 'tag' as const, key, label: key });

  it('asks only for held cards the copy lacks, and writes what came back onto them', async () => {
    const cards = [card('in-copy', '1'), card('out', '2'), card(null, '3'), card('out', '2')];
    const asked: string[][] = [];
    await attachFacets(cards, async () => new Set(['in-copy']), async (refs) => {
      asked.push(refs.map((r) => r.id));
      return { found: refs.map((r) => ({ ...r, facets: [facet('revenge')] })) };
    });
    expect(asked).toEqual([['2']]);
    expect(cards.map((c) => c.heldFacets?.[0]?.key ?? null)).toEqual([null, 'revenge', null, 'revenge']);
  });

  it('asks nothing when the copy holds every card, and keeps the genres when the lookup fails', async () => {
    const cards = [card('a', '1', ['Drama'])];
    let calls = 0;
    await attachFacets(cards, async () => new Set(['a']), async () => { calls++; return { found: [] }; });
    expect(calls).toBe(0);
    await attachFacets(cards, async () => new Set(), async () => { throw new Error('offline'); });
    expect(cards[0].heldFacets).toBeUndefined();
    expect(cardFacets(cards[0])).toEqual([{ kind: 'tag', key: 'drama', label: 'Drama' }]);
  });

  it('splits a long list into the Worker\'s limit per request', async () => {
    const cards = Array.from({ length: LOOKUP_FACETS_MAX + 5 }, (_, i) => card(`id${i}`, String(i)));
    const sizes: number[] = [];
    await attachFacets(cards, async () => new Set(), async (refs) => { sizes.push(refs.length); return { found: [] }; });
    expect(sizes).toEqual([LOOKUP_FACETS_MAX, 5]);
  });

  it('scores a card from its held facets before its genres', () => {
    expect(cardFacets({ heldFacets: [facet('revenge')], genres: ['Drama'] })).toEqual([facet('revenge')]);
  });
});

describe('the one lookup for provider cards (2026-11-26)', () => {
  beforeEach(() => forgetHeldFacets());
  const card = (sourceId: string) =>
    ({ key: `openlibrary:book:${sourceId}`, id: null, source: 'openlibrary', sourceId, type: 'book', title: sourceId, releaseDate: null, posterUrl: null, communityScore: null }) as FeedCard;
  const found = (sourceId: string, mediaItemId: string) => ({ source: 'openlibrary', type: 'book', id: sourceId, mediaItemId, slug: `slug-${sourceId}` });
  const facet = (key: string) => ({ kind: 'tag' as const, key, label: key });
  const lookup = async () => ({ found: [found('held-in-copy', 'a'), found('held-outside', 'b')], missing: [] });

  it('names the held cards, and gives the ones outside the copy the facets Fandex stores', async () => {
    const cards = [card('held-in-copy'), card('held-outside'), card('unheld')];
    const asked: string[][] = [];
    await holdCards(cards, async () => new Set(['a']), {
      lookup,
      lookupFacets: async (refs) => { asked.push(refs.map((r) => r.id)); return { found: refs.map((r) => ({ ...found(r.id, 'b'), facets: [facet('dystopian')] })), missing: [] }; },
    });
    expect(cards.map((c) => [c.id, c.slug ?? null])).toEqual([['a', 'slug-held-in-copy'], ['b', 'slug-held-outside'], [null, null]]);
    // Only the held card the copy lacks is asked about, and only it carries facets.
    expect(asked).toEqual([['held-outside']]);
    expect(cards.map((c) => c.heldFacets?.[0]?.key ?? null)).toEqual([null, 'dystopian', null]);
  });

  it('asks for no facets without a copy to compare with', async () => {
    const cards = [card('held-outside')];
    let calls = 0;
    await holdCards(cards, undefined, { lookup, lookupFacets: async () => { calls++; return { found: [], missing: [] }; } });
    expect(cards[0].id).toBe('b');
    expect(calls).toBe(0);
  });

  it('leaves every card as it was when the lookup fails', async () => {
    const cards = [card('held-outside')];
    let calls = 0;
    await holdCards(cards, async () => new Set(), {
      lookup: async () => { throw new Error('offline'); },
      lookupFacets: async () => { calls++; return { found: [], missing: [] }; },
    });
    expect(cards[0].id).toBeNull();
    expect(calls).toBe(0);
  });
});

describe('a list that came with its ids', () => {
  const shown = (sourceId: string, id: string | null = null) => ({ ...card('k' + sourceId, id), source: 'tmdb', sourceId });
  it('holdCards asks only about the cards that carry no id yet', async () => {
    const cards = [shown('1', 'held-a'), shown('2')];
    const asked: string[][] = [];
    await holdCards(cards, undefined, {
      lookup: async (refs) => { asked.push(refs.map((r) => r.id)); return { found: [{ source: 'tmdb', type: 'movie', id: '2', mediaItemId: 'held-b', slug: 'b' }], missing: [] }; },
      lookupFacets: async () => ({ found: [], missing: [] }),
    });
    expect(asked).toEqual([['2']]);
    expect(cards.map((c) => c.id)).toEqual(['held-a', 'held-b']);
  });

  it('holdCards makes no request when every card carries its id', async () => {
    let calls = 0;
    await holdCards(
      [shown('1', 'held-a')],
      undefined,
      { lookup: async () => { calls++; return { found: [], missing: [] }; }, lookupFacets: async () => ({ found: [], missing: [] }) },
    );
    expect(calls).toBe(0);
  });

  it('holdCards sends the cards a page wants held with its lookup, twenty at most and none it knows are held', async () => {
    const { holdCards, WANT_TOP } = await import('~/lib/homeFeed');
    const card = (n: number, id: string | null = null) => ({ key: `tmdb:movie:${n}`, id, source: 'tmdb', sourceId: String(n), type: 'movie' as const, title: `F${n}`, releaseDate: null, posterUrl: null, communityScore: null });
    const cards = [card(0, 'held'), ...Array.from({ length: 30 }, (_, i) => card(i + 1))];
    const sent: { refs: number; want: string[] | undefined }[] = [];
    const lookup = async (refs: { id: string }[], want?: { id: string }[]) => { sent.push({ refs: refs.length, want: want?.map((w) => w.id) }); return { found: [], missing: [] }; };
    await holdCards(cards, undefined, { lookup, lookupFacets: async () => ({ found: [], missing: [] }) }, cards);
    expect(sent).toEqual([{ refs: 30, want: Array.from({ length: WANT_TOP }, (_, i) => String(i + 1)) }]);
    // A page that wants nothing sends none.
    await holdCards([card(40)], undefined, { lookup, lookupFacets: async () => ({ found: [], missing: [] }) });
    expect(sent[1]).toEqual({ refs: 1, want: undefined });
  });

  it('lookupHeld reads the ids the answer carried and asks nothing', async () => {
    const { lookupHeld } = await import('~/lib/homeFeed');
    const month = { source: 'tmdb' as const, sourceId: '1', type: 'movie' as const, title: 'A', releaseDate: '2026-12-20', posterUrl: null, genres: [], voteCount: 0, voteAverage: null, popularity: null };
    const held = await lookupHeld([month, { ...month, sourceId: '2' }], [{ source: 'tmdb', type: 'movie', id: '1', mediaItemId: 'm1', slug: 's1' }]);
    expect([...held.entries()]).toEqual([['tmdb:movie:1', { id: 'm1', slug: 's1' }]]);
  });
});
