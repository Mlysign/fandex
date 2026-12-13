// Your taste profile, built on the device, and the Fandex Scores that come out
// of it.
//
// The maths is fandexScore.ts. This file gathers its three inputs (the titles
// you rated, with their facets, out of SQLite; the taxonomy, from the Worker,
// kept in SQLite so it works offline) and rebuilds the profile when any of them
// changes: a rating, a catalog sync, a taxonomy edit.
//
// A score is a per-user number, so there is none when signed out, and none
// below three rated titles (the site's rule: no number rather than one built on
// two samples).

import { useSQLiteContext } from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, type ScoreReport } from '~/lib/api';
import { useAuth } from '~/lib/AuthProvider';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { API_URL } from '~/lib/config';
import { getMeta, KEPT_CALIBRATION_KEY, OWN_GAINS_KEY, ownGainsAccountKey, PULL_FIT_KEY, setMeta } from '~/lib/db';
import { pageImpacts, type ImpactKind, type PageImpact } from '~/lib/facetImpact';
import {
  buildProfile, buildPullModelSteps, computeFandexScore, prepareTaxonomy, WISHLIST_WEIGHT,
  type BaselineTitle, type ConsumedTitle, type FandexScore, type FollowMode, type Gains, type Profile, type RatedTitle, type ScoreBand, type ScoreFacet, type Taxonomy, type TaxonomyJson,
} from '~/lib/fandexScore';
import { parseStoredFit, PULL_FIT_VERSION, storedFitOf, type PullModel, type StoredPullFit } from '~/lib/pullModel';
import { calibrate, type MediumCalibration } from '~/lib/scoreCalibration';
import { keepHeldFacetsIn } from '~/lib/homeFeed';
import { MIN_CALIBRATION, PULL_SHOWN } from '~/lib/scoreReasons';
import { runSliced, SliceCancelled } from '~/lib/timeSlice';

const TAXONOMY_KEY = 'taxonomy';
const TAXONOMY_ETAG_KEY = 'taxonomy_etag';
const TAXONOMY_AT_KEY = 'taxonomy_at';
// The baseline (docs/fandex-score.md §3.7): which pool titles are the ordinary
// titles drawn at random that the pull axis compares your picks with. The
// Worker answers the list (GET /v1/catalog/baseline); it is kept here like the
// taxonomy and asked for again daily, mostly as a 304. The titles themselves
// are in the catalog copy like every other pool title.
const BASELINE_KEY = 'baseline';
const BASELINE_ETAG_KEY = 'baseline_etag';
const BASELINE_AT_KEY = 'baseline_at';
const BASELINE_CHECK_GAP_MS = 24 * 60 * 60 * 1000;
/**
 * Asked on a start or a return to the app, at most once in six hours. It was
 * once a minute: an unchanged taxonomy is a 304 off one kept row on the
 * Worker, cheap in rows, but each ask is still one of the free plan's 100,000
 * requests a day, one per start and per return of every device (the launch
 * audit, 2026-11-22). The taxonomy changes with the weekly sweep and with an
 * admin edit, and the admin's own device takes an edit at once
 * (`reloadTaxonomy`, `adoptTaxonomy`). Twice a day left a sweep invisible for
 * up to twelve hours, which is why it is not longer than this.
 */
const TAXONOMY_CHECK_GAP_MS = 6 * 60 * 60 * 1000;
/**
 * A stored pull fit is used for at most this long. Its key holds the picks,
 * the baseline and the taxonomy, but not the facets the catalog copy carries
 * for those titles, which a sync can change; a weekly fit catches that up.
 */
export const PULL_FIT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** Host parameters per statement, kept well under any SQLite build's limit. */
const ID_CHUNK = 200;

