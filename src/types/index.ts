export type MediaType = "game" | "movie" | "show" | "book" | "boardgame";
export type Source = "steam" | "rawg" | "tmdb" | "trakt" | "igdb" | "letterboxd" | "openlibrary" | "bgg" | "hardcover";

/**
 * Where a tag came from, which is how much it says about a title (2026-10-25,
 * docs/fandex-score.md §3.9). A GENRE is the provider's own classification; a
 * THEME its second one (IGDB themes, Trakt subgenres, a board game's
 * mechanics); a VOTED tag is what a crowd put on the title and ranked (Steam,
 * RAWG, Hardcover); a KEYWORD is the long editorial tail (TMDB and IGDB
 * keywords, a book's subjects), good when ranked and capped, noise otherwise.
 */
export type TagTier = "genre" | "theme" | "voted" | "keyword";
/** One tag with its tier, in the order its source ranks it. */
export interface TieredTag { name: string; tier: TagTier }

// An identity provider a user_identities row (and therefore a session) can be
// minted from.
//
// A SUPERSET of Source, and the two mean different things. `Source` is "a place
// MEDIA comes from": it is what `platformSources`, `storeLinks[].source` and
// `dates[].source` are, and every value in it has an entry in the sync registry.
// `AuthProvider` is "a thing that can log you in", which also covers providers
// that hold no library and never sync.
//
// Google was the first of those (2026-09-01), Discord the second (2026-09-02).
// Keeping them OUT of `Source` is what stops either becoming a legal value for a
// store link or a release date, and keeps `zSource` (the /api/sync target)
// rejecting them. The sync exclusion is enforced separately and deliberately, by
// IDENTITY_ONLY_PROVIDERS in lib/syncClient.ts (a runtime value, so it cannot
// live in this file — every export here is type-only, which is what lets
// `scripts/*` import from it under Node's type-stripping).
//
// ⚠️ Adding a name here is HALF the job. The other half is that list: without it
// `staleProviders()` reads "no sync_log row" as "overdue", which is right for a
// provider that CAN sync and permanently wrong for one that cannot — it reads as
// due forever and fires a doomed sync on every /library load, silently.
export type AuthProvider = Source | "google" | "discord";

