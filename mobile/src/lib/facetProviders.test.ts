import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A facet page's provider halves fail on their own, and the page is told which
// failed. A Worker 502 for an author's books once read as "they wrote one book",
// with nothing on the page saying more had been asked and lost (2026-11-03).

const worker = vi.hoisted(() => ({ facetBooks: vi.fn(), facetGames: vi.fn(), authorSeries: vi.fn(), lookup: vi.fn(), lookupFacets: vi.fn() }));
vi.mock('~/lib/api', () => ({ api: worker }));
const config = vi.hoisted(() => ({ key: 'k' }));
vi.mock('~/lib/config', () => ({ get TMDB_API_KEY() { return config.key; }, tmdbConfigured: () => config.key.length > 0 }));

const { providerFacet } = await import('./facetProviders');

const book = (id: string, title: string) => ({
  source: 'openlibrary', sourceId: id, type: 'book', title, releaseDate: '2021', posterUrl: null, rating: null, votes: 0, genres: [],
});

/** TMDB answering every call with the same JSON, or failing every call. */
function tmdb(ok: boolean) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (!url.startsWith('https://api.themoviedb.org')) return { ok: false, status: 404, json: async () => ({}) };
    return ok ? { ok: true, status: 200, json: async () => ({ results: [] }) } : { ok: false, status: 503, json: async () => ({}) };
  }));
}

beforeEach(() => {
  config.key = 'k';
  worker.lookup.mockResolvedValue({ found: [] });
  worker.facetGames.mockResolvedValue({ results: [] });
  worker.authorSeries.mockReset();
  worker.authorSeries.mockResolvedValue({ results: [] });
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

describe('providerFacet', () => {
  it('names the books half when the Worker fails it, and still answers TMDB', async () => {
    tmdb(true);
    worker.facetBooks.mockRejectedValue(new Error('provider-unavailable'));
    const p = await providerFacet('person', 'jason schreier', 'Jason Schreier', 'DE');
    expect(p.failed).toEqual(['books']);
  });

  it('gives a book Fandex holds outside the copy its stored facets, so the card scores as its page does', async () => {
    tmdb(true);
    worker.facetBooks.mockResolvedValue({ results: [book('OL1W', 'The Windup Girl'), book('OL2W', 'Boneshaker')] });
    worker.lookup.mockResolvedValue({ found: [{ source: 'openlibrary', type: 'book', id: 'OL1W', mediaItemId: 'windup', slug: 'the-windup-girl' }], missing: [] });
    worker.lookupFacets.mockResolvedValue({ found: [{ source: 'openlibrary', type: 'book', id: 'OL1W', mediaItemId: 'windup', facets: [{ kind: 'tag', key: 'dystopian', label: 'Dystopian' }] }], missing: [] });
    const p = await providerFacet('tag', 'steampunk', 'Steampunk', 'DE', undefined, async () => new Set());
    expect(p.cards.map((c) => [c.title, c.id, c.heldFacets?.map((f) => f.key) ?? null])).toEqual([
      ['The Windup Girl', 'windup', ['dystopian']],
      ['Boneshaker', null, null],
    ]);
    expect(worker.lookupFacets).toHaveBeenCalledWith([{ source: 'openlibrary', type: 'book', id: 'OL1W' }]);
  });

  it('keeps the books when TMDB fails, and names TMDB', async () => {
    tmdb(false);
    worker.facetBooks.mockResolvedValue({ results: [book('OL1W', 'Press Reset'), book('OL2W', 'Play Nice')] });
    const p = await providerFacet('person', 'jason schreier', 'Jason Schreier', 'DE');
    expect(p.failed).toEqual(['tmdb']);
    expect(p.cards.map((c) => c.title)).toEqual(['Press Reset', 'Play Nice']);
    // No series at Hardcover: the answer names none, and the page draws as it did.
    expect(p.series).toBeUndefined();
  });

  it("asks for an author's series, each card with its place, and only of somebody with books (2026-11-29)", async () => {
    tmdb(false);
    worker.facetBooks.mockResolvedValue({ results: [book('OL1W', 'The Way of Kings')] });
    worker.authorSeries.mockResolvedValue({ results: [{ name: 'The Stormlight Archive', books: [
      { ...book('1', 'The Way of Kings'), source: 'hardcover', seriesPart: { position: 1, kind: 'main' } },
      { ...book('3', 'Edgedancer'), source: 'hardcover', seriesPart: { position: 2.5, kind: 'novella' } },
    ] }] });
    worker.lookup.mockResolvedValue({ found: [{ source: 'hardcover', type: 'book', id: '1', mediaItemId: 'kings', slug: 'the-way-of-kings' }], missing: [] });
    const p = await providerFacet('person', 'brandon sanderson', 'Brandon Sanderson', 'DE');
    expect(worker.authorSeries).toHaveBeenCalledWith('Brandon Sanderson');
    expect(p.series?.map((s) => [s.name, s.cards.map((c) => c.part?.label)])).toEqual([['The Stormlight Archive', ['Part 1', 'Novella']]]);
    // The series' cards are looked up with the page's own, so a book Fandex holds opens its page and shows your state.
    expect(p.series?.[0].cards[0].id).toBe('kings');
    // A failure is the page without its rails: nothing is named as failed, the books are all still there.
    worker.authorSeries.mockRejectedValue(new Error('provider-unavailable'));
    const failed = await providerFacet('person', 'brandon sanderson', 'Brandon Sanderson', 'DE');
    expect(failed.series).toBeUndefined();
    expect(failed.failed).toEqual(['tmdb']);
    // Somebody Open Library knows no book by is not asked about: an actor's page spends no Hardcover request.
    worker.authorSeries.mockClear();
    worker.facetBooks.mockResolvedValue({ results: [] });
    await providerFacet('person', 'timothee chalamet', 'Timothée Chalamet', 'DE');
    expect(worker.authorSeries).not.toHaveBeenCalled();
    // And no other kind of page asks.
    worker.facetBooks.mockResolvedValue({ results: [book('OL1W', 'The Way of Kings')] });
    await providerFacet('tag', 'fantasy', 'Fantasy', 'DE');
    expect(worker.authorSeries).not.toHaveBeenCalled();
  });

  it('reports nothing failed when every half answers, even with nothing', async () => {
    tmdb(true);
    worker.facetBooks.mockResolvedValue({ results: [] });
    const p = await providerFacet('tag', 'heist', 'heist', 'DE');
    expect(p.failed).toEqual([]);
  });

  it('names the games half on a tag page', async () => {
    tmdb(true);
    worker.facetBooks.mockResolvedValue({ results: [] });
    worker.facetGames.mockRejectedValue(new Error('provider-unavailable'));
    const p = await providerFacet('tag', 'heist', 'heist', 'DE');
    expect(p.failed).toEqual(['games']);
  });

  it('names the books half without a TMDB key too', async () => {
    config.key = '';
    tmdb(true);
    worker.facetBooks.mockRejectedValue(new Error('provider-unavailable'));
    const p = await providerFacet('person', 'jason schreier', 'Jason Schreier', 'DE');
    expect(p.failed).toEqual(['books']);
  });

  it('still throws when the page aborts', async () => {
    const abort = new AbortController();
    vi.stubGlobal('fetch', vi.fn(async () => { abort.abort(); throw new DOMException('aborted', 'AbortError'); }));
    worker.facetBooks.mockResolvedValue({ results: [] });
    await expect(providerFacet('person', 'x y', 'X Y', 'DE', abort.signal)).rejects.toThrow();
  });
});
