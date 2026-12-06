import { describe, expect, it } from 'vitest';
import { addWeeks, byPrefix, firstWeekShare, fourWeeksOn, isoWeek, multiMedia, perDay, perWeek, retention, share, total, weekOfDay, weeklyActive } from './usageReport';

// The Usage page's sums. A number with no row is null and shows as a dash.

const c = (day: string, key: string, n: number) => ({ day, key, n });

describe('isoWeek', () => {
  it('matches the server, year edges included', () => {
    expect(weekOfDay('2026-11-22')).toBe('2026-W47'); // a Sunday
    expect(weekOfDay('2026-11-23')).toBe('2026-W48'); // the Monday after
    expect(weekOfDay('2027-01-01')).toBe('2026-W53');
    expect(weekOfDay('2021-01-03')).toBe('2020-W53');
    expect(isoWeek(Date.UTC(2025, 11, 29) / 1000)).toBe('2026-W01');
  });
});

describe('sums', () => {
  const rows = [
    c('2026-11-16', 'active', 3), c('2026-11-18', 'active', 2), c('2026-11-23', 'active', 4),
    c('2026-11-16', 'app:screen:home', 5), c('2026-11-17', 'app:screen:calendar', 7), c('2026-11-18', 'app:screen:home', 1),
  ];

  it('gives null for a key with no row, never zero', () => {
    expect(total(rows, 'app:day')).toBeNull();
    expect(total(rows, 'active')).toBe(9);
    expect(share(null, 4)).toBe('-');
    expect(share(1, 0)).toBe('-');
    expect(share(1, 4)).toBe('25%');
  });

  it('sums a prefix, biggest first', () => {
    expect(byPrefix(rows, 'app:screen:')).toEqual([{ label: 'calendar', count: 7 }, { label: 'home', count: 6 }]);
  });

  it('sums per ISO week and fills the day chart between the first and last day', () => {
    expect(perWeek(rows, 'active')).toEqual([{ week: '2026-W47', n: 5 }, { week: '2026-W48', n: 4 }]);
    const days = perDay(rows, 'active');
    expect(days).toHaveLength(8);
    expect(days[1]).toEqual({ day: '2026-11-17', n: 0 });
    expect(perDay([], 'active')).toEqual([]);
  });
});

describe('returning accounts', () => {
  it('is a table of signup week against the weeks that follow', () => {
    const r = retention([
      c('2026-11-10', 'ret:2026-W46', 4),
      c('2026-11-16', 'ret:2026-W46', 2), c('2026-11-17', 'ret:2026-W46', 1),
      c('2026-11-17', 'ret:2026-W47', 3),
    ]);
    expect(r.weeks).toEqual(['2026-W46', '2026-W47']);
    expect(r.rows).toEqual([
      { signup: '2026-W46', cells: [4, 3] },
      { signup: '2026-W47', cells: [null, 3] },
    ]);
  });
});

describe('the media mix', () => {
  it('counts accounts in two types or more', () => {
    expect(multiMedia([{ types: 1, accounts: 6 }, { types: 2, accounts: 3 }, { types: 3, accounts: 1 }])).toEqual({ many: 4, all: 10 });
    expect(multiMedia([])).toEqual({ many: null, all: null });
  });
});

describe('the launch numbers', () => {
  // Thursday 2026-12-10, in 2026-W50.
  const now = Date.UTC(2026, 11, 10, 12) / 1000;

  it('adds weeks across a year end', () => {
    expect(addWeeks('2026-W50', -1)).toBe('2026-W49');
    expect(addWeeks('2026-W52', 1)).toBe('2026-W53');
    expect(addWeeks('2026-W53', 1)).toBe('2027-W01');
    expect(addWeeks('2027-W01', -1)).toBe('2026-W53');
    expect(addWeeks('2026-W48', 4)).toBe('2026-W52');
  });

  it('reads weekly actives from the last complete week, not the one still running', () => {
    const rows = [c('2026-12-01', 'wactive', 3), c('2026-12-03', 'wactive', 2), c('2026-12-08', 'wactive', 1)];
    expect(weeklyActive(rows, now)).toEqual({ week: '2026-W49', lastWeek: 5, thisWeek: 1 });
    expect(weeklyActive([], now)).toEqual({ week: '2026-W49', lastWeek: null, thisWeek: null });
  });

  it('takes only signup weeks whose seven days are over', () => {
    const weeks = [
      { week: '2026-W46', created: 4, rated5: 1 },
      { week: '2026-W47', created: 2, rated5: 2 },
      { week: '2026-W48', created: 4, rated5: 1 },
      { week: '2026-W49', created: 9, rated5: 0 }, // its first week runs into W50: not done
    ];
    expect(firstWeekShare(weeks, now)).toEqual({ rated5: 4, created: 10, weeks: 3 });
    expect(firstWeekShare(weeks, now, 1)).toEqual({ rated5: 1, created: 4, weeks: 1 });
    expect(firstWeekShare([], now)).toEqual({ rated5: null, created: null, weeks: 0 });
  });

  it('counts accounts seen four weeks after signup, only where that week was counted in full', () => {
    const later = Date.UTC(2027, 0, 14) / 1000; // 2027-W02
    const rows = [
      c('2026-11-30', 'active', 1), // counters start on a Monday: W49 is counted in full
      c('2026-12-28', 'ret:2026-W49', 2), c('2026-12-30', 'ret:2026-W49', 1), // W53 = W49 + 4
      c('2026-12-08', 'ret:2026-W49', 5), // W50: not four weeks on
    ];
    const weeks = [
      { week: '2026-W45', created: 9, rated5: 0 }, // W49 is its +4: counted, nobody came back
      { week: '2026-W44', created: 7, rated5: 0 }, // W48 was before the counters: left out
      { week: '2026-W49', created: 6, rated5: 0 },
      { week: '2026-W50', created: 3, rated5: 0 }, // W54 = 2027-W01, complete; no row means 0
      { week: '2026-W51', created: 3, rated5: 0 }, // 2027-W02 is still running
    ];
    expect(fourWeeksOn(rows, weeks, later, '2026-10-01')).toEqual({ kept: 3, created: 18, weeks: 3 });
    expect(fourWeeksOn([], weeks, later, '2026-10-01')).toEqual({ kept: null, created: null, weeks: 0 });
  });
});
