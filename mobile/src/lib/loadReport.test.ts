import { describe, expect, it } from 'vitest';
import type { LoadSnapshot } from '~/lib/api';
import { chartTop, limitDays, pctText } from './loadReport';

const snap = (rows: LoadSnapshot['rows']): LoadSnapshot => ({
  days: 30, limits: { requests: 100_000, rowsRead: 5_000_000, rowsWritten: 100_000 }, maxFlushes: 2000, rows,
});
const row = (day: string, who: string, rowsWritten: number, flushes = 1) => ({ day, who, requests: 0, rowsRead: 0, rowsWritten, flushes });

describe('limitDays', () => {
  it('is empty when nothing was counted', () => {
    expect(limitDays(snap([]), 'rowsWritten')).toEqual([]);
  });

  it('stacks the requestors of a day and reads the total against the limit', () => {
    const [d] = limitDays(snap([row('2026-12-13', 'cron', 30_000), row('2026-12-13', 'user', 10_000), row('2026-12-13', 'build', 500)]), 'rowsWritten');
    expect(d.parts).toEqual({ past: 0, cron: 30_000, build: 500, user: 10_000, other: 0 });
    expect(d.total).toBe(40_500);
    expect(d.pct).toBeCloseTo(40.5);
  });

  it('fills a day with no row between two counted ones, and none before the first', () => {
    const days = limitDays(snap([row('2026-12-10', 'cron', 1), row('2026-12-12', 'cron', 1)]), 'rowsWritten');
    expect(days.map((d) => d.day)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
    expect(days[1].total).toBe(0);
  });

  it('keeps an unknown name as other, goes past 100 and marks a day whose count was cut', () => {
    const [d] = limitDays(snap([row('2026-12-13', 'queue', 150_000, 2000)]), 'rowsWritten');
    expect(d.parts.other).toBe(150_000);
    expect(d.pct).toBe(150);
    expect(d.cut).toBe(true);
  });
});

describe('chartTop and pctText', () => {
  it('picks the smallest top that holds the highest day', () => {
    const at = (pct: number) => [{ day: 'd', parts: { past: 0, cron: 0, build: 0, user: 0, other: 0 }, total: 0, pct, cut: false }];
    expect(chartTop(at(3))).toBe(5);
    expect(chartTop(at(31))).toBe(50);
    expect(chartTop(at(100))).toBe(100);
    expect(chartTop(at(120))).toBe(150);
  });

  it('never prints 0% for something', () => {
    expect(pctText(0)).toBe('0%');
    expect(pctText(0.02)).toBe('<0.1%');
    expect(pctText(4.25)).toBe('4.3%');
    expect(pctText(41.4)).toBe('41%');
  });
});
