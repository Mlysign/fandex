import { describe, expect, it } from 'vitest';
import { pagesByKind, pagesByPlace } from './pageKinds';

const c = (key: string, n: number, day = '2026-12-07') => ({ day, key, n });

describe('pages by kind', () => {
  it('puts the website and the app on one row per kind, biggest first', () => {
    const rows = pagesByKind(
      [{ pathKey: '/tag/[slug]', count: 5 }, { pathKey: '/calendar/[month]', count: 2 }, { pathKey: '/calendar', count: 1 }],
      [c('app:screen:tag', 4), c('app:screen:tag', 1, '2026-12-06'), c('app:screen:home', 3), c('app:why', 9)],
    );
    expect(rows).toEqual([
      { label: 'Tag page', web: 5, app: 5 },
      { label: 'Calendar', web: 3, app: 0 },
      { label: 'Home', web: 0, app: 3 },
    ]);
  });

  it('keeps a key neither side knows, as Other', () => {
    expect(pagesByKind([{ pathKey: 'other', count: 2 }], [c('app:screen:somethingnew', 1)])).toEqual([{ label: 'Other', web: 2, app: 1 }]);
  });

  it("files an older app's facet screens apart", () => {
    expect(pagesByKind([], [c('app:screen:facet', 2)])[0]).toEqual({ label: 'Person, tag, studio or series (older app)', web: 0, app: 2 });
  });
});

describe('pages by place', () => {
  it('splits the website by device and keeps the views from before devices were counted', () => {
    expect(pagesByPlace(10, [c('app:screen:home', 4), c('web:device:phone', 3), c('web:device:computer', 2)])).toEqual([
      { label: 'Android app', count: 4 },
      { label: 'Phone browser', count: 3 },
      { label: 'Computer browser', count: 2 },
      { label: 'Browser, device not recorded', count: 5 },
    ]);
  });
});
