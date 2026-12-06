// The admin Usage page's sums (app/(tabs)/dev/usage.tsx), from the counters
// GET /v1/admin/usage answers with (worker/src/usage.ts). Pure, so it has tests.
//
// A number with no row behind it is null, never 0: the page shows a dash for
// it, so "not measured yet" never reads as a measurement.

import type { UsageSnapshot } from '~/lib/api';

type Counter = UsageSnapshot['counters'][number];

/** The ISO week a moment falls in, as `2027-W07`. A copy of worker/src/usage.ts `isoWeek`: keep the two the same. */
export function isoWeek(seconds: number): string {
  const d = new Date(seconds * 1000);
  const day = (d.getUTCDay() + 6) % 7; // Monday is 0
  // The Thursday of this week decides the year the week belongs to.
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const firstDay = (firstThursday.getUTCDay() + 6) % 7;
  const week = 1 + Math.round((thursday.getTime() - firstThursday.getTime() + (firstDay - 3) * 86_400_000) / (7 * 86_400_000));
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** The ISO week of a UTC day, `2026-11-22`. */
export function weekOfDay(day: string): string {
  return isoWeek(Date.parse(`${day}T00:00:00Z`) / 1000);
}

/** One key summed over the range; null when it has no row at all. */
export function total(counters: Counter[], key: string): number | null {
  let sum: number | null = null;
  for (const c of counters) if (c.key === key) sum = (sum ?? 0) + c.n;
  return sum;
}

/** Every key under a prefix, summed over the range, the prefix taken off, biggest first. */
export function byPrefix(counters: Counter[], prefix: string): { label: string; count: number }[] {
  const sums = new Map<string, number>();
  for (const c of counters) if (c.key.startsWith(prefix)) sums.set(c.key.slice(prefix.length), (sums.get(c.key.slice(prefix.length)) ?? 0) + c.n);
  return [...sums.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** A share as a whole percent, or a dash when either side has no data. */
export function share(part: number | null, whole: number | null): string {
  if (part == null || whole == null || whole <= 0) return '-';
  return `${Math.round((part / whole) * 100)}%`;
}

/** One key summed per ISO week, oldest first. Only weeks with a row. */
export function perWeek(counters: Counter[], key: string): { week: string; n: number }[] {
  const weeks = new Map<string, number>();
  for (const c of counters) if (c.key === key) weeks.set(weekOfDay(c.day), (weeks.get(weekOfDay(c.day)) ?? 0) + c.n);
  return [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, n]) => ({ week, n }));
}

/** One key per day, from the first day any counter has to the last, for the day chart. Empty when nothing was counted. */
export function perDay(counters: Counter[], key: string): { day: string; n: number }[] {
  if (!counters.length) return [];
  const days = counters.map((c) => c.day).sort();
  const byDay = new Map<string, number>();
  for (const c of counters) if (c.key === key) byDay.set(c.day, (byDay.get(c.day) ?? 0) + c.n);
  const out: { day: string; n: number }[] = [];
  for (let t = Date.parse(`${days[0]}T00:00:00Z`), end = Date.parse(`${days[days.length - 1]}T00:00:00Z`); t <= end; t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push({ day, n: byDay.get(day) ?? 0 });
  }
  return out;
}

export interface Retention {
  /** The calendar weeks of the range that have any `ret:` row, oldest first. */
  weeks: string[];
  /** Per signup week, the accounts of it active in each of `weeks`; null before the signup week or with no row. */
  rows: { signup: string; cells: (number | null)[] }[];
}

/**
 * Returning accounts per signup week: `ret:<signup week>` summed over the days
 * of each calendar week. The server counts an account once per ISO week under
 * its signup week, so a cell is the distinct accounts of that signup week seen
 * that week.
 */
export function retention(counters: Counter[]): Retention {
  const cells = new Map<string, Map<string, number>>();
  const weekSet = new Set<string>();
  for (const c of counters) {
    if (!c.key.startsWith('ret:')) continue;
    const signup = c.key.slice(4);
    const week = weekOfDay(c.day);
    weekSet.add(week);
    const row = cells.get(signup) ?? new Map<string, number>();
    row.set(week, (row.get(week) ?? 0) + c.n);
    cells.set(signup, row);
  }
  const weeks = [...weekSet].sort();
  const rows = [...cells.keys()].sort().map((signup) => ({
    signup,
    cells: weeks.map((w) => (w < signup ? null : cells.get(signup)?.get(w) ?? null)),
  }));
  return { weeks, rows };
}

/** Accounts that rated in two media types or more, and all accounts with a rating. Nulls when nobody has rated. */
export function multiMedia(mix: UsageSnapshot['mediaMix']): { many: number | null; all: number | null } {
  const all = mix.reduce((a, m) => a + m.accounts, 0);
  if (!all) return { many: null, all: null };
  return { many: mix.filter((m) => m.types >= 2).reduce((a, m) => a + m.accounts, 0), all };
}

// ── The launch numbers (docs/release-plan, "Telemetry": the numbers the admin page shows) ──

/** The ISO week `n` weeks after `week` (`n` may be negative). */
export function addWeeks(week: string, n: number): string {
  const [y, w] = week.split('-W').map(Number);
  // 4 January is always in week 1; its Monday starts week 1.
  const jan4 = Date.UTC(y, 0, 4);
  const monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 86_400_000;
  return isoWeek((monday + ((w - 1 + n) * 7 + 3) * 86_400_000) / 1000);
}

/** The weekly active accounts of the last COMPLETE week, and the week so far. Nulls with no row. */
export function weeklyActive(counters: Counter[], nowSeconds: number): { lastWeek: number | null; thisWeek: number | null; week: string } {
  const current = isoWeek(nowSeconds);
  const week = addWeeks(current, -1);
  const weeks = perWeek(counters, 'wactive');
  return {
    week,
    lastWeek: weeks.find((w) => w.week === week)?.n ?? null,
    thisWeek: weeks.find((w) => w.week === current)?.n ?? null,
  };
}

/**
 * New accounts that saved five ratings in their first seven days, over the last
 * `span` signup weeks whose seven days are all over (a signup week is done once
 * the week after it has ended). Nulls when no such week had a signup.
 */
export function firstWeekShare(
  firstWeek: UsageSnapshot['firstWeek'], nowSeconds: number, span = 4,
): { rated5: number | null; created: number | null; weeks: number } {
  const lastDone = addWeeks(isoWeek(nowSeconds), -2);
  const done = firstWeek.filter((w) => w.week <= lastDone).slice(-span);
  const created = done.reduce((a, w) => a + w.created, 0);
  if (!created) return { rated5: null, created: null, weeks: 0 };
  return { rated5: done.reduce((a, w) => a + w.rated5, 0), created, weeks: done.length };
}

/**
 * Of the accounts created in a signup week, those seen in the fourth week after
 * it (`ret:<W>` summed over the days of W+4), over every signup week whose W+4
 * is complete and lies inside the counted range. `created` comes from the
 * accounts themselves (firstWeek), the kept from the counters, so a signup week
 * before the counters started is left out rather than read as nobody coming back.
 */
export function fourWeeksOn(
  counters: Counter[], firstWeek: UsageSnapshot['firstWeek'], nowSeconds: number, rangeStartDay: string,
): { kept: number | null; created: number | null; weeks: number } {
  const current = isoWeek(nowSeconds);
  const firstCounted = counters.length ? counters.reduce((a, c2) => (c2.day < a ? c2.day : a), counters[0].day) : null;
  if (!firstCounted) return { kept: null, created: null, weeks: 0 };
  // A week counts only if every one of its days is inside both the range and the counters.
  const from = firstCounted > rangeStartDay ? firstCounted : rangeStartDay;
  const firstFullWeek = weekOfDay(from) === weekOfDay(new Date(Date.parse(`${from}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10))
    ? addWeeks(weekOfDay(from), 1) : weekOfDay(from);
  let kept = 0;
  let created = 0;
  let weeks = 0;
  for (const w of firstWeek) {
    const target = addWeeks(w.week, 4);
    if (target >= current || target < firstFullWeek || !w.created) continue;
    let n = 0;
    for (const c2 of counters) if (c2.key === `ret:${w.week}` && weekOfDay(c2.day) === target) n += c2.n;
    // A deleted account was counted when it was seen but is gone from `created`: never above 100%.
    kept += Math.min(n, w.created);
    created += w.created;
    weeks += 1;
  }
  if (!weeks) return { kept: null, created: null, weeks: 0 };
  return { kept, created, weeks };
}
