import { describe, expect, it } from "vitest";
import { items, parseThing, thingCard } from "@/lib/sources/bgg";
import { bggFranchises, bggThemes } from "@/lib/sources/bggPure";
import { bookDate, bookSubjects, isWholeBook, parseDay, seriesFromEditions, seriesFromSubjects } from "@/lib/sources/bookPure";
import { extractFacets } from "@/lib/facets";
import { mergeLinks } from "@/lib/merge";
import { NO_CORRECTIONS } from "@/lib/tagVotes";
import type { MediaLink } from "@/types";

// BGG's `thing` answer, in the shape its documentation gives (xmlapi2/thing?stats=1).
const THING = `<?xml version="1.0" encoding="utf-8"?><items termsofuse="https://boardgamegeek.com/xmlapi/termsofuse">
<item type="boardgame" id="13">
  <thumbnail>https://cf.geekdo-images.com/catan_t.jpg</thumbnail>
  <image>https://cf.geekdo-images.com/catan.jpg</image>
  <name type="primary" sortindex="1" value="CATAN" />
  <name type="alternate" sortindex="1" value="Die Siedler von Catan" />
  <description>In CATAN, players try to be the dominant force&#10;&#10;on the island &amp; trade.</description>
  <yearpublished value="1995" />
  <minplayers value="3" /><maxplayers value="4" />
  <playingtime value="120" /><minplaytime value="60" /><maxplaytime value="120" />
  <minage value="10" />
  <link type="boardgamecategory" id="1021" value="Economic" />
  <link type="boardgamecategory" id="1026" value="Negotiation" />
  <link type="boardgamemechanic" id="2072" value="Dice Rolling" />
  <link type="boardgamefamily" id="3" value="Game: Catan" />
  <link type="boardgamefamily" id="5666" value="Theme: Colonial" />
  <link type="boardgamefamily" id="66" value="Components: Hexagonal Tiles" />
  <link type="boardgamedesigner" id="11" value="Klaus Teuber" />
  <link type="boardgameartist" id="12" value="Volkan Baga" />
  <link type="boardgamepublisher" id="37" value="KOSMOS" />
  <statistics page="1"><ratings>
    <usersrated value="122345" /><average value="7.10" /><bayesaverage value="6.9" />
    <ranks><rank type="subtype" id="1" name="boardgame" friendlyname="Board Game Rank" value="507" bayesaverage="6.9" />
    <rank type="family" id="5497" name="strategygames" friendlyname="Strategy Game Rank" value="400" bayesaverage="6.9" /></ranks>
    <averageweight value="2.29" />
  </ratings></statistics>
</item></items>`;

