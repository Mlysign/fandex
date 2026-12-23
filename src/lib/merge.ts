import type { Source, MediaLink, EnrichedItem, MediaType, CommunityRating, TagTier } from "@/types";
import { NO_CORRECTIONS, type TagCorrections } from "./tagVotes";
import { type SourceNormalized, normalizeSource } from "./sources/normalize";
import { DEFAULT_COUNTRY } from "./countries";
import { tagKey } from "./facets";
import { compactTitleNames } from "./titles";

// merge.ts is now pure POLICY: it merges the per-source SourceNormalized partials
// (built by src/lib/sources/normalize.ts) by priority (single-value) or union
// (multi-value). Per-source extraction lives with the normalizers — adding a
// source touches only that registry, never this file.

// ── Priority orders (single-value fields) ─────────────────────────
const TITLE_PRIORITY: Source[] = ["tmdb", "igdb", "steam", "rawg", "trakt", "letterboxd", "openlibrary", "hardcover", "bgg"];
const DESCRIPTION_PRIORITY: Source[] = ["rawg", "tmdb", "steam", "trakt", "letterboxd", "igdb", "openlibrary", "hardcover", "bgg"];
// Hardcover before Open Library for a book's DATE (2026-10-17): it knows the
// day a book not yet out is due, where Open Library knows a year at best. The
// title stays Open Library's: it is the identity. So does the COVER, where Open
// Library has one (Nils: "covers only if the other provider has none").
const RELEASE_DATE_PRIORITY: Source[] = ["steam", "igdb", "rawg", "tmdb", "trakt", "letterboxd", "hardcover", "openlibrary", "bgg"];
// Poster = PORTRAIT box-art (card view). Prefer sources with true portrait art
// (TMDB poster, IGDB cover, Steam library_capsule) over RAWG's landscape image.
const POSTER_PRIORITY: Source[] = ["tmdb", "igdb", "steam", "rawg", "trakt", "letterboxd", "openlibrary", "hardcover", "bgg"];
// Backdrop = LANDSCAPE art (list-row thumbnail). TMDB backdrop for film/TV; for
// games the Steam header / RAWG background / IGDB artwork.
const BACKDROP_PRIORITY: Source[] = ["tmdb", "rawg", "steam", "igdb"];
const TAGLINE_PRIORITY: Source[] = ["tmdb", "trakt", "letterboxd"];
const RUNTIME_PRIORITY: Source[] = ["tmdb", "trakt", "letterboxd"];
const STATUS_PRIORITY: Source[] = ["tmdb", "trakt", "igdb"];
const COLLECTION_PRIORITY: Source[] = ["tmdb", "igdb", "openlibrary", "hardcover", "bgg"];
const LANGUAGE_PRIORITY: Source[] = ["tmdb", "trakt"];
const COUNTRY_PRIORITY: Source[] = ["tmdb", "trakt"];
const NETWORK_PRIORITY: Source[] = ["tmdb", "trakt"];
const DEVELOPER_PRIORITY: Source[] = ["rawg", "steam", "igdb", "openlibrary", "hardcover", "bgg"];

// Union-field source lists — shared by mergeLinks and explainMerge so the
// debug matrix can never drift from the real merge.
const IMAGE_SOURCES: Source[] = ["steam", "tmdb", "rawg", "igdb", "letterboxd", "hardcover", "openlibrary", "bgg"];
const TAG_SOURCES: Source[] = ["rawg", "steam", "tmdb", "trakt", "letterboxd", "igdb", "openlibrary", "hardcover", "bgg"];
const PLATFORM_SOURCES: Source[] = ["steam", "rawg", "igdb"];
const STORE_LINK_SOURCES: Source[] = ["steam", "rawg", "tmdb", "trakt", "letterboxd", "igdb", "openlibrary", "hardcover", "bgg"];
const TRAILER_SOURCES: Source[] = ["tmdb", "trakt", "igdb", "steam"];
// Not Hardcover: its ratings are other users' data and may not be shown (sources/hardcover.ts).
const RATING_SOURCES: Source[] = ["tmdb", "trakt", "letterboxd", "igdb", "rawg", "steam", "openlibrary", "bgg"];
const DLC_SOURCES: Source[] = ["igdb", "steam"];
const GAME_MODE_SOURCES: Source[] = ["igdb"];
// Each source reports its own regional rating system (FSK / PG / USK / ESRB) —
// unioned so the detail page can show all of them, not just one.
const CERTIFICATION_SOURCES: Source[] = ["tmdb", "trakt", "steam", "rawg"];