export interface MediaItem {
  id: string;
  type: MediaType;
  title: string;
  releaseDate: string | null;
  posterUrl: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface MediaLink {
  id: string;
  mediaItemId: string;
  source: Source;
  sourceId: string;
  title: string | null;
  releaseDate: string | null;
  rawData: Record<string, any>;
  lastSynced: number;
  /** H2a: raw_data shape stamp. 0 = written before the projection existed. */
  projectionVersion?: number;
}

export interface UserIdentity {
  id: string;
  userId: string;
  // AuthProvider: a row here can be an identity-only provider (Google) that
  // holds no library and is not a media source.
  provider: AuthProvider;
  providerUserId: string;
  displayName: string | null;
  avatarUrl: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  tokenExpiresAt: number | null;
  metadata: Record<string, any> | null;
}

export interface WatchlistEntry {
  id: string;
  userId: string;
  mediaItemId: string;
  platformSources: Source[];
  addedAt: number;
  notes: string | null;
}

// One external/community score, normalized for display.
// score is on the scale given by outOf (10, 5 or 100); votes when known.
export interface CommunityRating {
  source: string;          // "tmdb" | "trakt" | "imdb" | "rt" | "metacritic" | "rawg" | "igdb" | "igdb-critics" | "steam" | "letterboxd"
  label: string;           // display name, e.g. "IMDb"
  score: number;
  outOf: number;
  votes?: number | null;
  url?: string | null;
}

// H3.4 — a merchant Fandex can earn a commission from. The registry, the url
// builders and the kill switch all live in `lib/affiliate.ts`; only the shapes
// carried on EnrichedItem are here, so that module can import them without a
// cycle back through this file.
export type AffiliateProgramId =
  | "amazon"
  | "humble"
  | "gog"
  | "gmg"
  | "fanatical"
  | "eneba"
  | "instantGaming"
  | "kinguin";

/**
 * A synthesized "buy this title" link. Affiliate by construction — it exists for
 * no other reason — so every one of these MUST carry an advertising marker when
 * rendered (§5a UWG). `grayMarket` flags the key resellers, which are labeled
 * additionally and sorted after the authorized retailers.
 */
export interface BuyLink {
  programId: AffiliateProgramId;
  label: string;
  url: string;
  grayMarket: boolean;
}

// Enriched item returned to the client
/**
 * EnrichedItem minus EVERY per-user field: what the public item page and the
 * website's build render (src/lib/detail/enrich.ts, which re-exports it).
 * `platformSources` is per-user too (which of the viewer's accounts hold it).
 */
export type PublicEnrichedItem = Omit<
  EnrichedItem,
  | "rating" | "ratings" | "review" | "reviewedAt"
  | "libraryStatus" | "libraryStatusSources" | "platformSources"
>;

export interface EnrichedItem {
  id: string;
  /** The public url address segment (media_items.slug). Optional because not
   *  every builder threads it yet; publicItemHref falls back to the legacy uuid
   *  url, which 308s. See publicUrl.ts. */
  slug?: string | null;
  type: MediaType;
  title: string;
  /** The title per language, ISO 639-1; "" is the same as `title` (src/lib/titles.ts). Absent when nothing is known. */
  titles?: Record<string, string>;
  /** Names that find the title and are never shown: the original, a romanization. */
  aka?: string[];
  releaseDate: string | null;
  posterUrl: string | null;       // portrait box-art (card view)
  backdropUrl: string | null;     // landscape art (list-row thumbnail); null → fall back to posterUrl
  platformSources: Source[];
  // Per-source dates
  dates: { source: Source; date: string }[];
  // From merge
  images: string[];
  tags: string[];
  /**
   * Every tag with its tier and its rank within that tier on this title,
   * capped per tier (merge.ts). What extractFacets reads since 2026-10-25;
   * `tags` and `keywords` stay the display lists. Not stored in a doc: the
   * facets carry tier and rank themselves.
   */
  tagTiers?: { name: string; tier: TagTier; rank: number }[];
  platforms: string[];
  description: string | null;
  tagline: string | null;
  metacritic: number | null;
  steamReviewLabel: string | null;
  imdbId?: string | null;
  letterboxdRating?: number | null;
  // Unified per-source community scores (TMDB, Trakt, IGDB, RAWG, Steam, …)
  communityRatings: CommunityRating[];
  // Facts (movies/shows + some game equivalents)
  runtimeMinutes: number | null;     // movie runtime / show per-episode runtime
  certification: string[];           // age ratings across regions: ["FSK 16", "PG-13", …]
  status: string | null;             // Released / Ended / Returning Series…
  collection: string | null;         // TMDB collection or IGDB franchise
  originalLanguage: string | null;
  country: string | null;
  budget: number | null;             // USD (TMDB)
  revenue: number | null;            // USD (TMDB)
  // Shows
  network: string | null;
  seasonCount: number | null;
  episodeCount: number | null;
  nextEpisode: { name: string | null; airDate: string | null; season: number | null; episode: number | null } | null;
  // Games
  gameModes: string[];               // IGDB game modes + player perspectives
  playtimeHours: number | null;      // RAWG average playtime
  timeToBeat: { hastily: number | null; normally: number | null; completely: number | null } | null; // hours (IGDB)
  dlc: string[];                     // IGDB dlcs/expansions + Steam included apps
  // Books (Open Library, 2026-10-17)
  authors?: string[];
  pageCount?: number | null;
  isbn?: string | null;
  /** A print edition's ISBN-10 per language (ISO 639-1), from Hardcover: what "Where to buy" opens (src/lib/buyLinks.ts). */
  editionIsbns?: Record<string, string>;
  // Board games (BGG, 2026-10-17)
  designers?: string[];
  players?: { min: number | null; max: number | null } | null;
  playTimeMinutes?: number | null;
  minAge?: number | null;
  /** BGG weight: 1 (light) to 5 (heavy). */
  weight?: number | null;
  // Library (watched / played / owned) — present on /api/library items
  rating?: number | null;        // personal score, 0-10 scale — AVERAGE across platforms
  ratings?: { source: Source; rating: number }[]; // per-platform breakdown
  review?: string | null;
  reviewedAt?: number | null;    // unix seconds
  addedAt?: number | null;       // unix seconds — when the user added it (H1.6f, "Recently added" sort)
  libraryStatus?: string | null; // watched | played | owned
  // WHICH of the viewer's connected accounts reports that status (MB15,
  // 2026-08-14). The badge used to render a bare "✓ Owned" directly above the
  // "Your wishlists" list, whose first row for a game is Steam — so Nils read
  // "you own Gothic 1 Remake on Steam" off a page where the ownership had
  // actually come from RAWG. Distinct from `platformSources`, which unions the
  // watchlist and library rows and so cannot answer "who says I own this".
  libraryStatusSources?: Source[];
  // H5.3 — personalized taste-match (0-100), from the rated-library profile.
  // null when cold-start (too few rated items) or this item matches none of
  // the user's profile facets. Absent entirely for a logged-out viewer.
  fandexScore?: number | null;
  // S11 (2026-07-27) — the SAME per-user constant `computeFandexScore` returns
  // as `center` (baseline*10), carried alongside the score so the badge can
  // render baseline-relative bands (center±8) instead of the old fixed 70/50.
  // Identical across every item for a given user/request — attached per-item
  // only because MediaCardItem has no per-response context to hang it on.
  fandexCenter?: number | null;
  // Q14 (2026-07-19) — crowd/platform rating, 0-100 scale (representativeCommunity
  // over communityRatings). Card badge only; Library/Wishlist didn't show one at
  // all before this.
  communityScore?: number | null;
  developer: string | null;
  publisher: string | null;
  // Movie/show credits (from TMDB)
  director?: string | null;        // movie director, or show creator
  cast?: { name: string; character: string | null; profileUrl?: string | null }[];
  /** Every source's keyword-tier tags, for the page: shown whether or not the score counts them (merge.ts, `KEYWORD_DISPLAY_CAP`). */
  keywords?: string[];
  trailerYoutubeKey: string | null;
  steamTrailerUrl: string | null;
  // `affiliate` is stamped by lib/affiliate.ts at the DETAIL boundary only — it
  // is never projected or merged, so a tag change needs no re-projection. When
  // true the row MUST render the §5a UWG advertising marker.
  storeLinks: { name: string; url: string; source: Source; affiliate?: boolean }[];
  // H3.4 — synthesized per-title affiliate search links (see lib/affiliate.ts).
  // Absent unless MONETIZATION_ENABLED is on AND a program is configured, which
  // is what keeps the commercial surface dark until H4.2's Impressum ships.
  buyLinks?: BuyLink[];
  streamingProviders: { name: string; logoPath: string | null; providerId: number }[];
  // P18 — one JustWatch title-page link + winning offer bucket for the picked
  // region (streamingProviders' region), not per provider. Null when there's
  // no availability, or when the stored link/normalize predates P18 (v3).
  streamingLink: string | null;
  streamingOfferType: string | null;
  links: { label: string; url: string }[];
  // Raw source data for the detail panel.
  //
  // ⚠️ The two LIST routes ship this as `{}` (the 2026-07-30 payload fix — 30.7 MB
  // of provider blobs off the wire). Anything derived from it must therefore be
  // derived SERVER-side and carried explicitly; `facetIds` below is that carrier.
  sources: { source: Source; sourceId: string; data: Record<string, any> }[];
  /**
   * `facetId()` strings for every facet of this item — tags, people, companies
   * and franchises alike — computed where the raw provider data still lives.
   *
   * Optional because only the surfaces that FILTER on facets pay for it
   * (/api/library and /api/calendar today; the Progress tab carries the same
   * field on its own entry shape). A card payload has no use for it.
   *
   * ⚠️ Never re-derive these on the client from `sources[].data`. That is the bug
   * this field exists to close: with `data: {}` the derivation yields tag facets
   * and nothing else, so a person, studio or franchise pill matched NOTHING on
   * Library and Wishlist — and a pill that matches nothing looks exactly like a
   * genuine zero. → src/lib/facetFilter.ts
   */
  facetIds?: string[];
}

// This is the JWT session payload (see session.ts). The JWT is SIGNED, not
// ENCRYPTED — anyone holding the cookie can decode and read every field. S11:
// keep it minimal. NEVER add email, OAuth/access tokens, password material, or
// any other PII/secret here — those stay server-side (DB), keyed by userId.
export interface SessionUser {
  userId: string;
  identityId: string;
  // The provider this session was minted from, which may be identity-only.
  provider: AuthProvider;
  displayName: string | null;
}
