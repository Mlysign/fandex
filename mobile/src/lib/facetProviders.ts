// A person's, a studio's or a tag's titles from TMDB, for the facet pages. The
// catalog on the device holds what somebody acted on; a director's page built
// from that alone showed one film (Akira Kurosawa, 2026-10-10). The site asked
// the providers for the rest, and so does this, from the device with the TMDB
// key the app may carry (docs/app-plan.md). A port of the TMDB half of the
// site's src/lib/detail/publicFacetDetail.ts.
//
// Games come from IGDB, whose credentials may not ship, so a tag's or a
// studio's games are asked of the Worker (/v1/facet/games, since 2026-10-15),
// which keeps each answer a week. A person's page has none: IGDB files people
// by company, not by name.

import { ipDisplayLabel, personKey } from '@/lib/facets';
import { tmdbGenreNames } from '@/lib/tmdbGenres';
import { api, type GameSearchResult, type ProviderResult } from '~/lib/api';
import type { CardItem } from '~/lib/cards';
import { TMDB_API_KEY, tmdbConfigured } from '~/lib/config';
import { creditLine, creditWithParts, tmdbRole } from '~/lib/creditLine';
import { slimCredit, type FilmCredit } from '~/lib/filmography';
import { holdCards } from '~/lib/homeFeed';
import { bookPart, numberedPart, releaseOrderNumbers } from '~/lib/seriesParts';
import { byPopularity } from '~/lib/sortCards';
import { t } from '~/lib/i18n/core';

const BASE = 'https://api.themoviedb.org/3';

async function tmdb(path: string, signal?: AbortSignal): Promise<any> {
  const res = await fetch(`${BASE}${path}${path.includes('?') ? '&' : '?'}api_key=${TMDB_API_KEY}`, { signal });
  if (!res.ok) throw new Error(`TMDB answered ${res.status}`);
  return res.json();
}

export interface FacetPerson {
  name: string;
  biography: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  profileUrl: string | null;
  knownFor: string | null;
  /** Every portrait TMDB holds of them, best voted first: `full` for the gallery, `thumb` for its strip. */
  photos: { full: string; thumb: string; width: number; height: number }[];
}

/** One provider half of a facet page's question: TMDB's films and shows, the Worker's books, the Worker's games. */
export type ProviderHalf = 'tmdb' | 'books' | 'games';

export interface ProviderFacet {
  cards: CardItem[];
  person: FacetPerson | null;
  /**
   * An author's book series, best known first, each in reading order with every card's place
   * (2026-11-29, Nils: "If I go to Brandon Sanderson, I want to see the rails for all his book
   * series"). Absent for anybody with no books, and for every other kind of page.
   */
  series?: { name: string; cards: CardItem[] }[];
  /**
   * The halves that were asked and FAILED, so the page can say so and offer a
   * retry. A half that failed is not a half that found nothing: a Worker 502
   * (Open Library timing out) read as "this author wrote one book" (2026-11-03).
   */
  failed: ProviderHalf[];
}

function card(c: any, mediaHint?: 'movie' | 'tv'): CardItem {
  const type = (c.media_type ?? mediaHint) === 'tv' ? 'show' : 'movie';
  return {
    key: `tmdb:${type}:${c.id}`, id: null, source: 'tmdb', sourceId: String(c.id), type,
    title: c.title || c.name || t('Untitled'),
    releaseDate: c.release_date || c.first_air_date || null,
    posterUrl: c.poster_path ? `https://image.tmdb.org/t/p/w342${c.poster_path}` : null,
    communityScore: typeof c.vote_average === 'number' && c.vote_average > 0 ? Math.round(c.vote_average * 10) : null,
    communityVotes: c.vote_count ?? 0,
    // TMDB's genre ids as names: what a Fandex Score can be estimated from for a title nobody holds.
    genres: tmdbGenreNames(c.genre_ids, type),
  };
}

/**
 * A book or a board game the Worker found, as a card. On a person's page the
 * person is its author or designer, on a studio's its publisher: the one role
 * each of those facet answers is asked by (worker/src/shelves.ts).
 */
