import { describe, expect, it } from 'vitest';
import { buildProfile, facetImpact, prepareTaxonomy, type RatedTitle, type ScoreFacet, type TaxonomyJson } from './fandexScore';
import { discoveryFacets, levelOf, placeCuts, REC_BALANCE, recFor, recommendFacets, recommendTitle, recSentence, type FacetRec } from './recommend';
import type { PickRatio } from './seekOut';

// The recommendation label (lib/recommend.ts). The balance itself was checked
// against the sheet Nils tuned it on, entry by entry, on his own library
// (2026-11-29: the same cut-offs and the same shares); these pin the rules.

const tax = prepareTaxonomy({
  tagCategories: [
    { id: 'genre', label: 'Genre', color: '#fff', weight: 1, ignored: 0, sortOrder: 0 },
    { id: 'setting', label: 'Setting', color: '#fff', weight: 2, ignored: 0, sortOrder: 1 },
    { id: 'style', label: 'Art style', color: '#fff', weight: 0, ignored: 0, sortOrder: 2 },
    { id: 'meta', label: 'Meta', color: '#fff', weight: 0, ignored: 1, sortOrder: 3 },
  ],
  tagCategoryOverrides: [], tagAliases: [], ipAliases: [], itemIpOverrides: [], facetLabels: [],
  scoring: { version: 1, config: { priorStrength: 2, mappingConstantUp: 10, mappingConstantDown: 4, roleWeights: { director: 1, writer: 0, cast: 0 } } },
} as TaxonomyJson);

const tag = (key: string, category = 'genre'): ScoreFacet => ({ kind: 'tag', key, label: key, category });
const person = (role: string, key: string, prominence?: number): ScoreFacet => ({ kind: 'person', role, key, label: key, ...(prominence ? { prominence } : {}) });
const many = (prefix: string, n: number, rating: number, facets: ScoreFacet[]): RatedTitle[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, rating, facets, type: 'movie' }));

// Six steampunk films by Nolan at 9, six musicals with Statham at 3, five noirs at 9, and one platform tag.
const library: RatedTitle[] = [
  ...many('s', 6, 9, [tag('steampunk', 'setting'), person('director', 'nolan'), person('writer', 'nolan'), tag('anime', 'style')]),
  ...many('m', 6, 3, [tag('musical'), person('cast', 'statham'), tag('pc', 'meta')]),
  ...many('n', 5, 9, [tag('noir')]),
];
const profile = buildProfile(library, tax);
const ratios: PickRatio[] = [
  ['tag||steampunk', 'steampunk', 4, 6, 1, 'setting'],
  ['tag||noir', 'noir', 1.6, 5, 0, 'genre'],
  ['tag||musical', 'musical', 1.6, 4, 0, 'genre'],
  ['person|cast|statham', 'statham', 8, 6, 0],
  ['person|director|nolan', 'nolan', 1.2, 6, 0],
  ['person|writer|nolan', 'nolan', 9, 3, 0],
  ['tag||cyberpunk', 'cyberpunk', 5, 7, 1, 'setting'],
];
const recs = recommendFacets(profile, tax, ratios);
const of = (id: string) => recs.byId.get(id) as FacetRec;