interface Scores {
  /** False until the first attempt to build a profile has finished. */
  ready: boolean;
  /** Your mean rating × 10, or null when there is no score to show. */
  center: number | null;
  /** Category id → its name, for the breakdown. */
  categoryLabel: (id: string | undefined) => string | null;
  /** Tag categories, bundles and chosen names. Null until the first one has loaded. */
  taxonomy: Taxonomy | null;
  /** Score one title from its raw facets. `type` is its medium, for the pull weight. Null when there is no profile or nothing matches. */
  score: (id: string, facets: ScoreFacet[], type?: string) => FandexScore | null;
  /**
   * Scores for catalog titles by id, read off the device. Titles with no score are absent.
   * `alive` is asked between chunks: a caller whose answer is no longer wanted stops the work
   * there, and gets what was scored so far. `each` is handed every title read, with its
   * facets and its score: what else is worked out from a title's facets (its recommendation
   * label) rides on this one read instead of making its own.
   */
  scoresFor: (ids: string[], alive?: () => boolean, each?: (row: FacetRow, fx: FandexScore | null) => void) => Promise<Map<string, RowScore>>;
  /** What a tag, person, studio or franchise does to your score, for its page. `key` as the address spells it. Empty when it does nothing. */
  impactsFor: (kind: ImpactKind, key: string) => PageImpact[];
  /** The taste profile itself, for the recommendation label (lib/RecommendProvider.tsx). Read it, never change it. Null with nobody signed in or none built yet. */
  profile: Profile | null;
  /**
   * How right the score has been on your own ratings (scoreCalibration.ts):
   * the medium's own measurement when it rests on enough titles, else every
   * medium's; null until the device has measured. Read by the Why sheet's
   * honesty lines.
   */
  calibrationFor: (type?: string) => MediumCalibration | null;
  /** Bumped when the profile is rebuilt, so a list can re-score. */
  revision: number;
  /** The profile's fingerprint (`profilePrint`): equal means every title scores the same. Null with no profile. */
  print: string | null;
  /** What you follow or avoid, by facet id, as the profile last read it. */
  follows: ReadonlyMap<string, FollowMode>;
  /** Fetch the taxonomy again now. The Scoring admin calls it after a save, so its own edit shows at once. */
  reloadTaxonomy: () => Promise<void>;
  /** Use a taxonomy the Worker just answered a write with, without asking for it again. */
  adoptTaxonomy: (json: TaxonomyJson) => Promise<void>;
}

/** What a list row needs of a score: the number, and the band that colours it. */
export interface RowScore { score: number; band: ScoreBand }

/** A catalog title as a pass over the copy reads it: its id, its medium and its raw facets. */
export interface FacetRow { id: string; type: string; facets: ScoreFacet[] }

/**
 * The facets of catalog titles by id, read off the device a chunk at a time and handed to
 * `each`. `alive` is asked between chunks. A title the copy lacks is skipped.
 */
