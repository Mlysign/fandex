// An answer of the API that is the same for everybody, kept on the device
// across starts.
//
// Most of what a cold start asked the server for had not changed since the
// last start: Home's lists, the season premieres. They were held in memory
// only, so every start asked again, about 20 requests of which 15 were for
// such answers (the launch audit, 2026-11-22), and the free plan has 100,000
// requests a day for everybody. Kept here, a start within the answer's age
// asks nothing.
//
// Only for answers that are NOT the account's: nothing here is cleared at
// sign-out, and nothing here may hold a rating, a list or a tick.

import type { SQLiteDatabase } from 'expo-sqlite';
import { getMeta, setMeta } from '~/lib/db';

const keyOf = (name: string) => `kept:${name}`;

interface Kept<T> { at: number; tag: string; value: T }

/**
 * The kept answer under `name`, when it is younger than `maxAgeMs` and was
 * kept for the same `tag` (what the answer depends on: the country, the day).
 * Null for anything else, an unreadable row included: the caller then asks.
 */
export async function readKept<T>(db: SQLiteDatabase, name: string, tag: string, maxAgeMs: number, now = Date.now()): Promise<{ at: number; value: T } | null> {
  try {
    const raw = await getMeta(db, keyOf(name));
    if (!raw) return null;
    const kept = JSON.parse(raw) as Kept<T>;
    if (kept.tag !== tag || typeof kept.at !== 'number' || now - kept.at >= maxAgeMs || now < kept.at) return null;
    return { at: kept.at, value: kept.value };
  } catch {
    return null;
  }
}

/** Keep an answer. Never throws: a full disk costs a request next start, not this screen. */
export async function writeKept<T>(db: SQLiteDatabase, name: string, tag: string, value: T, now = Date.now()): Promise<void> {
  try {
    await setMeta(db, keyOf(name), JSON.stringify({ at: now, tag, value } satisfies Kept<T>));
  } catch (e) {
    console.warn('kept_answer_not_written', name, e instanceof Error ? e.message : String(e));
  }
}