describe('a facet’s recommendation', () => {
  it('goes by the score’s own impact where the score weighs the facet', () => {
    expect(of('tag||steampunk').impact).toBe(facetImpact('tag||steampunk', profile, tax));
    expect(of('tag||steampunk')).toMatchObject({ wouldBe: null, n: 6, category: 'setting' });
    expect(of('tag||steampunk').imp).toBe(of('tag||steampunk').impact);
  });

  it('gives a class the score does not weigh the impact it would have at a weight of 1', () => {
    // Cast weighs nothing here, so Statham has no impact; his six musicals at 3 still say something.
    const statham = of('person|statham');
    expect(statham.impact).toBeNull();
    expect(statham.wouldBe).toBeCloseTo(4 * ((2 * profile.baseline + 18) / 8 - profile.baseline), 1);
    expect(of('tag||anime').wouldBe).toBeGreaterThan(0);
  });

  it('has no entry for a tag in an ignored category', () => {
    expect(recs.byId.has('tag||pc')).toBe(false);
  });

  it('counts the model’s pull, and the plain ratio only from 1.5 times on five titles', () => {
    expect(of('tag||steampunk')).toMatchObject({ pull: 4, pullKind: 'sought' });
    expect(of('tag||noir')).toMatchObject({ pull: 1.6, pullKind: 'plain' });
    // 1.6 times on four titles is too few to count.
    expect(of('tag||musical')).toMatchObject({ pull: 0, pullKind: null, bonus: 0 });
  });

  it('adds 1 for a pull and up to 1 more by its rank among the pulls of its kind', () => {
    // Three tags have a pull: noir 1.6, steampunk 4, cyberpunk 5.
    expect(of('tag||noir')).toMatchObject({ rank: 0, bonus: 1 });
    expect(of('tag||steampunk')).toMatchObject({ rank: 0.5, bonus: 1.5 });
    expect(of('tag||cyberpunk')).toMatchObject({ rank: 1, bonus: 2 });
    expect(of('tag||steampunk').score).toBeCloseTo(of('tag||steampunk').imp + 1.5, 2);
  });

  it('is one entry for a person, speaking for the role you picked them in most', () => {
    const nolan = of('person|nolan');
    expect(nolan.facetIds.sort()).toEqual(['person|director|nolan', 'person|writer|nolan']);
    // Rated as a director (the role the score weighs); picked most as a director too, at 1.2 times: no pull, whatever the three scripts say.
    expect(nolan).toMatchObject({ role: 'director', ratedRole: 'director', pull: 0 });
    expect(nolan.impact).toBe(facetImpact('person|director|nolan', profile, tax));
  });

  it('lists what you seek out but never rated, with no impact', () => {
    expect(of('tag||cyberpunk')).toMatchObject({ n: 0, avg: null, impact: null, wouldBe: null, imp: 0, counted: true });
  });

  it('falls back on the fixed cut-offs while a library has too few rows to place its own', () => {
    expect(recs.placed).toBe(false);
    expect(recs.cuts).toEqual(REC_BALANCE.fallbackCuts);
    expect(of('tag||steampunk').level).toBe(3);
    expect(of('tag||musical').level).toBe(0);
  });

  it('is found by the key a page’s address spells', () => {
    expect(recFor(recs, 'person', 'nolan')?.id).toBe('person|nolan');
    expect(recFor(recs, 'tag', 'nothing')).toBeNull();
  });

  it('says nothing for fewer than three rated titles', () => {
    expect(recommendFacets(buildProfile(library.slice(0, 2), tax), tax, ratios).list).toEqual([]);
  });

  it('gives no bonus while how often you pick things is not known', () => {
    const blind = recommendFacets(profile, tax, null);
    expect(blind.pullKnown).toBe(false);
    expect(blind.list.every((e) => e.bonus === 0)).toBe(true);
  });
});

describe('the cut-offs', () => {
  it('leave 15% low, 55% average, 20% high and 10% very high', () => {
    const values = Array.from({ length: 100 }, (_, i) => i);
    const cuts = placeCuts(values)!;
    expect(cuts).toEqual([15, 70, 90]);
    const counts = [0, 0, 0, 0];
    for (const v of values) counts[levelOf(cuts, v)]++;
    expect(counts).toEqual([15, 55, 20, 10]);
  });

  it('are not placed over fewer than twenty rows', () => {
    expect(placeCuts(Array.from({ length: 19 }, (_, i) => i))).toBeNull();
  });

  it('stay in order when most rows share one score', () => {
    expect(placeCuts(Array.from({ length: 40 }, () => 0))).toEqual([0, 0.01, 0.02]);
  });

  it('hold a facet rated below the low cut-off at AVERAGE, whatever its pull', () => {
    // Thirty tags on five titles each at your usual, and one you rate lower and pick the most.
    const flat = Array.from({ length: 30 }, (_, i) => many(`t${i}-`, 5, 6, [tag(`flat${i}`)])).flat();
    const grim = many('g', 5, 5.8, [tag('grim')]);
    const p = buildProfile([...flat, ...grim], tax);
    const r = recommendFacets(p, tax, [['tag||grim', 'grim', 9, 5, 1, 'genre']]);
    const e = r.byId.get('tag||grim') as FacetRec;
    expect(r.placed).toBe(true);
    expect(e.imp).toBeLessThan(r.cuts[0]);
    expect(levelOf(r.cuts, e.score)).toBeGreaterThan(1);
    expect(e).toMatchObject({ level: 1, capped: true });
  });
});

