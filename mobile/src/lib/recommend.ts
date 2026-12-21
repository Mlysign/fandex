// The recommendation label: LOW, AVERAGE, HIGH or VERY HIGH, for a tag, a
// person, a studio or a franchise, and for a title from the labels of what it
// carries. Nils's balance of 2026-11-28 (docs/decisions.md; the sheet he tuned
// it on and `chosen-balance-2026-11-28.json` are in the score lab folder
// beside the repo). It says how strongly Fandex recommends something. It is
// not a guess at a rating: that is the Fandex Score.
//
// A facet's score is its impact plus a bonus for picking it:
//
//   impact   what the Fandex Score gives it (`facetImpact`). Where the score
//            gives a class no weight (cast, writers, a zero-weight tag
//            category), the impact it would have at a weight of 1.
//   pull     the model's times-average where the model weighs the facet
//            (lib/seekOut.ts), else the plain ratio when it is 1.5 or more on
//            at least 5 of your titles.
//   bonus    1 for having a pull, plus up to 1 more by where that pull ranks
//            among the facets of its kind that have one.
//
// The cut-offs are placed by share, per person: 15% of the counted rows read
// LOW, 55% AVERAGE, 20% HIGH, 10% VERY HIGH. A facet whose impact is below the
// low cut-off never reads above AVERAGE, whatever its pull.
//
// A title's score adds up what each of its facets hands over for its label
// (-1, 0, +1, +2), times how strongly the title carries it (billing, tag
// tier): reasons for, strongest first, each next one counting 0.7 of the one
// before; reasons against the same way.
//
// A person or a studio is ONE entry, whatever roles you know them in.
//
// Pure: no database, no React. `lib/RecommendProvider.tsx` keeps the result.

import { seedFor } from '@/lib/dailyRotation';
import { spokenKey } from './facetImpact';
import { facetId, facetImpact, MIN_RATED_FOR_FANDEX_SCORE, occurrenceWeight, resolveFacets, type Profile, type ScoreFacet, type Taxonomy } from './fandexScore';
import type { PickRatio } from './seekOut';
import { num, t, textRecord } from '~/lib/i18n/core';

/** 0 LOW, 1 AVERAGE, 2 HIGH, 3 VERY HIGH. */
export type RecLevel = 0 | 1 | 2 | 3;
export type RecCuts = [low: number, high: number, veryHigh: number];

/** The balance, as chosen. Change a number here only with Nils: he set them by eye on his own library. */
export const REC_BALANCE = {
  /** Low, average, high, very high: the share of the counted rows each takes. */
  shares: [0.15, 0.55, 0.2, 0.1],
  /** The same as running totals, written out: 0.15 + 0.55 is not 0.7 in floating point, and the cut would slip a row. */
  upTo: [0.15, 0.7, 0.9],
  soughtBonus: 1,
  topOfKindBonus: 1,
  /** The plain ratio counts as a pull from this many times the average, on this many of your titles. */
  plainRatioMin: 1.5,
  plainRatioMinTitles: 5,
  /** A row counts toward the cut-offs when you rated this many titles carrying it, or seek it out. */
  countedFromRated: 5,
  /** Fewer rows than this place no cut-offs: the fixed ones below stand in. */
  minToPlace: 20,
  /** Nils's own cut-offs, for a library too small to place any (measured on his, 2026-11-28). */
  fallbackCuts: [-1.33, 1.97, 2.7] as RecCuts,
  title: {
    /** What a facet hands a title, by its label. */
    points: [-1, 0, 1, 2],
    eachFurther: 0.7,
    against: 1,
    /** A facet's impact counts on a title from this many rated titles; its pull bonus counts regardless. */
    impactFromRated: 5,
    fallbackCuts: [-1, 0.85, 2.01] as RecCuts,
  },
} as const;

const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;

/** The step a score lands on. */
export function levelOf(cuts: RecCuts, score: number): RecLevel {
  let i = 0;
  while (i < cuts.length && score >= cuts[i]) i++;
  return i as RecLevel;
}

/**
 * Cut-offs that leave the balance's shares: 15% low, 55% average, 20% high,
 * 10% very high. Null for too few values to place any.
 */
