// What Home's rails are made from.
//
// The site built them on the server once a day (src/lib/homeSnapshot.ts): real
// trending endpoints for "Popular right now", the calendar's ranked month
// candidates for "Upcoming", and the taste model over those candidates for
// "Recommended for you". Here:
//
//   Popular right now   TMDB's trending films and shows this week, asked from
//                       the device, and the games out in the last sixty days,
//                       most rated first (/v1/browse/games?window=recent), as
//                       the site's trendingPool. Since 2026-10-15; before, it
//                       was recent releases, which is still the fallback when
//                       none of those answers.
//   Upcoming            what is still to come over three months, soonest first
//   Recommended         the upcoming titles your taste scores a strong match
//                       (the green band, the one the badge colours), best first
//
// The rotation is the site's own (src/lib/dailyRotation.ts): a rail is the
// same all day and different tomorrow, with its top three kept.

import type { SQLiteDatabase } from 'expo-sqlite';
import { dayISO, rotateRail, rotateRailFresh, rotationSlot, seedFor } from '@/lib/dailyRotation';
import { tagKey } from '@/lib/facets';
import { boardgamesOn } from '~/lib/features';
import { api, type CalendarCard, type HomeAnswer, type LookupResult } from '~/lib/api';
import type { CardItem } from '~/lib/cards';
import { currentMonth, shiftMonth, todayIso } from '~/lib/dates';
import { readKept, writeKept } from '~/lib/keptAnswer';
import { tmdbTrending } from '~/lib/tmdb';
import type { ScoreBand, ScoreFacet } from '~/lib/fandexScore';

export const RAIL_SIZE = 15;
/** How long Home waits for the books and board games trending lists before drawing without them. */
export const TRENDING_WAIT_MS = 2500;

/** A calendar card, as a poster card, with the genres the taste model can read. */
export interface FeedCard extends CardItem { genres: string[] }

export interface HomeFeed {
  trending: FeedCard[];
  upcoming: FeedCard[];
  /** Every upcoming candidate, unranked: what "Recommended for you" is chosen from. */
  candidates: FeedCard[];
}

/**
 * A title the catalog holds: its id, and its slug so the card links
 * /{type}/{slug}. Without the slug every held card linked /item/{id} (SM80).
 */
export interface Held { id: string; slug: string | null }

const cardKey = (c: CalendarCard) => `${c.source}:${c.type}:${c.sourceId}`;

export function toCard(c: CalendarCard, held: Map<string, Held>): FeedCard {
  const key = cardKey(c);
  return {
    key, id: held.get(key)?.id ?? null, slug: held.get(key)?.slug ?? null, source: c.source, sourceId: c.sourceId, type: c.type, title: c.title,
    releaseDate: c.releaseDate, posterUrl: c.posterUrl, genres: c.genres ?? [],
    communityScore: c.voteAverage != null && c.voteCount > 0 ? Math.round(c.voteAverage * 10) : null,
    communityVotes: c.voteCount,
  };
}

/** The genres as the facets the score is computed from. A calendar card carries nothing finer. */
export function genreFacets(genres: string[]): ScoreFacet[] {
  return genres.map((g) => ({ kind: 'tag' as const, key: tagKey(g), label: g })).filter((f) => f.key);
}

/** At most this many refs per facets lookup: the Worker's `LOOKUP_FACETS_MAX`. */
export const LOOKUP_FACETS_MAX = 300;

// ── The facets of titles the server holds and the copy does not ─────────────
//
// Kept on the device for three days (since 2026-12-13): the calendar, Home and
// Search name the same few hundred titles on every visit, and each visit asked
// the server for the same two kilobytes a title again. Three days, because a
// title not out yet gains tags as its release nears and is refreshed daily on
// the server. They are the same for everybody, so they are kept like any
// shared answer (lib/keptAnswer.ts) and a sign-out leaves them.
const HELD_FACETS_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const HELD_FACETS_MAX = 600;
const HELD_FACETS_NAME = 'held_facets';
const heldFacets = new Map<string, { at: number; facets: ScoreFacet[] }>();
let heldFacetsDb: SQLiteDatabase | null = null;
let heldFacetsSave: ReturnType<typeof setTimeout> | null = null;

