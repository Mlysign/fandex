import { describe, expect, it } from 'vitest';
import type { Mood, Pace } from '@/lib/moodPace';
import type { CardItem } from './cards';
import type { ScoreBand } from './fandexScore';
import { fitting, NO_PICK, parseMoodPaces, picked, queueOf, sagaPart, type FittingInput, type MoodPaces } from './moodPick';

const card = (id: string, over: Partial<CardItem> = {}): CardItem => ({
  key: id, id, type: 'movie', title: id, releaseDate: '2020-01-01', posterUrl: null, communityScore: null, ...over,
});
const paces = (rows: Record<string, [Pace | null, Mood[]]>): MoodPaces =>
  ({ of: new Map(Object.entries(rows).map(([id, [pace, moods]]) => [id, { pace, moods }])), hasMoods: true, hasPaces: true });
const run = (cards: CardItem[], rows: Record<string, [Pace | null, Mood[]]>, over: Partial<FittingInput> & { scores?: Record<string, [number, ScoreBand]> } = {}) => {
  const { scores = {}, ...rest } = over;
  return fitting({
    cards, paces: paces(rows), pick: { mood: 'scare', pace: null }, hidden: new Set(), types: ['movie', 'show', 'game', 'book'], day: '2026-12-23',
    scoreOf: (id) => { const s = scores[id] ?? [80, 'high']; return { score: s[0], band: s[1] }; },
    ...rest,
  }).map((c) => c.id);
};

describe('the list from the Worker', () => {
  it('reads groups into one lookup', () => {
    const list = parseMoodPaces('{"groups":[["bite",null,["a","b"]],[null,"scare,twist",["c"]],["lost","excite",["d"]]]}')!;
    expect(list.of.get('b')).toEqual({ pace: 'bite', moods: [] });
    expect(list.of.get('c')).toEqual({ pace: null, moods: ['scare', 'twist'] });
    expect([list.of.size, list.hasMoods, list.hasPaces]).toEqual([4, true, true]);
  });

  it('says which question it can answer, so the other one is not asked', () => {
    const list = parseMoodPaces('{"groups":[["bite",null,["a"]]]}')!;
    expect([list.hasMoods, list.hasPaces]).toEqual([false, true]);
  });

  it('skips a value a newer Worker added, and is null for what is not the list', () => {
    expect(parseMoodPaces('{"groups":[["forever","sleepy",["a"]]]}')!.of.size).toBe(0);
    for (const bad of [null, '', 'nope', '{"error":"x"}', '[]']) expect(parseMoodPaces(bad)).toBeNull();
  });
});

describe('what fits a choice', () => {
  it('asks for the mood, the pace, or both', () => {
    const cards = ['a', 'b', 'c'].map((id) => card(id));
    const rows: Record<string, [Pace | null, Mood[]]> = { a: ['bite', ['scare']], b: ['sitting', ['scare', 'twist']], c: ['sitting', ['calm']] };
    expect(run(cards, rows)).toEqual(['a', 'b']);
    expect(run(cards, rows, { pick: { mood: null, pace: 'sitting' } })).toEqual(['b', 'c']);
    expect(run(cards, rows, { pick: { mood: 'scare', pace: 'sitting' } })).toEqual(['b']);
  });

  it('puts the best score first, and leaves out what sits below your usual or has no score', () => {
    const cards = ['a', 'b', 'c'].map((id) => card(id));
    const rows: Record<string, [Pace | null, Mood[]]> = { a: [null, ['scare']], b: [null, ['scare']], c: [null, ['scare']] };
    expect(run(cards, rows, { scores: { a: [61, 'usual'], b: [90, 'high'], c: [40, 'low'] } })).toEqual(['b', 'a']);
    expect(run(cards, rows, { scoreOf: () => undefined })).toEqual([]);
  });

  it('leaves out what you hid, a type you are not looking at, and what is not out yet', () => {
    const cards = [card('hidden'), card('game', { type: 'game' }), card('later', { releaseDate: '2027-01-01' }), card('undated', { releaseDate: null }), card('today', { releaseDate: '2026-12-23' })];
    const rows = Object.fromEntries(cards.map((c) => [c.id as string, [null, ['scare']] as [null, Mood[]]]));
    expect(run(cards, rows, { hidden: new Set(['hidden']), types: ['movie'] })).toEqual(['today']);
  });

  it('offers the next part of one story, never all of them', () => {
    const part = (tmdb: string) => card(`lotr${tmdb}`, { links: ['trakt:1', `tmdb:${tmdb}`] });
    const rows = Object.fromEntries(['120', '121', '122'].map((n) => [`lotr${n}`, ['weekend', ['away']] as [Pace, Mood[]]]));
    const pick = { mood: null, pace: 'weekend' as const };
    expect(run([part('122'), part('120'), part('121')], rows, { pick, scores: { lotr122: [99, 'high'] } })).toEqual(['lotr120']);
    // The first is in your library, so it is not among the cards: the second is next.
    expect(run([part('122'), part('121')], rows, { pick })).toEqual(['lotr121']);
    expect(sagaPart(part('121'))).toEqual({ name: 'The Lord of the Rings', at: 1, of: 3 });
    // TMDB numbers shows apart from films.
    expect(sagaPart({ ...part('121'), type: 'show' })).toBeNull();
  });
});

describe('the order "Show me another" goes through', () => {
  const fits = [...Array.from({ length: 60 }, (_, i) => card(`m${i}`)), ...Array.from({ length: 10 }, (_, i) => card(`b${i}`, { type: 'book' }))];
  const pick = { mood: 'scare' as const, pace: null };

  it('holds every title once, the same all day and another first one on other days', () => {
    const today = queueOf(fits, pick, '2026-12-23');
    expect(new Set(today.map((c) => c.id)).size).toBe(fits.length);
    expect(queueOf(fits, pick, '2026-12-23')).toEqual(today);
    const firsts = new Set(Array.from({ length: 6 }, (_, i) => queueOf(fits, pick, `2026-12-2${i + 1}`)[0].id));
    expect(firsts.size).toBeGreaterThan(2);
  });

  it('is empty for nothing', () => {
    expect(queueOf([], pick, '2026-12-23')).toEqual([]);
    expect(picked(NO_PICK)).toBe(false);
  });
});
