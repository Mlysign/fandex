// What you seek out: the facets you pick far more often than an ordinary
// library would hold, and the rails built from them.
//
// The Fandex Score answers "what would I rate this?", so forty steampunk
// titles move it only as far as their ratings sit above your usual (Nils,
// 2026-11-26: "I love steampunk and nothing on Fandex reflects this"). What
// you CHOOSE is the pull model's question (lib/pullModel.ts,
// docs/fandex-score.md §3.7). This file reads that model for two places that
// are about picking and stand apart from the score: the Recommendations page's
// "Because you seek out …" rails, and the recommendation label on Insights and
// on a facet's page (lib/recommend.ts), which reads `pickRatios` below.
// Insights' own "What you seek out" section became that label on 2026-11-29.
//
// The rule a pull row always had holds here: a facet shows only when the model
// weighs it AND the plain count agrees on its direction, so a tag that only
// rides along with another (firefighter, on three anime films) is not shown.
//
// Pure: no database, no React. The provider that fits the model and keeps this
// list is lib/SeekOutProvider.tsx.

import { dayISO } from '@/lib/dailyRotation';
import { keyToSlug } from '@/lib/facetUrl';
import type { ScoreBand, ScoreFacet } from '~/lib/fandexScore';
import { balanceByType, MAX_WISHLISTED, RAIL_SIZE } from '~/lib/homeFeed';
import { timesAverage, type PullModel } from '~/lib/pullModel';

/**
 * Whether the pull model is fitted for these two places at all. `PULL_SHOWN`
 * (lib/scoreReasons.ts) is a different switch: pull beside the score, on a
 * title's page, which stays off.
 */
export const SEEK_OUT_LIVE = true;

/** Picked less than this many times the average, a facet is a lean, not something you seek out. */
export const MIN_SEEK_TIMES = 1.5;
/** On fewer of your titles than this, a facet is not listed, whatever the model says. */
export const MIN_SEEK_TITLES = 3;

/** One thing you seek out: a tag, a person, a studio or a franchise. */
export interface SeekFacet {
  /** `kind|key`: one entry per person or studio, whatever roles the model weighs them in. */
  id: string;
  kind: ScoreFacet['kind'];
  key: string;
  label: string;
  /** The role the numbers below are of: the one the model weighs most. Absent on a tag. */
  role?: string;
  /** A tag's category, after the taxonomy. */
  category?: string;
  /** The facet id the numbers below are of (`kind|role|key`): the role the model weighs most. */
  mainId: string;
  /** Every facet id of this entry the model weighs (a director who also writes has two): what a title must carry one of. */
  facetIds: string[];
  /** The model's coefficient, natural log: how much more often a title with it is one of your picks, other facets held equal. What the list is ranked by. */
  weight: number;
  /** From the plain counts: how many times more often your picks carry it than the baseline says they would. */
  times: number;
  /** How many of your picks carry it, and in which media. */
  titles: number;
  media: string[];
}

/**
 * Everything the model says you seek out, strongest first. `named` is every
 * facet your picks carry by facet id (`buildPullModelSteps` fills it), which
 * is where a row gets its name.
 */
export function seekFacets(
  model: PullModel, named: ReadonlyMap<string, ScoreFacet>,
  categoryOf: (f: ScoreFacet) => string | undefined = (f) => f.category,
): SeekFacet[] {
  const byEntry = new Map<string, SeekFacet>();
  for (const [facetId, beta] of model.beta) {
    if (beta <= 0) continue;
    const f = named.get(facetId);
    const plain = timesAverage(model, facetId);
    // The model and the plain count must agree, and the count must be worth a sentence.
    if (!f || !plain || plain.times < MIN_SEEK_TIMES || plain.titles < MIN_SEEK_TITLES) continue;
    const id = `${f.kind}|${f.key}`;
    const row: SeekFacet = {
      id, kind: f.kind, key: f.key, label: f.label, mainId: facetId, facetIds: [facetId], weight: beta, times: plain.times, titles: plain.titles, media: [...plain.media].sort(),
      ...(f.kind !== 'tag' && f.kind !== 'ip' && f.role ? { role: f.role } : {}),
      ...(f.kind === 'tag' ? { category: categoryOf(f) } : {}),
    };
    const held = byEntry.get(id);
    if (!held) { byEntry.set(id, row); continue; }
    // One person in two roles is one entry: the stronger role speaks, and a title in either role counts.
    const main = row.weight > held.weight ? row : held;
    byEntry.set(id, { ...main, facetIds: [...held.facetIds, facetId] });
  }
  return [...byEntry.values()].sort((a, b) => b.weight - a.weight || b.titles - a.titles || (a.id < b.id ? -1 : 1));
}

