// A list the Worker keeps for everybody and changes rarely (the taxonomy, the
// score's baseline, the moods and paces), kept on the device: the stored one
// stands at once, and it is asked for again at most every `gapMs`, mostly as a
// 304. Three meta rows a list: `{name}`, `{name}_etag` and `{name}_at`.

import type { SQLiteDatabase } from 'expo-sqlite';
import { API_URL } from '~/lib/config';
import { getMeta, setMeta } from '~/lib/db';

export interface EtagList {
  /** The meta key, and what its two companions start with. Never rename one: devices hold it. */
  name: string;
  /** The Worker's path, from /v1 on. */
  path: string;
  gapMs: number;
  /** Whether a body is this list at all. Asked before anything is stored; it may also throw. */
  valid: (json: unknown) => boolean;
}

export const etagKey = (list: Pick<EtagList, 'name'>): string => `${list.name}_etag`;

/**
 * Ask for the list unless it was asked for less than `gapMs` ago (`force` asks
 * anyway). True when a new one was stored. Never throws: the stored one, or
 * none, stands.
 */
export async function refreshEtagList(db: SQLiteDatabase, list: EtagList, force = false): Promise<boolean> {
  try {
    const at = Number(await getMeta(db, `${list.name}_at`)) || 0;
    if (!force && Date.now() - at < list.gapMs) return false;
    const etag = await getMeta(db, etagKey(list));
    const res = await fetch(`${API_URL}${list.path}`, { headers: etag ? { 'If-None-Match': etag } : {} });
    if (res.status === 304) { await setMeta(db, `${list.name}_at`, String(Date.now())); return false; }
    if (!res.ok) return false;
    const body = await res.text();
    if (!list.valid(JSON.parse(body))) return false;
    await setMeta(db, list.name, body);
    await setMeta(db, etagKey(list), res.headers.get('etag') ?? '');
    await setMeta(db, `${list.name}_at`, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}
