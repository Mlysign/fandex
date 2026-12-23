// What the voting sheet and a title's page say about a tag somebody voted on
// (docs/community-votes.md): the counts, who sees it, and what your vote did.
//
// The Worker decides what the votes make of a tag (`state`). This only words it.
// Pure: no database, no React.

import { votesNeeded, type TagTally } from '@/lib/tagVotes';
import type { Taxonomy } from '~/lib/fandexScore';
import { t } from '~/lib/i18n/core';
import { groupNamed, nameTag, type NamedTag } from '~/lib/itemTags';

/** Your votes on one title, by tag key. */
export type MyVotes = ReadonlyMap<string, { vote: number; label: string }>;
export type Tallies = ReadonlyMap<string, TagTally>;

export interface TagStanding {
  mine: 1 | -1 | 0;
  /** Everybody sees it on this title. */
  everybody: boolean;
  /** You see it: everybody does, or you said yes. */
  shown: boolean;
  removed: boolean;
  /** "1 of 3", for a tag only you see so far. */
  progress: string | null;
  note: string | null;
}

/** `listed`: the title's page carries the tag. `counts`: its category weighs in the Fandex Score. */
export function standingOf({ listed, counts, tally, mine }: { listed: boolean; counts: boolean; tally: TagTally | undefined; mine: number }): TagStanding {
  const removed = tally?.state === 'removed';
  const everybody = !removed && (listed || tally?.state === 'confirmed');
  const vote = mine > 0 ? 1 : mine < 0 ? -1 : 0;
  // Without the counts there is no progress to claim.
  const votes = tally && !everybody && !removed && tally.up > 0 ? { n: tally.up, of: votesNeeded(tally.down) } : null;
  // A tag held back by hand has the votes and still waits: no "4 of 3".
  const progress = votes && votes.n < votes.of ? votes : null;
  let note: string | null = null;
  if (vote > 0) {
    note = removed ? t('Removed for others, stays for you')
      : !everybody ? (progress ? t('Only you see it, {n} of {of} votes', progress) : t('Only you see it'))
      : !listed ? t('Now on the page for everybody')
      : counts ? t('Counts fully in your score') : t('You agree');
  } else if (removed) {
    note = vote < 0 ? t('Removed for everybody') : t('Enough people said no');
  } else if (vote < 0) {
    note = counts ? t('Out of your score') : t('You disagree');
  } else if (progress) {
    note = t('{n} of {of} votes', progress);
  }
  return { mine: vote, everybody, shown: vote > 0 || everybody, removed, progress: vote > 0 && progress ? t('{n} of {of}', progress) : null, note };
}

/** One row of the sheet, before its counts: those move while it is open. */
export interface VoteRow extends NamedTag {
  listed: boolean;
  counts: boolean;
  /** For a tag found by searching: how the catalog copy writes it (`setTagVote`). */
  spelling?: string;
}
export interface VoteSection { id: string; label: string; rows: VoteRow[] }

/**
 * The sheet's sections as they stand when it opens: the title's tags by
 * category, then what others suggested, then what the community removed. Worked
 * out once, so a vote never moves a row away from under the finger.
 */
export function voteSections({ page, mine, tallies, taxonomy }: {
  /** What the page lists for everybody. */
  page: readonly NamedTag[];
  mine: MyVotes;
  tallies: Tallies | null;
  taxonomy: Taxonomy | null;
}): VoteSection[] {
  const listed = new Set(page.map((p) => p.key));
  const all = new Map<string, NamedTag>(page.map((p) => [p.key, p]));
  for (const [key, v] of mine) if (!all.has(key)) all.set(key, nameTag(v.label, taxonomy, key));
  for (const [key, v] of tallies ?? []) if (!all.has(key)) all.set(key, nameTag(v.label, taxonomy, key));

  const suggested: VoteRow[] = [];
  const removed: VoteRow[] = [];
  const out: VoteSection[] = [];
  for (const g of groupNamed([...all.values()], taxonomy)) {
    const counts = countsInScore(g.id, taxonomy);
    const rows: VoteRow[] = [];
    for (const it of g.items) {
      const row: VoteRow = { ...it, listed: listed.has(it.key), counts };
      const at = standingOf({ ...row, tally: tallies?.get(it.key), mine: mine.get(it.key)?.vote ?? 0 });
      if (at.shown || row.listed) rows.push(row);
      else if (at.removed) removed.push(row);
      // One nobody says yes to is not a suggestion. Searching still finds it.
      else if ((tallies?.get(it.key)?.up ?? 0) > 0) suggested.push(row);
    }
    if (rows.length) out.push({ id: g.id, label: g.label, rows });
  }
  if (suggested.length) out.push({ id: 'suggested', label: t('Suggested by others'), rows: suggested });
  if (removed.length) out.push({ id: 'removed', label: t('Removed by the community'), rows: removed });
  return out;
}

const countsInScore = (category: string, taxonomy: Taxonomy | null): boolean => (taxonomy?.categories.get(category)?.weight ?? 1) > 0;

/** Tags found by searching that the sheet does not list yet: one row a bundle, none from an ignored category. */
export function foundRows(found: readonly { key: string; label: string }[], known: ReadonlySet<string>, taxonomy: Taxonomy | null): VoteRow[] {
  const spelling = new Map<string, string>();
  const named: NamedTag[] = [];
  for (const f of found) {
    const n = nameTag(f.label, taxonomy, f.key);
    if (known.has(n.key) || spelling.has(n.key)) continue;
    spelling.set(n.key, f.key);
    named.push(n);
  }
  const counts = new Map(groupNamed(named, taxonomy).flatMap((g) => g.items.map((i): [string, boolean] => [i.key, countsInScore(g.id, taxonomy)])));
  // The search's order, not the categories'.
  return named.filter((n) => counts.has(n.key)).map((n) => ({ ...n, listed: false, counts: counts.get(n.key) as boolean, spelling: spelling.get(n.key) }));
}
