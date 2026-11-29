// Google Play's own review sheet, asked for once (Nils's pick A on the launch
// plan, 2026-11-29): right after a rating has saved, when that makes ten titles
// rated or more, and never a second time.
//
// What the app cannot know: Google decides whether the sheet shows at all (it
// has a quota of its own, and shows nothing for an APK that did not come from
// Play), and never says whether the person rated. So "asked" counts as
// "answered": the note is written BEFORE the sheet is requested, and nothing
// asks again. No question of the app's own comes first ("Do you like
// Fandex?"): Play's policy forbids steering who gets asked.
//
// The note is the device's, not the account's: signing out and in again must
// not ask a second time, so it is not in what a sign-out clears.

import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { getMeta, setMeta } from '~/lib/db';

export const RATE_PROMPT_KEY = 'rate_prompt_asked';
export const RATINGS_BEFORE_ASKING = 10;

/** Pure, so the rule has a test. */
export function shouldAskForReview(input: { os: string; rated: number; asked: boolean }): boolean {
  return input.os === 'android' && !input.asked && input.rated >= RATINGS_BEFORE_ASKING;
}

type Review = { isAvailableAsync: () => Promise<boolean>; requestReview: () => Promise<void> };

/**
 * Call after a rating has SAVED, never after one that failed. Never throws and
 * never holds the screen: a review sheet is not worth an error.
 */
export async function askForReviewOnce(
  db: SQLiteDatabase,
  os: string = Platform.OS,
  load: () => Promise<Review> = () => import('expo-store-review'),
): Promise<boolean> {
  try {
    if (os !== 'android') return false;
    if ((await getMeta(db, RATE_PROMPT_KEY)) !== null) return false;
    const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(DISTINCT media_item_id) n FROM item_state WHERE rating IS NOT NULL');
    if (!shouldAskForReview({ os, rated: row?.n ?? 0, asked: false })) return false;
    const review = await load();
    if (!(await review.isAvailableAsync())) return false;
    // Before the request: whatever Google does with it, this device has been asked.
    await setMeta(db, RATE_PROMPT_KEY, String(Date.now()));
    await review.requestReview();
    return true;
  } catch (e) {
    console.warn('review_prompt_failed', e instanceof Error ? e.message : String(e));
    return false;
  }
}
