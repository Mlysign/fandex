// The catalog files' pages, dealt out of the delta's pages (build.mjs, step 4).
// In a file of its own so it can be tested without running a build.

/** Titles a file. The delta's own page size, so a file stores as fast as a page did. */
export const FILE_PAGE_SIZE = 200;
const START = { since: 0, after: '' };

/**
 * `deltaPages`: every page of a full walk of /v1/catalog/delta, in order, each
 * `{ items, next }`. `later`: the ids to put after all the others (the titles
 * only the score's baseline draw put in the pool).
 *
 * Returns pages of at most `size` items: each title once (its newest row, as a
 * device storing the walk would end up with), the others first and `later`
 * after, each group in the order the walk met it. Every page carries the START
 * cursor but the last, which carries the cursor the walk ended on: see the
 * note in build.mjs.
 */
export function catalogFilePages(deltaPages, later = new Set(), size = FILE_PAGE_SIZE) {
  if (!deltaPages.length) return [];
  const newest = new Map();
  for (const page of deltaPages) {
    for (const item of page.items) {
      const id = item?.vector?.id;
      if (typeof id !== 'string') throw new Error('A catalog item without an id');
      const had = newest.get(id);
      if (!had || had.updatedAt <= item.updatedAt) newest.set(id, item);
    }
  }
  const first = [];
  const last = [];
  for (const [id, item] of newest) (later.has(id) ? last : first).push(item);
  const all = [...first, ...last];
  const end = deltaPages[deltaPages.length - 1].next;
  const pages = [];
  for (let i = 0; i < all.length; i += size) pages.push({ items: all.slice(i, i + size), next: START });
  if (pages.length) pages[pages.length - 1].next = end;
  return pages;
}