describe("reading BGG's XML", () => {
  const thing = parseThing(items(THING)[0])!;

  it("reads a game, its links and its statistics", () => {
    expect(thing).toMatchObject({
      id: "13", name: "CATAN", year: 1995, minPlayers: 3, maxPlayers: 4, playingTime: 120, minAge: 10,
      categories: ["Economic", "Negotiation"], mechanics: ["Dice Rolling"], designers: ["Klaus Teuber"],
      publishers: ["KOSMOS"], average: 7.1, usersRated: 122345, rank: 507, weight: 2.29,
      image: "https://cf.geekdo-images.com/catan.jpg",
    });
    expect(thing.description).toBe("In CATAN, players try to be the dominant force\n\non the island & trade.");
  });

  it("makes a card with the rating on 0-100 and only the year as the date", () => {
    expect(thingCard(thing)).toEqual({
      source: "bgg", sourceId: "13", type: "boardgame", title: "CATAN", releaseDate: "1995",
      posterUrl: "https://cf.geekdo-images.com/catan.jpg", votes: 122345, rating: 71,
    });
  });

  it("takes series and franchise families as a franchise, theme families as tags, and nothing else", () => {
    expect(bggFranchises(["Game: Catan", "Series: Ticket to Ride (Official)", "Franchise: Star Wars", "Components: Dice"]))
      .toEqual(["Catan", "Ticket to Ride", "Star Wars"]);
    expect(bggThemes(["Theme: Pirates", "Game: Catan"])).toEqual(["Pirates"]);
  });

  it("gives the score a designer, a publisher, a franchise and genre tags", () => {
    const link = { source: "bgg", sourceId: "13", rawData: thing } as unknown as MediaLink;
    const merged = mergeLinks([link], "boardgame", NO_CORRECTIONS);
    expect(merged).toMatchObject({ title: "CATAN", releaseDate: "1995", collection: "Catan", designers: ["Klaus Teuber"], players: { min: 3, max: 4 }, weight: 2.29 });
    expect(merged.communityRatings).toEqual([expect.objectContaining({ source: "bgg", score: 7.1, outOf: 10 })]);
    const facets = extractFacets([link], "boardgame", merged);
    expect(facets).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "person", role: "creator", label: "Klaus Teuber" }),
      expect.objectContaining({ kind: "company", role: "publisher", label: "KOSMOS" }),
      expect.objectContaining({ kind: "ip", label: "Catan" }),
      expect.objectContaining({ kind: "tag", label: "Economic", category: "genre" }),
    ]));
    // The artist is left out, as a film's crew below the writer is.
    expect(facets.some((f) => f.label === "Volkan Baga")).toBe(false);
  });
});

describe("Open Library's books", () => {
  it("dates a book by the earliest full edition date of its first year, else the year alone", () => {
    expect(bookDate({ first_publish_year: 2026, publish_date: ["2026", "May 12, 2026", "2026-03-24", "24 March 2026"] })).toBe("2026-03-24");
    expect(bookDate({ first_publish_year: 1965, publish_date: ["1965", "August 1965", "1999-01-01"] })).toBe("1965");
    expect(bookDate({})).toBeNull();
    expect(parseDay("03/04/2026")).toBeNull();
    expect(parseDay("24 March 2026")).toBe("2026-03-24");
    expect(parseDay("January 27, 2026")).toBe("2026-01-27");
  });

  it("keeps subjects that describe the book and drops the library's bookkeeping", () => {
    expect(bookSubjects({ subject: [
      "Science fiction", "Accessible book", "Protected DAISY", "New York Times reviewed", "nyt:hardcover-fiction=2021-01-03",
      "Fiction, science fiction, general", "Dune (Imaginary place)", "Fiction", "Ecology", "science fiction",
    ] })).toEqual(["Science fiction", "Ecology"]);
  });

  it("keeps a catalogue heading's subject, less its form words (Monstress, 2026-11-29)", () => {
    // Open Library's own subjects for Monstress, Vol. 3: its steampunk search matches the second one.
    expect(bookSubjects({ subjects_work: [
      "series:Monstress", "Steampunk comic books, strips", "Psychic ability", "Teenage girls", "Social conditions",
      "Comic books, strips", "Monsters", "Fiction", "Comics & graphic novels, fantasy", "Monsters, fiction", "World War, 1939-1945 -- Fiction",
    ] })).toEqual(["Steampunk", "Psychic ability", "Teenage girls", "Social conditions", "Comic books", "Monsters", "Comics & graphic novels"]);
  });

  it("reads a bookseller's category from its narrow end (The Windup Girl, 2026-12-08)", () => {
    expect(bookSubjects({ subject: [
      "Fiction, science fiction, steampunk", "Fiction, general", "Fiction, fantasy, general", "Fiction, psychological",
      "Fiction, thrillers, suspense", "Fiction, short stories (single author)", "Juvenile fiction, dystopian",
    ] })).toEqual(["Steampunk", "Fantasy", "Psychological fiction", "Suspense", "Dystopian fiction"]);
  });

  it("gives the score its author, its series as a franchise, and a genre", () => {
    const link = { source: "openlibrary", sourceId: "OL893414W", rawData: {
      id: "OL893414W", key: "/works/OL893414W", title: "Dune", first_publish_year: 1965, author_name: ["Frank Herbert"],
      series_name: ["Dune"], publisher: ["Chilton", "Ace"], subject: ["Science fiction", "Ecology"], ratings_average: 4.3, ratings_count: 448,
      number_of_pages_median: 608,
    } } as unknown as MediaLink;
    const merged = mergeLinks([link], "book", NO_CORRECTIONS);
    expect(merged).toMatchObject({ title: "Dune", releaseDate: "1965", collection: "Dune", authors: ["Frank Herbert"], pageCount: 608, publisher: "Chilton" });
    expect(merged.storeLinks).toEqual([{ name: "Open Library", url: "https://openlibrary.org/works/OL893414W", source: "openlibrary" }]);
    const facets = extractFacets([link], "book", merged);
    expect(facets).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "person", role: "creator", label: "Frank Herbert" }),
      expect.objectContaining({ kind: "ip", label: "Dune" }),
      expect.objectContaining({ kind: "tag", label: "Science fiction", category: "genre" }),
      expect.objectContaining({ kind: "company", role: "publisher", label: "Chilton" }),
    ]));
  });
});

