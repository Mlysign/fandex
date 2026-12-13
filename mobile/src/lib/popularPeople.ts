// Home's "Popular people": the ranked pool the website's build writes to
// /catalog/people.json (mobile/web/render.tsx, popularPeople), this period's
// rail rotated out of it.
//
// From the build because it holds every title's cast with its portrait. The
// device holds neither portraits nor casts, and asking TMDB for each face on
// the most-opened screen is the cost the old site was written to avoid.
// An app pointed at another API has no such file (CATALOG_FILES_URL is null)
// and shows no rail.
//
// The rotation is `rotateRailFresh` (src/lib/dailyRotation.ts), a fresh hand
// every six hours that shares nothing with the one before, out of a pool of
// 150. The day-seeded draw of 20 from 60 it replaced showed much the same
// people every day (Nils, 2026-10-18), for the reasons written above that
// function.
//
// The rail follows the type filter (Nils, 2026-12-13): with only Games showing
// it is game directors and writers, with only Books it is authors. The one
// pool cannot give that, 141 of its 150 were film people, so the build ranks a
// pool per medium too (/catalog/people-by-type.json, popularPeopleByType) and
// `peoplePool` picks between them.

import { useEffect, useState } from 'react';
import { rotateRailFresh, rotationSlot, seedFor } from '@/lib/dailyRotation';
import { MEDIA_TYPES } from '@/lib/mediaTypes';
import type { PopularPerson } from '~/components/PersonCard';
import { CATALOG_FILES_URL } from '~/lib/config';

export const PEOPLE_RAIL_SIZE = 20;
/**
 * Nobody is pinned. The rotation's default keeps the top-ranked face first in
 * every hand, and the ranking barely moves between builds, so the same person
 * led the rail for weeks (Stan Lee; Nils, 2026-12-13). The static home page
 * deals with the same options (mobile/web/render.tsx, homePageData).
 */
export const PEOPLE_ROTATION = { keepTop: 0 };
/** As deep as the one pool, so a rail of two media rotates as the full one does. */
const MERGED_POOL = 150;

export type PeopleByType = Record<string, PopularPerson[]>;

/**
 * The pool the rail is dealt from, for the media types showing.
 *
 * Every medium that HAS people showing: the one pool, ranked across all of
 * them (board games credit nobody, so leaving them out narrows nothing). Some
 * left out: the showing media's own pools, taken in turn by rank, so Games and
 * Books together is half game people and half authors instead of whoever has
 * the bigger audience. A person in two of them is there once.
 *
 * `byType` null is "the per-medium file did not arrive": the one pool then,
 * unfiltered, which is a rail that ignores the filter and not an empty one.
 * `narrowed` says whether the answer is a filtered one, so the screen can tell
 * "nobody is credited in these media" from "no rail".
 */
export function peoplePool(all: PopularPerson[], byType: PeopleByType | null, shown: readonly string[]): { people: PopularPerson[]; narrowed: boolean } {
  if (!byType) return { people: all, narrowed: false };
  const withPeople = Object.keys(byType).filter((t) => byType[t].length);
  if (!withPeople.length || withPeople.every((t) => shown.includes(t))) return { people: all, narrowed: false };
  const pools = withPeople.filter((t) => shown.includes(t)).map((t) => byType[t]);
  const out: PopularPerson[] = [];
  const seen = new Set<string>();
  const deepest = Math.max(0, ...pools.map((p) => p.length));
  for (let rank = 0; rank < deepest && out.length < MERGED_POOL; rank++) {
    for (const pool of pools) {
      const person = pool[rank];
      if (!person || seen.has(person.key) || out.length >= MERGED_POOL) continue;
      seen.add(person.key);
      out.push(person);
    }
  }
  return { people: out, narrowed: true };
}

const fetchJson = <T,>(name: string): Promise<T | null> =>
  fetch(`${CATALOG_FILES_URL}/catalog/${name}`).then((r) => (r.ok ? (r.json() as Promise<T>) : null));

let pool: Promise<PopularPerson[]> | null = null;
let typePools: Promise<PeopleByType | null> | null = null;

function loadPool(): Promise<PopularPerson[]> {
  if (CATALOG_FILES_URL === null) return Promise.resolve([]);
  pool ??= fetchJson<{ people?: PopularPerson[] }>('people.json')
    .then((d) => (Array.isArray(d?.people) ? d.people : []))
    // No rail is the answer to a missing file. Asked again on the next start.
    .catch(() => { pool = null; return []; });
  return pool;
}

/** Asked only once the filter leaves a medium out: most people never narrow it. */
function loadTypePools(): Promise<PeopleByType | null> {
  if (CATALOG_FILES_URL === null) return Promise.resolve(null);
  typePools ??= fetchJson<{ byType?: PeopleByType }>('people-by-type.json')
    .then((d) => (d?.byType && typeof d.byType === 'object' ? d.byType : null))
    .catch(() => { typePools = null; return null; });
  return typePools;
}

export interface PeopleRail {
  people: PopularPerson[];
  /** The media showing credit nobody (board games alone): say so, an absent rail reads as broken. */
  noneForTypes: boolean;
}

/** `shown` is the type filter's (lib/typeFilter.tsx). The rail on screen stays until the new one is ready. */
export function usePopularPeople(shown: readonly string[]): PeopleRail {
  const [rail, setRail] = useState<PeopleRail>({ people: [], noneForTypes: false });
  const shownKey = MEDIA_TYPES.filter((t) => shown.includes(t)).join(',');
  useEffect(() => {
    let live = true;
    const types = shownKey ? shownKey.split(',') : [];
    const everything = MEDIA_TYPES.every((t) => types.includes(t));
    void Promise.all([loadPool(), everything ? null : loadTypePools()]).then(([all, byType]) => {
      if (!live) return;
      const { people, narrowed } = peoplePool(all, byType, types);
      setRail({
        people: rotateRailFresh(people, PEOPLE_RAIL_SIZE, (epoch) => seedFor('people', epoch), rotationSlot(), PEOPLE_ROTATION),
        noneForTypes: narrowed && people.length === 0,
      });
    });
    return () => { live = false; };
  }, [shownKey]);
  return rail;
}
