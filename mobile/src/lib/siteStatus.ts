// The site's status file (pf-status, 2026-12-04): fandex.org/catalog/status.json.
//
// The one switch that still works when the API has stopped answering. Past the
// free plan's 100,000 requests a day no switch on the Worker can be reached,
// and a plain file on the site costs nothing to serve. It is changed by editing
// mobile/web/status.json and running `node mobile/web/publish.mjs --skip-build`
// (docs/website.md), and devices see it within five minutes (the /catalog/
// cache, plus the copy kept here).
//
//   busy            true: the automatic syncs at start and on return to the app
//                   do not run. The Sync buttons still do.
//   episodeHistory  false: a Trakt sync leaves the episode history out. It is
//                   six in seven of a first import's writes.
//
// The file can only ever make the app ask for LESS. An answer that cannot be
// read, an app pointed at a developer's API (no file there), or a field that
// is missing or of the wrong type all read as the normal state.

import { CATALOG_FILES_URL } from '~/lib/config';

export interface SiteStatus {
  busy: boolean;
  episodeHistory: boolean;
}

export const NORMAL_STATUS: SiteStatus = { busy: false, episodeHistory: true };

/** How long a read is kept before the file is asked for again. */
const KEEP_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 4000;

/** The file's fields, each only when it holds the one value that changes something. Pure, for its test. */
export function parseSiteStatus(raw: unknown): SiteStatus {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return { busy: o.busy === true, episodeHistory: o.episodeHistory !== false };
}

let kept: { at: number; status: Promise<SiteStatus> } | null = null;

/** The site's status, read at most every five minutes. Never throws. */
export function siteStatus(now = Date.now()): Promise<SiteStatus> {
  if (CATALOG_FILES_URL === null) return Promise.resolve(NORMAL_STATUS);
  if (kept && now - kept.at < KEEP_MS) return kept.status;
  const status = readStatus(`${CATALOG_FILES_URL}/catalog/status.json`);
  kept = { at: now, status };
  return status;
}

async function readStatus(url: string): Promise<SiteStatus> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok) return NORMAL_STATUS;
    return parseSiteStatus(await res.json());
  } catch {
    return NORMAL_STATUS;
  } finally {
    clearTimeout(timer);
  }
}

/** For tests: forget the kept read. */
export function forgetSiteStatus(): void {
  kept = null;
}
