// The Worker's API, typed. One function per route the app uses; the route table
// is worker/src/index.ts and the shapes are the ones its handlers build.

import type { ScoringConfigValues } from '@/lib/scoringDefaults';
import type { TagState, TagTally } from '@/lib/tagVotes';
import type { ScoreFacet, TaxonomyJson } from '~/lib/fandexScore';
import { API_URL } from '~/lib/config';
import type { SeriesPart } from '~/lib/seriesParts';

export class ApiError extends Error {
  /** The parsed error body, for the errors that carry more than a code (a merge needing a decision). */
  body: Record<string, unknown> = {};
  constructor(public status: number, public code: string, message?: string) {
    super(message ?? code);
    this.name = 'ApiError';
  }
}

// The session token, held in memory for the life of the process. AuthProvider
// loads it from secure storage on start and sets it here; every request to the
// Worker then carries it. A bearer header, not a cookie: it cannot be attached
// by another site, so the Worker asks for no CSRF check on it.
let sessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

/** `anonymous` sends no session token: a request that must not say who sent it (the usage counts). */
async function request<T>(path: string, init: RequestInit = {}, opts: { anonymous?: boolean } = {}): Promise<T> {
  let res: Response;
  try {
    const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
    if (sessionToken && !opts.anonymous) headers.Authorization = `Bearer ${sessionToken}`;
    res = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch (e) {
    throw new ApiError(0, 'offline', e instanceof Error ? e.message : 'Network request failed');
  }
  if (!res.ok) {
    let code = `http-${res.status}`;
    let message: string | undefined;
    let extra: Record<string, unknown> = {};
    try {
      const body = (await res.json()) as Record<string, unknown>;
      if (typeof body.error === 'string') code = body.error;
      if (typeof body.message === 'string') message = body.message;
      extra = body;
    } catch { /* not JSON: keep the status */ }
    const err = new ApiError(res.status, code, message);
    err.body = extra;
    throw err;
  }
  return (await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

// ── Shapes ───────────────────────────────────────────────────────────────────

export type MediaType = 'game' | 'movie' | 'show' | 'book' | 'boardgame';

export interface Facet {
  kind: 'tag' | 'person' | 'company' | 'ip';
  key: string;
  label: string;
  role?: string;
  category?: string;
  prominence?: number;
}

/** The scalar half of a pool item. worker/src/catalog/derive.ts → ItemVector. */
export interface ItemVector {
  id: string;
  type: MediaType;
  title: string;
  slug: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  releaseDate: string | null;
  year: number | null;
  communityScore: number | null;
  communityAvg: number | null;
  communityVotes: number;
  runtimeMinutes: number | null;
  addedAt: number;
  sources: { source: string; sourceId: string }[];
  /** A DLC, bundle, mod, season or pack. Absent on every other title. */
  addon?: true;
  /** The title per language ("" is `title`) and the names that only find it (src/lib/titles.ts). From Worker DERIVE_VERSION 5. */
  titles?: Record<string, string>;
  aka?: string[];
}

export interface CommunityRating { source: string; label: string; score: number; outOf: number; votes?: number | null; url?: string | null }

/** The merged detail. A subset of the site's EnrichedItem: the fields the app renders. */
export interface MergedItem {
  title: string;
  /** The title per language and the search-only names, as on the vector. */
  titles?: Record<string, string>;
  aka?: string[];
  releaseDate: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  description: string | null;
  tagline: string | null;
  tags: string[];
  platforms: string[];
  images: string[];
  communityRatings: CommunityRating[];
  runtimeMinutes: number | null;
  certification: string[];
  status: string | null;
  developer: string | null;
  publisher: string | null;
  director?: string | null;
  network: string | null;
  seasonCount: number | null;
  episodeCount: number | null;
  cast?: { name: string; character: string | null; profileUrl?: string | null }[];
  trailerYoutubeKey: string | null;
  steamTrailerUrl?: string | null;
  storeLinks: { name: string; url: string; source: string; affiliate?: boolean }[];
  streamingProviders: { name: string; logoPath: string | null; providerId: number }[];
  streamingLink: string | null;
  /** flatrate | free | ads | rent | buy: how the region's providers offer it. */
  streamingOfferType?: string | null;
  dates: { source: string; date: string }[];
  // The rest of the site's EnrichedItem. The Worker has always sent these; the
  // app's first item page did not read them.
  keywords?: string[];
  metacritic?: number | null;
  steamReviewLabel?: string | null;
  collection?: string | null;
  originalLanguage?: string | null;
  country?: string | null;
  budget?: number | null;
  revenue?: number | null;
  nextEpisode?: { name: string | null; airDate: string | null; season: number | null; episode: number | null } | null;
  gameModes?: string[];
  // Books and board games (2026-10-17, src/lib/merge.ts).
  authors?: string[];
  pageCount?: number | null;
  isbn?: string | null;
  /** A print edition's ISBN-10 per language, for "Where to buy" (src/lib/buyLinks.ts). Absent until Hardcover was asked for it. */
  editionIsbns?: Record<string, string>;
  designers?: string[];
  players?: { min: number | null; max: number | null } | null;
  playTimeMinutes?: number | null;
  minAge?: number | null;
  weight?: number | null;
  playtimeHours?: number | null;
  timeToBeat?: { hastily: number | null; normally: number | null; completely: number | null } | null;
  dlc?: string[];
}

export interface ItemDetail {
  id: string;
  type: MediaType;
  slug: string | null;
  inPool: boolean;
  updatedAt: number;
  region: string;
  vector: ItemVector;
  facets: Facet[];
  merged: MergedItem;
  /** What it does for you and how much time it takes, as stored (`parseMoods`, src/lib/moodPace.ts). Null when neither is known. */
  moodPace?: { pace: string | null; moods: string | null } | null;
}

export interface DeltaCursor { since: number; after: string }
export interface DeltaPage {
  items: { updatedAt: number; vector: ItemVector; facets: Facet[] }[];
  next: DeltaCursor;
  done: boolean;
  poolCount: number | null;
  serverTime: number;
}

export interface CalendarCard {
  source: 'tmdb' | 'igdb' | 'openlibrary' | 'hardcover';
  sourceId: string;
  type: MediaType;
  title: string;
  releaseDate: string | null;
  posterUrl: string | null;
  platforms?: string[];
  overview?: string;
  genres: string[];
  voteCount: number;
  voteAverage: number | null;
  popularity: number | null;
}

/** A season after the first, starting on `airDate` (the show's own country). */
export interface SeasonPremiere {
  /** The show's catalog id. */
  id: string;
  season: number;
  name: string | null;
  episodeCount: number;
  airDate: string;
  posterUrl: string | null;
}

export interface CalendarMonth {
  month: string;
  region: string;
  builtAt: number;
  stale: boolean;
  data: { partial: boolean; items: CalendarCard[] };
  /** Which of the cards Fandex holds, as /v1/lookup would answer. Absent from a Worker before 2026-12-13, and then the app asks. */
  held?: LookupResult['found'];
}

/** A popular list's card in /v1/home: the shape the app's own provider calls make. */
export interface HomeListCard {
  source: string; sourceId: string; type: 'movie' | 'show' | 'game'; title: string;
  releaseDate: string | null; posterUrl: string | null; votes: number;
  score?: number | null; rating?: number | null; genres?: string[];
}

/** Home's months, popular lists and held cards in one answer (worker/src/home.ts). A month or list the Worker has not stored is null. */
export interface HomeAnswer {
  region: string;
  month: string;
  months: Record<string, { builtAt: number; data: CalendarMonth['data'] } | null>;
  lists: Record<'films1' | 'films2' | 'shows' | 'games', HomeListCard[] | null>;
  held: LookupResult['found'];
}

/**
 * A provider title as a card, the shape every search and browse route answers
 * with: IGDB games, Open Library books, BGG board games (worker/src/shelves.ts).
 */
export interface ProviderResult {
  source: 'igdb' | 'openlibrary' | 'hardcover' | 'bgg';
  sourceId: string;
  type: 'game' | 'book' | 'boardgame';
  title: string;
  releaseDate: string | null;
  posterUrl: string | null;
  votes: number;
  rating: number | null;
  /** A book's subjects, a board game's categories. */
  genres?: string[];
  /** On a series' answer (`/v1/facet/books?kind=franchise`): the book's place in it, from a Worker of 2026-11-29 or later. */
  seriesPart?: SeriesPart;
}

export interface GameSearchResult {
  source: 'igdb';
  sourceId: string;
  type: 'game';
  title: string;
  releaseDate: string | null;
  posterUrl: string | null;
  votes: number;
  rating: number | null;
  /** IGDB's genres and themes. Absent from a Worker deployed before 2026-10-18. */
  genres?: string[];
  /** A DLC, bundle, mod, season or pack. */
  addon?: boolean;
}

export interface Health { ok: boolean; time: number; today: { fetches: number; userWrites: number } }

export interface SessionUser { userId: string; provider: string; displayName: string | null }
export interface SignInResult { outcome: 'signed-in' | 'created' | 'linked' | 'merged'; token: string; user: SessionUser }

/** One of two accounts a sign-in found to be one person's (worker/src/account.ts, MergeSide). */
export interface MergeSide {
  displayName: string | null;
  provider: string;
  providers: string[];
  titles: number;
  episodes: number;
}

/**
 * What a 409 `merge-required` carries: the proof for POST /v1/auth/merge, the
 * overlap, and both accounts as the form shows them.
 */
export interface PendingMerge {
  mergeToken: string;
  provider: string;
  conflicts: { itemState: number; episodeState: number; cleanRows: number; sampleTitles: string[] };
  mine: MergeSide;
  theirs: MergeSide;
}

/** Read a merge out of an error body; null when the body is not one (an older Worker sends no sides). */
export function pendingMergeFrom(body: Record<string, unknown>): PendingMerge | null {
  const { mergeToken, provider, conflicts, mine, theirs } = body as Partial<PendingMerge>;
  if (typeof mergeToken !== 'string' || typeof provider !== 'string' || !conflicts || !mine || !theirs) return null;
  return { mergeToken, provider, conflicts, mine, theirs };
}

export type MergeResolution = 'keep-mine' | 'keep-theirs';

export interface Profile {
  user: { id: string; createdAt: number; country: string | null; platforms: string[] | null; mediaTypes: string[] | null };
  identities: { provider: string; displayName: string | null; avatarUrl: string | null }[];
  /** Present and true for an admin only: the /dev pages are theirs to open. */
  admin?: boolean;
}

export interface ItemStateRow {
  mediaItemId: string;
  source: string;
  relation: 'wishlist' | 'library' | 'ignored';
  status: string | null;
  rating: number | null;
  review: string | null;
  reviewedAt: number | null;
  addedAt: number;
  updatedAt: number;
}

export interface EpisodeStateRow {
  mediaItemId: string;
  season: number;
  episode: number;
  watchedAt: number | null;
  sources: string[];
}

export interface StatePage<T> { rows: T[]; limit: number; done: boolean }

/** Row counts and the newest change per kind. Cheap; decides whether a pull is needed. */
export interface StateCounts {
  items: number; itemsUpdatedAt: number;
  episodes: number; episodesUpdatedAt: number;
  hidden: number; hiddenUpdatedAt: number;
  follows: number; followsUpdatedAt: number;
  /** A counter that moves with every vote of yours. Absent from a Worker older than the votes. */
  votes?: number; votesUpdatedAt?: number;
}

/** One of your votes on a title's tag, by the bundle's main key: 1 yes, -1 no. */
export interface VoteRow { mediaItemId: string; tag: string; label: string; vote: number }
/** One settled tag of one title. `pending`: the title does not show it yet. `young`: votes from accounts under a week old. */
export interface AdminCorrection {
  mediaItemId: string; title: string; type: string; slug: string | null; tag: string; label: string;
  state: TagState; source: 'community' | 'hand'; pending: number; updatedAt: number; up: number; down: number; young: number;
}
/** `seenOn` is a title that carries the tag, for one the voted title does not list: it proves Fandex knows the tag. */
export interface VoteWrite { set?: { mediaItemId: string; tag: string; vote: 1 | -1; seenOn?: string }[]; remove?: { mediaItemId: string; tag: string }[] }

/** A tag, person, studio or franchise you follow or avoid, by the score's facet id (`kind|role|key`). */
export interface FollowRow { facetId: string; mode: 'follow' | 'avoid'; label: string; followedAt: number }

// ── Routes ───────────────────────────────────────────────────────────────────

/** Which reading of a book shelf's answer this app makes (`facetBooks`). 2: a series' card says its place (0.3.77). */
const SHELF_ANSWER = 2;

const q = (params: Record<string, string | number | undefined>) => {
  const s = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return s ? `?${s}` : '';
};

/** One medium's goalpost counts, as `PUT /v1/me/score-report` takes them (worker/src/scoreReport.ts). */
export interface ScoreReport {
  medium: string;
  rated: number;
  /** Twelve counts of (your rating − the score ÷ 10), rounded, from −6 to +5. */
  bins: number[];
  /** Per band (high, usual, low): [rated titles the score put there, of those rated 8 or more]. */
  bands: Record<string, [number, number]>;
}

export interface ScoreSummaryMedium {
  medium: string;
  users: number;
  rated: number;
  bins: number[];
  bands: Record<string, { rated: number; eightPlus: number }>;
}

/** `GET /v1/admin/score`: every user's report summed, per medium and in all. */
export interface ScoreSummary { version: number; binFrom: number; media: ScoreSummaryMedium[]; all: ScoreSummaryMedium }

/** State writes this device has sent since the app started. `stateSync.ts` reuses a check of the account's rows only while this has not moved. */
let stateWritesSent = 0;
export const stateWritesSentSoFar = (): number => stateWritesSent;

export const api = {
  health: () => request<Health>('/v1/health'),

  /**
   * `id` is an item id or the public `{type}/{slug}`. Each part is encoded on its own:
   * encoding the whole made the slash `%2F`, the Worker answered 400, and every title
   * page opened from a card said "Nothing here" (0.3.64 to 0.3.66).
   */
  item: (id: string, region?: string) =>
    request<ItemDetail>(`/v1/items/${id.split('/').map(encodeURIComponent).join('/')}${q({ region })}`),

  /** Find or fetch a provider title. The only call that can make the Worker ask a provider. */
  resolve: (source: string, type: string, id: string) =>
    request<{ id: string; created: boolean }>(`/v1/resolve/${encodeURIComponent(source)}/${encodeURIComponent(type)}/${encodeURIComponent(id)}`),

  catalogDelta: (cursor: DeltaCursor, limit?: number, count = false) =>
    request<DeltaPage>(`/v1/catalog/delta${q({ since: cursor.since, after: cursor.after, limit, count: count ? 1 : undefined })}`),

  /** Everything Home draws from, for the month the device is in. */
  home: (month: string, region?: string) => request<HomeAnswer>(`/v1/home${q({ month, region })}`),
  calendar: (month: string, region?: string) => request<CalendarMonth>(`/v1/calendar/${encodeURIComponent(month)}${q({ region })}`),

  /** Which of these films open on another day in `region` than the one date the device holds. At most 200 ids. */
  releaseDates: (region: string, ids: string[]) =>
    request<{ region: string; dates: Record<string, string> }>('/v1/catalog/release-dates', json('POST', { region, ids })),

  /** Every season after the first that starts in this month, for every show the Worker holds seasons of. */
  seasonPremieres: (month: string) => request<{ month: string; seasons: SeasonPremiere[] }>(`/v1/catalog/season-premieres${q({ month })}`),

  searchGames: (query: string) => request<{ results: GameSearchResult[] }>(`/v1/search/games${q({ q: query })}`),
  // `region` on the book calls: books come in English and that country's languages (2026-11-03).
  /** Open Library's or BGG's titles for a query. Board games answer 503 `not-configured` while BGG is off. */
  searchShelf: (shelf: 'books' | 'boardgames', query: string, region?: string) =>
    request<{ results: ProviderResult[] }>(`/v1/search/${shelf}${q({ q: query, region: shelf === 'books' ? region : undefined })}`),
  /** What is popular: Open Library's weekly trending books, BGG's hot board games. */
  browseShelf: (shelf: 'books' | 'boardgames', region?: string) =>
    request<{ results: ProviderResult[] }>(`/v1/browse/${shelf}${q({ region: shelf === 'books' ? region : undefined })}`),
  /**
   * A tag's, an author's, a publisher's or a series' books at Open Library.
   *
   * `v` is this app's reading of the answer, and the Worker ignores it. Android keeps a GET's
   * answer for as long as its `Cache-Control` says (an hour here), on the phone, across updates:
   * 0.3.75 read a series' place from an answer the phone had kept from before the Worker sent
   * one, so Mistborn showed two books and no parts for an hour (2026-11-29). Raise it whenever
   * the app starts reading something new from this answer: a new address is never a kept one.
   */
  facetBooks: (kind: 'tag' | 'person' | 'studio' | 'franchise', label: string, region?: string) =>
    request<{ results: ProviderResult[] }>(`/v1/facet/books${q({ kind, q: label, region, v: SHELF_ANSWER })}`),
  /** An author's book series, best known first, each in reading order with every book's place: an author page's rails. */
  authorSeries: (author: string) =>
    request<{ results: { name: string; books: ProviderResult[] }[] }>(`/v1/facet/books${q({ kind: 'author-series', q: author })}`),
  /** Which optional types the API has switched on (board games need a BGG token). */
  features: () => request<{ boardgames: boolean; books: boolean; hardcover?: boolean; tagVotes?: boolean }>('/v1/features'),
  /** Upcoming games, most anticipated first, forty a page (1 to 10). */
  browseGames: (page: number, window?: 'recent') => request<{ results: GameSearchResult[]; more: boolean }>(`/v1/browse/games${q({ page: String(page), window })}`),
  /** A tag's or a studio's games at IGDB, most rated first. */
  /** `franchise` is a game's "More from" rail: the games IGDB files under that franchise or collection. */
  facetGames: (kind: 'tag' | 'studio' | 'franchise', label: string) => request<{ results: GameSearchResult[] }>(`/v1/facet/games${q({ kind, q: label })}`),

  // ── Sign-in ──
  /** The Trakt token is sent once so the Worker can ask Trakt whose it is. It is not stored there. */
  signInWithTrakt: (accessToken: string) => request<SignInResult>('/v1/auth/trakt', json('POST', { accessToken })),
  /** Google's ID token, and the secret whose hash Google wrote into it (lib/google.ts). Neither is stored there. */
  signInWithGoogle: (idToken: string, nonce: string) => request<SignInResult>('/v1/auth/google', json('POST', { idToken, nonce })),
  /** Discord's access token from its implicit grant (lib/discord.ts). Checked with Discord there, never stored. */
  signInWithDiscord: (accessToken: string) => request<SignInResult>('/v1/auth/discord', json('POST', { accessToken })),
  /** Steam's OpenID answer, as the return page got it (lib/steam.ts). Needs a session: Steam is a connection, never a way in. */
  connectSteam: (params: Record<string, string>, secret: string) => request<SignInResult>('/v1/auth/steam', json('POST', { params, secret })),
  /** The store reviewer's demo account (worker/src/reviewLogin.ts). A 404 while that login is switched off. */
  reviewSignIn: (username: string, password: string) => request<SignInResult>('/v1/auth/review', json('POST', { username, password })),
  /** A test account. Only a Worker on a developer's machine has this route (worker/src/devLogin.ts). */
  devSignIn: (account: string) => request<SignInResult>('/v1/dev/login', json('POST', { account })),
  /** Add a test account's way in to the signed-in account, through the real sign-in: how joining accounts is tried locally. */
  devConnect: (account: string) => request<SignInResult>('/v1/dev/login', json('POST', { account, connect: true })),
  /**
   * Join the signed-in account into the one a sign-in found (PendingMerge). Which
   * side's copy wins where both hold a title is the person's call, never a default.
   * The answer is a session for the SURVIVING account.
   */
  merge: (mergeToken: string, resolution: MergeResolution) => request<SignInResult>('/v1/auth/merge', json('POST', { mergeToken, resolution })),
  /** Signs out EVERY device: the Worker revokes all of the account's sessions. */
  /** `everywhere` ends every session on the account; without it only this device's (its cookie, on the web). */
  logout: (everywhere = false) => request<{ ok: boolean }>(`/v1/auth/logout${everywhere ? '' : '?scope=device'}`, { method: 'POST' }),

  // ── Your rows ──
  me: () => request<Profile>('/v1/me'),
  stateCounts: () => request<StateCounts>('/v1/me/state/counts'),
  stateItems: (after?: { mediaItemId: string; source: string; relation: string }) =>
    request<StatePage<ItemStateRow>>(
      `/v1/me/state/items${q({ afterItem: after?.mediaItemId, afterSource: after?.source, afterRelation: after?.relation })}`,
    ),
  stateEpisodes: (after?: { mediaItemId: string; season: number; episode: number }) =>
    request<StatePage<EpisodeStateRow>>(
      `/v1/me/state/episodes${q({ afterItem: after?.mediaItemId, afterSeason: after?.season, afterEpisode: after?.episode })}`,
    ),
  stateHidden: () => request<{ rows: { mediaItemId: string; hiddenAt: number }[] }>('/v1/me/state/hidden'),
  stateFollows: () => request<{ rows: FollowRow[] }>('/v1/me/state/follows'),
  stateVotes: (after?: { mediaItemId: string; tag: string }) =>
    request<StatePage<VoteRow>>(`/v1/me/state/votes${q({ afterItem: after?.mediaItemId, afterTag: after?.tag })}`),
  catalogPlatforms: (region: string) =>
    request<{ region: string; games: Record<string, string[]>; streaming: Record<string, string[]> }>(`/v1/catalog/platforms${q({ region })}`),
  // The admin page's read. Past the browser's cache on purpose: the route is
  // `max-age=300`, and a page that reloads inside those five minutes showed the
  // taxonomy from before its own save, so an accepted change looked lost (SM71).
  taxonomy: () => request<TaxonomyJson>('/v1/taxonomy', { cache: 'no-store' }),
  adminSaveScoring: (config: ScoringConfigValues) => request<TaxonomyJson>('/v1/admin/scoring', json('PUT', config)),
  adminSaveCategoryWeights: (updates: { id: string; weight: number; ignored: boolean }[]) =>
    request<TaxonomyJson>('/v1/admin/categories', json('PUT', { updates })),
  adminSaveCategory: (c: { id: string; label: string; color: string; weight: number; ignored: boolean }) =>
    request<TaxonomyJson>('/v1/admin/categories', json('POST', c)),
  adminDeleteCategory: (id: string) => request<TaxonomyJson>(`/v1/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminTagOverrides: (tagKeys: string[], categoryId: string) =>
    request<TaxonomyJson>('/v1/admin/tag-overrides', json('POST', { tagKeys, categoryId })),
  /** `tag` folds tags into one tag, `ip` folds franchises into one franchise. */
  adminAddAliases: (kind: 'tag' | 'ip', canonical: string, members: string[], displayLabel?: string) =>
    request<TaxonomyJson>(`/v1/admin/${kind}-aliases`, json('POST', { canonical, members, displayLabel })),
  adminDeleteAlias: (kind: 'tag' | 'ip', alias: string) =>
    request<TaxonomyJson>(`/v1/admin/${kind}-aliases${q({ alias })}`, { method: 'DELETE' }),
  adminDeleteBundle: (kind: 'tag' | 'ip', canonical: string) =>
    request<TaxonomyJson>(`/v1/admin/${kind}-aliases${q({ canonical })}`, { method: 'DELETE' }),
  adminSetLabel: (kind: 'tag' | 'ip', key: string, label: string) => request<TaxonomyJson>('/v1/admin/labels', json('POST', { kind, key, label })),
  adminClearLabel: (kind: 'tag' | 'ip', key: string) => request<TaxonomyJson>(`/v1/admin/labels${q({ kind, key })}`, { method: 'DELETE' }),
  /** Attach a title to a franchise by name, or overrule a provider that put it in one. */
  adminIpOverride: (o: { mediaItemId: string; mode: 'add' | 'remove'; label: string; ipKey?: string }) =>
    request<TaxonomyJson>('/v1/admin/ip-overrides', json('POST', o)),
  adminClearIpOverride: (mediaItemId: string, ipKey: string) =>
    request<TaxonomyJson>(`/v1/admin/ip-overrides${q({ mediaItemId, ipKey })}`, { method: 'DELETE' }),
  /** The Review section's proposals somebody said no to, as `[kind, ref]`. Each call answers with the whole list. */
  adminDismissed: () => request<{ dismissed: [string, string][] }>('/v1/admin/suggestions/dismissed'),
  adminDismiss: (kind: string, ref: string) =>
    request<{ dismissed: [string, string][] }>('/v1/admin/suggestions/dismissed', json('POST', { kind, ref })),
  adminUndismiss: (kind: string, ref: string) =>
    request<{ dismissed: [string, string][] }>(`/v1/admin/suggestions/dismissed${q({ kind, ref })}`, { method: 'DELETE' }),
  pageview: (path: string, ref: string) => request<{ ok: boolean }>('/v1/t/pv', { ...json('POST', { path, ref }), keepalive: true }),
  adminAnalytics: (days: number) => request<AnalyticsSnapshot>(`/v1/admin/analytics${q({ days })}`),
  adminUsers: (days: number) => request<UsersSnapshot>(`/v1/admin/users${q({ days })}`),
  adminAccount: (id: string) => request<AccountDetail>(`/v1/admin/users/${encodeURIComponent(id)}`),
  /** One batch of the app's usage counts (lib/usageCounts.ts). Sent WITHOUT the session token: a count never says whose it is. */
  usageCounts: (counts: Record<string, number>) =>
    request<{ ok: boolean }>('/v1/t/usage', { ...json('POST', { counts }), keepalive: true }, { anonymous: true }),
  /** The admin Usage page's numbers (worker/src/usage.ts, UsageSnapshot). */
  adminUsage: (days: number) => request<UsageSnapshot>(`/v1/admin/usage${q({ days })}`),
  adminLoad: (days: number) => request<LoadSnapshot>(`/v1/admin/load${q({ days })}`),
  /** How your match compares with your own ratings, as counts per medium (lib/ScoreProvider.tsx). No title and no rating leaves the device. */
  scoreReport: (reports: ScoreReport[]) => request<{ ok: boolean; saved: number }>('/v1/me/score-report', json('PUT', { reports })),
  /** Every user's score report summed, for the admin Score page. */
  adminScore: () => request<ScoreSummary>('/v1/admin/score'),
  showEpisodes: (id: string) => request<ShowEpisodes>(`/v1/shows/${encodeURIComponent(id)}/episodes`),
  savePrefs: (prefs: PrefsPatch) => request<Profile>('/v1/me/prefs', json('PUT', prefs)),
  exportAccount: () => request<Record<string, unknown>>('/v1/me/export'),
  deleteAccount: () => request<{ deleted: boolean }>('/v1/me', { method: 'DELETE' }),
  disconnect: (provider: string) =>
    request<{ ok: true; removedRows: number; token: string; user: SessionUser }>(`/v1/me/identities/${encodeURIComponent(provider)}`, { method: 'DELETE' }),

  /** Which of these provider ids the catalog holds. Never fetches. At most 2,000 refs. */
  /**
   * `want` names a person's or a studio's page's most popular titles: the Worker stores the ones it
   * lacks when somebody signed in asks (its `wantTitles`), so they have a score on the next visit.
   */
  lookup: (refs: ProviderRef[], want?: ProviderRef[]) => request<LookupResult>('/v1/lookup', json('POST', want?.length ? { refs, want } : { refs })),
  /** The same, with each held title's raw facets; at most `LOOKUP_FACETS_MAX` refs (lib/homeFeed.ts `attachFacets`). */
  lookupFacets: (refs: ProviderRef[]) => request<LookupResult>('/v1/lookup', json('POST', { refs, facets: true })),

  /**
   * Explicit upserts and explicit deletes, at most 2,000 rows. The Worker never
   * infers a delete, so what is sent here is the whole of what changes.
   */
  writeState: (write: StateWrite) => {
    // Counted before it is sent: once it may have landed, a check made before it is out of date.
    stateWritesSent++;
    return request<StateWriteResult>('/v1/me/state', json('PUT', write));
  },
  /** Votes go on their own: they have a daily limit, and answer with the tags' new counts. */
  writeVotes: (votes: VoteWrite) => {
    stateWritesSent++;
    return request<{ ok: true; votes: (TagTally & { mediaItemId: string })[] }>('/v1/me/state', json('PUT', { votes }));
  },
  /** How many people said yes and no to each tag of a title. */
  itemVotes: (id: string) => request<{ tags: TagTally[] }>(`/v1/items/${encodeURIComponent(id)}/votes`),
  /** Every tag the votes or an admin settled, newest first (worker/src/votes.ts, correctionsJson). */
  adminCorrections: () => request<{ rows: AdminCorrection[] }>('/v1/admin/corrections'),
  adminCorrect: (c: { mediaItemId: string; tag: string; state: 'confirmed' | 'removed' | 'none' | 'release' }) =>
    request<{ rows: AdminCorrection[] }>('/v1/admin/corrections', json('PUT', c)),

  /** The Steam library and wishlist of the signed-in account, read by the Worker with its key (lib/steamSync.ts). */
  steamLibrary: () => request<SteamLibrary>('/v1/me/steam'),
};

export interface SteamLibrary {
  /** `playtime` in minutes; `lastPlayed` unix seconds, null when never played. */
  library: { appid: number; playtime: number; lastPlayed: number | null }[];
  wishlist: { appid: number; addedAt: number | null }[];
}

export interface ProviderRef { source: string; type: string; id: string }
export interface LookupResult {
  /** `slug` is the title's public address, /{type}/{slug}; null for an old row. */
  found: (ProviderRef & { mediaItemId: string; slug?: string | null; facets?: ScoreFacet[] | null })[];
  missing: ProviderRef[];
}

export interface ItemStateKey { mediaItemId: string; source: string; relation: 'wishlist' | 'library' | 'ignored' }
export interface ItemStateUpsert extends ItemStateKey {
  status: string | null;
  rating: number | null;
  review: string | null;
  reviewedAt: number | null;
  /** Left out, the Worker keeps the row's own added date, or stamps now for a new row. */
  addedAt?: number | null;
}
export interface EpisodeStateKey { mediaItemId: string; season: number; episode: number }
export interface EpisodeStateUpsert extends EpisodeStateKey { watchedAt: number | null; sources: string[] }

export interface StateWrite {
  items?: { upsert?: ItemStateUpsert[]; delete?: ItemStateKey[] };
  episodes?: { upsert?: EpisodeStateUpsert[]; delete?: EpisodeStateKey[] };
  hidden?: { add?: string[]; remove?: string[] };
  /** Follows and avoids: `set` writes or changes a row, `remove` forgets one. */
  follows?: { set?: { facetId: string; mode: 'follow' | 'avoid'; label: string }[]; remove?: string[] };
}
export interface StateWriteResult { ok: true; applied: Record<string, number>; skipped: number }


/** The episode catalog for one show. Empty lists for a show resolved after the seed. */
export interface ShowEpisodes {
  item: { id: string; type: string };
  seasons: { season: number; name: string | null; episodeCount: number; airDate: string | null }[];
  episodes: { season: number; episode: number; title: string | null; airDate: string | null; runtimeMinutes: number | null }[];
}

/** A field left out is left alone; null clears it. */
export interface PrefsPatch { country?: string | null; platforms?: string[] | null; mediaTypes?: string[] | null }

/** /v1/admin/users. The Worker's src/admin.ts is where each number is defined. */
export interface UsersSnapshot {
  days: number;
  totals: { users: number; library: number; wishlist: number; ignored: number; rated: number; meanRating: number | null };
  perUserAverages: { library: number; wishlist: number; rated: number };
  byType: { type: string; library: number; wishlist: number; rated: number }[];
  byStatus: { status: string; count: number }[];
  bySource: { source: string; count: number }[];
  providers: { provider: string; users: number }[];
  countries: { country: string; users: number }[];
  engagement: {
    active1: number; active7: number; active30: number; active90: number; activeInRange: number;
    neverSeen: number; stickiness: number | null;
  };
  collectionSizes: { bucket: string; users: number }[];
  signups: { day: string; count: number }[];
  writeActivity: { day: string; count: number }[];
  signedInPageviews: { day: string; count: number }[];
  /** `name` and `country` since 2026-12-07; an answer kept from before has neither. */
  users: {
    id: string; name?: string | null; country?: string | null; createdAt: number; lastSeenAt: number | null;
    library: number; wishlist: number; rated: number; providers: string[];
  }[];
  generatedAt: string;
}

/** /v1/admin/users/{id}: one account (worker/src/admin.ts `accountDetail`). */
export interface AccountFacet { kind: string; key: string; label: string; titles: number; avg: number | null }
export interface AccountDetail {
  id: string;
  names: { provider: string; name: string | null; since: number }[];
  country: string | null;
  mediaTypes: string[] | null;
  platforms: string[] | null;
  createdAt: number;
  lastSeenAt: number | null;
  byType: { type: string; library: number; wishlist: number; rated: number; avg: number | null }[];
  ratings: number[];
  weeks: { week: string; added: number; rated: number }[];
  episodes: number;
  hidden: number;
  follows: { label: string; mode: string }[];
  facets: { tags: AccountFacet[]; people: AccountFacet[]; companies: AccountFacet[]; franchises: AccountFacet[] };
  generatedAt: string;
}

/** /v1/admin/load: what the Worker spent of Cloudflare's daily limits, by who asked (worker/src/load.ts). */
export interface LoadSnapshot {
  days: number;
  limits: { requests: number; rowsRead: number; rowsWritten: number };
  /** Tallies one kind of caller may write per day. A row at it stopped counting that day. */
  maxFlushes: number;
  /** One row per day and caller that did anything, oldest day first. `who` is cron, build, user or other. */
  rows: { day: string; who: string; requests: number; rowsRead: number; rowsWritten: number; flushes: number }[];
  /** The database's size per day, oldest first. The parts are null for a day they were not measured on. */
  size?: { limitBytes: number; rows: { day: string; totalBytes: number; rawBytes: number | null; docBytes: number | null; /** The second database, which holds the providers' answers. Null before it existed. */ rawDbBytes?: number | null }[] };
}

/** /v1/admin/usage. The Worker's src/usage.ts is where each number is defined. */
export interface UsageSnapshot {
  on: boolean;
  days: number;
  /** Every counter of the range, oldest day first. */
  counters: { day: string; key: string; n: number }[];
  /** Accounts by how many media types they have rated in (1 to 4). */
  mediaMix: { types: number; accounts: number }[];
  /** Per signup week: accounts created, and how many of them saved 5 ratings within 7 days. */
  firstWeek: { week: string; created: number; rated5: number }[];
  /** First entry in a media type the account had nothing in, per type, within the range. */
  newMediaType: { type: string; accounts: number }[];
}

/** /v1/admin/analytics. The Worker's src/telemetry.ts is where each number is defined. */
export interface AnalyticsSnapshot {
  gates: { pageviews30d: number; adsGate: number; adsPct: number; wau: number; freemiumGate: number; freemiumPct: number };
  series: { day: string; anon: number; authed: number; total: number }[];
  topPages: { pathKey: string; count: number }[];
  referrers: { refClass: string; count: number }[];
  users: { total: number; dau: number; wau: number; mau: number; activeInRange: number; signups: { day: string; count: number }[] };
  crawler: { blockedInRange: number; sharePct: number | null; busiestDay: { day: string; count: number } | null; since: string | null };
  excluded: { pageviews: number; throughDay: string; inRange: boolean };
  gap: { from: string; through: string } | null;
  days: number;
  generatedAt: string;
}