/**
 * One facet your picks carry clearly more often than the baseline says they
 * would, whether or not the model gives it a weight of its own. The
 * recommendation label (lib/recommend.ts) counts the plain ratio where the
 * model gives none: of several facets that travel together the model weighs
 * one (Studio Ghibli, not Hayao Miyazaki at 17 times), which suits a list of
 * habits and is too harsh for a label on a person's own page (Nils, 2026-11-28).
 *
 * A row is `[facet id, name, times, titles, weighed by the model, a tag's category]`:
 * kept as a list of small arrays, since a library has a few thousand of them.
 */
export type PickRatio = [id: string, label: string, times: number, titles: number, sought: 0 | 1, category?: string];

/**
 * Every facet on `MIN_SEEK_TITLES` of your picks or more that they carry at
 * `MIN_SEEK_TIMES` the average or more. Times to one decimal, which is what
 * the label was balanced on (docs/decisions.md, 2026-11-28), so 1.46 counts
 * as 1.5 here while the model's own list (`seekFacets`) goes by the unrounded
 * number. A person's or a studio's role is listed at any ratio: the label
 * speaks for the role you picked them in most, and has to know which that is.
 */
export function pickRatios(
  model: PullModel, named: ReadonlyMap<string, ScoreFacet>,
  categoryOf: (f: ScoreFacet) => string | undefined = (f) => f.category,
): PickRatio[] {
  const out: PickRatio[] = [];
  for (const [facetId, f] of named) {
    const plain = timesAverage(model, facetId);
    if (!plain || plain.titles < MIN_SEEK_TITLES) continue;
    const times = Math.round(plain.times * 10) / 10;
    if (times < MIN_SEEK_TIMES && f.kind !== 'person' && f.kind !== 'company') continue;
    const sought = (model.beta.get(facetId) ?? 0) > 0 && plain.times >= MIN_SEEK_TIMES ? 1 : 0;
    const row: PickRatio = [facetId, f.label, times, plain.titles, sought];
    const category = f.kind === 'tag' ? categoryOf(f) : undefined;
    if (category) row.push(category);
    out.push(row);
  }
  return out;
}

/**
 * The list as the device keeps it between starts, so the screens open on it
 * without reading a single title. Raise the version with any change to what
 * `seekFacets` or `pickRatios` list, or what a row of either holds.
 */
export const SEEK_LIST_VERSION = 3; // 3: a tag's name is in title case (lib/tagLabel.ts, 0.3.86)
export interface SeekList { v: number; facets: SeekFacet[]; ratios: PickRatio[]; picks: number; baseline: number }

const KINDS = new Set(['tag', 'person', 'company', 'ip']);

/** A kept list read back, or null when it is not one (another version, a damaged row). */
export function parseSeekList(v: unknown): SeekList | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Partial<SeekList>;
  if (o.v !== SEEK_LIST_VERSION || typeof o.picks !== 'number' || typeof o.baseline !== 'number' || !Array.isArray(o.facets) || !Array.isArray(o.ratios)) return null;
  const whole = (f: Partial<SeekFacet> | null) => !!f && typeof f.id === 'string' && KINDS.has(f.kind as string) && typeof f.key === 'string' && typeof f.label === 'string' && typeof f.mainId === 'string'
    && Array.isArray(f.facetIds) && f.facetIds.every((x) => typeof x === 'string') && Array.isArray(f.media)
    && typeof f.weight === 'number' && typeof f.times === 'number' && typeof f.titles === 'number';
  const ratio = (r: unknown) => Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'string' && typeof r[2] === 'number' && typeof r[3] === 'number'
    && (r[4] === 0 || r[4] === 1) && (r[5] === undefined || typeof r[5] === 'string');
  return o.facets.every(whole) && o.ratios.every(ratio) ? { v: o.v, facets: o.facets, ratios: o.ratios, picks: o.picks, baseline: o.baseline } : null;
}

/** Where a thing you seek out has its page. */
export const seekHref = (f: Pick<SeekFacet, 'kind' | 'key'>): string =>
  `/${f.kind === 'company' ? 'studio' : f.kind === 'ip' ? 'franchise' : f.kind}/${keyToSlug(f.key)}`;

// ── The rails ────────────────────────────────────────────────────────────────

/** Fewer titles than this is not a rail. */
export const MIN_SEEK_RAIL = 4;
/** At most this many "Because you seek out" rails on the page. */
export const MAX_SEEK_RAILS = 12;
/** At most this many of them about one kind of thing, when another kind runs short of rails. */
export const MAX_RAILS_PER_KIND = 5;
/** A person's, studio's or tag's rail this much made of one recommended franchise becomes that franchise's rail. */
export const FRANCHISE_COVERS = 0.75;
/**
 * The kinds take turns, in this order: a tag, a person, a studio, a franchise,
 * then the next strongest of each. By weight alone the page was franchises to
 * the last rail: one you have been through whole is the model's surest facet
 * (measured on the public catalog, 2026-11-26: 38 of the 45 strongest), and it
 * is also the rail with the least left to recommend.
 */