export function placeCuts(values: number[]): RecCuts | null {
  if (values.length < REC_BALANCE.minToPlace) return null;
  const v = [...values].sort((a, b) => a - b);
  const q = (p: number) => v[Math.min(v.length - 1, Math.ceil(p * v.length))];
  const c1 = q(REC_BALANCE.upTo[0]);
  let c2 = q(REC_BALANCE.upTo[1]);
  let c3 = q(REC_BALANCE.upTo[2]);
  if (c2 <= c1) c2 = round2(c1 + 0.01);
  if (c3 <= c2) c3 = round2(c2 + 0.01);
  return [c1, c2, c3];
}

/** A tag, a franchise, a person or a studio (every role folded), with its label and what the label is made of. */
export interface FacetRec {
  /** A tag's or a franchise's facet id; `person|key` or `company|key` for the other two. */
  id: string;
  kind: ScoreFacet['kind'];
  key: string;
  label: string;
  /** A person's or a studio's leading role: the one you seek them out in, else the one the score weighs, else the one you rated most. */
  role?: string;
  /** A tag's category, after the taxonomy. */
  category?: string;
  /** Every facet id of the entry your library knows (a director who also writes has two). */
  facetIds: string[];
  /** How many of your rated titles carry it, in the role you rated most. */
  n: number;
  /** Your average for it, as the score learns it (each rating moved by its medium's average), or null with nothing rated. */
  avg: number | null;
  /** The role `avg`, `impact` and `wouldBe` are of, for a person or a studio. */
  ratedRole?: string;
  /** What it does to your Fandex Score, or null where the score does not weigh it. */
  impact: number | null;
  /** Where the score gives its class no weight: the impact it would have at a weight of 1. Null when `impact` is set, or with nothing rated. */
  wouldBe: number | null;
  /** The impact the label goes by: `impact`, else `wouldBe`, else 0. */
  imp: number;
  /** How many times more often than average you pick it, or 0 without a pull. */
  pull: number;
  /** `sought`: the pull model weighs it. `plain`: only the plain count says so. */
  pullKind: 'sought' | 'plain' | null;
  /** How many of your picks carry it, where that is known (a facet picked clearly more often than average). */
  picked: number;
  /** Where its pull ranks among the entries of its kind that have one: 0 the weakest, 1 the strongest. */
  rank: number | null;
  bonus: number;
  /** `imp + bonus`. */
  score: number;
  level: RecLevel;
  /** The label was held at AVERAGE: its impact is below the low cut-off. */
  capped: boolean;
  /** Whether it is one of the rows the cut-offs are placed over. */
  counted: boolean;
  /** The facet id whose sums `impact` or `wouldBe` are made of, for taking one title back out. */
  fid: string | null;
}

export interface FacetRecs {
  byId: Map<string, FacetRec>;
  list: FacetRec[];
  cuts: RecCuts;
  /** The cut-offs were placed over this library's own rows. False: too few rows, the fixed ones stand in. */
  placed: boolean;
  /** How many rows the cut-offs were placed over. */
  counted: number;
  /** Whether how often you pick things was known: without it every bonus is 0. */
  pullKnown: boolean;
  /** `kind|spoken key` to the entry, for a page that knows a facet by its address. */
  bySpoken: Map<string, FacetRec>;
}

interface Row {
  id: string; kind: ScoreFacet['kind']; role?: string; key: string; label: string; category?: string;
  n: number; avg: number | null; impact: number | null; hyp: number | null;
  raw: number | null; picked: number; sought: boolean;
}

/** One entry per person or studio, whatever the role; a tag or a franchise by its facet id. */
export const recIdOf = (f: { kind: string; role?: string; key: string }): string =>
  (f.kind === 'person' || f.kind === 'company' ? `${f.kind}|${f.key}` : facetId(f));

/** The first of `list` with the largest `value`, as a stable sort would put first. */
function most<T>(list: T[], value: (x: T) => number): T | null {
  let best: T | null = null;
  for (const x of list) if (best === null || value(x) > value(best)) best = x;
  return best;
}

/** A tag in an ignored category (platforms, provider noise): no row anywhere, as the score and the pull model leave it out. */
const ignoredTag = (kind: string, category: string | undefined, tax: Taxonomy) => kind === 'tag' && !!tax.categories.get(category ?? 'other')?.ignored;

/**
 * Every facet that says something about you, with its label. `ratios` is what
 * the pull fit kept (lib/SeekOutProvider.tsx), or null while how often you
 * pick things is not known on this device: every bonus is 0 then, and the
 * cut-offs still take their shares.
 */
