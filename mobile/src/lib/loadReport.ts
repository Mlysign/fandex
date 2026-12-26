// The App page's limit charts (app/(tabs)/dev/usage.tsx), from the rows
// GET /v1/admin/load answers with (worker/src/load.ts). Pure, so it has tests.

import type { LoadSnapshot } from '~/lib/api';

/** The requestors, in the order a bar stacks them from the bottom. The names are docs/data-fetch's. */
export const REQUESTORS = ['past', 'cron', 'build', 'user', 'other'] as const;
export type Requestor = (typeof REQUESTORS)[number];
export const REQUESTOR_LABEL: Record<Requestor, string> = {
  // Days before the Worker counted for itself (13 Dec 2026): Cloudflare's own daily total, which names nobody.
  past: 'Not split',
  cron: 'Cron', build: 'Build', user: 'User and App', other: 'No account',
};

export type LoadMetric = 'requests' | 'rowsRead' | 'rowsWritten';

export interface LimitDay {
  day: string;
  parts: Record<Requestor, number>;
  total: number;
  /** The day's total as a percent of the limit. Not capped: a day over the limit reads over 100. */
  pct: number;
  /** True when a requestor's count stopped early that day (the Worker's own write cap). */
  cut: boolean;
}

function nextDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/**
 * One metric per day against its limit, from the first counted day to the
 * last, a day with no row as an empty bar. Empty when nothing was counted:
 * the days before counting began are not days of zero.
 */
export function limitDays(snap: LoadSnapshot, metric: LoadMetric): LimitDay[] {
  if (!snap.rows.length) return [];
  const limit = snap.limits[metric];
  const byDay = new Map<string, LimitDay>();
  const blank = (day: string): LimitDay => ({ day, parts: { past: 0, cron: 0, build: 0, user: 0, other: 0 }, total: 0, pct: 0, cut: false });
  for (const r of snap.rows) {
    const d = byDay.get(r.day) ?? blank(r.day);
    // A name this page does not know is still somebody's rows.
    const who: Requestor = (REQUESTORS as readonly string[]).includes(r.who) ? (r.who as Requestor) : 'other';
    d.parts[who] += r[metric];
    d.total += r[metric];
    if (r.flushes >= snap.maxFlushes) d.cut = true;
    byDay.set(r.day, d);
  }
  const days = [...byDay.keys()].sort();
  const out: LimitDay[] = [];
  for (let day = days[0]; day <= days[days.length - 1]; day = nextDay(day)) {
    const d = byDay.get(day) ?? blank(day);
    d.pct = limit > 0 ? (d.total / limit) * 100 : 0;
    out.push(d);
  }
  return out;
}

// ── The database's size ──────────────────────────────────────────────────────

/** What a size bar is made of, from the bottom. `whole` is a day whose parts were not measured. */
export const SIZE_PARTS = ['whole', 'raw', 'doc', 'rest'] as const;
export type SizePart = (typeof SIZE_PARTS)[number];
export const SIZE_PART_LABEL: Record<SizePart, string> = {
  whole: 'Not split', raw: 'Provider answers', doc: 'Title data', rest: 'Everything else',
};

export interface SizeDay { day: string; parts: Record<SizePart, number>; total: number }

/** The size per day in bytes, a day with no row left out: a size is a reading, and a missing one is not zero. */
export function sizeDays(snap: LoadSnapshot): SizeDay[] {
  return (snap.size?.rows ?? []).map((r) => {
    const split = r.rawBytes != null && r.docBytes != null;
    const raw = split ? (r.rawBytes ?? 0) : 0;
    const doc = split ? (r.docBytes ?? 0) : 0;
    return {
      day: r.day,
      total: r.totalBytes,
      parts: { whole: split ? 0 : r.totalBytes, raw, doc, rest: split ? Math.max(0, r.totalBytes - raw - doc) : 0 },
    };
  });
}

/** The second database's latest size in bytes, or null when no day has one. */
export function rawDbSize(snap: LoadSnapshot): number | null {
  return (snap.size?.rows ?? []).reduce<number | null>((last, r) => r.rawDbBytes ?? last, null);
}

/** Bytes as whole megabytes, the unit the limit is given in. */
export function mb(bytes: number): number {
  return Math.round(bytes / 1_000_000);
}

/** What the chart's top edge stands for: the smallest of these that holds the highest day, so a quiet month is still readable. */
export function chartTop(days: LimitDay[]): number {
  const max = Math.max(0, ...days.map((d) => d.pct));
  for (const top of [5, 10, 25, 50, 100]) if (max <= top) return top;
  return Math.ceil(max / 50) * 50;
}

/** A percent as the page prints it: whole, or one decimal under ten, never "0%" for something. */
export function pctText(pct: number): string {
  if (pct <= 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  return pct < 10 ? `${pct.toFixed(1)}%` : `${Math.round(pct)}%`;
}