// ── Tags with their tier (2026-10-25) ─────────────────────────────────────────
// Until this, a title's tags were one flat union in TAG_SOURCES order, deduped
// and cut at 30, so provenance died here: RAWG's thirty tags and Steam's twenty
// came before IGDB's genres, and a game's 278 IGDB keywords filled the facets.
// Now every tag keeps its tier and its rank, and each tier is capped on its own.

/** Best tier first: a tag a provider calls a genre is a genre, whatever else lists it as a keyword. */
const TIER_ORDER: TagTier[] = ["genre", "theme", "voted", "keyword"];
/**
 * Tags kept per tier on one title, by rank. The keyword tier is the long
 * editorial tail (IGDB: a median of 5 keywords, p90 49, max 278), ordered most
 * relevant first for the first handful; eight is where the relevance runs out
 * on the games read. The crowd ranks the voted tier itself and Steam answers
 * twenty, all kept: measured on the owner's library (2026-10-25), twelve lost
 * the specific tags at the tail ("Heist", "Medieval") and ranked his wishlist
 * worse (84% against 87%, docs/fandex-score.md §3.9).
 */
export const TIER_CAPS: Record<TagTier, number> = { genre: 12, theme: 12, voted: 20, keyword: 8 };

/**
 * Every source's tiered tags as one list: deduped by tag key (first spelling
 * kept), each tag filed under the best tier any source gave it, ordered within
 * the tier by source order then the source's own rank, capped per tier, and
 * numbered 1 first. A tag the cap leaves out of its best tier is still filed
 * under the next tier that lists it: Steam's fifteenth voted tag is often the
 * specific one ("Heist", "Medieval"), and IGDB keys it too. The facets are
 * built from this, not from `tags`.
 *
 * The one place a title's corrections apply (tagVotes.ts, docs/community-votes.md).
 * A removed tag is out in every spelling. A confirmed one stands at the head of
 * the voted tier whatever listed it, on top of that tier's cap, so it counts in
 * full and takes no crowd tag's place; the keyword place it held goes to the
 * next keyword. A confirmed GENRE stays one: everybody agrees an action film is
 * Action, which says little about anybody's taste.
 */
function mergeTagTiers(norm: Map<Source, SourceNormalized>, corrections: TagCorrections): { name: string; tier: TagTier; rank: number }[] {
  const seen = new Map<string, { name: string; at: Partial<Record<TagTier, number>> }>();
  let position = 0;
  for (const s of TAG_SOURCES) {
    for (const t of norm.get(s)?.tiers ?? []) {
      const key = tagKey(t.name);
      if (!key) continue;
      const entry = seen.get(key) ?? { name: t.name, at: {} };
      if (entry.at[t.tier] === undefined) entry.at[t.tier] = position;
      seen.set(key, entry);
      position++;
    }
  }
  for (const key of removedTagKeys(corrections)) seen.delete(key);
  const confirmed: string[] = [];
  for (const c of corrections) {
    if (c.state !== "confirmed") continue;
    const listed = [c.key, ...c.spellings].filter((k) => seen.has(k));
    if (listed.some((k) => seen.get(k)?.at.genre !== undefined)) continue;
    confirmed.push(listed.length ? (seen.get(listed[0]) as { name: string }).name : c.label);
    for (const k of listed) seen.delete(k);
  }
  const out: { name: string; tier: TagTier; rank: number }[] = [];
  const placed = new Set<string>();
  for (const tier of TIER_ORDER) {
    const first = tier === "voted" ? confirmed : [];
    first.forEach((name, i) => out.push({ name, tier, rank: i + 1 }));
    const inTier: { key: string; name: string; order: number }[] = [];
    for (const [key, e] of seen) {
      if (!placed.has(key) && e.at[tier] !== undefined) inTier.push({ key, name: e.name, order: e.at[tier] as number });
    }
    inTier.sort((a, b) => a.order - b.order).slice(0, TIER_CAPS[tier]).forEach((e, i) => {
      placed.add(e.key);
      out.push({ name: e.name, tier, rank: first.length + i + 1 });
    });
  }
  return out;
}