export function recommendFacets(profile: Profile, tax: Taxonomy, ratios: readonly PickRatio[] | null): FacetRecs {
  const B = REC_BALANCE;
  const empty: FacetRecs = { byId: new Map(), list: [], cuts: B.fallbackCuts, placed: false, counted: 0, pullKnown: ratios !== null, bySpoken: new Map() };
  if (profile.ratedItemCount < MIN_RATED_FOR_FANDEX_SCORE) return empty;

  const ratioOf = new Map((ratios ?? []).map((r) => [r[0], r] as const));
  const pullOf = (id: string) => {
    const r = ratioOf.get(id);
    return r ? { raw: r[2], picked: r[3], sought: r[4] === 1 } : { raw: null, picked: 0, sought: false };
  };

  // One row per facet id: what the score weighs, what it gives no weight, and what you seek out without having rated it.
  const rows = new Map<string, Row>();
  for (const [id, m] of profile.meta) {
    if (ignoredTag(m.kind, m.category, tax)) continue;
    rows.set(id, {
      id, kind: m.kind as ScoreFacet['kind'], role: m.role, key: m.key, label: m.label, category: m.category, n: m.n,
      avg: m.weightedCount > 0 ? m.weightedSum / m.weightedCount : null, impact: facetImpact(id, profile, tax), hyp: null, ...pullOf(id),
    });
  }
  const C = tax.config.priorStrength;
  for (const [id, u] of profile.unweighted) {
    if (rows.has(id) || ignoredTag(u.kind, u.category, tax)) continue;
    // The score's own sum for a class that weighs 1: the shrunk average against your baseline, times your gain.
    const dev = (C * profile.baseline + u.weightedSum) / (C + u.weightedCount) - profile.baseline;
    rows.set(id, {
      id, kind: u.kind as ScoreFacet['kind'], role: u.role, key: u.key, label: u.label, category: u.category, n: u.n,
      avg: u.weightedCount > 0 ? u.weightedSum / u.weightedCount : null, impact: null,
      hyp: round1((dev >= 0 ? profile.gains.up : profile.gains.down) * dev), ...pullOf(id),
    });
  }
  for (const r of ratios ?? []) {
    if (r[4] !== 1 || rows.has(r[0])) continue;
    const [kind, role, ...rest] = r[0].split('|');
    if (kind !== 'tag' && kind !== 'person' && kind !== 'company' && kind !== 'ip') continue;
    if (ignoredTag(kind, r[5], tax)) continue;
    rows.set(r[0], { id: r[0], kind, role: role || undefined, key: rest.join('|'), label: r[1], category: r[5], n: 0, avg: null, impact: null, hyp: null, raw: r[2], picked: r[3], sought: true });
  }

  const groups = new Map<string, Row[]>();
  for (const row of rows.values()) {
    const k = recIdOf(row);
    const g = groups.get(k);
    if (g) g.push(row); else groups.set(k, [row]);
  }

  const list: FacetRec[] = [];
  for (const [id, fs] of groups) {
    const sought = most(fs.filter((f) => f.sought), (f) => f.raw ?? 0);
    const weighed = most(fs.filter((f) => f.impact != null), (f) => f.n);
    const stand = weighed ? null : most(fs.filter((f) => f.hyp != null), (f) => f.n);
    const n = Math.max(...fs.map((f) => f.n));
    const picked = Math.max(...fs.map((f) => f.picked));
    const lead = sought ?? weighed ?? (most(fs, (f) => f.n) as Row);
    const top = most(fs, (f) => f.picked) as Row;
    // Kept only when it can say something: an impact from two ratings or more, a pull, or a plain ratio worth counting.
    if (!(n >= 2 || sought || (top.raw != null && top.raw >= B.plainRatioMin && picked >= 3))) continue;
    const plain = !sought && top.raw != null && top.raw >= B.plainRatioMin && picked >= B.plainRatioMinTitles ? top.raw : 0;
    const pull = sought ? (sought.raw ?? 0) : plain;
    const rated = weighed ?? stand;
    const impact = weighed?.impact ?? null;
    const wouldBe = stand?.hyp ?? null;
    const person = lead.kind === 'person' || lead.kind === 'company';
    list.push({
      id, kind: lead.kind, key: lead.key, label: lead.label,
      ...(person && lead.role ? { role: lead.role } : {}),
      ...(lead.kind === 'tag' ? { category: lead.category ?? 'other' } : {}),
      facetIds: fs.map((f) => f.id), n, avg: rated?.avg ?? null,
      ...(person && rated?.role ? { ratedRole: rated.role } : {}),
      impact, wouldBe, imp: impact ?? wouldBe ?? 0,
      pull, pullKind: sought ? 'sought' : plain ? 'plain' : null, picked,
      rank: null, bonus: 0, score: 0, level: 1, capped: false,
      counted: n >= B.countedFromRated || !!sought, fid: rated?.id ?? null,
    });
  }

  // The bonus: a pull is worth 1, and up to 1 more by its rank among the pulls of its kind.
  const byKind = new Map<string, FacetRec[]>();
  for (const e of list) {
    if (!e.pull) continue;
    const of = byKind.get(e.kind);
    if (of) of.push(e); else byKind.set(e.kind, [e]);
  }
  for (const of of byKind.values()) {
    of.sort((a, b) => a.pull - b.pull);
    of.forEach((e, i) => { e.rank = of.length > 1 ? i / (of.length - 1) : 1; });
  }
  for (const e of list) {
    e.bonus = e.pull ? B.soughtBonus + B.topOfKindBonus * (e.rank ?? 0) : 0;
    e.score = round2(e.imp + e.bonus);
  }

  const counted = list.filter((e) => e.counted);
  const placedCuts = placeCuts(counted.map((e) => e.score));
  const cuts = placedCuts ?? B.fallbackCuts;
  const byId = new Map<string, FacetRec>();
  const bySpoken = new Map<string, FacetRec>();
  for (const e of list) {
    const level = levelOf(cuts, e.score);
    // Something you rate clearly below your usual is never recommended, however often you pick it.
    e.capped = e.imp < cuts[0] && level > 1;
    e.level = e.capped ? 1 : level;
    byId.set(e.id, e);
    // Two stored spellings of one tag can speak the same: the one you rated more is the tag.
    const spoken = `${e.kind}|${spokenKey(e.key)}`;
    const held = bySpoken.get(spoken);
    if (!held || e.n > held.n || (e.n === held.n && e.picked > held.picked)) bySpoken.set(spoken, e);
  }
  return { byId, list, cuts, placed: !!placedCuts, counted: counted.length, pullKnown: ratios !== null, bySpoken };
}

