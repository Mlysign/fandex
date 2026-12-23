// Your votes on one title's tags, and how many people voted what: for the
// title's page and its voting sheet (components/TagVoteSheet.tsx).

import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TagTally } from '@/lib/tagVotes';
import { saveErrorText } from '~/lib/actionError';
import { api } from '~/lib/api';
import type { Taxonomy } from '~/lib/fandexScore';
import { setTagVote } from '~/lib/itemActions';
import type { MyVotes, Tallies, VoteRow } from '~/lib/tagVoting';

export interface TagVotes {
  mine: MyVotes;
  /** Null until they were asked for and came. */
  tallies: Tallies | null;
  /** Ask for the counts again. False when they did not come: a vote can be given without them. */
  loadTallies: () => Promise<boolean>;
  /** Give, change or take back (null) a vote. The screen shows it at once, and puts it back if it was not saved. */
  vote: (row: VoteRow, vote: 1 | -1 | null) => void;
  error: string | null;
  /** Whether a vote was saved since this was last asked. The Fandex Scores are worked out again once, when the sheet closes. */
  takeChanged: () => boolean;
}

const NONE: MyVotes = new Map();

export function useTagVotes({ itemId, on, revision, taxonomy }: { itemId: string | null; on: boolean; revision: number; taxonomy: Taxonomy | null }): TagVotes {
  const db = useSQLiteContext();
  const [mine, setMine] = useState<MyVotes>(NONE);
  const [tallies, setTallies] = useState<Tallies | null>(null);
  const [error, setError] = useState<string | null>(null);
  const changed = useRef(false);
  /** The title on screen: an answer for the one before it is dropped. */
  const current = useRef(itemId);
  current.current = itemId;
  /** Tags whose vote is on its way. A second tap waits for the first. */
  const sending = useRef(new Set<string>());

  useEffect(() => { setTallies(null); setMine(NONE); setError(null); }, [itemId]);
  useEffect(() => {
    if (!on || !itemId) { setMine(NONE); return; }
    let live = true;
    void db.getAllAsync<{ tag: string; label: string; vote: number }>('SELECT tag_key tag, label, vote FROM item_vote WHERE media_item_id = ?', [itemId])
      .then((rows) => { if (live) setMine(new Map(rows.map((r) => [r.tag, { vote: r.vote, label: r.label }]))); });
    return () => { live = false; };
  }, [db, itemId, on, revision]);

  const loadTallies = useCallback(async () => {
    if (!itemId) return false;
    try {
      const { tags } = await api.itemVotes(itemId);
      if (current.current === itemId) setTallies(new Map(tags.map((x) => [x.tag, x])));
      return true;
    } catch {
      return false;
    }
  }, [itemId]);

  const vote = useCallback((row: VoteRow, next: 1 | -1 | null) => {
    if (!itemId || sending.current.has(row.key)) return;
    sending.current.add(row.key);
    setError(null);
    const before = mine.get(row.key);
    const put = (v: { vote: number; label: string } | undefined) => setMine((m) => {
      const n = new Map(m);
      if (v) n.set(row.key, v); else n.delete(row.key);
      return n;
    });
    const count = (of: (was: TagTally) => TagTally) => setTallies((m) => {
      if (!m) return m;
      return new Map(m).set(row.key, of(m.get(row.key) ?? { tag: row.key, label: row.label, up: 0, down: 0, state: 'none' }));
    });
    const step = (from: number, to: number) => count((x) => ({
      ...x,
      up: Math.max(0, x.up - (from > 0 ? 1 : 0) + (to > 0 ? 1 : 0)),
      down: Math.max(0, x.down - (from < 0 ? 1 : 0) + (to < 0 ? 1 : 0)),
    }));
    put(next ? { vote: next, label: row.label } : undefined);
    step(before?.vote ?? 0, next ?? 0);
    setTagVote(db, itemId, row, next)
      .then((saved) => {
        changed.current = true;
        // The Worker's counts, with everybody else's votes since, and what they made of the tag.
        if (current.current === itemId) count(() => ({ ...saved, tag: row.key }));
      })
      .catch((e: unknown) => {
        if (current.current !== itemId) return;
        put(before);
        step(next ?? 0, before?.vote ?? 0);
        setError(saveErrorText(e));
      })
      .finally(() => sending.current.delete(row.key));
  }, [db, itemId, mine]);

  const takeChanged = useCallback(() => {
    const was = changed.current;
    changed.current = false;
    return was;
  }, []);

  // By the main key of a bundle, also one made after the vote.
  const alias = taxonomy?.tagAliases;
  const mineByKey = useMemo(() => foldKeys(mine, alias), [mine, alias]);
  const talliesByKey = useMemo(() => tallies && foldKeys(tallies, alias), [tallies, alias]);
  return { mine: mineByKey, tallies: talliesByKey, loadTallies, vote, error, takeChanged };
}

function foldKeys<V>(of: ReadonlyMap<string, V>, alias: ReadonlyMap<string, string> | undefined): ReadonlyMap<string, V> {
  if (!alias || ![...of.keys()].some((k) => alias.has(k))) return of;
  return new Map([...of].map(([k, v]) => [alias.get(k) ?? k, v]));
}
