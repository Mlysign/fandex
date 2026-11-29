// The recommendation label (lib/recommend.ts), worked out once and shared by
// the screens that show it: of every tag, person, studio and franchise that
// says something about you (Insights' list, a facet's own page), and since
// 0.3.69 of a title, from the labels of what it carries (the seal on a card
// and on a title's page).
//
// It is made of two things other providers already keep: the taste profile
// (lib/ScoreProvider.tsx) and how often you pick things (the pull fit's
// ratios, lib/SeekOutProvider.tsx). So nothing is fitted here. A screen that
// shows a label being in front is what asks for the pull fit (`useSeekOut`).
// Since a card shows one, that is nearly every screen: the fit is made once
// per set of picks and kept for a week, and a start shows the kept list.
//
// The facets' labels are worked out on first ask per profile and per fit:
// about 60 ms for a library of 1,700 rated titles on a desktop (measured
// 2026-11-29; not measured on a phone yet).
//
// A title's step needs cut-offs of its own, placed over the titles you have
// not touched. Going through the catalog copy for them is the slowest pass in
// the app, so this file never makes it: lib/CandidatePoolProvider.tsx, which
// scores the copy anyway, hands the scores over (`place`). The cut-offs are
// kept on the device, so a start draws the same seals before that pass has
// run; a device that has never placed any uses the fixed ones.

import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '~/lib/AuthProvider';
import type { CardMatch } from '~/lib/cards';
import { getMeta, REC_TITLE_CUTS_KEY, setMeta } from '~/lib/db';
import { MIN_RATED_FOR_FANDEX_SCORE, type ScoreFacet } from '~/lib/fandexScore';
import { levelOf, placeCuts, REC_BALANCE, recommendFacets, recommendTitle, type FacetRecs, type RecCuts, type RecLevel, type TitleRec } from '~/lib/recommend';
import { readFacetRows, useScores, type RowScore } from '~/lib/ScoreProvider';
import { useSeekOut, useSeekOutState } from '~/lib/SeekOutProvider';

/**
 * - `off`: nobody is signed in, or there is no taxonomy or profile yet.
 * - `cold`: fewer than three rated titles: nothing to go by.
 * - `working`: how often you pick things is being worked out; the labels follow.
 * - `ready`: `recs` holds the labels. `recs.pullKnown` is false when the device
 *   holds nothing to compare your picks with yet: the labels go by your ratings alone.
 */
export type RecStatus = 'off' | 'cold' | 'working' | 'ready';

/** A title's recommendation from its raw facets and its id (null for a title the catalog does not hold). */
export type RateTitle = (facets: ScoreFacet[], id: string | null) => TitleRec;

export interface Recommend {
  status: RecStatus;
  recs: FacetRecs | null;
  /** A fresh pull fit is on its way; the labels shown stand until it lands. */
  updating: boolean;
  /** A title's recommendation, when `status` is `ready`. The same function until the profile or the fit changes. */
  rateTitle: RateTitle | null;
}

/** Where a title's recommendation changes step. */
interface TitleCuts {
  cuts: RecCuts;
  /** Placed over this device's own untouched titles. False: the fixed ones stand in. */
  placed: boolean;
}

interface Value extends TitleCuts {
  get: () => Recommend;
  /** Place the cut-offs over these recommendation scores: every title you have not touched. */
  place: (scores: number[]) => void;
}

const FIXED: TitleCuts = { cuts: REC_BALANCE.title.fallbackCuts, placed: false };
const NOT_READY = (status: RecStatus): Recommend => ({ status, recs: null, updating: false, rateTitle: null });

const Ctx = createContext<Value | null>(null);

