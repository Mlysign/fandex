// "What are you in the mood for?" and "How much time do you have?" on
// Discovery (docs/mood-picker.md): the words, and which titles a choice leaves.
//
// Which mood and pace a title has is the Worker's (src/lib/moodPace.ts at the
// root, kept on the device by lib/useMoodPaces.ts). A choice only narrows what
// Discovery shows. It never reaches the Fandex Score, a sync or a list of yours.
//
// Pure: no database, no React.

import { isPace, parseMoods, type Mood, type Pace } from '@/lib/moodPace';
import { sagaOfFilm } from '@/lib/pace';
import type { CardItem } from '~/lib/cards';
import type { ScoreBand } from '~/lib/fandexScore';
import { balanceByType } from '~/lib/homeFeed';
import { t, textRecord } from '~/lib/i18n/core';

/** What was picked. Either alone, or both together. */
export interface MoodPick { mood: Mood | null; pace: Pace | null }
export const NO_PICK: MoodPick = { mood: null, pace: null };
export const picked = (p: MoodPick): boolean => p.mood !== null || p.pace !== null;

// ── The words ────────────────────────────────────────────────────────────────

/** Written in English first, each a request. A language may use another verb, and "Excite me" must: word for word it is sexual in French, Spanish, Italian, Portuguese and German. */
export const MOOD_NAME = textRecord<Mood>(() => ({
  calm: t('Slow me down'), cheer: t('Cheer me up'), heart: t('Touch my heart'), brain: t('Feed my brain'), twist: t('Mess with my head'),
  away: t('Take me away'), suspense: t('Keep me in suspense'), scare: t('Scare me'), excite: t('Excite me'),
}));

/** What a title does, on its own page (components/MoodTicket.tsx): the same nine, said about it. */
export const MOOD_DOES = textRecord<Mood>(() => ({
  calm: t('Slows you down'), cheer: t('Cheers you up'), heart: t('Touches your heart'), brain: t('Feeds your brain'), twist: t('Messes with your head'),
  away: t('Takes you away'), suspense: t('Keeps you in suspense'), scare: t('Scares you'), excite: t('Excites you'),
}));

/** The line under "More that fits": what the mood holds. */
export const MOOD_NOTE = textRecord<Mood>(() => ({
  calm: t('Quiet, cosy and gentle titles you should like.'),
  cheer: t('Funny and feel good titles you should like.'),
  heart: t('Moving, sad and romantic titles you should like.'),
  brain: t('Documentaries, science and brain teasers you should like.'),
  twist: t('Twists, strange worlds and unsettling ideas you should like.'),
  away: t('Big worlds, big stakes and long journeys you should like.'),
  suspense: t('Tense and suspenseful titles you should like.'),
  scare: t('Creepy, spooky and terrifying titles you should like.'),
  excite: t('Fast, loud and spectacular titles you should like.'),
}));

export const PACE_NAME = textRecord<Pace>(() => ({ bite: t('Small bites'), sitting: t('One sitting'), weekend: t('A weekend'), lost: t('Get lost in it') }));
export const PACE_RANGE = textRecord<Pace>(() => ({ bite: t('under 90 min'), sitting: t('under 4 h'), weekend: t('under 10 h'), lost: t('10 h and more') }));

/** The choice as one phrase: "Scare me · One sitting". */
export const pickName = (p: MoodPick): string =>
  [p.mood ? MOOD_NAME[p.mood] : null, p.pace ? PACE_NAME[p.pace] : null].filter(Boolean).join(' · ');

// ── The list the Worker answers ──────────────────────────────────────────────

export interface MoodPace { moods: readonly Mood[]; pace: Pace | null }

/** Every pool title with a mood or a pace. A title that is not in it is unknown, not "none". */
export interface MoodPaces {
  of: ReadonlyMap<string, MoodPace>;
  /** Whether any title has a mood, or a pace: a question nothing can answer is not asked. */
  hasMoods: boolean;
  hasPaces: boolean;
}

export const isMoodPaceAnswer = (json: unknown): boolean => Array.isArray((json as { groups?: unknown } | null)?.groups);