/** Where the kept facets live. Called once at start (lib/ScoreProvider.tsx); what was kept is read back. */
export async function keepHeldFacetsIn(db: SQLiteDatabase): Promise<void> {
  if (heldFacetsDb === db) return;
  heldFacetsDb = db;
  const kept = await readKept<[string, number, ScoreFacet[]][]>(db, HELD_FACETS_NAME, 'v1', 30 * 24 * 60 * 60 * 1000);
  const now = Date.now();
  for (const [key, at, facets] of kept?.value ?? []) {
    if (now - at < HELD_FACETS_AGE_MS && Array.isArray(facets) && !heldFacets.has(key)) heldFacets.set(key, { at, facets });
  }
}

/** For a test: nothing kept. */
export function forgetHeldFacets(): void {
  heldFacets.clear();
  heldFacetsDb = null;
  if (heldFacetsSave) clearTimeout(heldFacetsSave);
  heldFacetsSave = null;
}

function saveHeldFacetsSoon(): void {
  const db = heldFacetsDb;
  if (!db || heldFacetsSave) return;
  heldFacetsSave = setTimeout(() => {
    heldFacetsSave = null;
    // The newest, up to the cap: an old one is nearly due again anyway.
    const rows = [...heldFacets].sort((a, b) => b[1].at - a[1].at).slice(0, HELD_FACETS_MAX).map(([key, v]) => [key, v.at, v.facets] as [string, number, ScoreFacet[]]);
    void writeKept(db, HELD_FACETS_NAME, 'v1', rows);
  }, 2000);
}

/**
 * Fandex's full facets for the cards it holds that the device's catalog copy
 * lacks, written onto each card (`CardItem.heldFacets`), so such a card is scored
 * as its page is. A card's genres score nothing since genres weigh 0, and
 * every popular title outside the pool showed no number (The Remarried
 * Empress, Nils, 2026-11-07). Only those cards are asked for: the copy holds
 * most, and a title's facets are about 2 KB. A failure leaves the cards as
 * they were.
 */
export async function attachFacets(
  cards: CardItem[],
  inCopy: (ids: string[]) => Promise<Set<string>>,
  ask: (refs: { source: string; type: CardItem['type']; id: string }[]) => Promise<{ found: { source: string; type: string; id: string; facets?: ScoreFacet[] | null }[] }> = api.lookupFacets,
): Promise<void> {
  const refKey = (source: string, type: string, id: string) => `${source}:${type}:${id}`;
  const held = cards.filter((c) => c.id && c.source && c.sourceId && !c.heldFacets);
  if (!held.length) return;
  try {
    const have = await inCopy([...new Set(held.map((c) => c.id as string))]);
    const want = held.filter((c) => !have.has(c.id as string));
    const refs = new Map<string, { source: string; type: CardItem['type']; id: string }>();
    for (const c of want) refs.set(refKey(c.source as string, c.type, c.sourceId as string), { source: c.source as string, type: c.type, id: c.sourceId as string });
    const facets = new Map<string, ScoreFacet[]>();
    // What the device kept is not asked for again.
    const now = Date.now();
    for (const key of [...refs.keys()]) {
      const kept = heldFacets.get(key);
      if (kept && now - kept.at < HELD_FACETS_AGE_MS) { facets.set(key, kept.facets); refs.delete(key); }
    }
    const list = [...refs.values()];
    for (let i = 0; i < list.length; i += LOOKUP_FACETS_MAX) {
      const res = await ask(list.slice(i, i + LOOKUP_FACETS_MAX));
      for (const f of res.found) {
        if (!Array.isArray(f.facets) || !f.facets.length) continue;
        const key = refKey(f.source, f.type, f.id);
        facets.set(key, f.facets);
        heldFacets.set(key, { at: now, facets: f.facets });
      }
    }
    if (list.length) saveHeldFacetsSoon();
    for (const c of want) {
      const f = facets.get(refKey(c.source as string, c.type, c.sourceId as string));
      if (f) c.heldFacets = f;
    }
  } catch { /* the cards keep their genres */ }
}

/** At most this many refs per lookup: the Worker's `LOOKUP_MAX`. */
export const LOOKUP_MAX = 2000;
/** Titles a page may ask Fandex to hold: the Worker's `WANT_PER_CALL`. */
export const WANT_TOP = 20;

/**
 * Which of these provider cards Fandex holds, written onto each: its id and
 * slug, and, with `inCopy`, the stored facets of the ones the device's catalog
 * copy lacks (`attachFacets`). The one lookup for every page that merges
 * provider cards, so a held title is scored from the facets its own page reads
 * wherever it shows. A tag page did its own lookup without the facets and
 * estimated instead, from the page's tag and the card's subjects: The Windup
 * Girl read 84 on the steampunk page and 76 on its own (Nils, 2026-11-26).
 * Cards past the lookup's limit stay unheld, and a failed lookup leaves every
 * card as it was: they still open, they just do not know your state.
 */