describe('a title’s recommendation', () => {
  it('adds up what its facets hand over, strongest first, each next one at 0.7', () => {
    // Steampunk and Nolan are VERY HIGH (2 points each), noir too; the musical and Statham are LOW (-1 each).
    const t = recommendTitle([tag('steampunk', 'setting'), person('director', 'nolan'), tag('noir'), tag('musical'), person('cast', 'statham')], 'x', recs, profile, tax);
    expect(t.for.map((r) => Math.round(r.added * 100) / 100)).toEqual([2, 1.4, 0.98]);
    expect(t.against.map((r) => r.added)).toEqual([-1, -0.7]);
    expect(t.score).toBeCloseTo(2 + 1.4 + 0.98 - 1.7, 2);
  });

  it('weighs a facet by how strongly the title carries it', () => {
    const t = recommendTitle([person('cast', 'statham', 0.5)], 'x', recs, profile, tax);
    expect(t.against[0]).toMatchObject({ weight: 0.5, points: -0.5 });
    expect(t.score).toBe(-0.5);
  });

  it('leaves a title’s own rating out of each facet', () => {
    // Noir is on five rated titles. On one of them four are left, which is too few for its impact to count: only its pull does.
    const elsewhere = recommendTitle([tag('noir')], 'x', recs, profile, tax);
    const own = recommendTitle([tag('noir')], 'n0', recs, profile, tax);
    expect(elsewhere.for[0].level).toBe(3);
    expect(own.for).toEqual([]);
    expect(own.neutral[0].level).toBe(1);
  });

  it('skips what it does not know', () => {
    expect(recommendTitle([tag('never-seen'), tag('pc', 'meta')], 'x', recs, profile, tax)).toMatchObject({ score: 0, for: [], against: [] });
  });
});

describe('the sentence', () => {
  it('says how you rate it and how often you pick it', () => {
    expect(recSentence(of('tag||steampunk'))).toBe('You rate titles with this tag above your average and pick them 4 times more often than average.');
  });

  it('turns on a "but" for something picked often and rated low', () => {
    expect(recSentence(of('person|statham'))).toBe('You pick titles with this person 8 times more often than average, but rate them below your average.');
  });

  it('says so when nothing is rated yet', () => {
    expect(recSentence(of('tag||cyberpunk'))).toBe('You pick titles with this tag 5 times more often than average. You have not rated any of them yet.');
  });
});

describe('the Discovery page’s facets', () => {
  // A made-up set: twelve very high, five high, the rest average or low.
  const entry = (i: number, level: 0 | 1 | 2 | 3, kind: FacetRec['kind'] = 'tag'): FacetRec => ({ ...of(recs.list[0].id), id: `${kind}|k${i}`, kind, key: `k${i}`, label: `k${i}`, level, facetIds: [`${kind}||k${i}`] });
  const list = [
    ...Array.from({ length: 12 }, (_, i) => entry(i, 3)), ...Array.from({ length: 5 }, (_, i) => entry(20 + i, 2)),
    entry(40, 1), entry(41, 0), entry(42, 3, 'person'),
  ];
  const set = { ...recs, list };

  it('shuffles by day, weighted: the stronger entry leads on most days, the weaker on some', () => {
    const scored = { ...recs, list: [{ ...entry(1, 2), score: 2 }, { ...entry(2, 3), score: 3 }] };
    let strongFirst = 0;
    const days = 400;
    for (let d = 0; d < days; d++) {
      const day = new Date(Date.UTC(2027, 0, 1) + d * 86_400_000).toISOString().slice(0, 10);
      if (discoveryFacets(scored, day)[0].key === 'k2') strongFirst++;
    }
    // One point apart: e / (1 + e), about 73%.
    expect(strongFirst / days).toBeGreaterThan(0.6);
    expect(strongFirst / days).toBeLessThan(0.85);
  });

  it('takes the high and very high ones, and nothing below', () => {
    const got = discoveryFacets(set, '2026-11-29');
    expect(got.every((f) => f.level >= 2)).toBe(true);
    expect(got).toHaveLength(18);
  });

  it('is the same order all day and a new one the next', () => {
    const ids = (day: string) => discoveryFacets(set, day).map((f) => f.id).join(',');
    expect(ids('2026-11-29')).toBe(ids('2026-11-29'));
    expect(ids('2026-11-30')).not.toBe(ids('2026-11-29'));
  });

  it('gives a person every role the catalog files them under', () => {
    const p = discoveryFacets(set, '2026-11-29').find((f) => f.kind === 'person') as FacetRec;
    expect(p.facetIds).toEqual(expect.arrayContaining(['person|director|k42', 'person|cast|k42', 'person|writer|k42']));
  });
});
