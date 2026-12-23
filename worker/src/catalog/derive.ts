// Everything a client is served about an item, computed once from its links.
//
// On Railway this was a cache in front of a derivation: `media_item_projection`
// held {facets, merged} and was rebuilt lazily on a read. Here it runs at WRITE
// time and the result is the stored row (`item_doc`), because a Worker request
// gets 10 ms of CPU and a read that has to parse provider blobs and merge them
// is exactly the work that budget cannot carry.
//
// Nothing below re-implements a rule. The merge, the facet extraction and the
// crowd-score maths are the site's own modules, imported, so an item reads the
// same in the app as it did on fandex.org.

import { mergeLinks, mergeForCanonical, extractYear, removedTagKeys } from "@/lib/merge";
import type { TagCorrections } from "@/lib/tagVotes";
import { extractFacets, type Facet } from "@/lib/facets";
import { representativeCommunity, averageCommunity } from "@/lib/ratings";
import { communityVotes } from "@/lib/ratingsSort";
import { DEFAULT_COUNTRY } from "@/lib/countries";
import { isIgdbAddon } from "@/lib/sources/igdb";
import type { EnrichedItem, MediaLink, MediaType, Source } from "@/types";

/**
 * Bump when the SHAPE of a stored doc changes (a field added to the vector, a
 * different merge rule). A doc stamped with an older number is corrected in
 * two ways: the item read re-merges it from the stored blobs on the way out
 * (catalog/read.ts), and the next write of the item re-derives and re-stamps it.
 * ⚠️ Nothing re-derives a stale row on a timer, so a bump that changes the
 * VECTOR or the facets reaches a device only as rows are refreshed.
 *
 * 2 (2026-10-10): a country's release date is its cinema date, not the earliest
 * of any kind. Only `merged.releaseDate` of a film moves.
 * 3 (2026-10-23): a game's date is the earliest of its game sources, Open
 * Library's description loses its Markdown, an impossible book year is none,
 * and the vector carries `addon`. The merged doc heals on read; the vector's
 * date and `addon` only on the next write (mark-addons.sql did the flag).
 * 4 (2026-10-25): the score's data fixes. Every tag facet carries its tier and
 * rank, keywords are capped per title, RAWG's and Steam's voted tags count, a
 * Japanese animated film or show carries `anime`, and a game's people come
 * from Wikidata (docs/fandex-score.md §3.9). The FACETS change, so the pool is
 * re-derived once by the cron (cron.ts, runRederiveStep) once Nils says go.
 * 5 (2026-11-21): a title's names. The merged doc and the vector carry
 * `titles` (per language) and `aka` (search-only), src/lib/titles.ts, so one
 * title is one entry in every language. Films and shows get theirs from the
 * TMDB refetch (PROJECTION_VERSION 5), books from the Hardcover titles walk,
 * games straight from the stored IGDB record through the re-derive walk.
 * 6 (2026-11-26): the page's tags. `merged.keywords` is every source's keyword
 * tier (a book's subjects, IGDB's keywords, TMDB's), up to 24, where it was
 * TMDB's first 12: a title's page shows a tag whether or not the score counts
 * it (src/lib/merge.ts, `KEYWORD_DISPLAY_CAP`). Only the merged doc moves, and
 * that heals on read; the vector and the FACETS are what they were, so no
 * device needs anything and the re-derive walk is not needed for this one.
 * 7 (2026-11-29): a book's catalogue headings. A subject Open Library chains
 * with commas ("Steampunk comic books, strips") is kept by its head, less the
 * form word ("Steampunk"), where it was dropped (src/lib/sources/bookPure.ts
 * `subjectHead`; Nils: Monstress on the steampunk page without the tag). The
 * merged doc heals on read, so a book's page shows the tag at once. A book's
 * FACETS gain the tags only as it is next written, or through the re-derive
 * walk once Nils gives the go (REDERIVE_GO_KEY): they move the score.
 * 8 (2026-12-08): a bookseller's category ("Fiction, science fiction,
 * steampunk") is read from its narrow end, where its head "Fiction" dropped it
 * (The Windup Girl). 451 books carried one. Heals on read like 7; the FACETS
 * wait for the walk's go, as 7's did.
 */
export const DERIVE_VERSION = 8;

/** One media_links row as the write path holds it: the blob already parsed. */
export interface ParsedLink {
  source: Source;
  sourceId: string;
  releaseDate: string | null;
  lastSynced: number;
  data: any;
}