const KIND_TURNS: SeekFacet['kind'][] = ['tag', 'person', 'company', 'ip'];

/** What a rail needs of the facet it is made from: what to call it apart, its kind (the kinds take turns) and the facet ids a title must carry one of. */
export interface RailFacet { id: string; kind: SeekFacet['kind']; facetIds: string[] }

export interface SeekRail<T, F extends RailFacet = SeekFacet> { facet: F; items: T[] }

/**
 * The page's rails: for each thing you seek out, the titles carrying it that
 * you have not been through. The kinds take turns (`KIND_TURNS`), each giving
 * its strongest facet that still makes a rail.
 *
 * The facet picks, the score gates: a title your Fandex Score puts below your
 * usual is never a recommendation (docs/decisions.md, 2026-10-17), and one the
 * score cannot speak about is left out with it. Since 0.3.72 a rail holds only
 * titles in the score's high band (the green ones) wherever it has enough of
 * them; one short of them is topped up to `MIN_SEEK_RAIL` with the best of the
 * usual band, and no further. Within a rail the titles go
 * best match first and each media type gets an even share, as on Home
 * (`balanceByType`), so a tag that is mostly games does not make a rail that
 * is all games. A title sits in the first rail that claims it and in no other.
 *
 * A person's, studio's or tag's rail that is at least `FRANCHISE_COVERS` one
 * recommended franchise (counted over every title it could show, not the
 * day's window) gives its slot to that franchise's rail, and comes back on its
 * next turn with what lies outside it (since 2026-12-06: "Because you like
 * Satoshi Tajiri" was the Pokémon rail under another name).
 *
 * At most `MAX_SEEK_RAILS`, `MAX_RAILS_PER_KIND` of one kind. Discovery scrolls
 * on without either limit through `railFeed`, which builds the same rails in
 * the same order, as far down as the reader goes.
 */
export function seekRails<T extends { id: string | null; type: string }, F extends RailFacet = SeekFacet>(input: RailInput<T, F>): SeekRail<T, F>[] {
  return railFeed({ ...input, perKind: MAX_RAILS_PER_KIND }).upTo(MAX_SEEK_RAILS);
}

export interface RailInput<T, F extends RailFacet> {
  /** Strongest first: a kind's turn takes its first facet still waiting. */
  facets: F[];
  /** The titles carrying a facet id, by catalog id (the facet index, lib/related.ts). */
  carriers: (facetId: string) => readonly string[];
  /** A catalog id's card, when it may be recommended: not in your library, not a DLC or pack. */
  card: (id: string) => T | undefined;
  scoreOf: (id: string) => { score: number; band: ScoreBand } | undefined;
  hidden?: ReadonlySet<string>;
  wishlisted?: ReadonlySet<string>;
  /** The media types on screen. Every type when absent. */
  types?: readonly string[];
  /**
   * Whether a title may sit in a rail at all, beyond the rules above. The one
   * place a narrowing of the whole page goes (a mood, a length), so a rail is
   * still made only of what passes and a facet with too little left makes none.
   */
  accept?: (card: T) => boolean;
  /** At most this many rails of one kind. No limit when absent. */
  perKind?: number;
  day?: string;
}

/** The rails, built only as far as somebody scrolls. */
export interface RailFeed<T, F extends RailFacet> {
  /** The first `n` rails, building more only where fewer are built. The same call again builds nothing. */
  upTo(n: number): SeekRail<T, F>[];
  /** Every facet has had its turn: no rail follows the ones built. */
  readonly exhausted: boolean;
}