function shelfCard(r: ProviderResult, kind: FacetPageKind): CardItem {
  const roles = kind === 'person' ? ['creator'] : kind === 'studio' ? ['publisher'] : undefined;
  // A series' answer says each book's place in it (lib/seriesParts.ts).
  const part = kind === 'franchise' ? bookPart(r.seriesPart) : undefined;
  return {
    key: `${r.source}:${r.type}:${r.sourceId}`, id: null, source: r.source, sourceId: r.sourceId, type: r.type,
    title: r.title, releaseDate: r.releaseDate, posterUrl: r.posterUrl, communityScore: r.rating, communityVotes: r.votes,
    role: roles ? creditLine(r.type, roles) : null, roles, genres: r.genres ?? [],
    ...(part ? { part } : {}),
  };
}

/** The kinds of page this answers for. A franchise page since 2026-10-18. */
export type FacetPageKind = 'tag' | 'person' | 'studio' | 'franchise';

const OL = 'https://openlibrary.org';

/**
 * An author as Open Library knows them, for a person TMDB has no record of
 * (most writers). The exact name with the most works wins: Open Library's first
 * hit for "Frank Herbert" is Frank Herbert Hayward (21 works), not the author
 * of Dune (141). Photos are its author covers; -1 means none.
 */
export async function openLibraryAuthor(name: string, signal?: AbortSignal): Promise<FacetPerson | null> {
  const target = name.trim().toLowerCase();
  if (target.length < 2) return null;
  const res = await fetch(`${OL}/search/authors.json?q=${encodeURIComponent(name)}&limit=8&fields=key,name,work_count`, { signal });
  if (!res.ok) return null;
  const docs = ((await res.json())?.docs ?? []) as { key?: string; name?: string; work_count?: number }[];
  const best = docs.filter((d) => d.key && d.name?.trim().toLowerCase() === target).sort((a, b) => (b.work_count ?? 0) - (a.work_count ?? 0))[0];
  if (!best?.key) return null;
  const a = await fetch(`${OL}/authors/${best.key}.json`, { signal }).then((r) => (r.ok ? r.json() : null), () => null);
  if (!a) return null;
  const photos = ((a.photos ?? []) as number[]).filter((id) => Number.isInteger(id) && id > 0).slice(0, 20);
  const bio = typeof a.bio === 'string' ? a.bio : typeof a.bio?.value === 'string' ? a.bio.value : null;
  return {
    name: a.name ?? name,
    biography: bio,
    birthday: typeof a.birth_date === 'string' ? a.birth_date : null,
    deathday: typeof a.death_date === 'string' ? a.death_date : null,
    placeOfBirth: null,
    profileUrl: photos[0] ? `https://covers.openlibrary.org/a/id/${photos[0]}-M.jpg` : null,
    knownFor: 'Writing',
    photos: photos.map((id) => ({ full: `https://covers.openlibrary.org/a/id/${id}-L.jpg`, thumb: `https://covers.openlibrary.org/a/id/${id}-S.jpg`, width: 2, height: 3 })),
  };
}

/** A game the Worker found at IGDB, as a card. */
function gameCard(g: GameSearchResult): CardItem {
  return {
    key: `igdb:game:${g.sourceId}`, id: null, source: 'igdb', sourceId: g.sourceId, type: 'game',
    title: g.title, releaseDate: g.releaseDate, posterUrl: g.posterUrl,
    communityScore: g.rating, communityVotes: g.votes, genres: g.genres ?? [],
  };
}

const unique = (cards: CardItem[]) => {
  const seen = new Set<string>();
  return cards.filter((c) => (seen.has(c.key) ? false : (seen.add(c.key), true)));
};

// ── Person ───────────────────────────────────────────────────────────────────

/** A talk-show appearance or a narration is not part of somebody's body of work. */
const CAST_SELF_RE = /^(self|himself|herself|narrator)\b/i;
/**
 * The crew jobs that make a title somebody's, the same ones the catalog files a
 * person under (src/lib/facets.ts: director, writer, creator). The site took
 * every crew credit, and so did this until 2026-10-11: Ridley Scott's page read
 * "157 titles" under "Director · Writer", most of them films he produced, none
 * of which link back to him from their own page (SM65).
 */
const AUTHOR_JOBS = new Set([
  'Director', 'Creator',
  'Writer', 'Screenplay', 'Story', 'Novel', 'Author', 'Comic Book', 'Teleplay', 'Co-Writer', 'Original Story',
]);

