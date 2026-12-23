// How much time a title asks for, on one scale for every medium (Nils,
// 2026-12-23): a small bite is under 90 minutes, one sitting under 4 hours, a
// weekend under 10 hours, and anything longer is something to get lost in.
//
// What counts as the length depends on how a title is taken in: a story told
// over several films is added up, and something made of pieces that stand alone
// (an anthology, a sitcom, a run of Slay the Spire) is as long as one piece.
// A title with no length has no pace, never a guessed one.

import type { Pace } from "./moodPace";
import { NOT_AN_ANTHOLOGY, SAGAS, STORY_PER_SEASON, type Saga } from "./paceLists";

/** Raise with any change to what `paceOf` answers: the Worker then works out every stored title again (worker/src/moodPace.ts). */
export const PACE_VERSION = 1;

const SITTING_FROM = 90;
const WEEKEND_FROM = 4 * 60;
const LOST_FROM = 10 * 60;

export const paceOfMinutes = (minutes: number): Pace =>
  minutes < SITTING_FROM ? "bite" : minutes < WEEKEND_FROM ? "sitting" : minutes < LOST_FROM ? "weekend" : "lost";

/** What a page of a book takes: 50 an hour. */
const PAGES_PER_HOUR = 50;
/** A comedy with episodes this short is watched by the episode, whether or not a provider calls it a sitcom. */
const SHORT_COMEDY_MINUTES = 25;

const tags = (...keys: string[]): ReadonlySet<string> => new Set(keys);

/** Every episode stands alone. */
const EPISODIC = tags("anthology", "horror anthology", "sitcom", "period sitcom", "sketch comedy", "talk show", "talk", "game show", "quiz show");
/** Played by the run or the match, whatever the hours add up to. */
const BY_THE_RUN = tags(
  "roguelike", "roguelite", "action roguelike", "roguelike deckbuilder", "deckbuilding", "deck building", "card battler", "collectible card game", "trading card game",
  "moba", "battle royale", "esports", "e sports", "fighting", "platform fighting", "pinball", "party game", "auto battler", "score attack",
);
/** The same, unless the game is an open world to drive or play sports in. */
const BY_THE_RACE = tags("racing", "street racing", "combat racing", "motorsports", "sport", "sports");
const OPEN_WORLD = tags("open world");
/** What a game nobody timed is still known to be: long. */
const LONG_GAME = tags(
  "open world", "open world survival craft", "role playing (rpg)", "role playing", "rpg", "action rpg", "jrpg", "mmorpg", "mmo", "massively multiplayer", "sandbox",
  "4x", "4x (explore, expand, exploit, and exterminate)", "grand strategy", "city builder", "colony sim", "colony simulator",
);
/** A book of short pieces. */
const SHORT_PIECES = tags("short stories", "short story", "poetry", "poems", "essays");

export interface PaceInput {
  type: string;
  /** The title's TMDB id, which the hand lists go by. */
  tmdbId?: string | null;
  /** Tag keys (`tagKey` form), as the facets carry them. */
  tags: Iterable<string>;
  /** A film's length, or one episode's. */
  runtimeMinutes?: number | null;
  episodeCount?: number | null;
  seasonCount?: number | null;
  pageCount?: number | null;
  timeToBeat?: { hastily: number | null; normally: number | null; completely: number | null } | null;
  playtimeHours?: number | null;
  /** A board game's own. */
  playTimeMinutes?: number | null;
}

const known = (n: number | null | undefined): number | null => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null);
const fromMinutes = (n: number | null | undefined): Pace | null => {
  const minutes = known(n);
  return minutes === null ? null : paceOfMinutes(minutes);
};

const SAGA_OF: ReadonlyMap<string, Saga> = new Map(SAGAS.flatMap((s) => s.films.map((id) => [id, s] as const)));

/** The one story a film is a part of, by its TMDB id. */
export const sagaOfFilm = (tmdbId: string | null | undefined): Saga | undefined => (tmdbId ? SAGA_OF.get(tmdbId) : undefined);

export function paceOf(t: PaceInput): Pace | null {
  const has = new Set(t.tags);
  const any = (keys: ReadonlySet<string>) => [...has].some((k) => keys.has(k));

  switch (t.type) {
    case "movie":
      return fromMinutes(sagaOfFilm(t.tmdbId)?.minutes ?? t.runtimeMinutes);

    case "show": {
      const episode = known(t.runtimeMinutes);
      if (episode === null) return null;
      const id = t.tmdbId ?? "";
      const episodes = known(t.episodeCount);
      if (STORY_PER_SEASON.has(id)) return episodes === null ? null : paceOfMinutes((episode * episodes) / (known(t.seasonCount) ?? 1));
      if (any(EPISODIC) && !NOT_AN_ANTHOLOGY.has(id)) return paceOfMinutes(episode);
      if (has.has("comedy") && !has.has("anime") && episode <= SHORT_COMEDY_MINUTES) return paceOfMinutes(episode);
      return episodes === null ? null : paceOfMinutes(episode * episodes);
    }

    case "game": {
      if (any(BY_THE_RUN) || (any(BY_THE_RACE) && !any(OPEN_WORLD))) return "bite";
      const hours = known(t.timeToBeat?.normally) ?? known(t.timeToBeat?.hastily) ?? known(t.playtimeHours) ?? known(t.timeToBeat?.completely);
      return hours !== null ? paceOfMinutes(hours * 60) : any(LONG_GAME) ? "lost" : null;
    }

    case "book": {
      if (any(SHORT_PIECES)) return "bite";
      const pages = known(t.pageCount);
      return pages === null ? null : paceOfMinutes((pages / PAGES_PER_HOUR) * 60);
    }

    case "boardgame":
      return fromMinutes(t.playTimeMinutes);

    default:
      return null;
  }
}
