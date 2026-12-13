// The titles a recommendation may be: everything the catalog copy holds that
// is not in your library, each with the Fandex Score its full facets earn.
//
// Home's Recommended rail chose from this on its own (lib/useHomeRails.ts)
// until the Recommendations page needed the same set. Scoring the whole copy
// is the slow part of both, and every screen stays mounted, so the pool is
// built once here and shared: one pass, and the two screens never disagree on
// a title's number.
//
// Built only once a screen asks (`useCandidatePool`), so a visit that opens on
// a title's page does not score ten thousand titles for a rail nobody sees.
//
// The same pass is where a title's recommendation label gets its cut-offs
// (since 0.3.69, lib/RecommendProvider.tsx): they are placed over the titles
// you have not touched, which is this pool without what you wishlisted and
// without the titles the baseline draw added (the sheet Nils set the balance
// on left both out). When the labels were not known yet as the pass ran, or
// changed after it, the pool's titles are read once more for the cut-offs
// alone: their facets, no score.
//
// The scores are kept between starts (since 2026-12-13, KEPT_POOL_KEY) under
// what they were worked out from: the profile's fingerprint, the copy's, and
// the titles themselves. A start that changes none of them reads the scores
// back and goes through no title, and the cut-offs the device kept stand.

import { useSQLiteContext } from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '~/lib/AuthProvider';
import { cardFromCatalog, type CardItem } from '~/lib/cards';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { catalogCandidates, catalogFacetsPrint, getMeta, KEPT_POOL_KEY, setMeta } from '~/lib/db';
import { jsHeapMB } from '~/lib/jsHeap';
import { useTitleCutsPlacer, type RateTitle } from '~/lib/RecommendProvider';
import { readFacetRows, storedBaseline, textPrint, useScores, type RowScore } from '~/lib/ScoreProvider';
import type { ScoreBand } from '~/lib/fandexScore';

/** The catalog copy's titles not in your library (no DLC or pack), each with the score its full facets earn. */
export interface CandidatePool { cards: CardItem[]; scores: Map<string, RowScore> }

interface Value { pool: CandidatePool | null; retain: () => () => void }

const Ctx = createContext<Value | null>(null);

/** What a kept pool must have been scored from to stand in for a new pass. */
export const poolTag = (profile: string, copy: string, ids: string[]): string => `${profile}/${copy}/${textPrint(ids.join(','))}`;

/** The scores as a row keeps them: id, score, band. `labelled` says the title cut-offs were placed in the same pass. */
export interface KeptPool { tag: string; labelled: boolean; scores: [string, number, ScoreBand][] }

/** The kept row's scores when it was made from exactly this, else null. A row that does not parse is no row. */
export function keptPoolScores(raw: string | null, tag: string): { scores: Map<string, RowScore>; labelled: boolean } | null {
  if (!raw) return null;
  try {
    const row = JSON.parse(raw) as Partial<KeptPool> | null;
    if (!row || row.tag !== tag || !Array.isArray(row.scores)) return null;
    return { scores: new Map(row.scores.map(([id, score, band]) => [id, { score, band }])), labelled: row.labelled === true };
  } catch {
    return null;
  }
}

/** The pool's titles the cut-offs are not placed over: what you wishlisted, and what only the baseline draw brought in. */
async function setAside(db: SQLiteDatabase): Promise<Set<string>> {
  const wished = await db.getAllAsync<{ id: string }>("SELECT DISTINCT media_item_id AS id FROM item_state WHERE relation = 'wishlist'");
  const drawn = (await storedBaseline(db)).filter((b) => b.fresh).map((b) => b.id);
  return new Set([...wished.map((r) => r.id), ...drawn]);
}

