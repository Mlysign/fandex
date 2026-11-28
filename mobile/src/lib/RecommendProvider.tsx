// The recommendation label of every tag, person, studio and franchise that
// says something about you (lib/recommend.ts), worked out once and shared by
// the screens that show it: Insights' list and a facet's own page.
//
// It is made of two things other providers already keep: the taste profile
// (lib/ScoreProvider.tsx) and how often you pick things (the pull fit's
// ratios, lib/SeekOutProvider.tsx). So nothing is read from the database here
// and nothing is fitted. A screen that shows a label being in front is what
// asks for the pull fit (`useSeekOut`), as on the two screens that showed
// "What you seek out"; somebody who opens neither pays nothing.
//
// Worked out on first ask per profile and per fit: about 60 ms for a library
// of 1,700 rated titles on a desktop (measured 2026-11-29).

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { MIN_RATED_FOR_FANDEX_SCORE } from '~/lib/fandexScore';
import { recommendFacets, type FacetRecs } from '~/lib/recommend';
import { useScores } from '~/lib/ScoreProvider';
import { useSeekOut, useSeekOutState } from '~/lib/SeekOutProvider';

/**
 * - `off`: nobody is signed in, or there is no taxonomy or profile yet.
 * - `cold`: fewer than three rated titles: nothing to go by.
 * - `working`: how often you pick things is being worked out; the labels follow.
 * - `ready`: `recs` holds the labels. `recs.pullKnown` is false when the device
 *   holds nothing to compare your picks with yet: the labels go by your ratings alone.
 */
export type RecStatus = 'off' | 'cold' | 'working' | 'ready';

export interface Recommend {
  status: RecStatus;
  recs: FacetRecs | null;
  /** A fresh pull fit is on its way; the labels shown stand until it lands. */
  updating: boolean;
}

const Ctx = createContext<(() => Recommend) | null>(null);

export function RecommendProvider({ children }: { children: ReactNode }) {
  const { profile, taxonomy } = useScores();
  const seek = useSeekOutState();
  // A getter, so the labels are worked out when a screen first reads them and not on every profile rebuild.
  const get = useMemo(() => {
    let built: Recommend | null = null;
    return (): Recommend => {
      if (built) return built;
      if (!profile || !taxonomy || seek.status === 'off') return (built = { status: 'off', recs: null, updating: false });
      if (profile.ratedItemCount < MIN_RATED_FOR_FANDEX_SCORE) return (built = { status: 'cold', recs: null, updating: false });
      if (seek.status === 'idle' || seek.status === 'working') return (built = { status: 'working', recs: null, updating: false });
      // `no-picks` and `no-baseline`: nothing to compare your picks with, so no bonus anywhere.
      const ratios = seek.status === 'ready' ? seek.ratios : null;
      return (built = { status: 'ready', recs: recommendFacets(profile, taxonomy, ratios), updating: seek.updating });
    };
  }, [profile, taxonomy, seek.status, seek.ratios, seek.updating]);
  return <Ctx.Provider value={get}>{children}</Ctx.Provider>;
}

/**
 * The labels, for a screen that shows them. The screen being in front is what
 * asks for the pull fit behind them.
 */
export function useRecommend(): Recommend {
  const get = useContext(Ctx);
  if (!get) throw new Error('useRecommend must be used inside <RecommendProvider>');
  useSeekOut();
  return useMemo(() => get(), [get]);
}
