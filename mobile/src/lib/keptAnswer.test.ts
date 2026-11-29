// Answers that are the same for everybody are kept across starts, so a cold
// start does not ask the server for them again (the launch audit, 2026-11-22).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SQLiteDatabase } from 'expo-sqlite';
import { readKept, writeKept } from './keptAnswer';
import { forgetSeasonPremieres, premiereRows, seasonPremieres } from './seasonPremieres';

/** A device with a meta table and, for the premieres, the shows it follows. */
function device(shows: { media_item_id: string; season: number | null }[] = []) {
  const meta = new Map<string, string>();
  const db = {
    meta,
    getFirstAsync: async (_sql: string, [key]: string[]) => (meta.has(key) ? { value: meta.get(key) } : null),
    runAsync: async (_sql: string, [key, value]: string[]) => { meta.set(key, value); },
    getAllAsync: async (sql: string) => (/up_next|episode_state|item_state/.test(sql) ? shows : []),
  };
  return db as unknown as SQLiteDatabase & { meta: Map<string, string> };
}

const HOUR = 60 * 60 * 1000;

describe('an answer kept on the device', () => {
  it('comes back while it is young enough and was kept for the same thing', async () => {
    const db = device();
    await writeKept(db, 'home_feed', 'DE|2026-11-29', { rails: 3 }, 1_000_000);
    expect(await readKept(db, 'home_feed', 'DE|2026-11-29', 3 * HOUR, 1_000_000 + HOUR)).toEqual({ at: 1_000_000, value: { rails: 3 } });
  });

  it('is not used once it is too old, for another country or day, or from a clock set back', async () => {
    const db = device();
    await writeKept(db, 'home_feed', 'DE|2026-11-29', { rails: 3 }, 1_000_000);
    expect(await readKept(db, 'home_feed', 'DE|2026-11-29', 3 * HOUR, 1_000_000 + 3 * HOUR)).toBeNull();
    expect(await readKept(db, 'home_feed', 'US|2026-11-29', 3 * HOUR, 1_000_000 + 1)).toBeNull();
    expect(await readKept(db, 'home_feed', 'DE|2026-11-30', 3 * HOUR, 1_000_000 + 1)).toBeNull();
    expect(await readKept(db, 'home_feed', 'DE|2026-11-29', 3 * HOUR, 999_999)).toBeNull();
  });

  it('answers nothing for a row it cannot read, and for none at all', async () => {
    const db = device();
    expect(await readKept(db, 'home_feed', 'DE', HOUR)).toBeNull();
    db.meta.set('kept:home_feed', '{not json');
    expect(await readKept(db, 'home_feed', 'DE', HOUR)).toBeNull();
  });
});

describe('season premieres', () => {
  beforeEach(() => forgetSeasonPremieres());

  it('are asked for once and then read from the device, across a restart', async () => {
    const db = device();
    const ask = vi.fn(async () => ({ seasons: [{ id: 'show-1', season: 2, airDate: '2026-12-04' }] }));
    const first = await seasonPremieres('2026-12', ask as never, db);
    forgetSeasonPremieres(); // a new start: memory is gone, the device's copy is not
    const second = await seasonPremieres('2026-12', ask as never, db);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
  });

  it('are not asked for at all by an account that follows no show', async () => {
    const db = device([]);
    const spy = vi.spyOn(globalThis, 'fetch');
    expect(await premiereRows(db, '2026-12')).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
    expect(db.meta.size).toBe(0);
    spy.mockRestore();
  });
});
