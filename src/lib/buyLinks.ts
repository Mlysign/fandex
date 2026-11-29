// Where to buy a book (Nils, 2026-11-29): Amazon, Kindle and Audible, in the
// shop of the account's country and in the edition of its language.
//
// PLAIN links. No tag, no redirect, no pixel: nothing here is an affiliate
// link, which is what keeps Fandex non-commercial (docs/monetization-legal.md).
// When that gate opens, the tag goes onto the address in `shopLink` below and
// nowhere else, and every row then owes the "Affiliate" marker.
//
// What was probed on 2026-11-29, from a German address:
//   • amazon.{tld}/dp/{ISBN-10} opened the right print edition 3 of 3 times.
//     An audio CD's or a Kindle edition's ISBN answers 404, so only a print
//     edition's ISBN is ever used (`editionIsbns`, sources/hardcover.ts).
//   • audible.{tld}/pd/{id} worked 2 of 6 times: an Audible id is per shop, and
//     Hardcover's is seldom the German one. A search for title and author put
//     the right audiobook first 4 of 4 times, so Audible is always a search.
//   • amazon.{tld}/s?k=…&i=digital-text (Kindle) and &i=stripbooks (print) put
//     the right book first; a German title split in two volumes (Der Weg der
//     Könige) opens on its first.

import { titleLanguagesFor } from "./titles";

export type BuyShop = "amazon" | "kindle" | "audible";

export interface BuyLink {
  shop: BuyShop;
  /** The shop's name as the row shows it. */
  name: string;
  href: string;
  /** What the link opens: "Book", "Kindle" or "Audiobook". */
  format: string;
  /** True when the address is one edition's own page, false when it is a search. */
  exact: boolean;
}

export interface BuyLinks {
  /** The edition's title, in the language chosen. */
  title: string;
  /** The language chosen (ISO 639-1), or null when none is known for the book. */
  language: string | null;
  /** That language in English ("German"), or null. */
  languageName: string | null;
  /** The account's own language in English, when the edition is in another one. */
  missingLanguageName: string | null;
  links: BuyLink[];
}

export interface BuyBook {
  title: string;
  titles?: Record<string, string> | null;
  authors?: readonly string[] | null;
  /** A print edition's ISBN-10 per language (ISO 639-1). */
  editionIsbns?: Record<string, string> | null;
}

/** Amazon's shop per country. A country without one of its own reads the nearest in its language, else .com. */
const AMAZON_TLD: Record<string, string> = {
  US: "com", GB: "co.uk", IE: "ie", DE: "de", AT: "de", CH: "de", LI: "de", LU: "de", FR: "fr", IT: "it", ES: "es",
  NL: "nl", BE: "com.be", SE: "se", PL: "pl", CA: "ca", AU: "com.au", NZ: "com.au", IN: "in", JP: "co.jp",
  BR: "com.br", MX: "com.mx", TR: "com.tr",
};

/** Audible's shop per country. */
const AUDIBLE_TLD: Record<string, string> = {
  US: "com", GB: "co.uk", IE: "co.uk", DE: "de", AT: "de", CH: "de", LI: "de", LU: "de", FR: "fr", BE: "fr", IT: "it",
  ES: "es", CA: "ca", AU: "com.au", NZ: "com.au", IN: "in", JP: "co.jp", BR: "com.br",
};

/** The languages a title keeps a name for (titles.ts, TITLE_LANGUAGES), in English. */
const LANGUAGE_NAMES: Record<string, string> = {
  en: "English", de: "German", fr: "French", it: "Italian", nl: "Dutch", es: "Spanish", pt: "Portuguese", sv: "Swedish",
  no: "Norwegian", da: "Danish", fi: "Finnish", pl: "Polish", cs: "Czech", el: "Greek", ja: "Japanese", ko: "Korean",
  hi: "Hindi", af: "Afrikaans",
};

const tld = (map: Record<string, string>, country: string | null | undefined): string =>
  map[String(country ?? "").trim().toUpperCase()] ?? "com";

/** A valid ISBN-10 as Amazon's product id, or null. */
export function isbn10(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.replace(/[-\s]/g, "").toUpperCase();
  if (!/^\d{9}[\dX]$/.test(s)) return null;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (s[i] === "X" ? 10 : Number(s[i])) * (10 - i);
  return sum % 11 === 0 ? s : null;
}

const query = (words: string): string => encodeURIComponent(words.trim().replace(/\s+/g, " ")).replace(/%20/g, "+");

/**
 * The address a row opens. The one place an address is made, so the one place
 * a partner tag would be added.
 */
function shopLink(shop: BuyShop, country: string | null | undefined, words: string, isbn: string | null): string {
  if (shop === "audible") return `https://www.audible.${tld(AUDIBLE_TLD, country)}/search?keywords=${query(words)}`;
  const amazon = `https://www.amazon.${tld(AMAZON_TLD, country)}`;
  if (shop === "kindle") return `${amazon}/s?k=${query(words)}&i=digital-text`;
  return isbn ? `${amazon}/dp/${isbn}` : `${amazon}/s?k=${query(words)}&i=stripbooks`;
}

/**
 * A book's three rows for an account in `country`. The edition is the first of
 * the country's languages the book is known in (a title or a print ISBN), then
 * English, then the book's own title with no language named. A book states no
 * original language, so "the original" is the title Fandex holds it under.
 */
export function buyLinks(book: BuyBook, country: string | null | undefined): BuyLinks | null {
  const canonical = typeof book.title === "string" ? book.title.trim() : "";
  if (!canonical) return null;
  const titles = book.titles ?? {};
  const isbns = book.editionIsbns ?? {};
  const langs = titleLanguagesFor(country);
  const language = langs.find((l) => typeof titles[l] === "string" || isbn10(isbns[l])) ?? null;
  const title = (language && titles[language]) || canonical;
  const isbn = language ? isbn10(isbns[language]) : null;
  const author = (book.authors ?? []).find((a) => typeof a === "string" && a.trim()) ?? "";
  const words = `${title} ${author}`;
  const own = langs[0];
  const row = (shop: BuyShop, name: string, format: string): BuyLink => ({
    shop, name, format, href: shopLink(shop, country, words, isbn), exact: shop === "amazon" && !!isbn,
  });
  return {
    title,
    language,
    languageName: language ? LANGUAGE_NAMES[language] ?? null : null,
    missingLanguageName: language && own !== language ? LANGUAGE_NAMES[own] ?? null : null,
    links: [row("amazon", "Amazon", "Book"), row("kindle", "Kindle", "Kindle"), row("audible", "Audible", "Audiobook")],
  };
}
