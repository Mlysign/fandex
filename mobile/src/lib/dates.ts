// Month and day arithmetic for the calendar. A release date is a calendar day,
// not an instant, so shifting and formatting are done in UTC: local-time Date
// maths moves a day across a DST boundary. "Today" and "this month" are the
// one exception, because those mean the day on the person's own wall.

import { currentLanguage, num, t } from '~/lib/i18n/core';

// The names come from the app language (lib/i18n): one text each for the
// months, their short forms and the weekdays, the words space-separated.
const words = (text: string, n: number, i: number): string => text.split(' ')[i] ?? text.split(' ')[i % n] ?? '';
export const monthName = (i: number) => words(t('January February March April May June July August September October November December'), 12, i);
export const monthShort = (i: number) => words(t('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'), 12, i);
const weekday = (i: number) => words(t('Sun Mon Tue Wed Thu Fri Sat'), 7, i);
/** A weekday's whole name, Sunday 0. */
export const weekdayName = (i: number) => words(t('Sunday Monday Tuesday Wednesday Thursday Friday Saturday'), 7, i);
/** A weekday as one letter, for a calendar's column heads, Sunday 0. */
export const weekdayLetter = (i: number) => words(t('S M T W T F S'), 7, i);

/** "Saturday, October 10" for a YYYY-MM-DD. */
export function longDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return t('{weekday}, {month} {day}', { weekday: weekdayName(d.getUTCDay()), month: monthName(d.getUTCMonth()), day: String(d.getUTCDate()) });
}

export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "November 2026" */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return t('{month} {year}', { month: monthName(m - 1), year: String(y) });
}

/** "Thu 19" for a YYYY-MM-DD. */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return t('{weekday} {day}', { weekday: weekday(d.getUTCDay()), day: String(d.getUTCDate()) });
}

/** "19 Nov 2026" for a YYYY-MM-DD, or null. */
/**
 * A date that names only a year ("1976") or a month ("1976-04"), as books and
 * board games often do: said as such, never as the 1st of January (2026-10-17).
 */
// `{mon}`, not `{month}`: Spanish and Portuguese join a whole month's name with "de" (noviembre de 2026), never a short one (nov 2026).
const shortMonthYear = (month: number, year: number | string): string =>
  t('{mon} {year}', { mon: monthShort(month), year: String(year) });
const dayMonthYear = (day: number, month: number, year: number): string =>
  t('{day} {month} {year}', { day: String(day), month: monthShort(month), year: String(year) });

function partial(date: string): string | null {
  if (/^\d{4}$/.test(date)) return date;
  const m = /^(\d{4})-(\d{2})$/.exec(date);
  return m ? shortMonthYear(Number(m[2]) - 1, m[1]) : null;
}

export function longDate(date: string | null | undefined): string | null {
  if (!date) return null;
  const only = partial(date);
  if (only) return only;
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return dayMonthYear(d.getUTCDate(), d.getUTCMonth(), d.getUTCFullYear());
}

/**
 * A poster card's date line (Nils, 2026-11-07): "05 Nov" for a release within
 * two months of today on either side, where the day is what you want to know,
 * and "Nov 2026" for one further off. A date that names only a year or a month
 * is said as such, and none is "TBA". `today` is a YYYY-MM-DD, the device's own day.
 */
export function cardDate(date: string | null | undefined, today: string = todayIso()): string {
  if (!date || date.length < 10) return monthYear(date);
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  const day = new Date(`${today.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || Number.isNaN(day.getTime())) return monthYear(date);
  const from = new Date(day); from.setUTCMonth(from.getUTCMonth() - 2);
  const to = new Date(day); to.setUTCMonth(to.getUTCMonth() + 2);
  if (d < from || d > to) return monthYear(date);
  return t('{day} {month}', { day: String(d.getUTCDate()).padStart(2, '0'), month: monthShort(d.getUTCMonth()) });
}

/** "Nov 2026" for a YYYY-MM-DD: a poster card's date line for a release further off (`cardDate`). "TBA" when there is none. */
export function monthYear(date: string | null | undefined): string {
  if (!date) return t('TBA');
  const only = partial(date);
  if (only) return only;
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return shortMonthYear(d.getUTCMonth(), d.getUTCFullYear());
}

/** "Oct 10, 2026" for a YYYY-MM-DD or a unix time in seconds. */
export function shortDate(date: string | number | null | undefined): string | null {
  if (date == null) return null;
  const only = typeof date === 'string' ? partial(date) : null;
  if (only) return only;
  const d = typeof date === 'number' ? new Date(date * 1000) : new Date(`${date.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const [day, month, year] = typeof date === 'number'
    ? [d.getDate(), d.getMonth(), d.getFullYear()]
    : [d.getUTCDate(), d.getUTCMonth(), d.getUTCFullYear()];
  return t('{month} {day}, {year}', { month: monthShort(month), day: String(day), year: String(year) });
}

export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Chinese and Japanese count in ten thousands and hundred millions, never in thousands and millions: 54,321 is 5.4万. */
const MYRIADS: Readonly<Record<string, readonly [string, string]>> = { 'zh-Hans': ['万', '亿'], ja: ['万', '億'] };

/** 12,345 -> "12.3k". For vote counts, where the exact figure is noise. */
export function compactCount(n: number): string {
  const myriads = MYRIADS[currentLanguage().code];
  if (myriads) {
    if (n < 10_000) return num(n);
    const [unit, sign] = n >= 100_000_000 ? [100_000_000, myriads[1]] : [10_000, myriads[0]];
    const x = n / unit;
    return `${num(Number(x.toFixed(x >= 100 ? 0 : 1)))}${sign}`;
  }
  if (n >= 1_000_000) return t('{n}M', { n: num(Number((n / 1_000_000).toFixed(1))) });
  if (n >= 1000) return t('{n}k', { n: num(Number((n / 1000).toFixed(n >= 10_000 ? 0 : 1))) });
  return num(n);
}

/** "Oct 26" for a YYYY-MM: the month scrubber beside a long list. */
export function monthShortLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return t('{mon} {year}', { mon: monthShort(m - 1), year: String(y).slice(2) });
}