export async function holdCards(
  cards: CardItem[],
  inCopy?: (ids: string[]) => Promise<Set<string>>,
  ask: Pick<typeof api, 'lookup' | 'lookupFacets'> = api,
  /**
   * The page's best known cards, which it would like Fandex to hold (a person's or a studio's page,
   * `WANT_TOP`). They ride on the lookup; the Worker leaves out the ones it holds.
   */
  want?: CardItem[],
): Promise<void> {
  const refKey = (source: string, type: string, id: string) => `${source}:${type}:${id}`;
  const asked = cards.filter((c) => c.source && c.sourceId).slice(0, LOOKUP_MAX);
  if (!asked.length) return;
  const refOf = (c: CardItem) => ({ source: c.source as string, type: c.type, id: c.sourceId as string });
  // A card that already carries its id (its list came with them) is not asked about again.
  const unknown = asked.filter((c) => !c.id);
  if (unknown.length) try {
    const res = await ask.lookup(unknown.map(refOf), want?.filter((c) => !c.id && c.source && c.sourceId).slice(0, WANT_TOP).map(refOf));
    const held = new Map(res.found.map((f) => [refKey(f.source, f.type, f.id), f]));
    for (const c of unknown) {
      const f = held.get(refKey(c.source as string, c.type, c.sourceId as string));
      if (f) { c.id = f.mediaItemId; c.slug = f.slug ?? null; }
    }
  } catch { return; }
  if (inCopy) await attachFacets(asked, inCopy, (refs) => ask.lookupFacets(refs));
}

/** A card's facets for the score: Fandex's own when it sent them, else its genres. */
export const cardFacets = (c: { heldFacets?: ScoreFacet[]; genres?: string[] }): ScoreFacet[] => c.heldFacets ?? genreFacets(c.genres ?? []);

/**
 * Which of these the catalog already holds, as card key to catalog id, so a
 * card can show your bookmark and your real score. One request, and it never
 * makes the Worker fetch. A failure is an empty answer: the cards still open.
 */
export async function lookupHeld(cards: CalendarCard[], known?: LookupResult['found']): Promise<Map<string, Held>> {
  const held = new Map<string, Held>();
  // The list came with its ids (a calendar month, Home's answer, since 2026-12-13): nothing to ask.
  if (known) {
    for (const f of known) held.set(`${f.source}:${f.type}:${f.id}`, { id: f.mediaItemId, slug: f.slug ?? null });
    return held;
  }
  if (!cards.length) return held;
  try {
    const res = await api.lookup(cards.map((c) => ({ source: c.source, type: c.type, id: c.sourceId })));
    for (const f of res.found) held.set(`${f.source}:${f.type}:${f.id}`, { id: f.mediaItemId, slug: f.slug ?? null });
  } catch { /* they just do not know your state */ }
  return held;
}

/**
 * The trending pool: each source in its own order, taken in turn (a film, a
 * show, a game, a book, a board game) so no one source fills the rail. The site ranked across
 * sources by each one's median (popularMonth.ts); taking turns is the same
 * idea without a number the three do not share. Null when nothing answered.
 */
