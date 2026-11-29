import type { Source, MediaType, CommunityRating, EnrichedItem, TagTier, TieredTag } from "@/types";
import { bookDate, bookSubjects, coverUrl, plausibleBookYear } from "@/lib/sources/bookPure";
import { plainDescription } from "@/lib/plainText";
import { bggFranchises, bggThemes } from "@/lib/sources/bggPure";
import { categorizeTag } from "@/lib/tags";
import { languageHome, titleLanguage, tmdbOriginCountries, TITLE_LANGUAGES } from "@/lib/titles";

// ── A1: per-source normalizers ────────────────────────────────────────────────
// Each source maps its raw_data → a SourceNormalized partial (one place per
// platform). merge.ts is now pure POLICY (priority/union over these partials);
// adding a source = one normalizer here + its priority-list entry, with zero edits
// to the merge logic. This replaces the old field-oriented switch(source) monolith
// where one platform's knowledge was smeared across ~20 extractors.

export interface SourceNormalized {
  // single-value
  title?: string | null;
  description?: string | null;
  releaseDate?: string | null;
  poster?: string | null;     // portrait box-art (2:3) — for the card view
  backdrop?: string | null;   // landscape art (≈16:9) — for the list-row thumbnail
  tagline?: string | null;
  developer?: string | null;
  publisher?: string | null;
  metacritic?: number | null;
  steamReviewLabel?: string | null;
  letterboxdRating?: number | null;
  runtimeMinutes?: number | null;
  status?: string | null;
  collection?: string | null;
  originalLanguage?: string | null;
  country?: string | null;
  network?: string | null;
  playtimeHours?: number | null;
  timeToBeat?: EnrichedItem["timeToBeat"];
  director?: string | null;
  imdbId?: string | null;
  trailerYoutubeKey?: string | null;
  steamTrailerUrl?: string | null;
  // books and board games (2026-10-17)
  authors?: string[];
  pageCount?: number | null;
  isbn?: string | null;
  /** A print edition's ISBN-10 per language (ISO 639-1), for "Where to buy" (buyLinks.ts). */
  editionIsbns?: Record<string, string>;
  designers?: string[];
  players?: { min: number | null; max: number | null } | null;
  playTimeMinutes?: number | null;
  minAge?: number | null;
  weight?: number | null;
  // multi-value (union)
  images?: string[];
  tags?: string[];
  /**
   * The same tags with their tier, in the source's own rank order (2026-10-25).
   * `tags` is the flat display list; this is what the merge builds the facets
   * from. A normalizer sets both through `tiered()`, so they cannot drift.
   */
  tiers?: TieredTag[];
  platforms?: string[];
  certification?: string[];
  gameModes?: string[];
  dlc?: string[];
  keywords?: string[];
  /** The title per language, ISO 639-1, as the source names it (src/lib/titles.ts compacts them). */
  titles?: Record<string, string>;
  /** Names that find the title and are never shown: the original, a romanization, another name. */
  aka?: string[];
  communityRatings?: CommunityRating[];
  storeLinks?: { name: string; url: string; source: Source }[];
  cast?: { name: string; character: string | null; profileUrl?: string | null }[];
  streamingProviders?: { name: string; logoPath: string | null; providerId: number }[];
  // T22: full per-region maps so merge can pick the user's country. Streaming for
  // every region TMDB returns; release dates per region (movies).
  // P18 (2026-08-03): each region also carries its JustWatch title-page `link`
  // and which bucket won (`offerType`) — one of each per REGION, not per
  // provider, since that's the shape project.ts v3 stores.
  streamingByRegion?: Record<
    string,
    {
      providers: { name: string; logoPath: string | null; providerId: number }[];
      link: string | null;
      offerType: string | null;
    }
  >;
  releaseDatesByRegion?: Record<string, string>;
  // tmdb-only facts
  budget?: number | null;
  revenue?: number | null;
  seasonCount?: number | null;
  episodeCount?: number | null;
  nextEpisode?: EnrichedItem["nextEpisode"];
}

// ── Shared formatting helpers ─────────────────────────────────────────────────

// TMDB's release types: 1 premiere, 2 limited cinema run, 3 cinema, 4 digital,
// 5 physical, 6 TV. The order a country's ONE date is looked for in.
const REGIONAL_DATE_PREFERENCE: number[][] = [[2, 3], [4], [1]];

/**
 * The one date to show for a country, out of TMDB's list of that country's
 * releases: the earliest cinema date, limited or wide. That is the date TMDB's
 * own regional discover answers with (probed 2026-10-10: 19 of 19 films whose
 * limited and wide dates differ), so the item page and the calendar agree.
 * A film with no cinema date takes its digital one, then a premiere, then
 * whatever is left.
 *
 * ⚠️ The types are a preference ORDER, not a set. Taking the earliest date of
 * any of them put a festival screening ahead of the cinema release: a film
 * shown at the Berlinale in February read as out in February when it opened in
 * November.
 */