/** The entry behind a facet page: `key` as the page's address spells it (`slugToKey`). */
export function recFor(recs: FacetRecs, kind: ScoreFacet['kind'], key: string): FacetRec | null {
  return recs.bySpoken.get(`${kind}|${spokenKey(key)}`) ?? null;
}

// ── Completion ───────────────────────────────────────────────────────────────

/** The roles the catalog files a person or a studio under (src/lib/facets.ts). */
const ROLES: Record<string, string[]> = { person: ['director', 'creator', 'writer', 'cast'], company: ['developer', 'publisher', 'studio', 'network'] };

/** Every facet id a title may carry an entry under: a person's page lists their work in any role, known to your library or not. */
export function recFacetIds(rec: Pick<FacetRec, 'kind' | 'key' | 'id' | 'facetIds'>): string[] {
  const roles = ROLES[rec.kind];
  return roles ? [...new Set([...roles.map((role) => `${rec.kind}|${role}|${rec.key}`), ...rec.facetIds])] : [rec.id];
}

/**
 * How much of an entry you have been through: the titles in your library of
 * the titles Fandex holds that carry it. `index` is the facet index
 * (lib/related.ts), `held` the ids in your library.
 */
export function completionOf(
  rec: Pick<FacetRec, 'kind' | 'key' | 'id' | 'facetIds'>,
  index: { ids: string[]; byFacet: ReadonlyMap<string, number[]> }, held: ReadonlySet<string>,
): { mine: number; all: number } {
  const at = carriersOf(rec, index);
  let mine = 0;
  for (const i of at) if (held.has(index.ids[i])) mine++;
  return { mine, all: at.length };
}

/** Where in the facet index the titles carrying an entry are, each once. */
export function carriersOf(rec: Pick<FacetRec, 'kind' | 'key' | 'id' | 'facetIds'>, index: { byFacet: ReadonlyMap<string, number[]> }): number[] {
  const at = new Set<number>();
  for (const id of recFacetIds(rec)) for (const i of index.byFacet.get(id) ?? []) at.add(i);
  return [...at];
}

// ── A title ──────────────────────────────────────────────────────────────────

