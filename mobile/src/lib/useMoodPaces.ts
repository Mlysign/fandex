// Which moods and which pace each title has, on the device: one list for
// everybody (GET /v1/catalog/mood-pace), kept like the taxonomy and asked for
// again once a day by the page that uses it.

import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { getMeta } from '~/lib/db';
import { etagKey, refreshEtagList, type EtagList } from '~/lib/etagList';
import { isMoodPaceAnswer, parseMoodPaces, type MoodPaces } from '~/lib/moodPick';

const LIST: EtagList = { name: 'mood_pace', path: '/v1/catalog/mood-pace', gapMs: 24 * 60 * 60 * 1000, valid: isMoodPaceAnswer };

/**
 * The list, once `wanted`: the stored one at once, a fresher one when it lands.
 * Null while there is none on the device yet, or the Worker is older than the
 * route. That is "not known", so the picker waits; it never means no title fits.
 */
export function useMoodPaces(wanted: boolean): MoodPaces | null {
  const db = useSQLiteContext();
  const [held, setHeld] = useState<{ etag: string | null; list: MoodPaces | null } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    const read = async () => {
      const etag = await getMeta(db, etagKey(LIST));
      const raw = await getMeta(db, LIST.name);
      // The same answer keeps its identity, or the page would work its rails out again on every visit.
      if (live) setHeld((h) => (h?.list && h.etag === etag ? h : { etag, list: parseMoodPaces(raw) }));
    };
    (async () => {
      await read();
      if (live && (await refreshEtagList(db, LIST))) await read();
    })().catch((e: unknown) => console.warn('fandex_mood_pace_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e)));
    return () => { live = false; };
  }, [db, wanted]);
  return held?.list ?? null;
}
