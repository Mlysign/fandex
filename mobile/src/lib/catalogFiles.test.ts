import { describe, expect, it } from 'vitest';
import { catalogFilePages } from '../../web/catalogFiles.mjs';

// The first-fill files (mobile/web/build.mjs): the titles people acted on
// first, the baseline draw after, and a cursor that can never skip a title.

const item = (id: string, updatedAt: number) => ({ updatedAt, vector: { id }, facets: [] });
const START = { since: 0, after: '' };
const END = { since: 50, after: 'z' };

describe('the catalog files', () => {
  const walk = [
    { items: [item('base1', 1), item('real1', 2), item('base2', 3)], next: { since: 3, after: 'base2' } },
    { items: [item('real2', 4), item('real1', 9), item('base3', 10)], next: END },
  ];
  const later = new Set(['base1', 'base2', 'base3']);

  it('puts the titles people acted on first, each title once with its newest row', () => {
    const pages = catalogFilePages(walk, later, 2);
    const ids = pages.flatMap((p: { items: { vector: { id: string } }[] }) => p.items.map((i) => i.vector.id));
    expect(ids).toEqual(['real1', 'real2', 'base1', 'base2', 'base3']);
    expect(pages[0].items[0].updatedAt).toBe(9);
  });

  it('every file but the last says "start over", and the last carries the cursor the walk ended on', () => {
    const pages = catalogFilePages(walk, later, 2);
    expect(pages.map((p: { next: unknown }) => p.next)).toEqual([START, START, END]);
  });

  it('holds exactly the titles of the walk, and nothing for an empty one', () => {
    const pages = catalogFilePages(walk, new Set(), 200);
    expect(pages).toHaveLength(1);
    expect(pages[0].items).toHaveLength(5);
    expect(pages[0].next).toEqual(END);
    expect(catalogFilePages([])).toEqual([]);
  });
});