/** One facet of a title, and what it hands the title's score. */
export interface TitleReason {
  rec: FacetRec;
  /** The facet's label as this title reads it: for a title you rated, without that rating. */
  level: RecLevel;
  /** How strongly the title carries it: billing for a person, tier for a tag. */
  weight: number;
  /** The label's points times `weight`. */
  points: number;
  /** What it added once the reasons were put in order: `points` times 1, 0.7, 0.49 and so on. */
  added: number;
}

export interface TitleRec {
  score: number;
  /** Reasons for, strongest first. */
  for: TitleReason[];
  /** Reasons against, strongest first. */
  against: TitleReason[];
  /** Facets it carries that hand over nothing: an AVERAGE label. */
  neutral: TitleReason[];
}

/** A title's recommendation with the step it lands on: what a seal and its Why sheet are drawn from. */
export interface TitleLabel { level: RecLevel; rec: TitleRec }

/** A facet's impact with one rated title taken back out of it (`rating` as the profile moved it, `w` how strongly that title carries the facet). */
function impactWithout(profile: Profile, tax: Taxonomy, fid: string, rating: number, w: number): number | null {
  const m = profile.meta.get(fid);
  const sums = m ?? profile.unweighted.get(fid);
  if (!sums || !w) return null;
  const left = sums.weightedCount - w;
  if (left <= 1e-9) return 0;
  const C = tax.config.priorStrength;
  const dev = ((C * profile.baseline + (sums.weightedSum - rating * w)) / (C + left) - profile.baseline) * (m ? m.classWeight : 1);
  return round1((dev >= 0 ? profile.gains.up : profile.gains.down) * dev);
}

/**
 * A title's recommendation score from the labels of what it carries. `facets`
 * are the catalog's raw facets. For a title you rated, each facet's impact is
 * worked out without that rating, so the label is not your own rating quoted
 * back. The step it lands on is `levelOf(cuts, score)`, with cut-offs placed
 * over the titles you have not touched (`placeCuts`).
 */
export function recommendTitle(facets: ScoreFacet[], itemId: string | null, recs: FacetRecs, profile: Profile, tax: Taxonomy): TitleRec {
  const T = REC_BALANCE.title;
  // Each entry once, at the strongest of its occurrences on this title.
  const carried = new Map<string, { rec: FacetRec; weight: number; fids: Map<string, number> }>();
  for (const f of resolveFacets(facets, itemId, tax)) {
    if (ignoredTag(f.kind, f.kind === 'tag' ? tax.tagCategoryOverrides.get(f.key) ?? f.category : f.category, tax)) continue;
    const rec = recs.byId.get(recIdOf(f));
    if (!rec) continue;
    const w = occurrenceWeight(f, tax);
    const held = carried.get(rec.id);
    if (held) { held.weight = Math.max(held.weight, w); held.fids.set(facetId(f), w); }
    else carried.set(rec.id, { rec, weight: w, fids: new Map([[facetId(f), w]]) });
  }
  const own = itemId ? profile.ratings.get(itemId) : undefined;
  const reasons: TitleReason[] = [];
  for (const { rec, weight, fids } of carried.values()) {
    const wf = own !== undefined && rec.fid ? fids.get(rec.fid) : undefined;
    const without = wf && rec.fid ? impactWithout(profile, tax, rec.fid, own as number, wf) : null;
    const has = rec.impact != null || rec.wouldBe != null;
    let imp = !has ? 0 : without ?? rec.imp;
    if (has && rec.n - (without === null ? 0 : 1) < T.impactFromRated) imp = 0;
    const level = levelOf(recs.cuts, imp + rec.bonus);
    const held = imp < recs.cuts[0] && level > 1 ? 1 : level;
    const round = Math.round(weight * 100) / 100;
    reasons.push({ rec, level: held, weight: round, points: T.points[held] * round, added: 0 });
  }
  const pros = reasons.filter((r) => r.points > 0).sort((a, b) => b.points - a.points);
  const cons = reasons.filter((r) => r.points < 0).sort((a, b) => a.points - b.points);
  let sum = 0;
  let k = 1;
  for (const r of pros) { r.added = r.points * k; sum += r.added; k *= T.eachFurther; }
  k = 1;
  for (const r of cons) { r.added = r.points * k * T.against; sum += r.added; k *= T.eachFurther; }
  return { score: round2(sum), for: pros, against: cons, neutral: reasons.filter((r) => r.points === 0) };
}

// ── Discovery ────────────────────────────────────────────────────────────────