export async function readFacetRows(db: SQLiteDatabase, ids: string[], each: (row: FacetRow) => void, alive?: () => boolean): Promise<void> {
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    if (alive && !alive()) return;
    const chunk = ids.slice(i, i + ID_CHUNK);
    const rows = await db.getAllAsync<{ id: string; type: string; facets: string }>(
      `SELECT id, type, facets FROM catalog WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk,
    );
    for (const r of rows) each({ id: r.id, type: r.type, facets: parseFacets(r.facets) });
  }
}

const Ctx = createContext<Scores | null>(null);
const NO_FOLLOWS: ReadonlyMap<string, FollowMode> = new Map();

export function parseFacets(json: string): ScoreFacet[] {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? (v as ScoreFacet[]) : [];
  } catch {
    return [];
  }
}

/**
 * Each taxonomy in use, by a fingerprint of the JSON it was prepared from: a
 * stored pull fit names the taxonomy it was fitted with this way.
 */
const taxonomyPrints = new WeakMap<Taxonomy, string>();

/** Two FNV-1a hashes and the length: a fingerprint, not a secret. */
export function textPrint(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = Math.imul(b ^ c, 0x5bd1e995);
  }
  return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}.${text.length}`;
}

/**
 * Everything a title's score reads from a profile, as one fingerprint: two
 * profiles with the same print give every title the same number. A start
 * builds the profile more than once (the stored rows, then the same rows
 * arriving again, then the catalog's check), and each new one sent every list
 * and the whole catalog copy through their titles again for nothing: the
 * Pixel 8 spent 6.1 s computing on a start that changed no number
 * (2026-12-13). Pull is left out: it is never in the number.
 */
export function profilePrint(p: Profile, tax: string | null): string {
  const parts: (string | number)[] = [tax ?? '', p.baseline, p.ratedItemCount, p.ratingSum, p.rawSum, p.gains.up, p.gains.down];
  for (const [k, v] of p.w) parts.push(k, v);
  for (const [k, v] of p.ratings) parts.push(k, v);
  for (const [k, v] of p.rawRatings) parts.push(k, v.rating, v.type ?? '');
  for (const [k, v] of p.follows) parts.push(k, v);
  return textPrint(parts.join('|'));
}

/** The kept check for this profile, or null: nothing kept, another profile's, or a row that does not parse. */
async function keptCalibration(db: SQLiteDatabase, print: string): Promise<Map<string, MediumCalibration> | null> {
  try {
    const row = JSON.parse((await getMeta(db, KEPT_CALIBRATION_KEY)) ?? 'null') as { print?: string; media?: [string, MediumCalibration][] } | null;
    return row && row.print === print && Array.isArray(row.media) ? new Map(row.media) : null;
  } catch {
    return null;
  }
}

/** The fingerprint of a taxonomy this provider prepared, or null for one it did not. */
export const taxonomyPrint = (tax: Taxonomy): string | null => taxonomyPrints.get(tax) ?? null;

function preparedTaxonomy(raw: string): Taxonomy {
  const tax = prepareTaxonomy(JSON.parse(raw) as TaxonomyJson);
  taxonomyPrints.set(tax, textPrint(raw));
  return tax;
}

async function storedTaxonomy(db: SQLiteDatabase): Promise<Taxonomy | null> {
  const raw = await getMeta(db, TAXONOMY_KEY);
  if (!raw) return null;
  try { return preparedTaxonomy(raw); } catch { return null; }
}

/** Ask for the taxonomy unless it was asked for under a minute ago. True when a new one was stored. Never throws: the stored one stands. */
async function refreshTaxonomy(db: SQLiteDatabase, force: boolean): Promise<boolean> {
  const at = Number(await getMeta(db, TAXONOMY_AT_KEY)) || 0;
  if (!force && Date.now() - at < TAXONOMY_CHECK_GAP_MS) return false;
  try {
    const etag = await getMeta(db, TAXONOMY_ETAG_KEY);
    const res = await fetch(`${API_URL}/v1/taxonomy`, { headers: etag ? { 'If-None-Match': etag } : {} });
    if (res.status === 304) { await setMeta(db, TAXONOMY_AT_KEY, String(Date.now())); return false; }
    if (!res.ok) return false;
    const body = await res.text();
    prepareTaxonomy(JSON.parse(body) as TaxonomyJson); // Throws on a body that is not a taxonomy, before anything is stored.
    await setMeta(db, TAXONOMY_KEY, body);
    await setMeta(db, TAXONOMY_ETAG_KEY, res.headers.get('etag') ?? '');
    await setMeta(db, TAXONOMY_AT_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/** The Worker's answer: which pool titles are the baseline. `added` is for the website build; the device reads the ids. */
interface BaselineJson { draw: number; items: [string, string, number][] }

/** The stored baseline, as ids with whether the draw itself added each one; an empty list when the device has none (or it does not parse). */
export async function storedBaseline(db: SQLiteDatabase): Promise<{ id: string; fresh: boolean }[]> {
  const raw = await getMeta(db, BASELINE_KEY);
  if (!raw) return [];
  try {
    const json = JSON.parse(raw) as BaselineJson;
    return Array.isArray(json?.items) ? json.items.filter((r) => typeof r[0] === 'string').map((r) => ({ id: r[0], fresh: r[2] === 1 })) : [];
  } catch { return []; }
}

/** Which baseline list the device holds (its ETag), or null with none: part of what a pull fit is keyed by. */
export async function baselineIdentity(db: SQLiteDatabase): Promise<string | null> {
  return (await getMeta(db, BASELINE_ETAG_KEY)) || null;
}

/** The stored baseline ids. */
export async function storedBaselineIds(db: SQLiteDatabase): Promise<string[]> {
  return (await storedBaseline(db)).map((b) => b.id);
}

/**
 * Ask the Worker for the baseline list unless it was asked for in the last day
 * (`force` asks anyway). True when a new one was stored. Never throws: the
 * stored one, or none, stands; with none there is no pull axis yet.
 */
export async function refreshBaseline(db: SQLiteDatabase, force = false): Promise<boolean> {
  const at = Number(await getMeta(db, BASELINE_AT_KEY)) || 0;
  if (!force && Date.now() - at < BASELINE_CHECK_GAP_MS) return false;
  try {
    const etag = await getMeta(db, BASELINE_ETAG_KEY);
    const res = await fetch(`${API_URL}/v1/catalog/baseline`, { headers: etag ? { 'If-None-Match': etag } : {} });
    if (res.status === 304) { await setMeta(db, BASELINE_AT_KEY, String(Date.now())); return false; }
    if (!res.ok) return false;
    const body = await res.text();
    const json = JSON.parse(body) as BaselineJson;
    if (!Array.isArray(json?.items)) return false;
    await setMeta(db, BASELINE_KEY, body);
    await setMeta(db, BASELINE_ETAG_KEY, res.headers.get('etag') ?? '');
    await setMeta(db, BASELINE_AT_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/** The baseline titles the catalog copy holds, with their facets. A baseline title the copy has not received yet is left out until it has. */
export async function baselineTitles(db: SQLiteDatabase, list: { id: string; fresh: boolean }[]): Promise<BaselineTitle[]> {
  const fresh = new Set(list.filter((b) => b.fresh).map((b) => b.id));
  const ids = list.map((b) => b.id);
  const out: BaselineTitle[] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    const rows = await db.getAllAsync<{ id: string; type: string; facets: string }>(
      `SELECT id, type, facets FROM catalog WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk,
    );
    for (const r of rows) out.push({ id: r.id, type: r.type, facets: parseFacets(r.facets), ...(fresh.has(r.id) ? { fresh: true } : {}) });
  }
  return out;
}

export async function ratedTitles(db: SQLiteDatabase): Promise<RatedTitle[]> {
  // Your rating for a title is the average of the per-provider scores above
  // zero, to one decimal: the rule the Library list and the site both use.
  const rows = await db.getAllAsync<{ id: string; type: string; rating: number; facets: string }>(
    `SELECT c.id, c.type, ROUND(AVG(s.rating), 1) AS rating, c.facets
       FROM item_state s JOIN catalog c ON c.id = s.media_item_id
      WHERE s.relation = 'library' AND s.rating > 0
      GROUP BY c.id`,
  );
  return rows.map((r) => ({ id: r.id, type: r.type, rating: r.rating, facets: parseFacets(r.facets) }));
}

/**
 * The titles you consumed, for the pull axis: everything in your library at
 * full weight, rated or not, and what you only wishlisted at `WISHLIST_WEIGHT`.
 * A rating is not asked for here: pull is about what you chose, not what you
 * thought of it (docs/fandex-score.md §3.7).
 */
export async function consumedTitles(db: SQLiteDatabase): Promise<ConsumedTitle[]> {
  const rows = await db.getAllAsync<{ id: string; type: string; facets: string; held: number }>(
    `SELECT c.id, c.type, c.facets, MAX(CASE WHEN s.relation = 'library' THEN 1 ELSE 0 END) AS held
       FROM item_state s JOIN catalog c ON c.id = s.media_item_id
      WHERE s.relation IN ('library', 'wishlist')
      GROUP BY c.id`,
  );
  return rows.map((r) => ({ id: r.id, type: r.type, facets: parseFacets(r.facets), weight: r.held ? 1 : WISHLIST_WEIGHT }));
}

/**
 * Your picks as `consumedTitles` lists them, without their facets: enough for
 * `pullSignature`, so asking "did my picks change?" does not parse a library.
 */
export async function pickWeights(db: SQLiteDatabase): Promise<{ id: string; weight: number }[]> {
  const rows = await db.getAllAsync<{ id: string; held: number }>(
    `SELECT c.id, MAX(CASE WHEN s.relation = 'library' THEN 1 ELSE 0 END) AS held
       FROM item_state s JOIN catalog c ON c.id = s.media_item_id
      WHERE s.relation IN ('library', 'wishlist')
      GROUP BY c.id`,
  );
  return rows.map((r) => ({ id: r.id, weight: r.held ? 1 : WISHLIST_WEIGHT }));
}

const REPORT_AT_KEY = 'score_report_at';
const REPORT_SIG_KEY = 'score_report_sig';
/** A report goes out at most this often, unless the rated count moved by `REPORT_RATED_STEP` since the last one. */
const REPORT_GAP_MS = 24 * 60 * 60 * 1000;
const REPORT_RATED_STEP = 10;

/**
 * The score's goalpost (worker/src/scoreReport.ts): the device's own
 * measurement of every title you rated against what you gave
 * (scoreCalibration.ts), sent as counts per medium, about once a day. Nothing
 * here names a title or carries a rating, and a send that fails is not worth
 * a word: the next rebuild tries again.
 */
export async function sendScoreReport(db: SQLiteDatabase, cal: Map<string, MediumCalibration>, ratedCount: number, gains: Gains): Promise<boolean> {
  try {
    const sig = `${ratedCount}|${gains.up.toFixed(2)}|${gains.down.toFixed(2)}`;
    const at = Number(await getMeta(db, REPORT_AT_KEY)) || 0;
    const last = (await getMeta(db, REPORT_SIG_KEY)) ?? '';
    const lastRated = Number(last.split('|')[0]) || 0;
    if (Date.now() - at < REPORT_GAP_MS && Math.abs(ratedCount - lastRated) < REPORT_RATED_STEP) return false;
    const reports: ScoreReport[] = [...cal.values()].filter((m) => m.medium !== 'all' && m.n > 0).map((m) => ({ medium: m.medium, rated: m.n, bins: m.bins, bands: m.bands }));
    if (!reports.length) return false;
    await api.scoreReport(reports);
    await setMeta(db, REPORT_AT_KEY, String(Date.now()));
    await setMeta(db, REPORT_SIG_KEY, sig);
    return true;
  } catch {
    return false;
  }
}

/** What you follow or avoid, by the score's facet id, off this device (lib/stateSync.ts keeps it in step with the Worker). */
export async function followedFacets(db: SQLiteDatabase): Promise<Map<string, FollowMode>> {
  const rows = await db.getAllAsync<{ facet_id: string; mode: string }>('SELECT facet_id, mode FROM facet_follow');
  return new Map(rows.map((r) => [r.facet_id, r.mode === 'avoid' ? 'avoid' : 'follow']));
}

/**
 * The pull model for these picks: fitted against the baseline titles the
 * catalog copy holds. Null when the device holds no baseline yet. The fit is
 * seconds on a phone, so it runs in slices (timeSlice.ts) and taps still land
 * while it does; `alive` going false stops it with `SliceCancelled`.
 */
export async function pullModelFor(db: SQLiteDatabase, consumed: ConsumedTitle[], tax: Taxonomy, alive?: () => boolean, stored?: StoredPullFit): Promise<PullModel | null> {
  const list = await storedBaseline(db);
  if (!list.length) return null;
  return runSliced(buildPullModelSteps(consumed, await baselineTitles(db, list), tax, stored), { alive });
}

/**
 * The pull fit the device keeps, with the key it was made under and when, or null (none, an older shape, a damaged row).
 * `seek` is what lib/SeekOutProvider.tsx kept beside it (the list the fit made), unread here.
 */
export async function storedPullFitRow(db: SQLiteDatabase): Promise<{ key: string; at: number; fit: StoredPullFit; seek?: unknown } | null> {
  const raw = await getMeta(db, PULL_FIT_KEY);
  if (!raw) return null;
  try {
    const row = JSON.parse(raw) as { key?: unknown; at?: unknown; fit?: unknown; seek?: unknown };
    const fit = parseStoredFit(row.fit);
    return fit && typeof row.key === 'string' && typeof row.at === 'number' ? { key: row.key, at: row.at, fit, seek: row.seek } : null;
  } catch {
    return null;
  }
}

/** The stored pull fit when it was made under `key` within the last week, else null. */
async function storedPullFit(db: SQLiteDatabase, key: string): Promise<StoredPullFit | null> {
  const row = await storedPullFitRow(db);
  return row && row.key === key && Date.now() - row.at <= PULL_FIT_MAX_AGE_MS ? row.fit : null;
}

/**
 * Keep a fit for the next start. A failed write costs only a fit then. `seek`: the list made from it
 * (lib/SeekOutProvider.tsx), kept in the same row so a sign-out forgets both together.
 */
export async function keepPullFit(db: SQLiteDatabase, key: string, model: PullModel, seek?: unknown): Promise<void> {
  try {
    await setMeta(db, PULL_FIT_KEY, JSON.stringify({ key, at: Date.now(), fit: storedFitOf(model), ...(seek === undefined ? {} : { seek }) }));
  } catch { /* the next start fits again */ }
}

/**
 * A change in your own gains smaller than this is not worth a rescore: at a
 * taste sum of 10, 0.05 moves a score by half a point.
 */
const OWN_GAINS_STEP = 0.05;

/** One stored pair, when it was fitted under this taxonomy print. */
async function gainsAt(db: SQLiteDatabase, key: string, print: string): Promise<Gains | null> {
  try {
    const raw = await getMeta(db, key);
    if (!raw) return null;
    const row = JSON.parse(raw) as { print?: unknown; up?: unknown; down?: unknown };
    if (row.print !== print || typeof row.up !== 'number' || typeof row.down !== 'number' || !Number.isFinite(row.up) || !Number.isFinite(row.down)) return null;
    return { up: row.up, down: row.down };
  } catch {
    return null;
  }
}

/**
 * Your gains as last fitted under this taxonomy (its weights and shared gains), else null: the
 * shared ones until the next fit. The row kept under your account first, which a sign-out
 * leaves alone and another account on the device never wrote; the device's row only when
 * the start does not know who you are yet (offline).
 */
async function storedOwnGains(db: SQLiteDatabase, print: string, userId: string | null): Promise<Gains | null> {
  return userId
    ? (await gainsAt(db, ownGainsAccountKey(userId), print)) ?? (await gainsAt(db, OWN_GAINS_KEY, print))
    : gainsAt(db, OWN_GAINS_KEY, print);
}

/** Keep your gains for the next start, and under your account for the next sign-in. A failed write costs only a start on the shared ones. */
async function keepOwnGains(db: SQLiteDatabase, print: string, gains: Gains, userId: string | null): Promise<void> {
  try {
    const row = JSON.stringify({ print, up: gains.up, down: gains.down });
    await setMeta(db, OWN_GAINS_KEY, row);
    if (userId) await setMeta(db, ownGainsAccountKey(userId), row);
  } catch { /* the next rebuild fits them again */ }
}

/** How many of the baseline titles the catalog copy holds: while the Worker is still adding them, this is what grows. */
export async function baselinePresent(db: SQLiteDatabase): Promise<number> {
  const ids = await storedBaselineIds(db);
  let n = 0;
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    n += (await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) n FROM catalog WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk))?.n ?? 0;
  }
  return n;
}

/**
 * What the pull model was fitted on, as one string: the picks, the baseline
 * list and how much of it the copy holds. Not the catalog's revision, which
 * moves on every sync: fitting is seconds on a phone, and a sync that only
 * refreshed some titles' details changes next to nothing in it.
 */
export const pullSignature = (consumed: { id: string; weight: number }[], present: number, baseline: string | null) =>
  `${present}|${baseline ?? ''}|${consumed.map((c) => `${c.id}:${c.weight}`).sort().join(',')}`;

/** What a stored pull fit is kept under: the fit's version, the taxonomy and `pullSignature`. Null for a taxonomy with no fingerprint. */
export const pullFitKey = (tax: Taxonomy, signature: string): string | null => {
  const print = taxonomyPrints.get(tax);
  return print ? `${PULL_FIT_VERSION}|${print}|${signature}` : null;
};

export function ScoreProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const auth = useAuth();
  const catalog = useCatalogSync();
  const [taxonomy, setTaxonomy] = useState<Taxonomy | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  // How right the score has been on your own ratings, measured after each profile build.
  const [calibration, setCalibration] = useState<Map<string, MediumCalibration> | null>(null);
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  // The fingerprint of the profile in use: a rebuild that comes out the same changes nothing.
  const [print, setPrint] = useState<string | null>(null);
  const printRef = useRef<string | null>(null);

  // The facets of server-held titles the device kept (lib/homeFeed.ts): read back once.
  useEffect(() => { void keepHeldFacetsIn(db).catch(() => undefined); }, [db]);

  // The baseline list: what is stored, then asked for again once a day. Only
  // its identity (the ETag) is kept in state; the model reads the stored list.
  // Undefined until the stored one has been read: the identity is part of a
  // stored pull fit's key, so a rebuild waits for it rather than fit under none.
  const [baseline, setBaseline] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    (async () => {
      const stored = await getMeta(db, BASELINE_ETAG_KEY);
      if (live) setBaseline(stored || null);
      if (await refreshBaseline(db)) {
        const fresh = await getMeta(db, BASELINE_ETAG_KEY);
        if (live) setBaseline(fresh ?? String(Date.now()));
      }
    })();
    return () => { live = false; };
  }, [db]);

  // The taxonomy: what is stored, at once; then asked for again, on start and
  // on every return to the app, so an edit or a sweep shows on the next open.
  useEffect(() => {
    let live = true;
    const check = async () => {
      if (await refreshTaxonomy(db, false)) {
        const fresh = await storedTaxonomy(db);
        if (live && fresh) setTaxonomy(fresh);
      }
    };
    (async () => {
      const stored = await storedTaxonomy(db);
      if (!live) return;
      if (stored) setTaxonomy(stored);
      if (!stored && (await refreshTaxonomy(db, true))) {
        const fresh = await storedTaxonomy(db);
        if (live && fresh) setTaxonomy(fresh);
      } else if (stored) {
        await check();
      }
    })();
    const sub = AppState.addEventListener('change', (next) => { if (next === 'active') void check(); });
    return () => { live = false; sub.remove(); };
  }, [db]);

  // The profile: rebuilt when your rows, the catalog copy or the taxonomy change.
  // Not while the catalog copy is filling: a rated title only counts once its
  // catalog row has landed, so a fresh tab built five profiles in seven seconds
  // (0, 197, 796, 1517, 1707 titles) and every score moved under the reader.
  // The last whole profile stands until the fill ends; a device with none shows
  // no score until then, rather than one built on a fraction of its ratings.
  // Only a fill waits: the delta every start asks for runs on a whole copy, and
  // waiting for it kept Home's Recommended rail on its skeleton for as long as
  // the request took (RV31, 2026-10-23).
  const signedIn = auth.status === 'signedIn';
  const userId = auth.profile?.user.id ?? null;
  // Read when a fit ends, not a reason to rebuild: the rows' arrival already bumps rowsRevision.
  const rowsSyncingRef = useRef(auth.rowsSyncing);
  rowsSyncingRef.current = auth.rowsSyncing;
  const filling = catalog.filling;
  // The pull model is fitted once per set of picks, catalog revision, baseline
  // and taxonomy, not once per rating: fitting reads every baseline title's
  // facets and is the slow part of a rebuild, and a rating changes none of it.
  const pullFit = useRef<{ signature: string; tax: Taxonomy; model: PullModel | null } | null>(null);
  // Only the pull fit reads the baseline. While pull is hidden, the list the day's
  // check brings in must not rebuild the profile (a second build on a start that
  // changes no number, 2026-11-07), nor hold the first build back until it is read.
  const pullBaseline = PULL_SHOWN ? baseline : null;
  useEffect(() => {
    let live = true;
    if (!signedIn || !taxonomy) {
      setProfile(null);
      setCalibration(null);
      printRef.current = null;
      setPrint(null);
      if (auth.status !== 'loading') setReady(true);
      return;
    }
    if (filling || pullBaseline === undefined) return;
    (async () => {
      const started = Date.now();
      const [rated, consumed, follows] = await Promise.all([ratedTitles(db), consumedTitles(db), followedFacets(db)]);
      if (!live) return;
      // While pull is off the screen (PULL_SHOWN) nothing reads the model: it was never in
      // the number. Fitting it anyway held every score back by its seconds on each rebuild,
      // and a sign-in, which forgets the stored fit, fitted from nothing once per row pull:
      // Home sat without a score for about two minutes (Nils, 2026-11-07).
      const signature = PULL_SHOWN ? pullSignature(consumed, await baselinePresent(db), pullBaseline) : '';
      if (!live) return;
      let cached = PULL_SHOWN ? pullFit.current : { signature, tax: taxonomy, model: null };
      let fitMs = 0;
      let reused = false;
      if (!cached || cached.signature !== signature || cached.tax !== taxonomy) {
        const fitStarted = Date.now();
        // What a stored fit must have been made on to stand in for this one.
        const fitKey = pullFitKey(taxonomy, signature);
        const stored = fitKey ? await storedPullFit(db, fitKey) : null;
        if (!live) return;
        reused = !!stored;
        let model: PullModel | null;
        try {
          model = await pullModelFor(db, consumed, taxonomy, () => live, stored ?? undefined);
        } catch (e) {
          // A newer rebuild took over; it fits again with what changed.
          if (e instanceof SliceCancelled) return;
          throw e;
        }
        cached = { signature, tax: taxonomy, model };
        fitMs = Date.now() - fitStarted;
        if (!live) return;
        pullFit.current = cached;
        if (fitKey && model && !stored) void keepPullFit(db, fitKey, model);
      }
      // Your own gains, as the last rebuild under this taxonomy fitted them (§3.11).
      const gainsPrint = taxonomyPrints.get(taxonomy) ?? null;
      const ownGains = gainsPrint ? await storedOwnGains(db, gainsPrint, userId) : null;
      if (!live) return;
      const built = buildProfile(rated, taxonomy, { consumed, pull: cached.model, follows, gains: ownGains });
      const model = cached.model;
      console.log('fandex_profile', JSON.stringify({
        rated: rated.length, consumed: consumed.length, follows: follows.size, facets: built.w.size,
        pull: model ? { media: Object.fromEntries(model.media), facets: model.beta.size, sweeps: model.sweeps, ms: fitMs, reused } : null,
        ms: Date.now() - started, same: profilePrint(built, gainsPrint) === printRef.current,
      }));
      // The same profile again: what is in use stands, and nothing re-scores.
      const builtPrint = profilePrint(built, gainsPrint);
      if (builtPrint === printRef.current) { setReady(true); return; }
      printRef.current = builtPrint;
      setProfile(built);
      setPrint(builtPrint);
      setReady(true);
      setRevision((r) => r + 1);
      // The check kept from exactly this profile is the answer: the pass is skipped.
      const keptCal = await keptCalibration(db, builtPrint);
      if (!live) return;
      if (keptCal) {
        setCalibration(keptCal);
        console.log('fandex_calibration', JSON.stringify({ kept: true }));
        void sendScoreReport(db, keptCal, rated.length, built.gains);
        return;
      }
      // The score's own check, after the profile is in use: every rated title
      // against what you gave, for the Why sheet's honesty lines; then the
      // goalpost report, about once a day. The last measurement stands until
      // the new one lands.
      setTimeout(() => {
        if (!live) return;
        const started = Date.now();
        void calibrate(rated, built, taxonomy).then(({ media: cal, gains }) => {
          if (!live) return;
          // The same pass fitted your own gains, and measured with them: the
          // profile takes them when they moved enough to change a number, and
          // the next start begins with them.
          const moved = Math.abs(gains.up - built.gains.up) >= OWN_GAINS_STEP || Math.abs(gains.down - built.gains.down) >= OWN_GAINS_STEP;
          const inUse = moved ? { ...built, gains } : built;
          const inUsePrint = moved ? profilePrint(inUse, gainsPrint) : builtPrint;
          if (moved) { printRef.current = inUsePrint; setProfile(inUse); setPrint(inUsePrint); setRevision((r) => r + 1); }
          // Kept under the profile now in use, on the same terms as the gains below.
          if (rated.length > 0 && !rowsSyncingRef.current) void setMeta(db, KEPT_CALIBRATION_KEY, JSON.stringify({ print: inUsePrint, media: [...cal] })).catch(() => undefined);
          // Kept only from a fit on your whole library: right after a sign-in the profile is
          // built before your ratings arrive, and that fit (nothing rated, the shared gains)
          // overwrote the ones kept under your account, so every score moved once more when
          // the ratings landed (on the phone, 2026-11-15).
          if (gainsPrint && rated.length > 0 && !rowsSyncingRef.current) void keepOwnGains(db, gainsPrint, gains, userId);
          setCalibration(cal);
          const all = cal.get('all');
          console.log('fandex_calibration', JSON.stringify({ rated: all?.n ?? 0, withinOne: all?.withinOne ?? 0, withinTwo: all?.withinTwo ?? 0, gains, moved, ms: Date.now() - started }));
          void sendScoreReport(db, cal, rated.length, gains);
        });
      }, 1_000);
    })();
    return () => { live = false; };
  }, [db, signedIn, userId, auth.status, taxonomy, pullBaseline, auth.rowsRevision, catalog.revision, filling]);

  const score = useCallback((id: string, facets: ScoreFacet[], type?: string) =>
    (profile && taxonomy ? computeFandexScore(facets, id, profile, taxonomy, type) : null), [profile, taxonomy]);

  const scoresFor = useCallback(async (ids: string[], alive?: () => boolean, each?: (row: FacetRow, fx: FandexScore | null) => void) => {
    const out = new Map<string, RowScore>();
    if (!profile || !taxonomy || !ids.length) return out;
    await readFacetRows(db, ids, (r) => {
      const fx = computeFandexScore(r.facets, r.id, profile, taxonomy, r.type);
      if (fx) out.set(r.id, { score: fx.score, band: fx.band });
      each?.(r, fx);
    }, alive);
    return out;
  }, [db, profile, taxonomy]);

  const impactsFor = useCallback((kind: ImpactKind, key: string) =>
    (profile && taxonomy ? pageImpacts(kind, key, profile, taxonomy) : []), [profile, taxonomy]);

  const reloadTaxonomy = useCallback(async () => {
    await refreshTaxonomy(db, true);
    const fresh = await storedTaxonomy(db);
    if (fresh) setTaxonomy(fresh);
  }, [db]);

  const adoptTaxonomy = useCallback(async (json: TaxonomyJson) => {
    const raw = JSON.stringify(json);
    const next = preparedTaxonomy(raw);
    await setMeta(db, TAXONOMY_KEY, raw);
    // The stored ETag no longer describes what is stored. Dropping it makes the next check a full fetch.
    await setMeta(db, TAXONOMY_ETAG_KEY, '');
    setTaxonomy(next);
  }, [db]);

  const value = useMemo<Scores>(() => {
    // The same rounding the score itself uses, so the two never disagree by a tenth.
    const center = profile && profile.w.size > 0 && profile.ratedItemCount >= 3 ? Math.round(profile.baseline * 100) / 10 : null;
    return {
      ready, center, score, scoresFor, impactsFor, profile, revision, print, taxonomy, reloadTaxonomy, adoptTaxonomy,
      follows: profile?.follows ?? NO_FOLLOWS,
      categoryLabel: (id) => (id ? taxonomy?.categories.get(id)?.label ?? null : null),
      calibrationFor: (type) => {
        const own = type ? calibration?.get(type) : undefined;
        return (own && own.n >= MIN_CALIBRATION ? own : calibration?.get('all')) ?? null;
      },
    };
  }, [ready, profile, taxonomy, calibration, score, scoresFor, impactsFor, revision, print, reloadTaxonomy, adoptTaxonomy]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useScores(): Scores {
  const v = useContext(Ctx);
  if (!v) throw new Error('useScores must be used inside <ScoreProvider>');
  return v;
}

/** The scores for a list's rows, re-read when the rows or the profile change. */
export function useRowScores(ids: string[]): Map<string, RowScore> {
  const { scoresFor, revision } = useScores();
  const [scores, setScores] = useState<Map<string, RowScore>>(new Map());
  const key = ids.join(',');
  useEffect(() => {
    let live = true;
    void scoresFor(key ? key.split(',') : []).then((s) => { if (live) setScores(s); });
    return () => { live = false; };
  }, [key, scoresFor, revision]);
  return scores;
}
