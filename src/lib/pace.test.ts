import { describe, expect, it } from "vitest";
import { isMood, MOODS, PACES, parseMoods } from "./moodPace";
import { paceOf, paceOfMinutes, sagaOfFilm } from "./pace";
import { SAGAS } from "./paceLists";

const film = (runtimeMinutes: number | null, tmdbId?: string) => paceOf({ type: "movie", tags: [], runtimeMinutes, tmdbId });
const show = (runtimeMinutes: number | null, episodeCount: number | null, tags: string[] = [], tmdbId?: string, seasonCount = 1) =>
  paceOf({ type: "show", tags, runtimeMinutes, episodeCount, seasonCount, tmdbId });
const game = (normally: number | null, tags: string[] = []) => paceOf({ type: "game", tags, timeToBeat: { hastily: null, normally, completely: null } });
const book = (pageCount: number | null, tags: string[] = []) => paceOf({ type: "book", tags, pageCount });

describe("the one scale", () => {
  it("cuts at 90 minutes, 4 hours and 10 hours", () => {
    expect([89, 90, 239, 240, 599, 600].map(paceOfMinutes)).toEqual(["bite", "sitting", "sitting", "weekend", "weekend", "lost"]);
  });

  it("keeps the stored ids as they are", () => {
    // Stored on the server and on devices, and votes will be kept under them.
    expect(MOODS).toEqual(["calm", "cheer", "heart", "brain", "twist", "away", "suspense", "scare", "excite"]);
    expect(PACES).toEqual(["bite", "sitting", "weekend", "lost"]);
  });
});

describe("what counts as the length", () => {
  it("adds up films that tell one story, and only those", () => {
    expect(film(179, "120")).toBe("weekend"); // The Lord of the Rings, 9 h 19 in the cinema versions
    expect(film(152, "671")).toBe("lost"); // Harry Potter, 19 h 38
    expect(film(107, "9799")).toBe("sitting"); // The Fast and the Furious
    expect(film(80)).toBe("bite");
  });

  it("takes a show whole, unless its pieces stand alone", () => {
    expect(show(49, 62)).toBe("lost"); // Breaking Bad
    expect(show(65, 5)).toBe("weekend"); // Chernobyl
    expect(show(60, 33, ["anthology"], "42009")).toBe("bite"); // Black Mirror, an episode
    expect(show(90, 12, ["anthology"], "19885")).toBe("lost"); // Sherlock is no anthology
    expect(show(60, 24, ["anthology"], "46648", 3)).toBe("weekend"); // True Detective, a season
    expect(show(22, 280, ["comedy", "sitcom"])).toBe("bite");
    expect(show(22, 100, ["comedy", "animation"])).toBe("bite"); // Rick and Morty
    expect(show(24, 60, ["comedy", "anime"])).toBe("lost"); // an anime comedy is a story
    expect(show(45, 60, ["comedy"])).toBe("lost");
  });

  it("takes a game by the run, by its hours, or by its kind", () => {
    expect(game(60, ["roguelike"])).toBe("bite"); // Slay the Spire
    expect(game(null, ["racing"])).toBe("bite");
    expect(game(20, ["racing", "open world"])).toBe("lost"); // Forza Horizon
    expect(game(3)).toBe("sitting");
    expect(game(null, ["open world"])).toBe("lost");
    // Diablo's "party" is a group of heroes, not a party game.
    expect(game(15, ["party"])).toBe("lost");
  });

  it("reads a book at 50 pages an hour, and short pieces by the piece", () => {
    expect(book(112)).toBe("sitting");
    expect(book(310)).toBe("weekend");
    expect(book(800)).toBe("lost");
    expect(book(400, ["short stories"])).toBe("bite");
  });

  it("gives no pace where no length is known", () => {
    expect([film(null), film(0), show(null, 10), show(40, null), game(null), book(null), paceOf({ type: "other", tags: [] })]).toEqual([null, null, null, null, null, null, null]);
  });
});

describe("the hand lists", () => {
  it("have three films or more in each saga, and no film in two", () => {
    const films = SAGAS.flatMap((s) => s.films);
    expect(SAGAS.every((s) => s.films.length >= 3 && s.minutes > 0)).toBe(true);
    expect(new Set(films).size).toBe(films.length);
    expect(sagaOfFilm("122")?.name).toBe("The Lord of the Rings");
    expect(sagaOfFilm(null)).toBeUndefined();
  });
});

describe("a stored list of moods", () => {
  it("drops what this build does not know, and doubles", () => {
    expect(parseMoods("scare,suspense,scare,somethingnew")).toEqual(["scare", "suspense"]);
    expect(parseMoods("")).toEqual([]);
    expect(parseMoods(null)).toEqual([]);
    expect(isMood("toString")).toBe(false);
  });
});