describe("Open Library's placeholders", () => {
  it("reads January 1st as the year alone, and folds spellings of one subject", () => {
    expect(bookDate({ first_publish_year: 1965, publish_date: ["January 1, 1965", "1965"] })).toBe("1965");
    expect(bookSubjects({ subject: ["Science fiction", "Science-fiction", "New York Times bestseller", "Long Now Manual for Civilization"] }))
      .toEqual(["Science fiction"]);
  });
});

describe("one book per language, and the book itself", () => {
  // Open Library's rows for Brandon Sanderson and the Stormlight Archive, 2026-10-17.
  it("keeps a work with an English edition or no language, and drops a translation filed as its own work", () => {
    expect(isWholeBook({ title: "The Way of Kings", language: ["heb", "por", "eng", "ger"] })).toBe(true);
    expect(isWholeBook({ title: "Rhythm Of War" })).toBe(true);
    expect(isWholeBook({ title: "Rhythm Of War", language: [] })).toBe(true);
    expect(isWholeBook({ title: "Curso de escritura creativa", language: ["spa"] })).toBe(false);
    expect(isWholeBook({ title: "Die Königsmörder-Chronik", language: ["ger", "fre"] })).toBe(false);
  });

  it("drops a split edition and a box set catalogued as works of their own", () => {
    for (const title of [
      "Words of Radiance, Part Two", "Words of Radiance Part One", "Oathbringer part 1", "The Wise Man’s Fear [1/2]", "Words of Radiance (1 of 5)",
      "Stormlight Archive MM Boxed Set I, Books 1-3", "Stormlight Archives HC Boxed Set 1-4", "Stormlight Archive, Books 1-4",
      "The Stormlight Archive Series 6 Books Collection Set by Brandon Sanderson", "Kingkiller Chronicle Patrick Rothfuss Collection 3 Books Set",
      "Stormlight Archive Series Brandon Sanderson Collection 4 Books Bundles Set",
    ]) expect(isWholeBook({ title, language: ["eng"] }), title).toBe(false);
    for (const title of ["Words of Radiance", "The Complete Alcatraz", "Brandon Sanderson's White Sand Omnibus", "The Book of Dust", "Part of the Furniture"]) {
      expect(isWholeBook({ title, language: ["eng"] }), title).toBe(true);
    }
  });
});