/** A facet as the Discovery page's rails take it: the entry, and every facet id a title may carry it under. */
export type DiscoveryFacet = FacetRec & { facetIds: string[] };

/** The lowest label a Discovery rail is made from: HIGH. */
export const DISCOVERY_MIN_LEVEL: RecLevel = 2;
/**
 * How far the day's draw may move an entry, in the label's own points. An
 * entry one point stronger than another comes first about e (2.7) times as
 * often; at 0 the order would be strength alone.
 */
export const DISCOVERY_SPREAD = 1;

/**
 * What the Discovery page builds its rails from: every entry Fandex highly or
 * very highly recommends, in a weighted shuffle drawn each day (Nils,
 * 2026-12-20: "rails that pull facets that are highly recommended", then "the
 * order should be random too"). A stronger entry tends to come higher, a weaker
 * one can still lead some days: each is ranked by its label's number (`score`,
 * impact plus the pull bonus) plus a Gumbel draw of `DISCOVERY_SPREAD`, which
 * puts an entry first with a chance in proportion to e^(score / spread). The
 * draw is seeded by the day and the entry, so the order holds all day and an
 * entry joining the list moves no other. The page scrolls on through all of
 * them (`railFeed`, lib/seekOut.ts). A person's or a studio's entry takes
 * every role the catalog files them under, so a director's rail holds what
 * they wrote too.
 */
export function discoveryFacets(recs: FacetRecs, day: string): DiscoveryFacet[] {
  const keyed = recs.list
    .filter((e) => e.level >= DISCOVERY_MIN_LEVEL)
    .map((e) => {
      // A uniform draw strictly inside (0, 1), then Gumbel: -ln(-ln u).
      const u = (seedFor('discovery', day, e.id) + 0.5) / 2 ** 32;
      return { e, k: e.score - DISCOVERY_SPREAD * Math.log(-Math.log(u)) };
    });
  keyed.sort((a, b) => b.k - a.k);
  return keyed.map(({ e }) => ({ ...e, facetIds: recFacetIds(e) }));
}

// ── In words ─────────────────────────────────────────────────────────────────

/** The word on the seal's rim. */
export const REC_WORD = textRecord<RecLevel>(() => ({ 0: t('Low'), 1: t('Average'), 2: t('High'), 3: t('Very high') }));
/** The label as a line of its own. Placeholders Nils kept from the drafts; his to rename. */
export const REC_NAME = textRecord<RecLevel>(() => ({
  0: t('Low recommendation'), 1: t('Average recommendation'), 2: t('Highly recommended'), 3: t('Very highly recommended'),
}));

const WHAT = textRecord<ScoreFacet['kind']>(() => ({ tag: t('this tag'), person: t('this person'), company: t('this studio'), ip: t('this franchise') }));
const WHAT_TITLES = textRecord<ScoreFacet['kind']>(() => ({
  tag: t('titles with this tag'), person: t('titles with this person'), company: t('titles from this studio'), ip: t('titles in this franchise'),
}));

/** "6 times", "1.6 times": a whole number from two up. */
const timesWord = (x: number) => t('{times} times', { times: x >= 1.95 ? num(Math.round(x)) : num(Number(x.toFixed(1))) });

/**
 * The label in a sentence: how you rate it, and how often you pick it.
 * "You rate titles with this person above your average and pick them 6 times
 * more often than average."
 */
export function recSentence(rec: FacetRec): string {
  const what = WHAT_TITLES[rec.kind];
  const rated = rec.impact != null || rec.wouldBe != null;
  const rate = !rated ? null
    : rec.imp >= 1 ? t('above your average')
    : rec.imp >= 0.3 ? t('a little above your average')
    : rec.imp > -0.3 ? t('about your average')
    : rec.imp > -1 ? t('a little below your average')
    : t('below your average');
  const pick = rec.pull ? t('{times} more often than average', { times: timesWord(rec.pull) }) : null;
  if (rate && pick) {
    // Picked often and rated low is the case worth a "but".
    return rec.imp <= -0.3
      ? t('You pick {what} {pick}, but rate them {rate}.', { what, pick, rate })
      : t('You rate {what} {rate} and pick them {pick}.', { what, rate, pick });
  }
  if (rate) return t('You rate {what} {rate}. You do not pick them more often than average.', { what, rate });
  if (pick) return t('You pick {what} {pick}. You have not rated any of them yet.', { what, pick });
  return t('Too few of your titles carry {what} to say more.', { what: WHAT[rec.kind] });
}