/** Whether a crew credit is one of those jobs. Exported for the test. */
export const isAuthorCredit = (c: { job?: string | null }) => AUTHOR_JOBS.has(c.job || '');

/** The person a key names: the exact name with the most popularity, else the most popular result. */
async function personId(key: string, signal?: AbortSignal): Promise<number | null> {
  const d = await tmdb(`/search/person?query=${encodeURIComponent(key)}&include_adult=false`, signal);
  const results: any[] = d?.results ?? [];
  const byPopularity = (a: any, b: any) => (b.popularity ?? 0) - (a.popularity ?? 0);
  const exact = results.filter((r) => personKey(r.name ?? '') === key).sort(byPopularity);
  return (exact[0] ?? [...results].sort(byPopularity)[0])?.id ?? null;
}

/**
 * A person's films and shows at TMDB, as the little a count needs: the same credits their page
 * lists, by the same rules (`creditCards`). For Insights, which counts a row against the
 * filmography as the page's ring does (lib/filmography.ts). Null when TMDB may not be asked.
 * Throws when TMDB fails: a failure is never "no films".
 */
export async function personCredits(key: string, signal?: AbortSignal): Promise<FilmCredit[] | null> {
  if (!tmdbConfigured()) return null;
  const id = await personId(key, signal);
  if (id == null) return [];
  return creditCards(await tmdb(`/person/${id}/combined_credits`, signal)).map(slimCredit);
}

async function person(key: string, signal?: AbortSignal): Promise<Omit<ProviderFacet, 'failed'>> {
  const id = await personId(key, signal);
  if (id == null) return { cards: [], person: null };
  const [meta, credits, images] = await Promise.all([
    tmdb(`/person/${id}`, signal), tmdb(`/person/${id}/combined_credits`, signal),
    // The photos behind the portrait (tap it on the person page). A failure costs the gallery, not the page.
    tmdb(`/person/${id}/images`, signal).catch(() => null),
  ]);
  return {
    cards: creditCards(credits),
    person: {
      name: meta?.name ?? key,
      biography: meta?.biography || null,
      birthday: meta?.birthday || null,
      deathday: meta?.deathday || null,
      placeOfBirth: meta?.place_of_birth || null,
      profileUrl: meta?.profile_path ? `https://image.tmdb.org/t/p/w300${meta.profile_path}` : null,
      knownFor: meta?.known_for_department || null,
      photos: ((images?.profiles ?? []) as { file_path?: string; width?: number; height?: number; vote_average?: number }[])
        .filter((p) => p.file_path)
        .sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0))
        .slice(0, 40)
        .map((p) => ({
          full: `https://image.tmdb.org/t/p/h632${p.file_path}`,
          thumb: `https://image.tmdb.org/t/p/w185${p.file_path}`,
          width: p.width ?? 2, height: p.height ?? 3,
        })),
    },
  };
}

/** TMDB's combined credits as the cards of somebody's body of work, each with what they did on it. Exported for the test. */
export function creditCards(credits: any): CardItem[] {
  const cards: CardItem[] = [];
  // What they did on each title, across its credits: a part played, a job held, or both.
  const credit = new Map<string, { roles: string[]; characters: string[] }>();
  const take = (c: any, note: (p: { roles: string[]; characters: string[] }) => void) => {
    if (!(c.media_type === 'movie' || c.media_type === 'tv') || c.id == null) return;
    // No votes and no poster is an entry nobody filled in.
    if ((c.vote_count ?? 0) === 0 && !c.poster_path) return;
    const made = card(c);
    cards.push(made);
    const p = credit.get(made.key) ?? { roles: [], characters: [] };
    note(p);
    credit.set(made.key, p);
  };
  for (const c of credits?.cast ?? []) {
    if (CAST_SELF_RE.test(String(c.character ?? ''))) continue;
    take(c, (p) => (typeof c.character === 'string' && c.character.trim() ? p.characters.push(c.character) : p.roles.push('cast')));
  }
  for (const c of credits?.crew ?? []) if (isAuthorCredit(c)) take(c, (p) => p.roles.push(tmdbRole(c.job)));
  return unique(cards).map((c) => {
    const p = credit.get(c.key);
    // The roles as keys too: what a Fandex Score can be estimated from for a title nobody holds.
    const roles = p ? [...new Set([...p.roles, ...(p.characters.length ? ['cast'] : [])])] : undefined;
    return p ? { ...c, role: creditWithParts(c.type, p.roles, p.characters), roles } : c;
  });
}