describe("a book's series, read off its editions", () => {
  const edition = (series: string, lang?: string) => ({ series: [series], languages: lang ? [{ key: `/languages/${lang}` }] : [] });

  it("takes the name most English editions share once the numbering is off", () => {
    // The Way of Kings and Mistborn, as their editions name the series (2026-10-17).
    expect(seriesFromEditions([
      edition("O Arquivo das Tempestades, I", "por"), edition("The Stormlight Archive #1", "eng"), edition("The Stormlight Archive #1", "eng"),
      edition("The Stormlight Archive, 1", "eng"), edition("The Stormlight Archive"),
    ])).toBe("The Stormlight Archive");
    expect(seriesFromEditions([
      edition("Mistborn", "eng"), edition("Mistborn", "eng"), edition("The Mistborn Saga", "eng"), edition("The Mistborn Saga #1", "eng"),
      edition("Mistborn -- [bk. 1]", "eng"), edition("Nacidos de la bruma (MISTBORN) 1", "spa"), edition("Die Nebelgeborenen", "ger"),
    ])).toBe("Mistborn");
  });

  it("never lets a translation's name win on count, and reads every numbering seen", () => {
    expect(seriesFromEditions([
      edition("Die Königsmörder-Chronik, Band I", "ger"), edition("Die Königsmörder-Chronik, Band I", "ger"), edition("Die Königsmörder-Chronik (1)", "ger"),
      edition("The Kingkiller Chronicle, Day 2", "eng"), edition("The Kingkiller Chronicles Day 2, DAW Books Collectors No. 1540", "eng"),
    ])).toBe("The Kingkiller Chronicle");
    expect(seriesFromEditions([edition("A Song of ice and fire -- bk. 1.", "eng")])).toBe("A Song of ice and fire");
    expect(seriesFromEditions([edition("The Expanse Book One", "eng")])).toBe("The Expanse");
    expect(seriesFromEditions([edition("The Book of Dust", "eng")])).toBe("The Book of Dust");
  });

  it("answers null for editions that name no series, and reads a 'series:' subject", () => {
    expect(seriesFromEditions([{ languages: [{ key: "/languages/eng" }] }, {}])).toBeNull();
    expect(seriesFromEditions(undefined)).toBeNull();
    expect(seriesFromSubjects(["Fantasy", "series:Stormlight Archive"])).toBe("Stormlight Archive");
    expect(seriesFromSubjects(["Fantasy"])).toBeNull();
  });
});

describe("book search relevance", () => {
  it("keeps the book and its author's, and drops full-text noise, summaries and stubs", async () => {
    const { relevantBooks } = await import("@/lib/sources/openlibrary");
    const docs = [
      { title: "Project Hail Mary", author_name: ["Andy Weir"], cover_i: 1, ratings_count: 184 },
      { title: "Project Hail Mary: A Novel", author_name: ["Andy Weir"], ratings_count: 0 },
      { title: "Summary of Project Hail Mary by Andy Weir", cover_i: 2 },
      { title: "Macbeth", author_name: ["William Shakespeare"], cover_i: 3, ratings_count: 151 },
    ];
    expect(relevantBooks(docs, "project hail mary").map((d) => d.title)).toEqual(["Project Hail Mary"]);
    expect(relevantBooks(docs, "andy weir").map((d) => d.title)).toEqual(["Project Hail Mary"]);
  });
});

describe("BGG entities", () => {
  it("leaves an entity that names no character as written, rather than failing the batch", async () => {
    const { decode } = await import("@/lib/sources/bgg");
    expect(decode("a &#99999999; b &#xFFFFFFF; c &#233;")).toBe("a &#99999999; b &#xFFFFFFF; c é");
  });
});

