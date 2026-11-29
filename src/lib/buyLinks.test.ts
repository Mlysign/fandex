import { describe, expect, it } from "vitest";
import { buyLinks, isbn10 } from "./buyLinks";

const WAY_OF_KINGS = {
  title: "The Way of Kings",
  titles: { en: "", de: "Der Weg der Könige" },
  authors: ["Brandon Sanderson"],
  editionIsbns: { en: "0765326353" },
};

describe("buyLinks", () => {
  it("opens the German shop in German for an account in Germany", () => {
    const b = buyLinks(WAY_OF_KINGS, "DE")!;
    expect(b.language).toBe("de");
    expect(b.title).toBe("Der Weg der Könige");
    expect(b.missingLanguageName).toBeNull();
    expect(b.links.map((l) => l.href)).toEqual([
      "https://www.amazon.de/s?k=Der+Weg+der+K%C3%B6nige+Brandon+Sanderson&i=stripbooks",
      "https://www.amazon.de/s?k=Der+Weg+der+K%C3%B6nige+Brandon+Sanderson&i=digital-text",
      "https://www.audible.de/search?keywords=Der+Weg+der+K%C3%B6nige+Brandon+Sanderson",
    ]);
    expect(b.links.every((l) => !l.exact)).toBe(true);
  });

  it("opens the edition's own page when a print ISBN is known in the language", () => {
    const b = buyLinks({ ...WAY_OF_KINGS, editionIsbns: { de: "3453317106", en: "0765326353" } }, "AT")!;
    expect(b.links[0]).toMatchObject({ href: "https://www.amazon.de/dp/3453317106", exact: true });
    // Kindle and Audible have ids of their own, so they stay a search.
    expect(b.links[1].href).toContain("/s?k=");
    expect(b.links[2].href).toContain("audible.de/search");
  });

  it("falls back to English and says which language is missing", () => {
    const b = buyLinks({ title: "The Way of Kings", titles: { en: "" }, authors: ["Brandon Sanderson"], editionIsbns: { en: "0765326353" } }, "DE")!;
    expect(b.language).toBe("en");
    expect(b.languageName).toBe("English");
    expect(b.missingLanguageName).toBe("German");
    expect(b.links[0].href).toBe("https://www.amazon.de/dp/0765326353");
  });

  it("names no language for a book known in none", () => {
    const b = buyLinks({ title: "Die Zwerge", authors: ["Markus Heitz"] }, "US")!;
    expect(b.language).toBeNull();
    expect(b.missingLanguageName).toBeNull();
    expect(b.links[0].href).toBe("https://www.amazon.com/s?k=Die+Zwerge+Markus+Heitz&i=stripbooks");
    expect(b.links[2].href).toBe("https://www.audible.com/search?keywords=Die+Zwerge+Markus+Heitz");
  });

  it("sends a country without a shop to .com and never carries a tag", () => {
    const b = buyLinks(WAY_OF_KINGS, "ZA")!;
    for (const l of b.links) {
      expect(l.href).toMatch(/^https:\/\/www\.(amazon|audible)\.com\//);
      expect(l.href).not.toMatch(/[?&](tag|ref|linkCode)=/);
    }
  });

  it("refuses an ISBN that is not a valid ISBN-10", () => {
    expect(isbn10("3453317106")).toBe("3453317106");
    expect(isbn10("349228101X")).toBe("349228101X");
    expect(isbn10("3453317107")).toBeNull();
    expect(isbn10("9783453317109")).toBeNull();
    expect(isbn10("B0957VWPH3")).toBeNull();
    const b = buyLinks({ ...WAY_OF_KINGS, editionIsbns: { de: "B0957VWPH3" } }, "DE")!;
    expect(b.links[0].exact).toBe(false);
  });

  it("answers nothing for a book without a title", () => {
    expect(buyLinks({ title: " " }, "DE")).toBeNull();
  });
});