async function trendingPool(region: string, home?: Promise<HomeAnswer | null>): Promise<{ cards: FeedCard[] | null; late: boolean }> {
  const settle = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[]);
  // A source slower than this is left out of the rail, and the feed is then not
  // kept (`late`), so the next start asks again. Open Library's trending takes
  // 2.5 to 6.5 s whenever the Worker's edge cache is cold, and the whole of
  // Home waited for it: every rail, on the site and in the app (2026-12-05).
  // The request goes on behind, and its answer fills the edge cache.
  let late = false;
  const inTime = <T,>(p: Promise<T[]>) => Promise.race([
    settle(p),
    new Promise<T[]>((resolve) => setTimeout(() => { late = true; resolve([]); }, TRENDING_WAIT_MS)),
  ]);
  // A list Home's one answer carries is not asked for again (worker/src/home.ts); one it lacks is, as before.
  const given = home ? home.then((h) => h?.lists ?? null) : Promise.resolve(null);
  const orAsk = <T,>(name: 'films1' | 'films2' | 'shows' | 'games', ask: () => Promise<T[]>): Promise<T[]> =>
    given.then((lists) => (lists?.[name]?.length ? (lists[name] as unknown as T[]) : settle(ask())));
  const [films1, films2, shows, games, books, boardgames] = await Promise.all([
    orAsk('films1', () => tmdbTrending('movie', 1)), orAsk('films2', () => tmdbTrending('movie', 2)), orAsk('shows', () => tmdbTrending('show', 1)),
    orAsk('games', () => api.browseGames(1, 'recent').then((r) => r.results.filter((g) => g.posterUrl))),
    // Open Library's weekly trending and BGG's hot list (2026-10-17). Board games
    // answer "not switched on" without a BGG token: an empty list, as a failure is.
    inTime(api.browseShelf('books', region).then((r) => r.results.filter((b) => b.posterUrl))),
    inTime(boardgamesOn().then((on) => (on ? api.browseShelf('boardgames').then((r) => r.results.filter((b) => b.posterUrl)) : []))),
  ]);
  const lists: { source: string; sourceId: string; type: CardItem['type']; title: string; releaseDate: string | null; posterUrl: string | null; votes: number; score?: number | null; rating?: number | null; genres?: string[] }[][] =
    [[...films1, ...films2], shows, games, books, boardgames];
  if (lists.every((l) => !l.length)) return { cards: null, late };
  const out: FeedCard[] = [];
  const seen = new Set<string>();
  for (let i = 0; lists.some((l) => i < l.length); i++) {
    for (const list of lists) {
      const c = list[i];
      if (!c) continue;
      const key = `${c.source}:${c.type}:${c.sourceId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        key, id: null, source: c.source, sourceId: c.sourceId, type: c.type, title: c.title,
        releaseDate: c.releaseDate, posterUrl: c.posterUrl, genres: c.genres ?? [],
        communityScore: c.score ?? c.rating ?? null, communityVotes: c.votes,
      });
    }
  }
  // Ids only: the facets are asked for once, with the upcoming cards (`loadHomeFeed`).
  // The one answer names the held ones among its own lists; only the rest (books, board games) are asked about.
  const known = (await (home ?? Promise.resolve(null)))?.held;
  if (known) {
    const byKey = new Map(known.map((f) => [`${f.source}:${f.type}:${f.id}`, f]));
    for (const c of out) {
      const f = byKey.get(c.key);
      if (f) { c.id = f.mediaItemId; c.slug = f.slug ?? null; }
    }
    const fromLists = new Set(['tmdb', 'igdb']);
    await holdCards(out.filter((c) => !c.id && !fromLists.has(c.source as string)));
  } else {
    await holdCards(out);
  }
  return { cards: out, late };
}

let cached: { at: number; tag: string; feed: HomeFeed } | null = null;
/**
 * How long one answer serves, in memory and on the device (lib/keptAnswer.ts).
 * The rails are the same all day by design (the rotation's seed is the day),
 * and the months behind them are rebuilt by the Worker a few times a day, so
 * three hours loses nothing a person sees. Ten minutes in memory only meant
 * every cold start asked for all of it again: eight or nine requests.
 */
export const HOME_FEED_TTL_MS = 3 * 60 * 60 * 1000;
/** One kept answer per country: a start often loads Home for the device's country and then for the account's. */
const homeFeedKept = (region: string) => 'home_feed:' + region;

/**
 * `inCopy`: which of these ids the device's catalog copy holds; with it, the cards it lacks get Fandex's facets (`attachFacets`).
 * `db`: where the answer is kept across starts. Nothing in it is the account's: popular and upcoming titles for a country.
 */
export async function loadHomeFeed(region: string, inCopy?: (ids: string[]) => Promise<Set<string>>, db?: SQLiteDatabase): Promise<HomeFeed> {
  // A new day is a new feed: what is "upcoming" and the rails' rotation both turn at midnight.
  const tag = `${region}|${dayISO()}|${todayIso()}`;
  if (cached && cached.tag === tag && Date.now() - cached.at < HOME_FEED_TTL_MS) return cached.feed;
  if (db) {
    const kept = await readKept<HomeFeed>(db, homeFeedKept(region), tag, HOME_FEED_TTL_MS);
    if (kept) {
      cached = { at: kept.at, tag, feed: kept.value };
      return kept.value;
    }
  }

  const now = currentMonth();
  const months = [shiftMonth(now, -1), now, shiftMonth(now, 1), shiftMonth(now, 2)];
  // A month that fails is a shorter rail, not an empty home page.
  // One request for the four months, the popular lists and which of their cards are held
  // (worker/src/home.ts). Whatever it lacks, or all of it when it fails, is asked for as before.
  const home = api.home(now, region).catch(() => null);
  const trendingAsked = trendingPool(region, home);
  const one = await home;
  const answers = await Promise.all(months.map((m) => {
    const stored = one?.months?.[m];
    return stored ? Promise.resolve({ data: stored.data }) : api.calendar(m, region).catch(() => null);
  }));
  if (answers.every((a) => a === null)) throw new Error('The calendar did not answer');

  const today = todayIso();
  const byMonth = answers.map((a, i) => (a?.data.items ?? []).filter((c) => c.releaseDate?.startsWith(months[i])));
  const seen = new Set<string>();
  const unique = (list: CalendarCard[]) => list.filter((c) => (seen.has(cardKey(c)) ? false : (seen.add(cardKey(c)), true)));

  // This month before last month, each in the rank the Worker gave it.
  const released = unique([...byMonth[1], ...byMonth[0]].filter((c) => (c.releaseDate as string) <= today));
  seen.clear();
  const future = unique([...byMonth[1], ...byMonth[2], ...byMonth[3]].filter((c) => (c.releaseDate as string) > today));

  // With the one answer every month's held cards are known. A month it lacked came with its own (`held` on a calendar month).
  const knownHeld = one?.held ? [...one.held, ...answers.flatMap((a) => (a && 'held' in a && Array.isArray(a.held) ? a.held : []))] : undefined;
  const held = await lookupHeld([...released, ...future], knownHeld);

  const day = dayISO();
  const candidates = future.map((c) => toCard(c, held));
  const upcoming = upcomingRail(candidates);
  const pool = await trendingAsked;
  const trending = rotateRail(pool.cards ?? released.map((c) => toCard(c, held)), RAIL_SIZE, seedFor('trending', day));
  if (inCopy) await attachFacets([...trending, ...candidates], inCopy);

  const feed = { trending, upcoming, candidates };
  // A feed drawn without a late source is kept in memory ten minutes (a second
  // screen asking reuses it) and never on the device: the next start asks again.
  if (pool.late) {
    cached = { at: Date.now() - HOME_FEED_TTL_MS + 10 * 60 * 1000, tag, feed };
    return feed;
  }
  cached = { at: Date.now(), tag, feed };
  if (db) await writeKept(db, homeFeedKept(region), tag, feed);
  return feed;
}

/** At most this many of your own new seasons in one Upcoming rail; the rest of it is what is popular. */
export const MAX_OWN_UPCOMING = 7;

const soonestFirst = (a: CardItem, b: CardItem) => ((a.releaseDate as string) < (b.releaseDate as string) ? -1 : 1);

/**
 * Today's Upcoming rail out of the calendar's candidates: an even share of
 * each type the viewer is looking at, soonest first. `own` is the new seasons
 * of shows you are caught up on (lib/seasonPremieres.ts, Nils 2026-11-07:
 * Rings of Power's season 3 belongs here): they are always in, the soonest
 * first, up to MAX_OWN_UPCOMING, and the popular titles fill the rest.
 */
export function upcomingRail(candidates: FeedCard[], types?: readonly string[], own: FeedCard[] = []): FeedCard[] {
  const keep = (c: FeedCard) => !types || types.includes(c.type);
  const mine = own.filter(keep).sort(soonestFirst).slice(0, MAX_OWN_UPCOMING);
  return [...mine, ...balanceByType(candidates.filter(keep), RAIL_SIZE - mine.length, 'upcoming')].sort(soonestFirst);
}

/** A title the rail may recommend: a calendar card, or a row of the catalog copy. */
export type Candidate = CardItem & { genres?: string[] };

/**
 * The candidates your taste scores a strong match, best first, as today's rail.
 * Strong is the badge's green band (`FandexScore.band`, the margin over your
 * average for the medium that colours a score on every card): a rail called
 * "Recommended" must not carry a title it would paint orange (Nils, 2026-10-17).
 *
 * `tiers` come in the order they should fill the rail: what is still to come
 * first, then what is recent, then the rest of the catalog. The next three
 * months of the calendar alone left one green card (Nils, same day: "it should
 * find the right items to show"), so the catalog copy on the device is a
 * candidate too, scored with its full facets. A title in two tiers counts in
 * the first. `center` is your average; null means there is no taste profile,
 * and nothing is recommended.
 */
/** At most this many titles you already wishlisted in one Recommended rail (Nils, 2026-10-23). */
export const MAX_WISHLISTED = 2;

/** What `recommend` asks of a candidate: the number that ranks it, and the band that colours it on its card (`high` is what the rail carries). */
export type Scored = { score: number; band: ScoreBand };

export function recommend<T extends Candidate>(
  tiers: T[][], scoreOf: (c: T) => Scored | null, skip: (c: T) => boolean, center: number | null,
  /** The media types the rail may hold, each given an even share. Everything when absent. */
  types?: readonly string[],
  /** Titles on your wishlist: they may be recommended, `MAX_WISHLISTED` to a rail. */
  wishlisted: (c: T) => boolean = () => false,
  /** How many titles the rail holds: Home's fifteen, or more on the Recommendations page. */
  size = RAIL_SIZE,
): (T & { fandexScore: number })[] {
  if (center == null) return [];
  const seen = new Set<string>();
  const ranked: (T & { fandexScore: number })[] = [];
  for (const tier of tiers) {
    const strong = tier
      .filter((c) => {
        const key = c.id ?? c.key;
        if (seen.has(key) || skip(c) || (types && !types.includes(c.type))) return false;
        seen.add(key);
        return true;
      })
      .map((c): T & { fandexScore: number | null; match: Scored | null } => { const s = scoreOf(c); return { ...c, fandexScore: s?.score ?? null, match: s }; })
      .filter((c): c is T & { fandexScore: number; match: Scored } => c.match?.band === 'high')
      .sort((a, b) => b.fandexScore - a.fandexScore);
    ranked.push(...strong);
  }
  let kept = 0;
  const capped = ranked.filter((c) => !wishlisted(c) || kept++ < MAX_WISHLISTED);
  return balanceByType(capped, size, 'recommendation');
}

/**
 * A rail with an even share of each media type in `ranked` (Nils, 2026-10-18:
 * Recommended "is now flooded with games"; books were in neither rail). Each
 * type's titles are rotated out of its own ranking, so a type with a hundred
 * green games and one with three books each get their share of the fifteen,
 * and a type that runs out leaves its slots to the others. The types are
 * dealt in turn, so the first cards on screen are one of each.
 *
 * Nothing is pinned, and the hand changes every six hours (`rotateRailFresh`,
 * `slot`). Each type's best title used to lead its share every day, and the
 * types were dealt in the same order, so the first two cards of Recommended
 * were the same two titles for weeks (Metro 2039 and 3 Body Problem, Nils,
 * 2026-12-05). The type that leads takes turns too.
 */
export function balanceByType<T extends { type: string }>(ranked: T[], size: number, railName: string, slot = rotationSlot()): T[] {
  const byType = new Map<string, T[]>();
  for (const c of ranked) {
    const list = byType.get(c.type);
    if (list) list.push(c); else byType.set(c.type, [c]);
  }
  const hand = (list: T[], n: number, ...seed: string[]) => rotateRailFresh(list, n, (epoch) => seedFor(railName, ...seed, epoch), slot, { keepTop: 0 });
  if (byType.size < 2) return hand(ranked, size);
  // Shares: an even split, with what a short type cannot use handed on.
  const share = new Map<string, number>();
  let left = size;
  let open = [...byType.entries()].sort((a, b) => a[1].length - b[1].length);
  while (open.length && left > 0) {
    const each = Math.ceil(left / open.length);
    const [type, list] = open[0];
    const take = Math.min(each, list.length);
    share.set(type, take);
    left -= take;
    open = open.slice(1);
  }
  const picked = new Map<string, T[]>();
  for (const [type, list] of byType) picked.set(type, hand(list, share.get(type) ?? 0, type));
  const out: T[] = [];
  const keys = [...byType.keys()];
  const lead = ((slot % keys.length) + keys.length) % keys.length;
  const order = [...keys.slice(lead), ...keys.slice(0, lead)];
  for (let i = 0; out.length < size && order.some((t) => i < (picked.get(t)?.length ?? 0)); i++) {
    for (const t of order) {
      const c = picked.get(t)?.[i];
      if (c) out.push(c);
    }
  }
  return out;
}

/** Which tier a catalog title falls in, by its date: 0 still to come, 1 out in the last year, 2 the rest. A title with no date is the rest. */
export function tierOf(releaseDate: string | null, today: string): 0 | 1 | 2 {
  if (!releaseDate) return 2;
  if (releaseDate > today) return 0;
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return releaseDate >= yearAgo ? 1 : 2;
}