export function CandidatePoolProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const auth = useAuth();
  const catalog = useCatalogSync();
  const { scoresFor, center, revision, print } = useScores();
  const signedIn = auth.status === 'signedIn';
  const labels = useTitleCutsPlacer();
  // Read when a pass starts, never a reason to start one: the labels landing must not score the copy again.
  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  /** The labels the cut-offs were last placed with, and the ones a pass under way will place them with. */
  const placedWith = useRef<RateTitle | null>(null);
  const placing = useRef<RateTitle | null>(null);
  /** A kept pool stood in for the pass and its cut-offs were placed then: the labels that land first are the ones they were placed with. */
  const keptCuts = useRef(false);

  const [users, setUsers] = useState(0);
  const retain = useCallback(() => {
    setUsers((n) => n + 1);
    return () => setUsers((n) => n - 1);
  }, []);
  const wanted = users > 0;

  // Re-read when your rows, the copy or the profile change. Null until there
  // is a taste profile to score with (signed out, or fewer than three ratings).
  const [pool, setPool] = useState<CandidatePool | null>(null);
  useEffect(() => {
    let live = true;
    if (!signedIn || center == null) {
      setPool(null);
      return;
    }
    if (!wanted) return;
    // A start rebuilds the profile two or three times (the stored taxonomy, the
    // fresh one, your rows arriving), and each rebuild starts this again. A run
    // it replaced stops between chunks: it used to score the whole catalog anyway,
    // on the same thread as the run whose answer the rail is waiting for (RV31).
    // Said before the first read, so the effect below does not go through the same titles beside this pass.
    const rate = labelsRef.current.get().rateTitle;
    placing.current = rate;
    (async () => {
      const started = Date.now();
      const cards = (await catalogCandidates(db)).map(cardFromCatalog);
      const ids = cards.map((c) => c.id as string);
      // Kept from exactly this profile, copy and set of titles: no title is read.
      const tag = print ? poolTag(print, await catalogFacetsPrint(db), ids) : null;
      const kept = tag ? keptPoolScores(await getMeta(db, KEPT_POOL_KEY).catch(() => null), tag) : null;
      if (!live) return;
      if (kept) {
        if (kept.labelled) {
          if (rate) placedWith.current = rate;
          else keptCuts.current = true;
        }
        setPool({ cards, scores: kept.scores });
        console.log('fandex_pool', JSON.stringify({ titles: cards.length, kept: true, ms: Date.now() - started, js: jsHeapMB() }));
        return;
      }
      keptCuts.current = false;
      const aside = rate ? await setAside(db) : null;
      const recs: number[] = [];
      const found = await scoresFor(
        ids, () => live,
        rate && aside ? (row) => { if (!aside.has(row.id)) recs.push(rate(row.facets, row.id).score); } : undefined,
      );
      if (!live) return;
      if (rate) {
        labelsRef.current.place(recs);
        placedWith.current = rate;
      }
      setPool({ cards, scores: found });
      if (tag) {
        const row: KeptPool = { tag, labelled: !!rate, scores: [...found].map(([id, s]) => [id, s.score, s.band]) };
        void setMeta(db, KEPT_POOL_KEY, JSON.stringify(row)).catch(() => undefined);
      }
      console.log('fandex_pool', JSON.stringify({ titles: cards.length, labelled: rate ? recs.length : null, ms: Date.now() - started, js: jsHeapMB() }));
    })();
    return () => {
      live = false;
      if (placing.current === rate) placing.current = null;
    };
  }, [db, signedIn, center, scoresFor, revision, print, catalog.revision, auth.rowsRevision, wanted]);

  // The labels landed after the pass, or changed since (a fresh pull fit): the
  // cut-offs are placed again over the same titles, from their facets alone.
  useEffect(() => {
    if (!pool) return;
    const rate = labels.get().rateTitle;
    if (!rate || placedWith.current === rate || placing.current === rate) return;
    if (keptCuts.current) {
      keptCuts.current = false;
      placedWith.current = rate;
      return;
    }
    let live = true;
    (async () => {
      const started = Date.now();
      const aside = await setAside(db);
      const recs: number[] = [];
      await readFacetRows(db, pool.cards.map((c) => c.id as string), (row) => { if (!aside.has(row.id)) recs.push(rate(row.facets, row.id).score); }, () => live);
      if (!live) return;
      labels.place(recs);
      placedWith.current = rate;
      console.log('fandex_title_cuts', JSON.stringify({ titles: recs.length, ms: Date.now() - started }));
    })();
    return () => { live = false; };
  }, [db, pool, labels]);

  const value = useMemo<Value>(() => ({ pool, retain }), [pool, retain]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The pool, for a screen that recommends from it. Null until it is scored, and with no taste profile. */
export function useCandidatePool(): CandidatePool | null {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCandidatePool must be used inside <CandidatePoolProvider>');
  const { retain } = v;
  useEffect(() => retain(), [retain]);
  return v.pool;
}