/** The merged item without the provider blobs. Same shape facetCache stored. */
export type DerivedMerged = Omit<EnrichedItem, "id" | "type" | "platformSources" | "sources"> & {
  sources: { source: Source; sourceId: string }[];
};

/**
 * The scalar half of the site's DiscoveryVector. The facets travel beside it,
 * RAW: tag and franchise aliases are applied on the device from the taxonomy
 * tables, exactly as discovery.ts applied them at pool-build time. Baking them
 * in here would mean re-deriving the whole catalog whenever a tag is renamed.
 */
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
  /**
   * A DLC, bundle, mod, season or pack, by its IGDB `game_type`. Present only
   * when true. Rails and Recommended leave these out and Search ranks them last
   * (Nils, 2026-10-23). Rows stored before it were marked by
   * `worker/scripts/mark-addons.sql`.
   */
  addon?: true;
  /** The title per language, "" for the same as `title`, and the names that only find it (src/lib/titles.ts). Present when known. */
  titles?: Record<string, string>;
  aka?: string[];
}

export interface DerivedItem {
  /** What media_items carries: the canonical title, date and poster. */
  canonical: { title: string; releaseDate: string | null; posterUrl: string | null };
  facets: Facet[];
  merged: DerivedMerged;
  /** Summed crowd votes, the site's "popularity". */
  voteCount: number;
  /** 0-10. NOT the 0-100 communityAvg; see itemStats.ts for why the divide matters. */
  voteAverage: number | null;
  /** Everything but id, slug and addedAt, which the caller owns. */
  vectorBase: Omit<ItemVector, "id" | "slug" | "addedAt">;
}

/** `corrections` is what the votes and the admin made of the title's tags (corrections.ts). Required, so no caller can forget them. */
export function deriveItem(type: MediaType, links: ParsedLink[], corrections: TagCorrections, region: string = DEFAULT_COUNTRY): DerivedItem {
  const mediaLinks: MediaLink[] = links.map((l) => ({
    id: "",
    mediaItemId: "",
    source: l.source,
    sourceId: l.sourceId,
    title: null,
    releaseDate: l.releaseDate,
    rawData: l.data ?? {},
    lastSynced: l.lastSynced,
  }));

  const full = mergeLinks(mediaLinks, type, corrections, region);
  const facets = extractFacets(mediaLinks, type, full, removedTagKeys(corrections));
  // The tiered tag list is the facets' input; the facets carry tier and rank
  // themselves, so the stored doc does not repeat it.
  const { tagTiers: _tiers, ...rest } = full;
  const merged: DerivedMerged = {
    ...rest,
    sources: full.sources.map((s) => ({ source: s.source, sourceId: s.sourceId })),
  };

  // media_items holds the region-INDEPENDENT canonical fields, the same three
  // remergeItem wrote. `merged.releaseDate` may be a regional date; the row's is not.
  const canonical = mergeForCanonical(links.map((l) => ({ source: l.source, data: l.data ?? {} })));

  const avg100 = averageCommunity(merged.communityRatings);
  const releaseDate = canonical.releaseDate ?? merged.releaseDate;

  return {
    canonical,
    facets,
    merged,
    voteCount: communityVotes(merged.communityRatings),
    voteAverage: avg100 == null ? null : avg100 / 10,
    vectorBase: {
      type,
      title: canonical.title ?? merged.title,
      posterUrl: canonical.posterUrl ?? merged.posterUrl,
      backdropUrl: merged.backdropUrl,
      releaseDate,
      year: extractYear(releaseDate),
      communityScore: representativeCommunity(merged.communityRatings),
      communityAvg: avg100,
      communityVotes: communityVotes(merged.communityRatings),
      runtimeMinutes: merged.runtimeMinutes,
      sources: links.map((l) => ({ source: l.source, sourceId: l.sourceId })),
      ...(links.some((l) => l.source === "igdb" && isIgdbAddon(l.data)) ? { addon: true as const } : {}),
      // Compacted against merged.title; the canonical title is picked by the same priority, so it is the same title.
      ...(merged.titles ? { titles: merged.titles } : {}),
      ...(merged.aka ? { aka: merged.aka } : {}),
    },
  };
}

export function buildVector(
  d: DerivedItem,
  row: { id: string; slug: string | null; createdAt: number },
): ItemVector {
  return { id: row.id, slug: row.slug, addedAt: row.createdAt, ...d.vectorBase };
}