describe("a book's identity in another script", () => {
  it("keeps two non-Latin books apart, and one book from two providers together", async () => {
    const { bookIdentityKey, mergeBookCards } = await import("@/lib/sources/bookPure");
    const card = (source: "openlibrary" | "hardcover", sourceId: string, title: string, author: string) => ({
      source, sourceId, type: "book" as const, title, releaseDate: null, posterUrl: null,
      votes: 0, rating: null, popularity: 0, genres: [], authors: [author],
    });
    const a = card("openlibrary", "OL1W", "ノルウェイの森", "村上春樹");
    const b = card("openlibrary", "OL2W", "海辺のカフカ", "村上春樹");
    const c = card("openlibrary", "OL3W", "Мастер и Маргарита", "Михаил Булгаков");
    expect(new Set([a, b, c].map(bookIdentityKey)).size).toBe(3);
    expect(mergeBookCards([a, b], [c])).toHaveLength(3);
    // The same book at Hardcover is still one card.
    expect(mergeBookCards([a], [card("hardcover", "9", "ノルウェイの森", "村上春樹")])).toHaveLength(1);
    // A title nothing can key falls back to its provider id.
    expect(bookIdentityKey(card("openlibrary", "OL4W", "!!!", "x"))).not.toBe(bookIdentityKey(card("openlibrary", "OL5W", "???", "x")));
  });
});

describe("book search clutter (2026-10-23 review)", () => {
  const card = (sourceId: string, title: string, author: string, source: "openlibrary" | "hardcover" = "openlibrary") => ({
    source, sourceId, type: "book" as const, title, releaseDate: null, posterUrl: null,
    votes: 0, rating: null, popularity: 0, genres: [], authors: [author],
  });

  it("drops the summaries and workbooks that ride a bestseller's name", async () => {
    const { isCompanionBook } = await import("@/lib/sources/bookPure");
    for (const t of ["Summary of Andy Weir's Project Hail Mary", "SUMMARY AND ANALYSIS OF PROJECT HAIL MARY BY ANDY WEIR", "Epilogue for Project Hail Mary", "Workbook for Atomic Habits", "A Study Guide for Dune"]) expect(isCompanionBook(t)).toBe(true);
    for (const t of ["Project Hail Mary", "The Summary", "Summer of Night", "Analysis Paralysis", "Epilogue"]) expect(isCompanionBook(t)).toBe(false);
  });

  it("keeps one card for the same book twice in Open Library's own answer", async () => {
    const { mergeBookCards } = await import("@/lib/sources/bookPure");
    const out = mergeBookCards([card("OL1W", "The Witcher", "Andrzej Sapkowski"), card("OL2W", "The Witcher", "Andrzej Sapkowski"), card("OL3W", "The Witcher", "Someone Else")], [card("5", "Summary of The Witcher", "X", "hardcover")]);
    expect(out.map((c) => c.sourceId)).toEqual(["OL1W", "OL3W"]);
  });
});

describe("an audiobook work beside its book (2026-11-03)", () => {
  const card = (sourceId: string, title: string, votes: number, authors = ["Jason Schreier"]) => ({
    source: "openlibrary" as const, sourceId, type: "book" as const, title, releaseDate: "2017-09-05", posterUrl: null,
    votes, rating: null, popularity: 0, genres: [], authors,
  });

  it("takes a printing's label off a title, and nothing else", async () => {
    const { withoutEditionMarker } = await import("@/lib/sources/bookPure");
    expect(withoutEditionMarker("Blood, Sweat, and Pixels Lib/E")).toBe("Blood, Sweat, and Pixels");
    expect(withoutEditionMarker("Dune (Unabridged)")).toBe("Dune");
    expect(withoutEditionMarker("Dune [Audiobook] Lib/E")).toBe("Dune");
    expect(withoutEditionMarker("Project Hail Mary - Large Print")).toBe("Project Hail Mary");
    for (const t of ["The Library", "Audio", "AC/DC", "Abridged"]) expect(withoutEditionMarker(t)).toBe(t);
  });

  it("is one card, the book with the votes, whichever came first", async () => {
    const { mergeBookCards } = await import("@/lib/sources/bookPure");
    const book = card("OL19721368W", "Blood, sweat, and pixels", 3);
    const audio = card("OL27016925W", "Blood, Sweat, and Pixels Lib/E", 0, ["Jason Schreier", "Ray Chase"]);
    expect(mergeBookCards([book, audio], []).map((c) => c.sourceId)).toEqual(["OL19721368W"]);
    expect(mergeBookCards([audio, book], []).map((c) => c.sourceId)).toEqual(["OL19721368W"]);
    // On a tie, the title without the label.
    expect(mergeBookCards([card("A", "Dune Lib/E", 0, ["Frank Herbert"]), card("B", "Dune", 0, ["Frank Herbert"])], []).map((c) => c.title)).toEqual(["Dune"]);
    // Across providers the first list still wins: a Hardcover card never replaces Open Library's.
    const hc = { ...card("9", "Blood, Sweat, and Pixels", 5), source: "hardcover" as const };
    expect(mergeBookCards([audio], [hc]).map((c) => c.source)).toEqual(["openlibrary"]);
  });
});

