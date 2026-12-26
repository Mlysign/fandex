import { describe, expect, it } from 'vitest';
import type { LoadSnapshot } from '~/lib/api';
import { chartTop, limitDays, mb, pctText, rawDbSize, sizeDays } from './loadReport';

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

describe('sizeDays', () => {
  it('splits a measured day into its parts and keeps an unmeasured one whole', () => {
    const s = { ...snap([]), size: { limitBytes: 500_000_000, rows: [
      { day: '2026-12-12', totalBytes: 267_000_000, rawBytes: null, docBytes: null },
      { day: '2026-12-13', totalBytes: 268_000_000, rawBytes: 122_000_000, docBytes: 73_000_000 },
    ] } };
    const [a, b] = sizeDays(s);
    expect(a.parts).toEqual({ whole: 267_000_000, raw: 0, doc: 0, rest: 0 });
    expect(b.parts).toEqual({ whole: 0, raw: 122_000_000, doc: 73_000_000, rest: 73_000_000 });
    expect(mb(b.total)).toBe(268);
  });

  it('reads the second database off its latest measured day', () => {
    const day = (d: string, rawDbBytes?: number | null) => ({ day: d, totalBytes: 1, rawBytes: 0, docBytes: 0, rawDbBytes });
    const s = { ...snap([]), size: { limitBytes: 500_000_000, rows: [day('2026-12-26', null), day('2026-12-27', 150), day('2026-12-28', 160), day('2026-12-29')] } };
    expect(rawDbSize(s)).toBe(160);
  });

  it('is empty for an answer from a Worker that sends no size', () => {
    expect(sizeDays(snap([]))).toEqual([]);
    expect(rawDbSize(snap([]))).toBeNull();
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
