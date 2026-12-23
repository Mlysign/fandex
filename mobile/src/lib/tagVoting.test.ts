import { describe, expect, it } from 'vitest';
import type { TagState } from '@/lib/tagVotes';
import { prepareTaxonomy } from './fandexScore';
import { foundRows, standingOf, voteSections, type Tallies } from './tagVoting';

const tally = (tag: string, up: number, down: number, state: TagState = 'none') => ({ tag, label: tag, up, down, state });
const tallies = (...of: ReturnType<typeof tally>[]): Tallies => new Map(of.map((x) => [x.tag, x]));
const tax = prepareTaxonomy({
  scoring: null, tagCategories: [
    { id: 'genre', label: 'Genre', weight: 0, ignored: false }, { id: 'theme', label: 'Story', weight: 1, ignored: false }, { id: 'meta', label: 'Meta', weight: 0, ignored: true },
  ],
  tagCategoryOverrides: [['drama', 'genre'], ['aliens', 'theme'], ['alien', 'theme'], ['time loop', 'theme'], ['sequel', 'meta'], ['loss', 'theme']],
  tagAliases: [['alien', 'aliens']], ipAliases: [], itemIpOverrides: [], facetLabels: [],
} as never);

describe('what a tag says about its votes', () => {
  const at = (listed: boolean, mine: number, t?: ReturnType<typeof tally>, counts = true) => standingOf({ listed, counts, tally: t, mine });

  it('names your yes by who sees it', () => {
    expect(at(true, 1, tally('a', 1, 0)).note).toBe('Counts fully in your score');
    expect(at(true, 1, tally('a', 1, 0), false).note).toBe('You agree');
    expect(at(false, 1, tally('a', 1, 0))).toMatchObject({ shown: true, everybody: false, progress: '1 of 3', note: 'Only you see it, 1 of 3 votes' });
    expect(at(false, 1, tally('a', 3, 0, 'confirmed'))).toMatchObject({ everybody: true, note: 'Now on the page for everybody' });
    expect(at(true, 1, tally('a', 1, 4, 'removed'))).toMatchObject({ shown: true, everybody: false, note: 'Removed for others, stays for you' });
    // No counts yet: nothing is claimed about them.
    expect(at(false, 1)).toMatchObject({ progress: null, note: 'Only you see it' });
  });

  it('names your no, and what others said', () => {
    expect(at(true, -1, tally('a', 0, 1)).note).toBe('Out of your score');
    expect(at(true, -1, tally('a', 0, 1), false).note).toBe('You disagree');
    expect(at(true, -1, tally('a', 0, 3, 'removed'))).toMatchObject({ shown: false, note: 'Removed for everybody' });
    expect(at(true, 0, tally('a', 0, 3, 'removed')).note).toBe('Enough people said no');
    expect(at(false, 0, tally('a', 2, 1)).note).toBe('2 of 4 votes');
    expect(at(true, 0, tally('a', 2, 1)).note).toBeNull();
  });
});

describe('the sheet', () => {
  const page = [{ key: 'drama', label: 'Drama' }, { key: 'aliens', label: 'Aliens' }, { key: 'sequel', label: 'Sequel' }];

  it('files the tags as they stand when it opens', () => {
    const got = voteSections({
      page, taxonomy: tax, mine: new Map([['loss', { vote: 1, label: 'loss' }]]),
      tallies: tallies(tally('loss', 1, 0), tally('time loop', 1, 0), tally('noir', 0, 1), tally('grief', 0, 3, 'removed')),
    });
    expect(got.map((s) => [s.label, s.rows.map((r) => r.label)])).toEqual([
      ['Genre', ['Drama']], ['Story', ['Aliens', 'Loss']], ['Suggested by others', ['Time Loop']], ['Removed by the community', ['Grief']],
    ]);
  });

  it('offers a tag once, by its bundle, with the spelling the catalog knows', () => {
    const found = [{ key: 'alien', label: 'alien' }, { key: 'time loop', label: 'time loop' }, { key: 'sequel', label: 'sequel' }];
    expect(foundRows(found, new Set(), tax).map((r) => [r.key, r.spelling])).toEqual([['aliens', 'alien'], ['time loop', 'time loop']]);
    expect(foundRows(found, new Set(['aliens']), tax).map((r) => r.key)).toEqual(['time loop']);
  });
});