/** `{"groups":[[pace, moods, [ids]], …]}` read into a lookup, or null when it is not that. */
export function parseMoodPaces(raw: string | null): MoodPaces | null {
  if (!raw) return null;
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return null; }
  if (!isMoodPaceAnswer(json)) return null;
  const of = new Map<string, MoodPace>();
  let hasMoods = false;
  let hasPaces = false;
  for (const [pace, moods, ids] of (json as { groups: [unknown, string | null, string[]][] }).groups) {
    // One object for the whole group: a few hundred of them, not twelve thousand.
    const entry: MoodPace = { pace: isPace(pace) ? pace : null, moods: parseMoods(moods) };
    if (!entry.pace && !entry.moods.length) continue;
    hasMoods ||= entry.moods.length > 0;
    hasPaces ||= entry.pace !== null;
    for (const id of ids) of.set(id, entry);
  }
  return { of, hasMoods, hasPaces };
}

// ── What a choice leaves ─────────────────────────────────────────────────────

/** Where a film sits in the one story it is a part of (`SAGAS`, the root's lib/paceLists.ts), by its TMDB id. */
export function sagaPart(card: Pick<CardItem, 'type' | 'links'>): { name: string; at: number; of: number } | null {
  if (card.type !== 'movie') return null;
  const id = card.links?.find((l) => l.startsWith('tmdb:'))?.slice(5);
  const saga = sagaOfFilm(id);
  return saga && id ? { name: saga.name, at: saga.films.indexOf(id), of: saga.films.length } : null;
}

export interface FittingInput {
  /** What may be recommended: nothing from your library, no DLC (lib/CandidatePoolProvider.tsx). */
  cards: readonly CardItem[];
  scoreOf: (id: string) => { score: number; band: ScoreBand } | undefined;
  paces: MoodPaces;
  pick: MoodPick;
  hidden: ReadonlySet<string>;
  types: readonly string[];
  /** Today, YYYY-MM-DD: what is not out yet cannot be started. */
  day: string;
}

/**
 * The titles that fit a choice, best Fandex Score first. The page's own rules
 * hold: nothing the score puts below your usual, nothing you hid. Of a story
 * told over several films only the next one you have not seen is offered: the
 * weekend is The Lord of the Rings, and it starts with the first.
 */
export function fitting({ cards, scoreOf, paces, pick, hidden, types, day }: FittingInput): CardItem[] {
  const open = cards.filter((c) => c.id && types.includes(c.type) && !hidden.has(c.id) && !!c.releaseDate && c.releaseDate <= day);
  const next = new Map<string, number>();
  for (const c of open) {
    const part = sagaPart(c);
    if (part) next.set(part.name, Math.min(part.at, next.get(part.name) ?? Infinity));
  }
  const ranked: { card: CardItem; score: number }[] = [];
  for (const card of open) {
    const has = paces.of.get(card.id as string);
    if (!has || (pick.mood && !has.moods.includes(pick.mood)) || (pick.pace && has.pace !== pick.pace)) continue;
    const part = sagaPart(card);
    if (part && part.at !== next.get(part.name)) continue;
    const match = scoreOf(card.id as string);
    if (!match || match.band === 'low') continue;
    ranked.push({ card, score: match.score });
  }
  return ranked.sort((a, b) => b.score - a.score || ((a.card.id as string) < (b.card.id as string) ? -1 : 1)).map((r) => r.card);
}

/** How many titles stand at the top of the page: the one to start with and the rail beside it. */
export const FRONT = 16;

/**
 * The order "Show me another" goes through. The front is the day's hand, an
 * even share of each medium (`balanceByType`), so the first suggestion is not
 * the same title every evening; the rest follow by score.
 */
export function queueOf(fits: CardItem[], pick: MoodPick, day: string): CardItem[] {
  // The best few are drawn from, not the whole list: a suggestion is a title you should love.
  const front = balanceByType(fits.slice(0, FRONT * 3), FRONT, `mood:${pick.mood ?? ''}:${pick.pace ?? ''}`, Math.floor(Date.parse(day) / 86_400_000));
  const inFront = new Set(front.map((c) => c.key));
  return [...front, ...fits.filter((c) => !inFront.has(c.key))];
}