export function pickRegionalReleaseDate(dates: { release_date?: string | null; type?: number }[]): string | null {
  const dated = dates.filter((x) => x?.release_date).sort((a, b) => (a.release_date! < b.release_date! ? -1 : 1));
  if (!dated.length) return null;
  for (const types of REGIONAL_DATE_PREFERENCE) {
    const hit = dated.find((x) => types.includes(x.type as number));
    if (hit) return String(hit.release_date).slice(0, 10);
  }
  return String(dated[0].release_date).slice(0, 10);
}

// IGDB images are referenced by image_id → build a sized CDN URL.
function igdbImg(imageId: string | undefined | null, size: string): string | null {
  return imageId ? `https://images.igdb.com/igdb/image/upload/${size}/${imageId}.jpg` : null;
}

// Slug → Title Case ("science-fiction" → "Science Fiction") so Trakt's slugged
// genres/statuses dedup against TMDB's display names.
function titleCaseSlug(s: string): string {
  return s.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/** The names in `lists`, each tier in the order given, as a source's tiered tags. Non-strings and blanks are dropped. */
function tiered(...lists: [TagTier, unknown[] | undefined][]): TieredTag[] {
  const out: TieredTag[] = [];
  for (const [tier, names] of lists) {
    for (const n of names ?? []) if (typeof n === "string" && n.trim()) out.push({ name: n.trim(), tier });
  }
  return out;
}
const names = (xs: unknown[] | undefined): string[] => (xs ?? []).map((x: any) => (typeof x === "string" ? x : x?.name)).filter((n: unknown): n is string => typeof n === "string" && !!n);
const flat = (tiers: TieredTag[]): string[] => tiers.map((t) => t.name);

/**
 * A ranked list with its noise last. IGDB and RAWG put "steam achievements",
 * "digital distribution" and "playstation trophies" among a game's first
 * keywords and tags; those file as Meta / Noise and weigh nothing, so with a cap
 * on the tier they would only take a slot from a tag that says something. The
 * order among the rest is the source's own, which for IGDB's keywords and
 * RAWG's tags reads as most relevant first.
 */
function noiseLast(list: string[]): string[] {
  const isNoise = (n: string) => categorizeTag(n.toLowerCase().replace(/[-_\s]+/g, " ").trim()) === "meta";
  return [...list.filter((n) => !isNoise(n)), ...list.filter(isNoise)];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function trailerKeyFromUrl(url: any): string | null {
  const m = String(url ?? "").match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);
  return m?.[1] ?? null;
}

// ── TMDB ──────────────────────────────────────────────────────────────────────

/**
 * A film's or show's names (2026-11-21). TMDB answers in English when no
 * language is asked for, so `title` is the English one. A translation per
 * kept language, the one for the language's home country first ("de" from DE
 * before AT); an empty translation means "the same as the original" and is
 * skipped. The original title is the original language's name and a search-only
 * name, as are the alternative titles of the countries it comes from: "Kimi no
 * Na wa." (romaji, JP) for Your Name. The projection keeps exactly what this
 * reads (project.ts, `projectTmdbTitles`).
 */
export function tmdbTitleNames(d: any): Pick<SourceNormalized, "titles" | "aka"> {
  const titles: Record<string, string> = {};
  const english = d.title ?? d.name;
  if (typeof english === "string" && english.trim()) titles.en = english;
  const rows: any[] = Array.isArray(d.translations?.translations) ? d.translations.translations : [];
  const named = rows
    .map((r) => ({ lang: titleLanguage(r?.iso_639_1), country: String(r?.iso_3166_1 ?? ""), title: r?.data?.title ?? r?.data?.name }))
    .filter((r): r is { lang: string; country: string; title: string } => !!r.lang && typeof r.title === "string" && !!r.title.trim());
  for (const lang of TITLE_LANGUAGES) {
    if (lang in titles) continue;
    const of = named.filter((r) => r.lang === lang);
    const pick = of.find((r) => r.country === languageHome(lang)) ?? of[0];
    if (pick) titles[lang] = pick.title;
  }
  const original = d.original_title ?? d.original_name;
  const originalLang = titleLanguage(d.original_language);
  if (originalLang && !(originalLang in titles) && typeof original === "string" && original.trim()) titles[originalLang] = original;
  const aka: string[] = typeof original === "string" && original.trim() ? [original] : [];
  const homes = tmdbOriginCountries(d);
  const alts: any[] = d.alternative_titles?.titles ?? d.alternative_titles?.results ?? [];
  // A romanization first: it is what somebody types who cannot type the original.
  const fromHome = (Array.isArray(alts) ? alts : []).filter((a) => homes.has(a?.iso_3166_1) && typeof a?.title === "string" && a.title.trim());
  fromHome.sort((a, b) => Number(/roma/i.test(String(b.type ?? ""))) - Number(/roma/i.test(String(a.type ?? ""))));
  for (const a of fromHome) aka.push(a.title);
  return { ...(Object.keys(titles).length ? { titles } : {}), ...(aka.length ? { aka } : {}) };
}

function normalizeTmdb(d: any, type: MediaType): SourceNormalized {
  const out: SourceNormalized = {};
  out.title = d.title ?? d.name ?? null;
  out.description = d.overview ?? null;
  out.releaseDate = d.release_date ?? d.first_air_date ?? null;
  out.poster = d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : null;
  out.backdrop = d.backdrop_path ? `https://image.tmdb.org/t/p/w780${d.backdrop_path}` : null;
  out.tagline = d.tagline || null;
  out.runtimeMinutes = type === "movie"
    ? (d.runtime || null)
    : (d.episode_run_time?.[0] ?? d.last_episode_to_air?.runtime ?? null);
  out.status = d.status || null;
  out.collection = d.belongs_to_collection?.name ?? null;
  out.originalLanguage = (() => {
    const iso = d.original_language;
    if (!iso) return null;
    return (d.spoken_languages ?? []).find((l: any) => l.iso_639_1 === iso)?.english_name ?? iso.toUpperCase();
  })();
  out.country = d.production_countries?.[0]?.name ?? d.origin_country?.[0] ?? null;
  out.network = d.networks?.[0]?.name ?? null;
  Object.assign(out, tmdbTitleNames(d));

  // certification (union; TMDB carries DE + US)
  out.certification = (() => {
    const cert: string[] = [];
    if (type === "movie") {
      const results: any[] = d.release_dates?.results ?? [];
      const certOf = (iso: string) =>
        results.find((r) => r.iso_3166_1 === iso)?.release_dates?.find((x: any) => x.certification)?.certification ?? null;
      const de = certOf("DE"); if (de) cert.push(`FSK ${de}`);
      const us = certOf("US"); if (us) cert.push(us);
    } else {
      const ratings: any[] = d.content_ratings?.results ?? [];
      const de = ratings.find((r) => r.iso_3166_1 === "DE")?.rating; if (de) cert.push(`FSK ${de}`);
      const us = ratings.find((r) => r.iso_3166_1 === "US")?.rating; if (us) cert.push(us);
    }
    return cert;
  })();

  out.communityRatings = d.vote_average > 0
    ? [{ source: "tmdb", label: "TMDB", score: round1(d.vote_average), outOf: 10, votes: d.vote_count ?? null }]
    : [];

  const images: string[] = [];
  if (d.poster_path) images.push(`https://image.tmdb.org/t/p/w500${d.poster_path}`);
  if (d.backdrop_path) images.push(`https://image.tmdb.org/t/p/w780${d.backdrop_path}`);
  out.images = images;

  // Genres are the tags; the keywords stay their own display field (merge.ts
  // keeps `keywords` TMDB-only) and reach the facets through `tiers`.
  out.tiers = tiered(["genre", names(d.genres)], ["keyword", names(d.keywords?.keywords ?? d.keywords?.results)]);
  out.tags = names(d.genres);

  const storeLinks: SourceNormalized["storeLinks"] = [];
  if (d.id && type === "movie") storeLinks!.push({ name: "TMDB", url: `https://www.themoviedb.org/movie/${d.id}`, source: "tmdb" });
  if (d.id && type === "show") storeLinks!.push({ name: "TMDB", url: `https://www.themoviedb.org/tv/${d.id}`, source: "tmdb" });
  if (d.homepage) storeLinks!.push({ name: "Official site", url: d.homepage, source: "tmdb" });
  if (d.external_ids?.imdb_id) storeLinks!.push({ name: "IMDb", url: `https://www.imdb.com/title/${d.external_ids.imdb_id}/`, source: "tmdb" });
  out.storeLinks = storeLinks;

  out.trailerYoutubeKey = (() => {
    const vids: any[] = d.videos?.results ?? [];
    const t = vids.find((v) => v.site === "YouTube" && v.type === "Trailer" && v.official)
      ?? vids.find((v) => v.site === "YouTube" && v.type === "Trailer")
      ?? vids.find((v) => v.site === "YouTube");
    return t?.key ?? null;
  })();

  // Full per-region streaming map (merge picks the user's country — T22). The
  // legacy DE-first `streamingProviders` is kept for the debug explainer.
  // P18: `offerType` is DERIVED from which bucket is populated — a genuine
  // TMDB response never sends an `offerType` field itself, only project.ts's
  // v3 projection writes one. Deriving it here the same structural way (same
  // flatrate/free/ads/rent/buy priority order as project.ts's
  // PROVIDER_PRIORITY) keeps normalize(original) === normalize(projected):
  // reading a stored `region.offerType` instead would only ever be present on
  // an already-projected blob, and would read as null on every genuine
  // original payload — a false mismatch, not a real loss. `link`, by
  // contrast, IS a real field TMDB sends, so it's read as-is; project.ts
  // keeps it verbatim.
  out.streamingByRegion = (() => {
    const results = d["watch/providers"]?.results;
    if (!results) return undefined;
    const map: NonNullable<SourceNormalized["streamingByRegion"]> = {};
    for (const [iso, region] of Object.entries<any>(results)) {
      const key = (["flatrate", "free", "ads", "rent", "buy"] as const).find((k) => region?.[k]?.length);
      if (!key) continue;
      map[iso] = {
        providers: region[key].map((p: any) => ({ name: p.provider_name, logoPath: p.logo_path ?? null, providerId: p.provider_id })),
        link: region?.link ?? null,
        offerType: key,
      };
    }
    return Object.keys(map).length ? map : undefined;
  })();
  out.streamingProviders = (() => {
    const m = out.streamingByRegion;
    return m ? (m.DE ?? m.US ?? m[Object.keys(m)[0]]).providers : [];
  })();

  // Per-region release dates (movies). TMDB carries several dates per country;
  // one is picked for each here, and merge picks the user's region (T22).
  out.releaseDatesByRegion = (() => {
    if (type !== "movie") return undefined;
    const results: any[] = d.release_dates?.results ?? [];
    const map: Record<string, string> = {};
    for (const r of results) {
      const iso = r.iso_3166_1;
      const picked = iso ? pickRegionalReleaseDate(r.release_dates ?? []) : null;
      if (picked) map[iso] = picked;
    }
    return Object.keys(map).length ? map : undefined;
  })();

  out.director = type === "show"
    ? (d.created_by?.[0]?.name ?? null)
    : ((d.credits?.crew ?? []).find((c: any) => c.job === "Director")?.name ?? null);
  out.cast = (d.credits?.cast ?? []).slice(0, 8).map((c: any) => ({
    name: c.name,
    character: c.character ?? null,
    profileUrl: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null,
  }));
  out.keywords = (d.keywords?.keywords ?? d.keywords?.results ?? []).map((k: any) => k.name).filter(Boolean);

  out.imdbId = d.external_ids?.imdb_id ?? d.imdb_id ?? null;
  out.budget = d.budget > 0 ? d.budget : null;
  out.revenue = d.revenue > 0 ? d.revenue : null;
  out.seasonCount = type === "show" ? (d.number_of_seasons ?? null) : null;
  out.episodeCount = type === "show" ? (d.number_of_episodes ?? null) : null;
  out.nextEpisode = type === "show" && d.next_episode_to_air
    ? {
        name: d.next_episode_to_air.name ?? null,
        airDate: d.next_episode_to_air.air_date ?? null,
        season: d.next_episode_to_air.season_number ?? null,
        episode: d.next_episode_to_air.episode_number ?? null,
      }
    : null;
  return out;
}

// ── Trakt ─────────────────────────────────────────────────────────────────────

function normalizeTrakt(d: any, type: MediaType): SourceNormalized {
  const out: SourceNormalized = {};
  out.title = d.title ?? d.show?.title ?? null;
  out.description = d.overview ?? null;
  out.releaseDate = d.released ?? d.first_aired?.split("T")[0] ?? null;
  out.poster = null;
  out.tagline = d.tagline || null;
  out.runtimeMinutes = d.runtime || null;
  out.status = d.status ? titleCaseSlug(String(d.status).replace(/\s+/g, "-")) : null;
  out.originalLanguage = d.language ? String(d.language).toUpperCase() : null;
  out.country = d.country ? String(d.country).toUpperCase() : null;
  out.network = d.network ?? null;
  out.certification = d.certification ? [d.certification] : [];
  out.communityRatings = d.rating > 0
    ? [{ source: "trakt", label: "Trakt", score: round1(d.rating), outOf: 10, votes: d.votes ?? null }]
    : [];
  const slugNames = (xs: unknown[] | undefined) => (xs ?? []).filter((g: any) => typeof g === "string").map(titleCaseSlug);
  out.tiers = tiered(["genre", slugNames(d.genres)], ["theme", slugNames(d.subgenres)]);
  out.tags = flat(out.tiers);

  const storeLinks: SourceNormalized["storeLinks"] = [];
  const slug = d.ids?.slug;
  if (slug) storeLinks!.push({ name: "Trakt", url: `https://trakt.tv/${type === "show" ? "shows" : "movies"}/${slug}`, source: "trakt" });
  if (d.homepage) storeLinks!.push({ name: "Official site", url: d.homepage, source: "trakt" });
  if (d.ids?.imdb) storeLinks!.push({ name: "IMDb", url: `https://www.imdb.com/title/${d.ids.imdb}/`, source: "trakt" });
  if (d.social_ids?.wikipedia) storeLinks!.push({ name: "Wikipedia", url: `https://en.wikipedia.org/wiki/${d.social_ids.wikipedia}`, source: "trakt" });
  out.storeLinks = storeLinks;

  out.trailerYoutubeKey = trailerKeyFromUrl(d.trailer);
  out.imdbId = d.ids?.imdb ?? null;
  return out;
}

// ── Letterboxd ────────────────────────────────────────────────────────────────

function normalizeLetterboxd(d: any): SourceNormalized {
  const out: SourceNormalized = {};
  out.title = d.name ?? null;
  out.description = d.description ?? null;
  out.releaseDate = d.releaseYear ? `${d.releaseYear}-01-01` : null;
  out.poster = d.posterUrl ?? d.poster?.versions?.[0]?.url ?? null;
  out.tagline = d.tagline || null;
  out.runtimeMinutes = d.runTime || null;
  out.letterboxdRating = typeof d.averageRating === "number" ? d.averageRating : null;
  out.communityRatings = typeof d.averageRating === "number"
    ? [{ source: "letterboxd", label: "Letterboxd", score: round1(d.averageRating), outOf: 5 }]
    : [];
  out.tiers = tiered(["genre", names(d.genres)]);
  out.tags = flat(out.tiers);

  const images: string[] = [];
  if (d.posterUrl) images.push(d.posterUrl);
  for (const v of d.poster?.versions ?? []) if (v.url) images.push(v.url);
  out.images = images;

  const storeLinks: SourceNormalized["storeLinks"] = [];
  if (d.id) storeLinks!.push({ name: "Letterboxd", url: `https://letterboxd.com/film/${d.id}/`, source: "letterboxd" });
  for (const l of d.links ?? []) if (l.type === "imdb" && l.url) storeLinks!.push({ name: "IMDb", url: l.url, source: "letterboxd" });
  out.storeLinks = storeLinks;

  out.director = d.directors?.[0]?.name ?? null;
  return out;
}

// ── Steam ─────────────────────────────────────────────────────────────────────

function normalizeSteam(d: any): SourceNormalized {
  const out: SourceNormalized = {};
  const appId = d.appid;
  out.title = d.name ?? null;
  out.description = d.basic_info?.short_description ?? d.short_description ?? null;
  out.releaseDate = (() => {
    const r = d.release;
    if (!r) return null;
    if (r.steam_release_date) return new Date(r.steam_release_date * 1000).toISOString().split("T")[0];
    if (r.custom_release_date?.date) {
      const p = Date.parse(r.custom_release_date.date);
      if (!isNaN(p)) return new Date(p).toISOString().split("T")[0];
    }
    return null;
  })();
  // Portrait box-art (library_capsule, ≈600×900) when the enriched assets are
  // present; else fall back to the landscape header (un-enriched owned-games).
  const steamCapsule = d.assets?.asset_url_format && d.assets?.library_capsule
    ? `https://shared.fastly.steamstatic.com/store_item_assets/${d.assets.asset_url_format.replace("${FILENAME}", d.assets.library_capsule)}`
    : null;
  const steamHeader = appId ? `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg` : null;
  out.poster = steamCapsule ?? steamHeader;
  out.backdrop = steamHeader;
  out.steamReviewLabel = d.reviews?.summary_filtered?.review_score_label ?? null;
  out.developer = d.basic_info?.developers?.[0]?.name ?? null;
  out.publisher = d.basic_info?.publishers?.[0]?.name ?? null;
  out.certification = (() => {
    const r = d.game_rating;
    if (!r?.rating) return [];
    // SM4: `type` is Steam's internal rating-system id, not a display label —
    // "steam_germany" is the German storefront's USK-aligned age rating and was
    // rendering raw as "STEAM_GERMANY 6". Map the known systems; unknown ones
    // fall back to title-cased words instead of UPPER_SNAKE.
    const SYSTEM_LABEL: Record<string, string> = {
      esrb: "ESRB", pegi: "PEGI", usk: "USK", steam_germany: "USK",
      cero: "CERO", bbfc: "BBFC", dejus: "ClassInd", csrr: "CSRR", kgrb: "GRAC",
    };
    const type = String(r.type ?? "").toLowerCase();
    const label = SYSTEM_LABEL[type] ??
      type.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    return [`${label} ${r.rating}`.trim()];
  })();
  out.communityRatings = (() => {
    const s = d.reviews?.summary_filtered;
    return s?.percent_positive > 0
      ? [{ source: "steam", label: "Steam", score: s.percent_positive, outOf: 100, votes: s.review_count ?? null }]
      : [];
  })();

  const images: string[] = [];
  if (appId) images.push(`https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`);
  if (d.assets?.asset_url_format && d.assets?.hero_capsule) {
    const path = d.assets.asset_url_format.replace("${FILENAME}", d.assets.hero_capsule);
    images.push(`https://shared.fastly.steamstatic.com/store_item_assets/${path}`);
  }
  for (const s of (d.screenshots?.all_ages_screenshots ?? []).slice(0, 5)) {
    if (s.filename) images.push(`https://shared.fastly.steamstatic.com/store_item_assets/${s.filename}`);
  }
  out.images = images;

  // Steam's store tags, voted and ranked by the crowd, resolved to names when
  // the payload was stored (sources/steam.ts). The old site kept eight; the
  // Worker's cron step keeps every one Steam answers with.
  out.tiers = tiered(["voted", Array.isArray(d.resolvedTags) ? d.resolvedTags : []]);
  out.tags = flat(out.tiers);
  out.platforms = Object.entries(d.platforms ?? {})
    .filter(([k, v]) => ["windows", "mac", "linux"].includes(k) && v === true)
    .map(([k]) => k.charAt(0).toUpperCase() + k.slice(1));
  out.dlc = (d.included_items?.included_apps ?? [])
    .map((a: any) => a.name)
    .filter((n: any) => n && n !== d.name);

  out.storeLinks = appId ? [{ name: "Steam", url: `https://store.steampowered.com/app/${appId}`, source: "steam" }] : [];
  out.steamTrailerUrl = (d.trailers?.highlights?.length ?? 0) > 0
    ? `https://store.steampowered.com/app/${appId}` : null;
  return out;
}

// ── RAWG ──────────────────────────────────────────────────────────────────────

function normalizeRawg(d: any): SourceNormalized {
  const out: SourceNormalized = {};
  out.title = d.name ?? null;
  out.description = d.description_raw ?? d.description ?? null;
  out.releaseDate = d.released ?? null;
  // RAWG only carries landscape art — same image serves as poster fallback and
  // backdrop (POSTER_PRIORITY prefers Steam/IGDB portrait art when present).
  out.poster = d.background_image ?? null;
  out.backdrop = d.background_image ?? null;
  out.metacritic = typeof d.metacritic === "number" ? d.metacritic : null;
  out.developer = d.developers?.[0]?.name ?? null;
  out.publisher = d.publishers?.[0]?.name ?? null;
  out.playtimeHours = d.playtime > 0 ? d.playtime : null;
  out.certification = d.esrb_rating?.name ? [`ESRB ${d.esrb_rating.name}`] : [];
  out.communityRatings = (() => {
    const r: CommunityRating[] = [];
    if (d.rating > 0) r.push({ source: "rawg", label: "RAWG", score: round1(d.rating), outOf: 5, votes: d.ratings_count ?? null });
    if (typeof d.metacritic === "number") r.push({ source: "metacritic", label: "Metacritic", score: d.metacritic, outOf: 100, url: d.metacritic_url ?? null });
    return r;
  })();

  const images: string[] = [];
  if (d.background_image) images.push(d.background_image);
  if (d.background_image_additional) images.push(d.background_image_additional);
  for (const s of (d.screenshots ?? d.short_screenshots ?? []).slice(0, 5)) if (s.image) images.push(s.image);
  out.images = images;

  // RAWG's genres, then its user tags: voted by the crowd and ranked, English
  // ones only (the list carries Russian spellings of the same tags). Unused on
  // the facets until 2026-10-25, when provenance started to matter.
  const voted = noiseLast(names((d.tags ?? []).filter((t: any) => !t?.language || t.language === "eng")));
  out.tiers = tiered(["genre", names(d.genres)], ["voted", voted]);
  out.tags = flat(out.tiers);
  out.platforms = (d.platforms ?? []).map((p: any) => p.platform?.name).filter(Boolean);

  const storeLinks: SourceNormalized["storeLinks"] = [];
  if (d.slug) storeLinks!.push({ name: "RAWG", url: `https://rawg.io/games/${d.slug}`, source: "rawg" });
  for (const s of d.stores ?? []) if (s.url) storeLinks!.push({ name: s.store.name, url: s.url, source: "rawg" });
  if (d.website) storeLinks!.push({ name: "Official site", url: d.website, source: "rawg" });
  if (d.reddit_url) storeLinks!.push({ name: "Reddit", url: d.reddit_url, source: "rawg" });
  if (d.metacritic_url) storeLinks!.push({ name: "Metacritic", url: d.metacritic_url, source: "rawg" });
  out.storeLinks = storeLinks;
  return out;
}

// ── IGDB ──────────────────────────────────────────────────────────────────────

function normalizeIgdb(d: any): SourceNormalized {
  const out: SourceNormalized = {};
  out.title = d.name ?? null;
  // "Biohazard", "Zelda no Densetsu": they find the game, the shown name stays IGDB's.
  const akas = (Array.isArray(d.alternative_names) ? d.alternative_names : [])
    .map((a: any) => a?.name).filter((n: unknown): n is string => typeof n === "string" && !!n.trim());
  if (akas.length) out.aka = akas;
  out.description = d.summary ?? null;
  out.releaseDate = typeof d.first_release_date === "number"
    ? new Date(d.first_release_date * 1000).toISOString().split("T")[0] : null;
  out.poster = igdbImg(d.cover?.image_id, "t_cover_big");
  // Landscape art for the list thumbnail: first artwork, else first screenshot.
  out.backdrop = igdbImg(d.artworks?.[0]?.image_id ?? d.screenshots?.[0]?.image_id, "t_1080p");
  out.developer = (d.involved_companies ?? []).find((c: any) => c.developer)?.company?.name ?? null;
  out.publisher = (d.involved_companies ?? []).find((c: any) => c.publisher)?.company?.name ?? null;
  out.collection = d.franchises?.[0]?.name ?? null;
  out.timeToBeat = (() => {
    if (!d.time_to_beat) return null;
    const h = (s: any) => (typeof s === "number" && s > 0 ? round1(s / 3600) : null);
    const t = d.time_to_beat;
    const ttb = { hastily: h(t.hastily), normally: h(t.normally), completely: h(t.completely) };
    return ttb.hastily || ttb.normally || ttb.completely ? ttb : null;
  })();
  out.communityRatings = (() => {
    const r: CommunityRating[] = [];
    if (d.rating > 0) r.push({ source: "igdb", label: "IGDB", score: Math.round(d.rating), outOf: 100, votes: d.rating_count ?? null });
    if (d.aggregated_rating > 0) r.push({ source: "igdb-critics", label: "IGDB Critics", score: Math.round(d.aggregated_rating), outOf: 100, votes: d.aggregated_rating_count ?? null });
    return r;
  })();

  const images: string[] = [];
  const cover = igdbImg(d.cover?.image_id, "t_cover_big");
  if (cover) images.push(cover);
  for (const s of (d.screenshots ?? []).slice(0, 5)) { const u = igdbImg(s.image_id, "t_screenshot_huge"); if (u) images.push(u); }
  for (const a of (d.artworks ?? []).slice(0, 3)) { const u = igdbImg(a.image_id, "t_1080p"); if (u) images.push(u); }
  out.images = images;

  // Keywords (steampunk, atmospheric, soulslike, …) folded into `tags` — same
  // bucket genres/themes already use. `merge.ts`'s dedicated `keywords` field
  // is TMDB-only by design (movies/shows), so a game's flavor tags need to
  // ride in `tags` to reach the "Tags & details" section at all.
  //
  // Three tiers (2026-10-25): IGDB's genres, its themes, and its keywords,
  // which run to 278 on one game and read most relevant first for the first
  // handful, then trail off; the merge caps the tier. `steamTags` are the
  // store's voted tags, written onto this payload by the Worker's cron
  // (worker/src/cron.ts, runSteamTagsStep) for a game with a Steam page,
  // the way `collections` were: one payload, two provenances, kept apart here.
  out.tiers = tiered(
    ["genre", names(d.genres)], ["theme", names(d.themes)],
    ["voted", Array.isArray(d.steamTags) ? d.steamTags : []],
    ["keyword", noiseLast(names(d.keywords))],
  );
  out.tags = flat(out.tiers);
  out.platforms = (d.platforms ?? []).map((p: any) => p.name).filter(Boolean);
  out.gameModes = [
    ...(d.game_modes ?? []).map((m: any) => m.name),
    ...(d.player_perspectives ?? []).map((p: any) => p.name),
  ].filter(Boolean);
  out.dlc = [...(d.dlcs ?? []), ...(d.expansions ?? [])].map((x: any) => x.name).filter(Boolean);

  const storeLinks: SourceNormalized["storeLinks"] = [];
  if (d.url) storeLinks!.push({ name: "IGDB", url: d.url, source: "igdb" });
  const IGDB_SITE_NAMES: Record<number, string> = {
    1: "Official site", 3: "Wikipedia", 13: "Steam", 14: "Reddit",
    15: "itch.io", 16: "Epic Games", 17: "GOG", 18: "Discord",
  };
  for (const w of d.websites ?? []) { const name = IGDB_SITE_NAMES[w.type]; if (name && w.url) storeLinks!.push({ name, url: w.url, source: "igdb" }); }
  out.storeLinks = storeLinks;

  // videos[] are YouTube ids — prefer the one actually named "Trailer".
  const vids: any[] = d.videos ?? [];
  out.trailerYoutubeKey = (vids.find((v) => /trailer/i.test(v.name ?? "")) ?? vids[0])?.video_id ?? null;
  return out;
}

// ── Open Library (books) ──────────────────────────────────────────────────────
// The record is the work's search row plus its description (sources/openlibrary.ts).
function normalizeOpenLibrary(d: any): SourceNormalized {
  const out: SourceNormalized = {};
  out.title = typeof d.title === "string" ? d.title : null;
  // Each language's edition title (openlibrary.ts, `openLibraryTitles`). Absent on a record stored before 2026-11-21.
  if (d.titles && typeof d.titles === "object") out.titles = d.titles;
  // Open Library writes descriptions in Markdown (2026-10-23). Stripped here so
  // the longest-text rule (DESCRIPTION_PRIORITY) compares words, not link syntax.
  out.description = typeof d.description === "string" ? plainDescription(d.description) || null : null;
  out.releaseDate = bookDate(d);
  out.poster = coverUrl(d.cover_i);
  out.images = out.poster ? [out.poster] : [];
  // A book's subjects are its one tag list, reader-added and unranked: the keyword tier.
  out.tiers = tiered(["keyword", bookSubjects(d)]);
  out.tags = flat(out.tiers);
  out.collection = Array.isArray(d.series_name) && typeof d.series_name[0] === "string" ? d.series_name[0] : null;
  out.publisher = Array.isArray(d.publisher) && typeof d.publisher[0] === "string" ? d.publisher[0] : null;
  out.authors = Array.isArray(d.author_name) ? d.author_name.filter((a: unknown) => typeof a === "string").slice(0, 6) : [];
  out.pageCount = typeof d.number_of_pages_median === "number" ? d.number_of_pages_median : null;
  out.isbn = Array.isArray(d.isbn) && typeof d.isbn[0] === "string" ? d.isbn[0] : null;
  out.communityRatings = typeof d.ratings_average === "number" && d.ratings_average > 0
    ? [{ source: "openlibrary", label: "Open Library", score: Math.round(d.ratings_average * 10) / 10, outOf: 5, votes: d.ratings_count ?? null }]
    : [];
  const id = typeof d.id === "string" ? d.id : /\/works\/(OL\d+W)$/.exec(String(d.key ?? ""))?.[1];
  out.storeLinks = id ? [{ name: "Open Library", url: `https://openlibrary.org/works/${id}`, source: "openlibrary" }] : [];
  return out;
}

// ── Hardcover (books, second source) ─────────────────────────────────────────
// The record is a `HardcoverBook` (sources/hardcoverPure.ts): facts only, so
// there is no rating to normalize, by construction. The cover is already the
// address Fandex serves it from.
function normalizeHardcover(d: any): SourceNormalized {
  const out: SourceNormalized = {};
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  out.title = typeof d.title === "string" ? d.title : null;
  // Each language's edition title, read off the editions (hardcover.ts). Absent on a record stored before 2026-11-21.
  if (d.titles && typeof d.titles === "object") out.titles = d.titles;
  out.description = typeof d.description === "string" ? d.description : null;
  // Checked again on read: a record stored before `hardcoverDate` refused year 30 (2026-10-23)
  // still carries "0030", and a re-derive reads the stored record, not Hardcover.
  out.releaseDate = typeof d.releaseDate === "string" && plausibleBookYear(Number(d.releaseDate.slice(0, 4))) ? d.releaseDate : null;
  out.poster = typeof d.cover === "string" ? d.cover : null;
  out.images = out.poster ? [out.poster] : [];
  // Hardcover's genres and tags come as one list its readers voted on, genres
  // first; its moods follow (a record stored before 2026-11-02 has none).
  out.tiers = tiered(["voted", [...list(d.tags), ...list(d.moods)]]);
  out.tags = flat(out.tiers);
  out.collection = typeof d.series?.name === "string" ? d.series.name : null;
  out.authors = list(d.authors).slice(0, 6);
  out.pageCount = typeof d.pages === "number" ? d.pages : null;
  out.isbn = list(d.isbns)[0] ?? null;
  // Absent on a record stored before 2026-11-29, until the walk asks it again (worker/src/hardcoverWalk.ts).
  if (d.printIsbns && typeof d.printIsbns === "object" && !Array.isArray(d.printIsbns)) {
    const isbns = Object.fromEntries(Object.entries(d.printIsbns).filter((e): e is [string, string] => typeof e[1] === "string"));
    if (Object.keys(isbns).length) out.editionIsbns = isbns;
  }
  out.communityRatings = [];
  out.storeLinks = typeof d.slug === "string" && d.slug
    ? [{ name: "Hardcover", url: `https://hardcover.app/books/${d.slug}`, source: "hardcover" }]
    : [];
  return out;
}

// ── BoardGameGeek (board games) ──────────────────────────────────────────────
// The record is a parsed BGG `thing` (sources/bgg.ts, BggThing).
function normalizeBgg(d: any): SourceNormalized {
  const out: SourceNormalized = {};
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  out.title = typeof d.name === "string" ? d.name : null;
  out.description = typeof d.description === "string" ? d.description : null;
  out.releaseDate = typeof d.year === "number" && d.year > 0 ? String(d.year) : null;
  out.poster = d.image ?? d.thumbnail ?? null;
  out.images = out.poster ? [out.poster] : [];
  // BGG's categories are the genre, its mechanics the second classification, its theme families the tail.
  out.tiers = tiered(["genre", list(d.categories)], ["theme", list(d.mechanics)], ["keyword", bggThemes(list(d.families))]);
  out.tags = flat(out.tiers);
  out.collection = bggFranchises(list(d.families))[0] ?? null;
  out.publisher = list(d.publishers)[0] ?? null;
  out.designers = list(d.designers);
  out.players = d.minPlayers != null || d.maxPlayers != null ? { min: d.minPlayers ?? null, max: d.maxPlayers ?? null } : null;
  out.playTimeMinutes = typeof d.playingTime === "number" && d.playingTime > 0 ? d.playingTime : null;
  out.minAge = typeof d.minAge === "number" && d.minAge > 0 ? d.minAge : null;
  out.weight = typeof d.weight === "number" && d.weight > 0 ? Math.round(d.weight * 100) / 100 : null;
  out.communityRatings = typeof d.average === "number" && d.average > 0
    ? [{ source: "bgg", label: "BGG", score: Math.round(d.average * 10) / 10, outOf: 10, votes: d.usersRated ?? null }]
    : [];
  out.storeLinks = d.id ? [{ name: "BoardGameGeek", url: `https://boardgamegeek.com/boardgame/${d.id}`, source: "bgg" }] : [];
  return out;
}

// ── Registry ──────────────────────────────────────────────────────────────────
// New source = add one entry here. merge.ts never changes.
const NORMALIZERS: Partial<Record<Source, (data: any, type: MediaType) => SourceNormalized>> = {
  tmdb: normalizeTmdb,
  trakt: normalizeTrakt,
  letterboxd: (d) => normalizeLetterboxd(d),
  steam: (d) => normalizeSteam(d),
  rawg: (d) => normalizeRawg(d),
  igdb: (d) => normalizeIgdb(d),
  openlibrary: (d) => normalizeOpenLibrary(d),
  hardcover: (d) => normalizeHardcover(d),
  bgg: (d) => normalizeBgg(d),
};

export function normalizeSource(source: Source, data: any, type: MediaType): SourceNormalized {
  const fn = NORMALIZERS[source];
  return fn ? fn(data, type) : {};
}