const sameCuts = (a: RecCuts, b: RecCuts) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Cut-offs as the device kept them, or null for anything else. */
function parseCuts(raw: string | null): RecCuts | null {
  if (!raw) return null;
  try {
    const c = (JSON.parse(raw) as { cuts?: unknown }).cuts;
    return Array.isArray(c) && c.length === 3 && c.every((x) => typeof x === 'number' && Number.isFinite(x)) && c[0] < c[1] && c[1] < c[2] ? [c[0], c[1], c[2]] : null;
  } catch {
    return null;
  }
}

export function RecommendProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const auth = useAuth();
  const { profile, taxonomy } = useScores();
  const seek = useSeekOutState();
  // A getter, so the labels are worked out when a screen first reads them and not on every profile rebuild.
  const labels = useMemo(() => {
    let built: Recommend | null = null;
    return (): Recommend => {
      if (built) return built;
      if (!profile || !taxonomy || seek.status === 'off') return (built = NOT_READY('off'));
      if (profile.ratedItemCount < MIN_RATED_FOR_FANDEX_SCORE) return (built = NOT_READY('cold'));
      if (seek.status === 'idle' || seek.status === 'working') return (built = NOT_READY('working'));
      // `no-picks` and `no-baseline`: nothing to compare your picks with, so no bonus anywhere.
      const ratios = seek.status === 'ready' ? seek.ratios : null;
      const recs = recommendFacets(profile, taxonomy, ratios);
      return (built = { status: 'ready', recs, updating: false, rateTitle: (facets, id) => recommendTitle(facets, id, recs, profile, taxonomy) });
    };
  }, [profile, taxonomy, seek.status, seek.ratios]);
  // "A fresh fit is on its way" is kept out of the above: a start shows the kept list as
  // updating and then confirms it, and that must not work the labels out twice, nor hand
  // every list of cards a new `rateTitle` to go through its titles again with.
  const updating = seek.updating;
  const get = useMemo(() => {
    let built: Recommend | null = null;
    return (): Recommend => {
      if (built) return built;
      const made = labels();
      return (built = updating && made.status === 'ready' ? { ...made, updating: true } : made);
    };
  }, [labels, updating]);

  // A title's cut-offs: what the device kept, until the catalog copy is gone through again.
  const signedIn = auth.status === 'signedIn';
  const [titleCuts, setTitleCuts] = useState<TitleCuts>(FIXED);
  useEffect(() => {
    let live = true;
    if (!signedIn) {
      setTitleCuts(FIXED);
      return;
    }
    void getMeta(db, REC_TITLE_CUTS_KEY).then((raw) => {
      const kept = parseCuts(raw);
      // Only while nothing was placed in this run: a placement that beat the read is the newer one.
      if (live && kept) setTitleCuts((cur) => (cur.placed ? cur : { cuts: kept, placed: true }));
    }, () => {});
    return () => { live = false; };
  }, [db, signedIn]);

  const place = useCallback((scores: number[]) => {
    const cuts = placeCuts(scores);
    // Too few titles to place any: what stands, stands.
    if (!cuts) return;
    setTitleCuts((cur) => (cur.placed && sameCuts(cur.cuts, cuts) ? cur : { cuts, placed: true }));
    void setMeta(db, REC_TITLE_CUTS_KEY, JSON.stringify({ cuts })).catch(() => {});
  }, [db]);

  const value = useMemo<Value>(() => ({ get, place, ...titleCuts }), [get, place, titleCuts]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function useValue(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('The recommendation label must be read inside <RecommendProvider>');
  return v;
}

/**
 * The labels, for a screen that shows them. The screen being in front is what
 * asks for the pull fit behind them.
 */
export function useRecommend(): Recommend {
  const { get } = useValue();
  useSeekOut();
  return useMemo(() => get(), [get]);
}

/** What a title's label is made with. */
export interface TitleRecs extends TitleCuts {
  /** Null while the labels are not known: nobody signed in, too few ratings, or still being worked out. */
  rate: RateTitle | null;
}

/** A title's label, for a screen that shows one: `levelOf(cuts, rate(facets, id).score)`. Asks for the pull fit, as `useRecommend` does. */
export function useTitleRecs(): TitleRecs {
  const { get, cuts, placed } = useValue();
  useSeekOut();
  return useMemo(() => ({ rate: get().rateTitle, cuts, placed }), [get, cuts, placed]);
}

/**
 * The same without asking for anything, plus where to hand the scores the
 * cut-offs are placed over: for the provider that goes through the catalog
 * copy (lib/CandidatePoolProvider.tsx). `get` is read when the pass starts.
 */
export function useTitleCutsPlacer(): { get: () => Recommend; place: (scores: number[]) => void } {
  const { get, place } = useValue();
  return useMemo(() => ({ get, place }), [get, place]);
}

const NO_ROWS: { scores: Map<string, RowScore>; recs: Map<string, number> | null } = { scores: new Map(), recs: null };

/**
 * What a list's cards show: each title's score and, once the labels are
 * known, its recommendation step. One read of the titles' facets for both,
 * re-read when the rows, the profile or the labels change; what is on screen
 * stands until the new answer lands.
 */
export function useRowMatches(ids: string[]): Map<string, CardMatch> {
  const { scoresFor, revision } = useScores();
  const { rate, cuts } = useTitleRecs();
  const [found, setFound] = useState(NO_ROWS);
  const key = ids.join(',');
  useEffect(() => {
    let live = true;
    const recs = rate ? new Map<string, number>() : null;
    // Only a title with a score has a seal to shape.
    const each = rate && recs ? (row: { id: string; facets: ScoreFacet[] }, fx: unknown) => { if (fx) recs.set(row.id, rate(row.facets, row.id).score); } : undefined;
    void scoresFor(key ? key.split(',') : [], undefined, each).then((scores) => { if (live) setFound({ scores, recs }); });
    return () => { live = false; };
  }, [key, scoresFor, revision, rate]);
  return useMemo(() => {
    if (!found.recs) return found.scores;
    const out = new Map<string, CardMatch>();
    for (const [id, s] of found.scores) {
      const r = found.recs.get(id);
      out.set(id, r === undefined ? s : { ...s, level: levelOf(cuts, r) });
    }
    return out;
  }, [found, cuts]);
}

const NO_RECS: ReadonlyMap<string, number> = new Map();

/**
 * Each title's recommendation score, for a list sorted by recommendation
 * (Nils, 2026-11-29). Read only for the ids given: a list passes none until
 * that sort is picked. Empty while the labels are not known.
 */
export function useRowRecs(ids: string[]): ReadonlyMap<string, number> {
  const db = useSQLiteContext();
  const { rate } = useTitleRecs();
  const [found, setFound] = useState<ReadonlyMap<string, number>>(NO_RECS);
  const key = ids.join(',');
  useEffect(() => {
    let live = true;
    if (!rate || !key) { setFound(NO_RECS); return; }
    const out = new Map<string, number>();
    void readFacetRows(db, key.split(','), (row) => { out.set(row.id, rate(row.facets, row.id).score); }, () => live)
      .then(() => { if (live) setFound(out); }, () => {});
    return () => { live = false; };
  }, [db, key, rate]);
  return found;
}

/**
 * Best recommended first, then the better Fandex Score among titles that
 * recommend alike; a title with neither goes last.
 */
export function byRecommendation<T>(list: T[], recOf: (x: T) => number | undefined, scoreOf: (x: T) => number | undefined): T[] {
  const r = (x: T) => recOf(x) ?? -Infinity;
  const s = (x: T) => scoreOf(x) ?? -1;
  return list.sort((a, b) => (r(b) - r(a)) || (s(b) - s(a)));
}

/** A title's step from its facets, or null while the labels are not known. */
export const titleLevel = (titles: TitleRecs, facets: ScoreFacet[], id: string | null): RecLevel | null =>
  (titles.rate ? levelOf(titles.cuts, titles.rate(facets, id).score) : null);