describe("the languages a book list shows (2026-11-03)", () => {
  it("is English, then the country's own", async () => {
    const { bookLanguagesFor } = await import("@/lib/sources/bookPure");
    expect(bookLanguagesFor("DE")).toEqual(["eng", "ger"]);
    expect(bookLanguagesFor("ch")).toEqual(["eng", "ger", "fre", "ita"]);
    expect(bookLanguagesFor("US")).toEqual(["eng"]);
    expect(bookLanguagesFor(null)).toEqual(["eng"]);
    expect(bookLanguagesFor("XX")).toEqual(["eng"]);
  });

  it("reads a language however a provider names it", async () => {
    const { bookLanguageCode } = await import("@/lib/sources/bookPure");
    expect(bookLanguageCode("German")).toBe("ger");
    expect(bookLanguageCode("/languages/ita")).toBe("ita");
    expect(bookLanguageCode("Norwegian Bokmål")).toBe("nor");
    expect(bookLanguageCode("Brazilian Portuguese")).toBe("por");
    expect(bookLanguageCode("de")).toBe("ger");
    expect(bookLanguageCode("Klingon")).toBeNull();
    expect(bookLanguageCode(null)).toBeNull();
  });

  it("keeps an Open Library work in the country's language, and not in another", async () => {
    const { isWholeBook } = await import("@/lib/sources/bookPure");
    const german = { title: "Die Alchemisten: Der Hüter der Elixiere", language: ["ger"] };
    expect(isWholeBook(german, ["eng", "ger"])).toBe(true);
    expect(isWholeBook(german)).toBe(false);
    expect(isWholeBook({ title: "Il custode delle essenze", language: ["ita"] }, ["eng", "ger"])).toBe(false);
  });

  it("titles a book after an edition the reader can read, and keeps what it cannot judge", async () => {
    const { editionsInLanguages } = await import("@/lib/sources/bookPure");
    const eds = [{ title: "Il custode delle essenze", language: "Italian" }, { title: "Der Hüter der Elixiere", language: "German" }];
    expect(editionsInLanguages("Il custode delle essenze", eds, 2, ["eng", "ger"])).toEqual({ keep: true, title: "Der Hüter der Elixiere" });
    expect(editionsInLanguages("Il custode delle essenze", eds, 2, ["eng"]).keep).toBe(false);
    expect(editionsInLanguages("Il custode delle essenze", eds, 30, ["eng"]).keep).toBe(true);
    // The book's own title in an accepted edition stays, a subtitle aside.
    expect(editionsInLanguages("The Name of the Wind", [{ title: "Der Name des Windes", language: "German" }, { title: "The Name of the Wind: 10th Anniversary", language: "English" }], 2, ["eng", "ger"]))
      .toEqual({ keep: true, title: "The Name of the Wind" });
    // English before the country's language.
    expect(editionsInLanguages("Le Gardien", [{ title: "Der Hüter", language: "German" }, { title: "The Keeper", language: "English" }], 2, ["eng", "ger"]).title).toBe("The Keeper");
    expect(editionsInLanguages("Anything", [], 5, ["eng"])).toEqual({ keep: true, title: "Anything" });
    expect(editionsInLanguages("Anything", undefined, null, ["eng"])).toEqual({ keep: true, title: "Anything" });
  });
});