/** Every key a removal covers: the tag's own and its bundle's other spellings. */
export function removedTagKeys(corrections: TagCorrections): Set<string> {
  return new Set(corrections.filter((c) => c.state === "removed").flatMap((c) => [c.key, ...c.spellings]));
}

/**
 * Keyword-tier tags a title's page shows, counted or not. The score counts
 * `TIER_CAPS.keyword` of them; the page shows up to this many, because a tag
 * a provider files a title under belongs on the title's page whether or not
 * it moves the number (Nils, 2026-11-26: The Windup Girl sat on the steampunk
 * page without the tag, which Open Library lists past the eight that count).
 * Twenty-four covers nine rated films in ten and every book (a book's
 * subjects stop at twenty); past it IGDB's list is the tail the cap was made for.
 *
 * Which ones COUNT was measured the same day on the owner's 1,750 scored
 * titles (docs/fandex-score.md §3.9): no rule for choosing them, and no cap
 * from 4 to all of them, moved the rating error by more than 0.004 of a
 * point, and none held on both halves of the library. So the count stays.
 */
export const KEYWORD_DISPLAY_CAP = 24;

/** Every source's keyword-tier tags in source order, one per tag key: the page's list, `KEYWORD_DISPLAY_CAP` at most, without the removed. */
function keywordNames(norm: Map<Source, SourceNormalized>, corrections: TagCorrections): string[] {
  const seen = removedTagKeys(corrections);
  const out: string[] = [];
  for (const s of TAG_SOURCES) {
    for (const t of norm.get(s)?.tiers ?? []) {
      if (t.tier !== "keyword") continue;
      const key = tagKey(t.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(t.name);
      if (out.length >= KEYWORD_DISPLAY_CAP) return out;
    }
  }
  return out;
}

// Build the per-source normalized view once; everything below is policy over it.
function normalizeAll(mediaLinks: { source: Source; data: any }[], type: MediaType): Map<Source, SourceNormalized> {
  const norm = new Map<Source, SourceNormalized>();
  for (const l of mediaLinks) norm.set(l.source, normalizeSource(l.source, l.data, type));
  return norm;
}

// ── Main merge function ───────────────────────────────────────────

/** `corrections` is required on purpose: a caller that forgot them would bring a removed tag back. */
export function mergeLinks(mediaLinks: MediaLink[], type: MediaType, corrections: TagCorrections, region: string = DEFAULT_COUNTRY): Omit<EnrichedItem, "id" | "type" | "platformSources"> {
  const norm = normalizeAll(mediaLinks.map((l) => ({ source: l.source, data: l.rawData })), type);

  // ── Single-value fields (priority order) ──────────────────────
  const title = pickField(TITLE_PRIORITY, norm, "title") ?? "Unknown";
  // Its names in other languages and the ones that only find it (titles.ts), first source first.
  const names = compactTitleNames(title, TITLE_PRIORITY.map((s) => norm.get(s)).filter((n): n is SourceNormalized => !!n));
  const description = pickLongestField(DESCRIPTION_PRIORITY, norm, "description");
  // Region-aware release date (T22): show WHEN it releases in the user's country
  // (TMDB per-region) — e.g. "out in the US, coming to your country later". But
  // only when that regional date belongs to the SAME release cycle as the primary
  // (within ~3 years). TMDB's per-region dates for older films are dominated by
  // re-releases/restorations decades later, so an unbounded override turns a 1985
  // classic into its 2026 restoration date (the "Angel's Egg" bug). The 3-year
  // window covers genuine staggered international releases while excluding those.
  const primaryReleaseDate = primaryDate(norm);
  const regionDate = norm.get("tmdb")?.releaseDatesByRegion?.[region] ?? null;
  const releaseDate = regionalReleaseDate(primaryReleaseDate, regionDate);
  const posterUrl = pickField(POSTER_PRIORITY, norm, "poster");
  const backdropUrl = pickField(BACKDROP_PRIORITY, norm, "backdrop");
  const metacritic = pickField(["rawg"], norm, "metacritic");
  const steamReviewLabel = pickField(["steam"], norm, "steamReviewLabel");
  const letterboxdRating = pickField(["letterboxd"], norm, "letterboxdRating");
  const developer = pickField(DEVELOPER_PRIORITY, norm, "developer");
  const publisher = pickField(DEVELOPER_PRIORITY, norm, "publisher");

  // ── Facts (single-value, priority order) ──────────────────────
  const tagline = pickField(TAGLINE_PRIORITY, norm, "tagline");
  const runtimeMinutes = pickField(RUNTIME_PRIORITY, norm, "runtimeMinutes");
  const certification = dedup(unionValues(CERTIFICATION_SOURCES, norm, "certification")).slice(0, 6);
  const status = pickField(STATUS_PRIORITY, norm, "status");
  const collection = pickField(COLLECTION_PRIORITY, norm, "collection");
  const originalLanguage = pickField(LANGUAGE_PRIORITY, norm, "originalLanguage");
  const country = pickField(COUNTRY_PRIORITY, norm, "country");
  const network = type === "show" ? pickField(NETWORK_PRIORITY, norm, "network") : null;
  const playtimeHours = pickField(["rawg"], norm, "playtimeHours");
  const timeToBeat = pickField(["igdb"], norm, "timeToBeat");
  // Books and board games (2026-10-17). A book's facts come from whichever of
  // its two sources holds them, Open Library first.
  const bookSources = ["openlibrary", "hardcover"].map((s) => norm.get(s as Source)).filter((b): b is SourceNormalized => !!b);
  const book = bookSources.length ? {
    authors: bookSources.find((b) => b.authors?.length)?.authors ?? [],
    pageCount: bookSources.find((b) => b.pageCount != null)?.pageCount ?? null,
    isbn: bookSources.find((b) => b.isbn)?.isbn ?? null,
    editionIsbns: bookSources.find((b) => b.editionIsbns)?.editionIsbns ?? null,
  } : null;
  const boardgame = norm.get("bgg");

  // TMDB-only facts.
  const tmdb = norm.get("tmdb");
  const budget = tmdb?.budget ?? null;
  const revenue = tmdb?.revenue ?? null;
  const seasonCount = tmdb?.seasonCount ?? null;
  const episodeCount = tmdb?.episodeCount ?? null;
  const nextEpisode = tmdb?.nextEpisode ?? null;

  // ── Community ratings (union across sources) ──────────────────
  const communityRatings = unionValues(RATING_SOURCES, norm, "communityRatings") as CommunityRating[];

  // ── Game-specific union fields ────────────────────────────────
  const gameModes = dedup(unionValues(GAME_MODE_SOURCES, norm, "gameModes")).slice(0, 8);
  const dlc = dedup(unionValues(DLC_SOURCES, norm, "dlc")).slice(0, 12);

  // ── Multi-value fields (union) ────────────────────────────────
  const images = dedup(unionValues(IMAGE_SOURCES, norm, "images"));
  // The tags in tier order, so the display cut below never drops a genre for
  // a keyword, and the page's chips are the facets the score reads.
  const tagTiers = mergeTagTiers(norm, corrections);
  const tags = dedup(tagTiers.map((t) => t.name));
  const platforms = dedup(unionValues(PLATFORM_SOURCES, norm, "platforms"));

  // ── Per-source dates ──────────────────────────────────────────
  const dates: { source: Source; date: string }[] = [];
  for (const s of RELEASE_DATE_PRIORITY) {
    const date = norm.get(s)?.releaseDate;
    if (date) dates.push({ source: s, date });
  }
  const uniqueDates = dates.filter((d, i) => dates.findIndex((x) => x.date === d.date) === i);

  // ── Trailer ───────────────────────────────────────────────────
  const trailerYoutubeKey = pickField(TRAILER_SOURCES, norm, "trailerYoutubeKey");
  const steamTrailerUrl = pickField(TRAILER_SOURCES, norm, "steamTrailerUrl");

  // ── Store links (union, dedup by name) ────────────────────────
  const allStoreLinks = unionValues(STORE_LINK_SOURCES, norm, "storeLinks") as { name: string; url: string; source: Source }[];
  const storeLinks = allStoreLinks.filter((l, i) => allStoreLinks.findIndex((x) => x.name === l.name) === i);

  // ── Streaming providers (TMDB) ────────────────────────────────
  // P18: link + offerType are per-REGION, so they ride along with whichever
  // region pickRegion selects for the user's country — not per-provider.
  const streamingRegion = pickRegion(tmdb?.streamingByRegion, region);
  const streamingProviders = streamingRegion?.providers ?? [];
  const streamingLink = streamingRegion?.link ?? null;
  const streamingOfferType = streamingRegion?.offerType ?? null;

  // ── TMDB credits (with letterboxd director fallback) ──
  const director = pickField(["tmdb", "letterboxd"], norm, "director");
  const cast = tmdb?.cast ?? [];
  // Every source's keyword tier, for the page: TMDB's keywords, IGDB's, a book's
  // subjects. TMDB's alone until 2026-11-26, so a film showed the keywords the
  // score does not count and a book or a game did not.
  const keywords = keywordNames(norm, corrections);

  // IMDb id — from TMDB external_ids/imdb_id or Trakt ids.
  const imdbId = pickField(["tmdb", "trakt"], norm, "imdbId");

  // ── External links ────────────────────────────────────────────
  const links: { label: string; url: string }[] = storeLinks.map((sl) => ({ label: sl.name, url: sl.url }));

  // sources: use the actual mediaLinks array passed in for correct sourceIds
  const sources = mediaLinks.map((l) => ({ source: l.source, sourceId: l.sourceId, data: l.rawData }));

  return {
    title,
    ...names,
    releaseDate,
    posterUrl,
    backdropUrl,
    dates: uniqueDates,
    images: images.slice(0, 12),
    // 12 was fine when this was TMDB-genre-shaped (rarely more than a handful
    // of genres+keywords); IGDB's per-game keyword lists can run into the
    // dozens (steampunk/atmospheric/soulslike-style flavor tags plus a lot of
    // low-value platform/rerelease noise) and were getting silently
    // truncated before ever reaching categorizeTag(). Raised, not removed —
    // still a display bound, not a data limit. Since 2026-10-25 the list is in
    // tier order and the facets come from `tagTiers`, so the cut is display only.
    tags: tags.slice(0, 30),
    tagTiers,
    platforms: platforms.slice(0, 10),
    description,
    tagline,
    metacritic,
    steamReviewLabel,
    imdbId,
    letterboxdRating,
    communityRatings,
    runtimeMinutes,
    certification,
    status,
    collection,
    originalLanguage,
    country,
    budget,
    revenue,
    network,
    seasonCount,
    episodeCount,
    nextEpisode,
    gameModes,
    playtimeHours,
    timeToBeat,
    dlc,
    ...(book ? { authors: book.authors ?? [], pageCount: book.pageCount ?? null, isbn: book.isbn ?? null, ...(book.editionIsbns ? { editionIsbns: book.editionIsbns } : {}) } : {}),
    ...(boardgame ? {
      designers: boardgame.designers ?? [], players: boardgame.players ?? null,
      playTimeMinutes: boardgame.playTimeMinutes ?? null, minAge: boardgame.minAge ?? null, weight: boardgame.weight ?? null,
    } : {}),
    developer,
    publisher,
    director,
    cast,
    keywords,
    trailerYoutubeKey,
    steamTrailerUrl,
    storeLinks,
    streamingProviders,
    streamingLink,
    streamingOfferType,
    links,
    sources,
  };
}

// ── Merge explainer (debug detail panel) ─────────────────────────
// Mirrors mergeLinks field-by-field: for every merged field, what each present
// source reports, the final merged value, and which source(s) won.

export interface MergeFieldDebug {
  field: string;
  strategy: "first-by-priority" | "longest" | "union" | "tmdb-only" | "single-source";
  priority: Source[];
  perSource: Partial<Record<Source, any>>;
  final: any;
  winners: Source[];
}

export function explainMerge(mediaLinks: MediaLink[], type: MediaType): MergeFieldDebug[] {
  const norm = normalizeAll(mediaLinks.map((l) => ({ source: l.source, data: l.rawData })), type);
  const rows: MergeFieldDebug[] = [];
  const empty = (v: any) => v === null || v === undefined;

  // What each PRESENT source reports for a field (null/[] kept — shows "has nothing").
  const collect = (sources: Source[], field: keyof SourceNormalized, arr = false): Partial<Record<Source, any>> => {
    const out: Partial<Record<Source, any>> = {};
    for (const s of sources) if (norm.has(s)) out[s] = norm.get(s)?.[field] ?? (arr ? [] : null);
    return out;
  };

  const priorityRow = (
    field: keyof SourceNormalized,
    strategy: "first-by-priority" | "longest" | "single-source",
    priority: Source[],
    label: string = field
  ) => {
    const perSource = collect(priority, field);
    const final = strategy === "longest" ? pickLongestField(priority, norm, field) : pickField(priority, norm, field);
    let winners: Source[] = [];
    if (!empty(final)) {
      const winner = strategy === "longest"
        ? priority.find((s) => perSource[s] === final)
        : priority.find((s) => !empty(perSource[s]));
      if (winner) winners = [winner];
    }
    rows.push({ field: label, strategy, priority, perSource, final, winners });
  };

  const unionRow = (field: keyof SourceNormalized, sources: Source[], final: any[], key: (x: any) => string) => {
    const perSource = collect(sources, field, true);
    const finalKeys = new Set(final.map(key));
    const winners = sources.filter((s) => (perSource[s] ?? []).some((v: any) => finalKeys.has(key(v))));
    rows.push({ field, strategy: "union", priority: sources, perSource, final, winners });
  };

  // ── Single-value fields ───────────────────────────────────────
  priorityRow("title", "first-by-priority", TITLE_PRIORITY);
  priorityRow("description", "longest", DESCRIPTION_PRIORITY);
  priorityRow("releaseDate", "first-by-priority", RELEASE_DATE_PRIORITY);
  priorityRow("poster", "first-by-priority", POSTER_PRIORITY, "posterUrl");
  priorityRow("developer", "first-by-priority", DEVELOPER_PRIORITY);
  priorityRow("publisher", "first-by-priority", DEVELOPER_PRIORITY);
  priorityRow("metacritic", "single-source", ["rawg"]);
  priorityRow("steamReviewLabel", "single-source", ["steam"]);
  priorityRow("letterboxdRating", "single-source", ["letterboxd"]);

  // ── Facts (single-value, priority order) ──────────────────────
  priorityRow("tagline", "first-by-priority", TAGLINE_PRIORITY);
  priorityRow("runtimeMinutes", "first-by-priority", RUNTIME_PRIORITY);
  priorityRow("status", "first-by-priority", STATUS_PRIORITY);
  priorityRow("collection", "first-by-priority", COLLECTION_PRIORITY);
  priorityRow("originalLanguage", "first-by-priority", LANGUAGE_PRIORITY);
  priorityRow("country", "first-by-priority", COUNTRY_PRIORITY);
  if (type === "show") priorityRow("network", "first-by-priority", NETWORK_PRIORITY);
  priorityRow("playtimeHours", "single-source", ["rawg"]);
  priorityRow("timeToBeat", "single-source", ["igdb"]);

  // ── Per-source dates (all kept, deduped by value) ─────────────
  {
    const perSource = collect(RELEASE_DATE_PRIORITY, "releaseDate");
    const dates: { source: Source; date: string }[] = [];
    for (const s of RELEASE_DATE_PRIORITY) {
      const date = perSource[s];
      if (date) dates.push({ source: s, date });
    }
    const uniqueDates = dates.filter((d, i) => dates.findIndex((x) => x.date === d.date) === i);
    rows.push({ field: "dates", strategy: "union", priority: RELEASE_DATE_PRIORITY, perSource, final: uniqueDates, winners: uniqueDates.map((d) => d.source) });
  }

  // ── Union fields (same source lists + slices as mergeLinks) ───
  unionRow("images", IMAGE_SOURCES, dedup(unionValues(IMAGE_SOURCES, norm, "images")).slice(0, 12), (x) => x);
  unionRow("tags", TAG_SOURCES, dedup(mergeTagTiers(norm, NO_CORRECTIONS).map((t) => t.name)).slice(0, 30), (x) => x);
  unionRow("keywords", TAG_SOURCES, keywordNames(norm, NO_CORRECTIONS), (x) => x);
  unionRow("platforms", PLATFORM_SOURCES, dedup(unionValues(PLATFORM_SOURCES, norm, "platforms")).slice(0, 10), (x) => x);
  unionRow("communityRatings", RATING_SOURCES, unionValues(RATING_SOURCES, norm, "communityRatings"), (x) => x.source);
  unionRow("gameModes", GAME_MODE_SOURCES, dedup(unionValues(GAME_MODE_SOURCES, norm, "gameModes")).slice(0, 8), (x) => x);
  unionRow("dlc", DLC_SOURCES, dedup(unionValues(DLC_SOURCES, norm, "dlc")).slice(0, 12), (x) => x);
  unionRow("certification", CERTIFICATION_SOURCES, dedup(unionValues(CERTIFICATION_SOURCES, norm, "certification")).slice(0, 6), (x) => x);

  {
    const all = unionValues(STORE_LINK_SOURCES, norm, "storeLinks") as { name: string; url: string; source: Source }[];
    const storeFinal = all.filter((l, i) => all.findIndex((x) => x.name === l.name) === i);
    rows.push({
      field: "storeLinks",
      strategy: "union",
      priority: STORE_LINK_SOURCES,
      perSource: collect(STORE_LINK_SOURCES, "storeLinks", true),
      final: storeFinal,
      winners: Array.from(new Set(storeFinal.map((l) => l.source))),
    });
  }

  // ── Trailer (first YouTube key by TRAILER_SOURCES, Steam store fallback) ──
  {
    priorityRow("trailerYoutubeKey", "first-by-priority", TRAILER_SOURCES.filter((s) => s !== "steam"));
    const steamUrl = norm.get("steam")?.steamTrailerUrl ?? null;
    rows.push({
      field: "steamTrailerUrl",
      strategy: "single-source",
      priority: ["steam"],
      perSource: norm.has("steam") ? { steam: steamUrl } : {},
      final: steamUrl,
      winners: steamUrl ? ["steam"] : [],
    });
  }

  // ── TMDB-only fields ──────────────────────────────────────────
  {
    const tmdb = norm.get("tmdb");
    const tmdbRow = (field: string, value: any) => {
      const nonEmpty = !empty(value) && !(Array.isArray(value) && value.length === 0);
      rows.push({
        field,
        strategy: "tmdb-only",
        priority: ["tmdb"],
        perSource: tmdb !== undefined ? { tmdb: value } : {},
        final: value,
        winners: nonEmpty ? ["tmdb"] : [],
      });
    };
    tmdbRow("director", tmdb?.director ?? null);
    tmdbRow("cast", tmdb?.cast ?? []);
    tmdbRow("streamingProviders", tmdb?.streamingProviders ?? []);
  }

  return rows;
}

// ── Merge for canonical record (used when upserting media_items) ──

export function mergeForCanonical(links: { source: Source; data: any }[]): {
  title: string;
  releaseDate: string | null;
  posterUrl: string | null;
} {
  // Only the canonical fields are needed; normalize the few sources involved and
  // pick by the same priority orders mergeLinks uses.
  const norm = new Map<Source, SourceNormalized>();
  for (const l of links) {
    // Type is unknown here; canonical fields (title/date/poster) don't depend on it.
    norm.set(l.source, normalizeSource(l.source, l.data, "movie"));
  }
  return {
    title: pickField(TITLE_PRIORITY, norm, "title") ?? "Unknown",
    releaseDate: primaryDate(norm),
    posterUrl: pickField(POSTER_PRIORITY, norm, "poster"),
  };
}

/**
 * A title's date before any country's own: a game's earliest, a book's Open Library year when
 * Hardcover names another, else the priority order. ONE rule for the doc and for the canonical
 * row (`media_items.release_date`, what the device's catalog copy and every card read): the
 * canonical merge skipped the book rule, so Hardcover's "0030" for Der Kanon mechanischer Seelen
 * stood on the row while the doc said 2017, and Search showed the book twice (2026-11-13).
 */
function primaryDate(norm: Map<Source, SourceNormalized>): string | null {
  return earliestGameDate(norm) ?? bookDateDisagreement(norm) ?? pickField(RELEASE_DATE_PRIORITY, norm, "releaseDate");
}

/**
 * A game's release date: the EARLIEST full date its game sources hold, not
 * Steam's. Steam's is the PC date, so The Last of Us Part I read 2023 over its
 * 2022 PS5 launch (2026-10-23); where Steam is first (an early-access launch),
 * the earliest is Steam's anyway. Null for anything without a game source, and
 * when no game source has a full date, which leaves the priority order to decide.
 */
function earliestGameDate(norm: Map<Source, SourceNormalized>): string | null {
  const full = (["steam", "igdb", "rawg"] as Source[])
    .map((s) => norm.get(s)?.releaseDate)
    .filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  return full[0] ?? null;
}

/**
 * Open Library's date when Hardcover's names another YEAR, else null (the
 * priority list decides, Hardcover first, for the day it adds). Since
 * 2026-11-02 most Open Library books carry a Hardcover link, and a Hardcover
 * date can be an edition's or a placeholder (Doors of Stone reads 2013-04-01);
 * Open Library's first year of print is the safer of two that disagree.
 */
function bookDateDisagreement(norm: Map<Source, SourceNormalized>): string | null {
  const hc = norm.get("hardcover")?.releaseDate;
  const ol = norm.get("openlibrary")?.releaseDate;
  return hc && ol && hc.slice(0, 4) !== ol.slice(0, 4) ? ol : null;
}

// ── Normalization for matching ────────────────────────────────────

// Re-exported from the dependency-free module so existing `@/lib/merge` importers
// keep working while db.ts imports the same rule directly (no duplicated logic).
export { normalizeName } from "./normalize";

export function extractYear(date: string | null): number | null {
  if (!date) return null;
  const m = date.match(/^(\d{4})/);
  return m ? parseInt(m[1]) : null;
}

// ── Policy helpers ─────────────────────────────────────────────────

const SAME_RELEASE_CYCLE_MS = 3 * 365 * 86400000;

/**
 * The date to show for a country: its own, when that belongs to the same
 * release cycle as the primary date, else the primary. The rule is explained
 * where mergeLinks calls it. Exported so the Worker's dates-for-my-titles
 * answer applies the same guard as the item page.
 */
export function regionalReleaseDate(primary: string | null, regionDate: string | null): string | null {
  if (!regionDate) return primary;
  if (!primary) return regionDate;
  return Math.abs(Date.parse(regionDate) - Date.parse(primary)) <= SAME_RELEASE_CYCLE_MS ? regionDate : primary;
}

// Pick a per-region value for the user's country, with a best-effort fallback
// (US → GB → any) so "where to watch" still shows something when the exact
// region is absent. Used for streaming; release dates use a STRICT country match
// (see mergeLinks) since a wrong region's date would mislead. T22.
function pickRegion<T>(map: Record<string, T> | undefined, country: string): T | undefined {
  if (!map) return undefined;
  return map[country] ?? map.US ?? map.GB ?? map[Object.keys(map)[0]];
}

// First non-null value for a field across sources in priority order.
function pickField(priority: Source[], norm: Map<Source, SourceNormalized>, field: keyof SourceNormalized): any {
  for (const s of priority) {
    const v = norm.get(s)?.[field];
    if (v !== null && v !== undefined) return v;
  }
  return null;
}

// Longest non-empty string for a field across sources (descriptions).
function pickLongestField(priority: Source[], norm: Map<Source, SourceNormalized>, field: keyof SourceNormalized): string | null {
  let best: string | null = null;
  for (const s of priority) {
    const v = norm.get(s)?.[field] as string | null | undefined;
    if (v && (!best || v.length > best.length)) best = v;
  }
  return best;
}

// Concatenate an array-valued field across sources (in list order), before dedup.
function unionValues(sources: Source[], norm: Map<Source, SourceNormalized>, field: keyof SourceNormalized): any[] {
  const out: any[] = [];
  for (const s of sources) {
    const v = norm.get(s)?.[field] as any[] | undefined;
    if (v) out.push(...v);
  }
  return out;
}

function dedup(arr: string[]): string[] {
  const seen = new Set<string>();
  return arr.filter((x) => {
    if (!x || seen.has(x)) return false;
    seen.add(x);
    return true;
  });
}
