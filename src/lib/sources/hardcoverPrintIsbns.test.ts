import { describe, expect, it } from "vitest";
import { parseBook, printIsbnsByLanguage } from "./hardcover";

// Rows as Hardcover answered `buy_editions` on 2026-11-29 (The Dwarves, The Way of Kings).
const ROWS = [
  { isbn_10: "0316049441", edition_format: null, language: { language: "English" } },
  { isbn_10: "8086354539", edition_format: "Hardcover", language: { language: "Czech" } },
  { isbn_10: "9024559898", edition_format: "Paperback", language: { language: "Dutch; Flemish" } },
  { isbn_10: "3492700764", edition_format: "Paperback", language: { language: "German" } },
  { isbn_10: "8490691770", edition_format: "Kindle Edition", language: { language: "Spanish; Castilian" } },
  { isbn_10: "6171299413", edition_format: "Hardcover", language: { language: "Ukrainian" } },
  { isbn_10: "9369762116", edition_format: null, language: null },
];

describe("printIsbnsByLanguage", () => {
  it("keeps one print ISBN-10 per language an account reads", () => {
    expect(printIsbnsByLanguage(ROWS)).toEqual({ en: "0316049441", cs: "8086354539", nl: "9024559898", de: "3492700764" });
  });

  it("passes over an edition that is not print, whatever its format id said", () => {
    const rows = [
      { isbn_10: "3844918876", edition_format: "Audiobook", language: { language: "German" } },
      { isbn_10: "3641071534", edition_format: "Kindle Edition", language: { language: "German" } },
    ];
    expect(printIsbnsByLanguage(rows)).toEqual({});
  });

  it("refuses what is not an ISBN-10", () => {
    expect(printIsbnsByLanguage([{ isbn_10: "B0957VWPH3", language: { language: "German" } }, { isbn_10: "3453317107", language: { language: "German" } }])).toEqual({});
    expect(printIsbnsByLanguage(null)).toEqual({});
  });
});

describe("parseBook", () => {
  const row = { id: 1, title: "The Dwarves", title_editions: [] };

  it("carries the print ISBNs only when the row was asked for them", () => {
    expect(parseBook({ ...row, buy_editions: ROWS })?.printIsbns).toMatchObject({ de: "3492700764" });
    // Asked, and none: {} is what takes the link out of the walk.
    expect(parseBook({ ...row, buy_editions: [] })?.printIsbns).toEqual({});
    expect(parseBook(row)).not.toHaveProperty("printIsbns");
  });
});
