// One list of the kinds of page Fandex has, so the admin Overview can show the
// website's page views and the app's screens as one chart (Nils, 2026-12-07).
// The website counts a route template (worker/src/telemetry.ts
// `normalizePathKey`), the app a screen (lib/usageCounts.ts `screenKey`).
// Pure, so it has tests.

import type { UsageSnapshot } from '~/lib/api';

type Counter = UsageSnapshot['counters'][number];

/** A kind of page: its name, the website's keys for it, the app's keys for it. */
export const PAGE_KINDS: { label: string; web: string[]; app: string[] }[] = [
  { label: 'Home', web: ['/'], app: ['screen:home'] },
  { label: 'Title page', web: ['/[type]/[id]'], app: ['screen:title'] },
  { label: 'Search', web: ['/discover'], app: ['screen:search'] },
  { label: 'Discovery', web: ['/recommendations'], app: ['screen:discover'] },
  { label: 'Calendar', web: ['/calendar', '/calendar/[month]'], app: ['screen:calendar'] },
  { label: 'Wishlist', web: ['/wishlist'], app: ['screen:wishlist'] },
  { label: 'Library', web: ['/library'], app: ['screen:library'] },
  { label: 'Insights', web: ['/insights'], app: ['screen:insights'] },
  { label: 'Person page', web: ['/person/[slug]'], app: ['screen:person'] },
  { label: 'Tag page', web: ['/tag/[slug]'], app: ['screen:tag'] },
  { label: 'Studio page', web: ['/studio/[slug]'], app: ['screen:studio'] },
  { label: 'Series page', web: ['/franchise/[slug]'], app: ['screen:franchise'] },
  // Apps before 0.3.81 counted the four above as one.
  { label: 'Person, tag, studio or series (older app)', web: [], app: ['screen:facet'] },
  { label: 'Settings', web: ['/settings'], app: ['screen:settings'] },
  { label: 'Profile', web: ['/profile'], app: [] },
  { label: 'How the score works', web: ['/score'], app: [] },
  { label: 'Import', web: ['/import'], app: [] },
  { label: 'Legal pages', web: ['/legal/[locale]/[doc]'], app: [] },
];

export interface PageKindRow { label: string; web: number; app: number }

/**
 * Website page views and app screens per kind of page, biggest first. A key
 * neither side knows lands in "Other", so a new page never disappears.
 */
export function pagesByKind(webTop: { pathKey: string; count: number }[], counters: Counter[]): PageKindRow[] {
  const rows = PAGE_KINDS.map((k) => ({ label: k.label, web: 0, app: 0 }));
  const other = { label: 'Other', web: 0, app: 0 };
  const webIndex = new Map<string, number>();
  const appIndex = new Map<string, number>();
  PAGE_KINDS.forEach((k, i) => {
    for (const w of k.web) webIndex.set(w, i);
    for (const a of k.app) appIndex.set(`app:${a}`, i);
  });
  for (const p of webTop) {
    const i = webIndex.get(p.pathKey);
    if (i == null) other.web += p.count;
    else rows[i].web += p.count;
  }
  for (const c of counters) {
    if (!c.key.startsWith('app:screen:')) continue;
    const i = appIndex.get(c.key);
    if (i == null) other.app += c.n;
    else rows[i].app += c.n;
  }
  return [...rows, other].filter((r) => r.web + r.app > 0).sort((a, b) => b.web + b.app - (a.web + a.app) || a.label.localeCompare(b.label));
}

/** Where pages were opened: the Android app, and the website by the device the browser said it was. */
export function pagesByPlace(webTotal: number | null, counters: Counter[]): { label: string; count: number }[] {
  let app = 0;
  const devices = { phone: 0, tablet: 0, computer: 0 };
  for (const c of counters) {
    if (c.key.startsWith('app:screen:')) app += c.n;
    else if (c.key === 'web:device:phone') devices.phone += c.n;
    else if (c.key === 'web:device:tablet') devices.tablet += c.n;
    else if (c.key === 'web:device:computer') devices.computer += c.n;
  }
  const told = devices.phone + devices.tablet + devices.computer;
  // Website views from before the device was counted (2026-12-07) still count, as "device not recorded".
  const untold = webTotal != null ? Math.max(0, webTotal - told) : 0;
  return [
    { label: 'Android app', count: app },
    { label: 'Phone browser', count: devices.phone },
    { label: 'Tablet browser', count: devices.tablet },
    { label: 'Computer browser', count: devices.computer },
    { label: 'Browser, device not recorded', count: untold },
  ].filter((r) => r.count > 0);
}
