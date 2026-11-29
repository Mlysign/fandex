import { describe, expect, it, vi } from 'vitest';
import type { SQLiteDatabase } from 'expo-sqlite';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-store-review', () => ({ isAvailableAsync: async () => true, requestReview: async () => undefined }));

const { askForReviewOnce, RATE_PROMPT_KEY, shouldAskForReview } = await import('./ratePrompt');

function device(rated: number) {
  const meta = new Map<string, string>();
  const db = {
    meta,
    getFirstAsync: async (sql: string, args?: string[]) => (sql.includes('FROM meta') ? (meta.has(args![0]) ? { value: meta.get(args![0]) } : null) : { n: rated }),
    runAsync: async (_sql: string, [key, value]: string[]) => { meta.set(key, value); },
  };
  return db as unknown as SQLiteDatabase & { meta: Map<string, string> };
}
const sheet = (available = true) => {
  const requestReview = vi.fn(async () => undefined);
  return { requestReview, load: async () => ({ isAvailableAsync: async () => available, requestReview }) };
};

describe("asking for a Play review", () => {
  it('waits for the tenth rated title, on Android only', () => {
    expect(shouldAskForReview({ os: 'android', rated: 9, asked: false })).toBe(false);
    expect(shouldAskForReview({ os: 'android', rated: 10, asked: false })).toBe(true);
    expect(shouldAskForReview({ os: 'web', rated: 50, asked: false })).toBe(false);
    expect(shouldAskForReview({ os: 'android', rated: 50, asked: true })).toBe(false);
  });

  it('asks once, and never again whatever Google did with it', async () => {
    const db = device(12);
    const s = sheet();
    expect(await askForReviewOnce(db, 'android', s.load)).toBe(true);
    expect(await askForReviewOnce(db, 'android', s.load)).toBe(false);
    expect(s.requestReview).toHaveBeenCalledTimes(1);
    expect(db.meta.has(RATE_PROMPT_KEY)).toBe(true);
  });

  it('does not ask before ten, and keeps its one chance when Play has no sheet to show', async () => {
    const early = sheet();
    expect(await askForReviewOnce(device(3), 'android', early.load)).toBe(false);
    expect(early.requestReview).not.toHaveBeenCalled();

    const db = device(12);
    const none = sheet(false);
    expect(await askForReviewOnce(db, 'android', none.load)).toBe(false);
    expect(db.meta.has(RATE_PROMPT_KEY)).toBe(false);
  });

  it('never throws', async () => {
    const db = device(12);
    expect(await askForReviewOnce(db, 'android', async () => { throw new Error('no module'); })).toBe(false);
  });
});