// ── Studio and tag: TMDB's discover, by popularity and by date ───────────────

const PAGES = [1, 2];

async function discover(filter: string, signal?: AbortSignal): Promise<CardItem[]> {
  const requests: Promise<CardItem[]>[] = [];
  for (const [media, recency] of [['movie', 'primary_release_date.desc'], ['tv', 'first_air_date.desc']] as const) {
    for (const sort of ['popularity.desc', recency]) {
      for (const page of PAGES) {
        requests.push(
          tmdb(`/discover/${media}?${filter}&sort_by=${sort}&vote_count.gte=10&include_adult=false&page=${page}`, signal)
            .then((d) => ((d?.results ?? []) as any[]).map((m) => card(m, media)))
            // One list that failed is a shorter page, not an empty one.
            .catch(() => []),
        );
      }
    }
  }
  return unique((await Promise.all(requests)).flat());
}

/** The company a name means: the only match, else the one with the most films. */
async function companyId(label: string, signal?: AbortSignal): Promise<number | null> {
  const results: any[] = (await tmdb(`/search/company?query=${encodeURIComponent(label)}`, signal))?.results ?? [];
  if (results.length <= 1) return results[0]?.id ?? null;
  const sized = await Promise.all(results.slice(0, 5).map(async (c) => ({
    id: c.id as number,
    total: ((await tmdb(`/discover/movie?with_companies=${c.id}&page=1`, signal).catch(() => null))?.total_results ?? 0) as number,
  })));
  sized.sort((a, b) => b.total - a.total);
  return sized[0]?.total > 0 ? sized[0].id : (results.find((r) => (r.name ?? '').toLowerCase() === label.toLowerCase())?.id ?? results[0].id);
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** A tag is a TMDB genre when one carries its name, else a TMDB keyword of exactly that name. */
async function tagFilter(label: string, signal?: AbortSignal): Promise<string | null> {
  const want = plain(label);
  const [movie, tv] = await Promise.all([tmdb('/genre/movie/list', signal), tmdb('/genre/tv/list', signal)]);
  const genre = [...((movie?.genres ?? []) as any[]), ...((tv?.genres ?? []) as any[])].find((g) => plain(g.name ?? '') === want);
  if (genre) return `with_genres=${genre.id}`;
  const keywords: any[] = (await tmdb(`/search/keyword?query=${encodeURIComponent(label)}`, signal))?.results ?? [];
  const keyword = keywords.find((k) => plain(k.name ?? '') === want);
  return keyword ? `with_keywords=${keyword.id}` : null;
}

// ── Franchise: TMDB's collection of that name ────────────────────────────────

/** The films of the TMDB collection named like the franchise, when one is. Shows have no collection at TMDB. */
async function collection(label: string, signal?: AbortSignal): Promise<CardItem[]> {
  const want = plain(label);
  const results: any[] = (await tmdb(`/search/collection?query=${encodeURIComponent(label)}`, signal))?.results ?? [];
  // "Star Wars Collection" is the franchise "Star Wars": compare with the provider's suffix peeled.
  const hit = results.find((c) => plain(ipDisplayLabel(c.name ?? '')) === want) ?? results.find((c) => plain(c.name ?? '').startsWith(want));
  if (!hit?.id) return [];
  const c = await tmdb(`/collection/${hit.id}`, signal);
  const films = ((c?.parts ?? []) as any[]).filter((p) => p?.id).map((p) => card(p, 'movie'));
  // Each film's number in the collection, by release date: "Part 2" on its card (lib/seriesParts.ts).
  const numbers = releaseOrderNumbers(films.map((f) => ({ sourceId: f.sourceId ?? '', releaseDate: f.releaseDate })));
  return films.map((f) => (numbers.has(f.sourceId ?? '') ? { ...f, part: numberedPart(numbers.get(f.sourceId ?? '')!) } : f));
}

// ── The page's question ──────────────────────────────────────────────────────

/**
 * What the providers have for this facet, with each title the Worker already
 * knows given its Fandex id, so the card shows your state and opens the page
 * it has. Each half (TMDB, books, games) fails on its own: the others still
 * answer, and `failed` names the ones that did not. Throws only when aborted.
 */
export async function providerFacet(
  kind: FacetPageKind, key: string, label: string, region: string, signal?: AbortSignal,
  /** Which of these ids the device's catalog copy holds. With it, a held title the copy lacks carries Fandex's facets (`holdCards`). */
  inCopy?: (ids: string[]) => Promise<Set<string>>,
): Promise<ProviderFacet> {
  const failed: ProviderHalf[] = [];
  const half = (h: ProviderHalf) => () => { failed.push(h); return [] as CardItem[]; };
  // Books run alongside too (Open Library, 2026-10-17): a subject's, an author's, a publisher's or a series'.
  const books = api.facetBooks(kind, label, region).then((r) => r.results.map((b) => shelfCard(b, kind)), half('books'));
  // An author TMDB does not know still gets a face and a biography.
  const author = kind === 'person' ? openLibraryAuthor(label, signal).catch(() => null) : Promise.resolve(null);
  // An author's series, from Hardcover through the Worker. Asked only of somebody Open Library
  // knows a book by: an actor's page would spend a Hardcover request to learn "none". A failure
  // is the page without its rails, never a failed half: the books are all still there.
  const series = kind !== 'person' ? Promise.resolve(undefined) : books.then((b) => (b.length
    ? api.authorSeries(label).then((r) => r.results.map((s) => ({ name: s.name, cards: s.books.map((x) => shelfCard(x, 'franchise')) })), () => undefined)
    : undefined));
  const held = async (out: Omit<ProviderFacet, 'failed'>): Promise<ProviderFacet> => {
    const rails = await series;
    const all = [...out.cards, ...(rails ?? []).flatMap((s) => s.cards)];
    // A provider can list a title under a tag its stored facets dropped (Open Library files The
    // Windup Girl under steampunk as its 22nd subject; eight are kept). Such a card is scored from
    // what Fandex stores, as its own page is, never from this page's facet.
    // A person's or a studio's page also names its most popular titles, the way the page opens
    // (each medium's best known in turn): the Worker stores the ones it lacks for somebody signed
    // in, so they carry a real score on the next visit (2026-12-14). A tag's top is what the
    // Worker's own walks already take, and a franchise's parts are its series lane's.
    const top = kind === 'person' || kind === 'studio'
      ? byPopularity(out.cards, (c) => ({ type: c.type, score: c.communityScore ?? null, votes: c.communityVotes ?? 0 }), true)
      : undefined;
    if (all.length) await holdCards(all, inCopy, undefined, top);
    return { ...out, failed, ...(rails?.length ? { series: rails } : {}) };
  };
  if (!tmdbConfigured()) return held({ cards: unique(await books), person: await author });
  let found: Omit<ProviderFacet, 'failed'>;
  // The games run alongside TMDB. A person's page has none (see the head of this file).
  const games = kind === 'person' ? Promise.resolve([] as CardItem[])
    : api.facetGames(kind, label).then((r) => r.results.map(gameCard), half('games'));
  try {
    if (kind === 'person') found = await person(key, signal);
    else if (kind === 'studio') {
      const id = await companyId(label, signal);
      found = { cards: id == null ? [] : (await discover(`with_companies=${id}`, signal)).map((c) => ({ ...c, roles: ['studio'] })), person: null };
    } else if (kind === 'franchise') {
      found = { cards: await collection(label, signal), person: null };
    } else {
      const filter = await tagFilter(label, signal);
      found = { cards: filter ? await discover(filter, signal) : [], person: null };
    }
  } catch (e) {
    if (signal?.aborted) throw e;
    // TMDB down is a page without its films and shows, not a page without its books and games.
    failed.push('tmdb');
    found = { cards: [], person: null };
  }
  found.cards = unique([...found.cards, ...(await games), ...(await books)]);
  if (kind === 'person' && (!found.person || !found.person.profileUrl)) {
    const ol = await author;
    if (ol) found.person = found.person ? { ...ol, ...Object.fromEntries(Object.entries(found.person).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length))) } as FacetPerson : ol;
  }
  return held(found);
}