/** `seekRails` without an end: each rail is built when it is first asked for. Same input, same rails, same order. */
export function railFeed<T extends { id: string | null; type: string }, F extends RailFacet = SeekFacet>(input: RailInput<T, F>): RailFeed<T, F> {
  const day = input.day ?? dayISO();
  const perKindCap = input.perKind ?? Infinity;
  const taken = new Set<string>();
  /** Every title a facet's rail was picked from on its last try, before the day's window: what it is about does not change daily. */
  const candidatesOf = new Map<string, T[]>();
  /** The rail a facet makes of what no earlier rail took, or null when that is too little to be one. */
  const railOf = (facet: F): T[] | null => {
    const seen = new Set<string>();
    const ranked: { card: T; score: number; high: boolean }[] = [];
    for (const facetId of facet.facetIds) {
      for (const id of input.carriers(facetId)) {
        if (seen.has(id) || taken.has(id) || input.hidden?.has(id)) continue;
        seen.add(id);
        const card = input.card(id);
        if (!card || (input.types && !input.types.includes(card.type)) || (input.accept && !input.accept(card))) continue;
        const match = input.scoreOf(id);
        if (!match || match.band === 'low') continue;
        ranked.push({ card, score: match.score, high: match.band === 'high' });
      }
    }
    ranked.sort((a, b) => b.score - a.score);
    // What you already wishlisted may be here, a couple to a rail: confirmation, not the rail (Home's rule).
    let kept = 0;
    const allowed = ranked.filter((r) => !(r.card.id && input.wishlisted?.has(r.card.id)) || kept++ < MAX_WISHLISTED);
    // Green-scored titles only, wherever there are enough of them (Nils, 2026-11-29: "plenty below average").
    // A rail short of them is topped up to its minimum with the best of the rest, and no further.
    const high = allowed.filter((r) => r.high);
    const capped = (high.length >= MIN_SEEK_RAIL ? high : [...high, ...allowed.filter((r) => !r.high).slice(0, MIN_SEEK_RAIL - high.length)]).map((r) => r.card);
    candidatesOf.set(facet.id, capped);
    const items = balanceByType(capped, RAIL_SIZE, `seek:${facet.id}`, Math.floor(Date.parse(day) / 86_400_000)); // daily: one slot a day
    return items.length < MIN_SEEK_RAIL ? null : items;
  };

  // Each kind's facets in the order given, strongest first.
  const waiting = new Map<string, F[]>(KIND_TURNS.map((k) => [k, input.facets.filter((f) => f.kind === k)]));
  const perKind = new Map<string, number>();
  const rails: SeekRail<T, F>[] = [];

  // A franchise's titles, asked once each.
  const franchiseSets = new Map<string, ReadonlySet<string>>();
  const carriesFranchise = (franchise: F, id: string) => {
    let set = franchiseSets.get(franchise.id);
    if (!set) {
      set = new Set(franchise.facetIds.flatMap((f) => input.carriers(f)));
      franchiseSets.set(franchise.id, set);
    }
    return set.has(id);
  };
  /**
   * The recommended franchise a rail is really about: one still waiting that
   * carries at least FRANCHISE_COVERS of its titles. "Because you like Satoshi
   * Tajiri" made of Pokémon titles is the Pokémon rail under another name, and
   * since a person takes its turn before a franchise, the Pokémon rail was
   * then left too little to be one (Nils, 2026-12-06).
   */
  const franchiseOf = (facet: F): F | null => {
    if (facet.kind === 'ip' || (perKind.get('ip') ?? 0) >= perKindCap) return null;
    const ids = (candidatesOf.get(facet.id) ?? []).map((c) => c.id).filter((id): id is string => !!id);
    for (const franchise of waiting.get('ip') as F[]) {
      const carried = ids.filter((id) => carriesFranchise(franchise, id)).length;
      if (carried >= ids.length * FRANCHISE_COVERS) return franchise;
    }
    return null;
  };

  /** This kind's turn: its next facet that makes a rail. One that does not is passed over for good. */
  const turnOf = (kind: SeekFacet['kind']): SeekRail<T, F> | null => {
    if ((perKind.get(kind) ?? 0) >= perKindCap) return null;
    const queue = waiting.get(kind) as F[];
    for (let facet = queue.shift(); facet; facet = queue.shift()) {
      let items = railOf(facet);
      if (!items) continue;
      // The franchise takes the slot, and the facet that found it waits for its next turn,
      // when what is left of it (anything outside the franchise) may still make a rail.
      const franchise = franchiseOf(facet);
      if (franchise) {
        const ips = waiting.get('ip') as F[];
        ips.splice(ips.indexOf(franchise), 1);
        const own = railOf(franchise);
        if (own) {
          queue.unshift(facet);
          facet = franchise;
          items = own;
        }
      }
      for (const c of items) if (c.id) taken.add(c.id);
      perKind.set(facet.kind, (perKind.get(facet.kind) ?? 0) + 1);
      return { facet, items };
    }
    return null;
  };

  // The kinds take turns; a full round of turns that adds nothing is the end.
  let turn = 0;
  let exhausted = false;
  const step = () => {
    for (let idle = 0; idle < KIND_TURNS.length; idle++) {
      const kind = KIND_TURNS[turn];
      turn = (turn + 1) % KIND_TURNS.length;
      const rail = turnOf(kind);
      if (rail) { rails.push(rail); return; }
    }
    exhausted = true;
  };
  return {
    upTo(n) {
      while (rails.length < n && !exhausted) step();
      return rails.slice(0, n);
    },
    get exhausted() { return exhausted; },
  };
}
