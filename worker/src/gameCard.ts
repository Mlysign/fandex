// An IGDB game as a provider card: the shape every route that lists games
// answers with, and the one Home's stored list of recent games is kept in
// (home.ts). In a file of its own so the cron's feed can use it too.
// ⚠️ Bump GAME_CARD_VERSION (index.ts) when it changes.

import { igdbImageUrl, igdbReleaseDate, isIgdbAddon } from "@/lib/sources/igdb";

/** An IGDB game as the app's provider card, the shape /v1/search/games answers with. */
export function gameCard(g: any) {
  return {
    source: "igdb",
    sourceId: String(g.id),
    type: "game",
    title: String(g.name),
    releaseDate: igdbReleaseDate(g),
    posterUrl: igdbImageUrl(g.cover?.image_id) ?? igdbImageUrl(g.artworks?.[0]?.image_id, "t_720p") ?? igdbImageUrl(g.screenshots?.[0]?.image_id, "t_720p"),
    votes: typeof g.total_rating_count === "number" ? g.total_rating_count : 0,
    rating: typeof g.total_rating === "number" ? Math.round(g.total_rating) : null,
    // Genres and themes, which IGDB already sends with the card fields: what the
    // app estimates a Fandex Score from for a game nobody holds (2026-10-18).
    genres: [...(g.genres ?? []), ...(g.themes ?? [])].map((x: { name?: unknown }) => x?.name).filter((n: unknown): n is string => typeof n === "string").slice(0, 8),
    // A DLC, bundle, mod, season or pack: the app keeps it out of rails and ranks it last (2026-10-23).
    ...(isIgdbAddon(g) ? { addon: true } : {}),
  };
}
