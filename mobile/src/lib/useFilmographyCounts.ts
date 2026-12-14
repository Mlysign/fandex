// For Insights' people rows: how many released films and shows of each person
// TMDB lists beyond the titles the device holds, so a row's completion counts
// what the person's page counts (lib/filmography.ts).
//
// Two TMDB requests a person, four at a time, and only on the first ask in a
// week: the credits are kept on the device. Only for the people the list is
// showing, at most `ASK_AT_MOST` of them (the ones on the most of your titles):
// "at least 1 title" lists every actor of every film you rated.

import type { SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { keyToSlug, slugToKey } from '@/lib/facetUrl';
import { todayIso } from '~/lib/dates';
import { personCredits } from '~/lib/facetProviders';
import { creditsBeyondOwn, inLanes, keepFilmography, readFilmography, type FilmCredit } from '~/lib/filmography';
import { carriersOf, type FacetRec } from '~/lib/recommend';
import type { FacetIndex } from '~/lib/related';
import { PROVIDER_LINKS_COLUMN, providerLinks, type TitleLike } from '~/lib/titleIdentity';

export const ASK_AT_MOST = 200;
const LANES = 4;
const IN_CHUNK = 400;

/** The people of a list worth asking TMDB about: those on the most of your titles first. */
export function peopleToAsk(list: readonly FacetRec[]): FacetRec[] {
  return list.filter((f) => f.kind === 'person').sort((a, b) => b.n - a.n || b.picked - a.picked).slice(0, ASK_AT_MOST);
}

/** The key a person's page asks TMDB by, from their Insights row: through the address, as a tap goes. */
export const pageKeyOf = (rec: Pick<FacetRec, 'key'>) => slugToKey(keyToSlug(rec.key));

async function titlesById(db: SQLiteDatabase, ids: string[]): Promise<Map<string, TitleLike>> {
  const out = new Map<string, TitleLike>();
  for (let at = 0; at < ids.length; at += IN_CHUNK) {
    const part = ids.slice(at, at + IN_CHUNK);
    const rows = await db.getAllAsync<{ id: string; type: string; title: string; release_date: string | null; world_date: string | null; links: string | null }>(
      `SELECT id, type, title, release_date, world_date, ${PROVIDER_LINKS_COLUMN} FROM catalog WHERE id IN (${part.map(() => '?').join(',')})`, part,
    );
    for (const r of rows) out.set(r.id, { id: r.id, type: r.type, title: r.title, releaseDate: r.release_date, worldDate: r.world_date, links: providerLinks(r.links) });
  }
  return out;
}

/** A person's credits: the kept ones, else TMDB's, which are then kept. Null when TMDB may not be asked. Throws when it fails. */
export async function creditsFor(
  db: SQLiteDatabase, key: string, ask: (key: string) => Promise<FilmCredit[] | null> = personCredits,
): Promise<FilmCredit[] | null> {
  const kept = await readFilmography(db, key);
  if (kept) return kept;
  const fresh = await ask(key);
  if (fresh) await keepFilmography(db, key, fresh);
  return fresh;
}

/**
 * By a row's id: the titles beyond the device's own, or null where TMDB could not say (the row
 * then counts the device's own, as before). A row that is absent has not been answered yet.
 */
export function useFilmographyCounts(db: SQLiteDatabase, index: FacetIndex | null, people: readonly FacetRec[]): ReadonlyMap<string, number | null> {
  // Counted against one index: a catalog sync changes what the device holds, and with it every count.
  const [state, setState] = useState<{ index: FacetIndex | null; counts: ReadonlyMap<string, number | null> }>({ index: null, counts: new Map() });
  const counts = useMemo(() => (state.index === index ? state.counts : new Map<string, number | null>()), [state, index]);
  useEffect(() => {
    if (!index) return;
    const todo = people.filter((p) => !counts.has(p.id));
    if (!todo.length) return;
    let live = true;
    void (async () => {
      const own = new Map(todo.map((p) => [p.id, carriersOf(p, index).map((i) => index.ids[i])]));
      const landed = new Map<string, number | null>();
      const flush = () => {
        if (!live || !landed.size) return;
        const batch = [...landed];
        landed.clear();
        setState((s) => ({ index, counts: new Map([...(s.index === index ? s.counts : []), ...batch]) }));
      };
      try {
        const titles = await titlesById(db, [...new Set([...own.values()].flat())]);
        const today = todayIso();
        await inLanes(todo, LANES, async (p) => {
          try {
            const credits = await creditsFor(db, pageKeyOf(p));
            const mine = (own.get(p.id) ?? []).map((id) => titles.get(id)).filter((t): t is TitleLike => !!t);
            landed.set(p.id, credits ? creditsBeyondOwn(mine, credits, today) : null);
          } catch {
            // TMDB down or the device offline: the row counts the device's own titles.
            landed.set(p.id, null);
          }
          if (landed.size >= 8) flush();
        }, () => !live);
      } catch (e) {
        console.warn('fandex_filmography_counts_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
        for (const p of todo) if (!landed.has(p.id)) landed.set(p.id, null);
      }
      flush();
    })();
    return () => { live = false; };
    // `counts` is read for what is still to do; a flush must not restart the run it came from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, index, people]);
  return counts;
}
