// Hardcover: a second book source, facts only (2026-10-17).
//
// Open Library is the books provider and a book's identity (an OL work id).
// Hardcover adds what Open Library lacks: books announced but not out ("The
// Doors of Stone" is "Untitled Rothfuss 3 Of 3" there, no cover, dated 2012),
// curated covers, and series with every member in order.
//
// ⚠️ Their rules, read 2026-10-17 (hardcover.app/pages/policies, docs.hardcover.app/api/getting-started):
//   • a professional project may use "facts (about books, editions, series,
//     etc)" and must not use other users' ratings, reviews, lists or counts.
//     `hardcoverPure.ts` is the guarantee: a record holds the fields it names.
//   • no hot-linking of images: a cover is copied once into R2 and served from
//     Fandex (worker/src/covers.ts). A record carries the Fandex address.
//   • a Personal Access Token, made at hardcover.app/account/api with READ
//     scopes only; it expires on a date Nils picks. The free plan allows
//     5,000 requests a day and 60 a minute, a burst of 10; each top-level
//     query field is one request, so every query here has exactly one.
//   • "queries are not allowed to run in the browser": these run on the Worker
//     and nowhere else. The app never holds the token.
//   • their images are user-uploaded, so a site showing them lists a takedown
//     contact (the support page does).
//
// Until `HARDCOVER_TOKEN` is set, every function here answers "not configured"
// without a request, and `HARDCOVER_ENABLED=0` switches it off with the token
// in place, the way IGDB_ENABLED does. Nothing else breaks: the book routes
// answer exactly as they did before Hardcover existed.
//
// Imported by the Worker: no Node APIs, no `@/lib/db`.

import { httpFetch, BROWSE_BUDGET_MS } from "@/lib/http";
import { isbn10 } from "@/lib/buyLinks";
import { bookLanguageCode, editionsInLanguages, editionTitlesByLanguage, ENGLISH_ONLY, isPieceOfBook, type BookCard } from "@/lib/sources/bookPure";
import { iso1FromMarc } from "@/lib/titles";
import {
  DEFAULT_COVER_ORIGIN, dropUmbrellaSeries, isbnList, isWholeHardcoverBook, parseHardcoverBook, pickAuthorSeries, pickHardcoverBook, pickSeriesMembers, searchDocuments,
  type HardcoverBook, type HardcoverMatchWant,
} from "@/lib/sources/hardcoverPure";

export * from "@/lib/sources/hardcoverPure";

const ENDPOINT = "https://api.hardcover.app/v1/graphql";
const USER_AGENT = "Fandex/1.0 (https://fandex.org; hello@fandex.org)";

export interface HardcoverEnv {
  /** The Personal Access Token. "Bearer " in front, as Hardcover's page shows it, is fine. */
  token?: string;
  /** "0" or "false" switches Hardcover off. Anything else, unset included, leaves it on. */
  enabled?: string;
  /** Where copied covers are served from. The public API address unless a local run says otherwise. */
  coverOrigin?: string;
}

let envSource: () => HardcoverEnv = () => (typeof process !== "undefined"
  ? { token: process.env?.HARDCOVER_TOKEN, enabled: process.env?.HARDCOVER_ENABLED, coverOrigin: process.env?.COVER_ORIGIN }
  : {});

/** The Worker hands its secret and switch over here (worker/src/hardcover.ts); tests hand fakes. */
export function setHardcoverEnv(read: () => HardcoverEnv): void {
  envSource = read;
}

/**
 * Read at CALL time, never at module load (AGENTS.md: a gate read once is a
 * gate nothing tests). Default ON, and only an explicit "0" or "false" is
 * off: a typo must leave the site working.
 */
export function hardcoverKilled(): boolean {
  const v = (envSource().enabled ?? "").trim().toLowerCase();
  return v === "0" || v === "false";
}

export function hardcoverConfigured(): boolean {
  return !!envSource().token?.trim() && !hardcoverKilled();
}

export function hardcoverCoverOrigin(): string {
  return envSource().coverOrigin?.trim() || DEFAULT_COVER_ORIGIN;
}

export class HardcoverNotConfigured extends Error {
  constructor() {
    super("Hardcover is switched off: no token (HARDCOVER_TOKEN) or HARDCOVER_ENABLED=0.");
    this.name = "HardcoverNotConfigured";
  }
}

/** Hardcover answered, and refused the query itself (a field or a filter it does not allow). Not an outage. */
export class HardcoverQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HardcoverQueryError";
  }
}

/** One GraphQL request. ONE top-level field per query: each costs a request against the daily 5,000. */
async function graphql(query: string, variables: Record<string, unknown>, budgetMs?: number): Promise<any> {
  if (!hardcoverConfigured()) throw new HardcoverNotConfigured();
  const token = (envSource().token ?? "").trim().replace(/^bearer\s+/i, "");
  const res = await httpFetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({ query, variables }),
    // Our token, for everybody: a run of 401s means it expired or was revoked,
    // and the latch stops the Worker asking 5,000 times a day to learn that.
    appScopedAuth: true,
    ...(budgetMs ? { budgetMs } : {}),
  });
  if (!res.ok) throw new Error(`Hardcover error: ${res.status}`);
  const body = await res.json();
  if (Array.isArray(body?.errors) && body.errors.length) {
    throw new HardcoverQueryError(`Hardcover error: ${body.errors[0]?.message ?? JSON.stringify(body.errors[0]).slice(0, 120)}`);
  }
  return body?.data ?? null;
}

/**
 * One edition per language, with its title and ISBN (2026-11-21): a book's
 * title per language (`editionTitlesByLanguage`), and an ISBN in each
 * language, so an Open Library work filed for a translation folds into the one
 * book in a list (`mergeBookCards`). `distinct_on`, not the first forty: The
 * Way of Kings has 56 editions, and the first forty held seven of its fourteen
 * languages (probed 2026-11-21). Aliased: `editions` is selected below too.
 */
const TITLE_FIELDS = `title_editions: editions(distinct_on: language_id, limit: 60) { title isbn_13 language { language } }`;

/**
 * The most-read PRINT edition per language that has an ISBN-10 (2026-11-29).
 * `users_count` is a sort key only, as in the upcoming query: it is never
 * asked for as a field and never stored. The NEWEST edition was tried first
 * and was Nevernight's German advance reading copy and Project Hail Mary's
 * 2026 reprint; the most-read one is the edition a shop still sells. It is what
 * "Where to buy" opens at Amazon, whose product id for a book is its ISBN-10
 * (src/lib/buyLinks.ts). Probed that day on The Way of Kings, The Dwarves and
 * Project Hail Mary: `distinct_on` with the language first in `order_by` is
 * accepted. Hardcover's format id is wrong often enough (a "Kindle Edition" and
 * an "Audiobook" filed as print, whose ISBN Amazon answers 404 for), so the
 * free-text format is asked too and read in `printIsbnsByLanguage`.
 */
const BUY_FIELDS = `buy_editions: editions(where: {reading_format_id: {_eq: 1}, isbn_10: {_is_null: false}}, distinct_on: language_id, order_by: [{language_id: asc}, {users_count: desc_nulls_last}, {release_date: desc_nulls_last}], limit: 60) { isbn_10 edition_format language { language } }`;

/** A format that is not a printed book, whatever Hardcover's format id says. */
const NOT_PRINT = /kindle|e-?book|epub|audio|\bcd\b|mp3|digital/i;

/** A print edition's ISBN-10 per language (ISO 639-1) off `buy_editions`: one per language, a language no account reads left out. */
export function printIsbnsByLanguage(rows: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of Array.isArray(rows) ? (rows as any[]) : []) {
    const lang = iso1FromMarc(bookLanguageCode(e?.language?.language ?? e?.language));
    const isbn = isbn10(e?.isbn_10);
    if (!lang || !isbn || lang in out) continue;
    if (typeof e?.edition_format === "string" && NOT_PRINT.test(e.edition_format)) continue;
    out[lang] = isbn;
  }
  return out;
}

/** The fields a record is built from (hardcoverPure.ts). No rating, no count of readers: see the header. */
const BOOK_FIELDS = `
  id title subtitle slug description release_date release_year pages editions_count compilation is_partial_book canonical_id book_status_id
  image { url }
  cached_tags
  contributions { contribution author { name } }
  featured_book_series { position series { id name } }
  book_series { position series { id name } }
  editions(limit: 12) { isbn_13 isbn_10 }
  ${TITLE_FIELDS}`;

/**
 * What ONE book is asked for: its fields and a print ISBN per language. Not in
 * BOOK_FIELDS, which every list asks for sixty books at a time: a list shows no
 * shop link, and a second per-language pick of each book's editions is work
 * Hardcover would do for nothing.
 */
const DETAIL_FIELDS = `${BOOK_FIELDS}
  ${BUY_FIELDS}`;

/**
 * What a LIST reads besides a book's fields: each edition's title and
 * language, for the languages a list shows (bookPure.ts, `editionsInLanguages`).
 * Aliased, since `editions` is already selected above with other fields. Kept
 * out of BOOK_FIELDS on purpose: a book page and the ingest never ask for it,
 * so a refusal of these fields can only empty a list's Hardcover half, which
 * `hardcoverHalf` turns into Open Library's answer alone.
 */
const LANGUAGE_FIELDS = `lang_editions: editions(limit: 12) { title language { language } }`;
const LIST_FIELDS = `${BOOK_FIELDS}
  ${LANGUAGE_FIELDS}`;

/** A record as the app's card. No votes and no rating: Hardcover's are not ours to show. */
export function hardcoverCard(b: HardcoverBook): BookCard {
  return {
    source: "hardcover", sourceId: String(b.id), type: "book", title: b.title,
    releaseDate: b.releaseDate, posterUrl: b.cover, votes: 0, rating: null, popularity: 0,
    genres: b.tags.slice(0, 6), authors: b.authors, isbns: b.isbns,
    ...(b.titles && Object.keys(b.titles).length ? { titles: b.titles } : {}),
  };
}

/**
 * A row as a record, with its title per language and every language's ISBNs
 * when the row carries its editions' titles (TITLE_FIELDS). A row without them
 * (a search document) has no `titles` at all, which the titles walk reads as
 * "not asked yet" (worker/src/hardcoverWalk.ts).
 */
export function parseBook(raw: any, origin: string = hardcoverCoverOrigin()): HardcoverBook | null {
  const b = parseHardcoverBook(raw, origin);
  if (!b || !Array.isArray(raw?.title_editions)) return b;
  const editions = (raw.title_editions as any[]).map((e) => ({ title: e?.title, language: e?.language?.language ?? e?.language }));
  const titles: Record<string, string> = {};
  for (const [marc, title] of Object.entries(editionTitlesByLanguage(b.title, editions))) {
    const lang = iso1FromMarc(marc);
    if (lang) titles[lang] = title;
  }
  const isbns = isbnList([...b.isbns, ...(raw.title_editions as any[]).map((e) => e?.isbn_13)]);
  // {} when no print edition names a language: asked, and there is none (hardcoverWalk.ts reads the key).
  return { ...b, isbns, titles, ...(Array.isArray(raw?.buy_editions) ? { printIsbns: printIsbnsByLanguage(raw.buy_editions) } : {}) };
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * A row as a record fit for a list, or null: a whole book with a cover that is
 * not a box set or a part. Probed 2026-10-17 on The Kingkiller Chronicle:
 * beside the books, Hardcover lists a Russian and a French translation with no
 * cover, a "Limited Edition - Full Color", a "3 Books Set" and "The Name of
 * the Wind, Book 1" (a part), each a book of its own. A record without a cover
 * is nearly always one of those; a real book somebody would look for has one.
 */
function listable(raw: any, accepted: readonly string[]): HardcoverBook | null {
  const b = parseBook(raw);
  if (!isWholeHardcoverBook(b, raw) || !b.cover || isPieceOfBook(b.title)) return null;
  // Only in languages the list does not show, or titled after a translation (2026-11-03).
  const editions = Array.isArray(raw?.lang_editions)
    ? (raw.lang_editions as any[]).map((e) => ({ title: e?.title, language: e?.language?.language ?? e?.language }))
    : null;
  const lang = editionsInLanguages(b.title, editions, b.editionsCount, accepted);
  return lang.keep ? { ...b, title: lang.title } : null;
}

/** Rows as cards, one per book, listable books only, in the order given. */
function cards(rows: unknown, accepted: readonly string[]): BookCard[] {
  const out: BookCard[] = [];
  const seen = new Set<number>();
  for (const raw of Array.isArray(rows) ? rows : []) {
    const b = listable(raw, accepted);
    if (!b || seen.has(b.id)) continue;
    seen.add(b.id);
    out.push(hardcoverCard(b));
  }
  return out;
}

/**
 * Books matching a query, Hardcover's order (best text match, then most
 * shelved). TWO requests since 2026-11-03: the search index's documents carry
 * no edition languages, so the hits' editions are asked for by id, to drop a
 * translation into a language the list does not show and to title a book
 * after an edition the reader can read (`listable`).
 */
export const SEARCH_HARDCOVER_REQUESTS = 2;

export async function searchHardcover(query: string, limit = 20, accepted: readonly string[] = ENGLISH_ONLY): Promise<BookCard[]> {
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return [];
  const data = await graphql(
    `query ($q: String!, $n: Int!) { search(query: $q, query_type: "Book", per_page: $n, page: 1) { results } }`,
    { q, n: Math.min(25, Math.max(limit, 1)) },
    BROWSE_BUDGET_MS,
  );
  const docs = searchDocuments(data?.search?.results);
  const ids = [...new Set(docs.map((d) => Number(d?.id)).filter((n) => Number.isInteger(n) && n > 0))];
  if (!ids.length) return [];
  const langs = await graphql(
    `query ($ids: [Int!]!) { books(where: {id: {_in: $ids}}, limit: ${ids.length}) { id editions_count ${LANGUAGE_FIELDS} ${TITLE_FIELDS} } }`,
    { ids },
    BROWSE_BUDGET_MS,
  );
  const byId = new Map<number, any>(((langs?.books ?? []) as any[]).map((b) => [Number(b?.id), b]));
  return cards(docs.map((d) => {
    const l = byId.get(Number(d?.id));
    return l ? { ...d, editions_count: l.editions_count ?? d?.editions_count, lang_editions: l.lang_editions, title_editions: l.title_editions } : d;
  }), accepted).slice(0, limit);
}

/**
 * One book by Hardcover id, as a record. Null when Hardcover has no such book.
 * A book filed as a duplicate is followed once to the one it duplicates, the
 * way an Open Library redirect is.
 */
export async function getHardcoverBook(id: string | number): Promise<HardcoverBook | null> {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return null;
  const one = async (bookId: number): Promise<any | null> => {
    const data = await graphql(`query ($id: Int!) { books(where: {id: {_eq: $id}}, limit: 1) { ${DETAIL_FIELDS} } }`, { id: bookId });
    return data?.books?.[0] ?? null;
  };
  let raw = await one(n);
  let book = raw ? parseBook(raw) : null;
  if (book?.canonicalId) {
    raw = await one(book.canonicalId);
    book = raw ? parseBook(raw) : null;
  }
  return book && book.canonicalId == null ? book : null;
}

/**
 * The Hardcover book that is a book Fandex holds from Open Library, found by
 * its ISBNs and, failing that, by a search for its title and first author
 * (2026-11-02: an Open Library book had no Hardcover link, so its page showed
 * none of Hardcover's genres or moods). A hit counts only when it is the same
 * book (`isSameHardcoverBook`): the same title, and a shared author.
 *
 * `mayAsk` is asked before each request (at most two) and spends the budget.
 * Answers the record, null when Hardcover has no such book, or undefined when
 * `mayAsk` said no before an answer was reached: that says nothing about the
 * book, and the caller must not file it as "not on Hardcover". A provider
 * failure throws.
 */
export async function findHardcoverBook(
  want: HardcoverMatchWant & { isbns: string[] },
  mayAsk: () => Promise<boolean>,
): Promise<HardcoverBook | null | undefined> {
  const origin = hardcoverCoverOrigin();
  const isbns = isbnList(want.isbns).slice(0, 8);
  if (isbns.length) {
    if (!(await mayAsk())) return undefined;
    let data: any = null;
    try {
      data = await graphql(
        `query ($isbns: [String!]!) { editions(where: {isbn_13: {_in: $isbns}}, limit: 10) { book { ${DETAIL_FIELDS} } } }`,
        { isbns },
      );
    } catch (e) {
      // This query's shape was not probed live (2026-11-02). Refused as a
      // query, it must not stop the search below; an outage still throws.
      if (!(e instanceof HardcoverQueryError)) throw e;
      console.warn("hardcover_isbn_query_refused", { error: e.message });
    }
    const rows = (Array.isArray(data?.editions) ? data.editions : []).map((e: any) => e?.book).filter(Boolean);
    const hit = pickHardcoverBook(rows.map((r: any) => (r.is_partial_book === true ? null : parseBook(r, origin))), want, true);
    if (hit) return hit;
  }
  const author = want.authors[0]?.trim();
  if (!author) return null;
  if (!(await mayAsk())) return undefined;
  const q = `${want.title} ${author}`.slice(0, 100);
  const found = await graphql(
    `query ($q: String!) { search(query: $q, query_type: "Book", per_page: 10, page: 1) { results } }`,
    { q },
  );
  const docs = searchDocuments(found?.search?.results);
  return pickHardcoverBook(docs.map((d) => (d?.is_partial_book === true ? null : parseHardcoverBook(d, origin))), want, false);
}

/** How many requests `seriesHardcover` makes: find the series, read its places, read the chosen books. */
export const SERIES_HARDCOVER_REQUESTS = 3;

/**
 * A series' books in order, each with its place (`seriesPart`): the numbered
 * parts first, then the novellas and stories between them, then what has no
 * place. The franchise rail of a book page.
 *
 * Three requests. The series is found by search, since a name filter needs
 * `_ilike`, which the API disables, and `_eq` would miss "the" and a capital;
 * the exact spelling wins when one of the hits has it, otherwise the first hit
 * does. Then the series' rows with a few light fields, ALL of them, and only
 * then the full fields of the books chosen.
 *
 * ⚠️ Until 2026-11-29 one query asked forty rows with every field. A series
 * lists each translation as a row of its own (The Mistborn Saga: 60 rows
 * before book 4, twenty of them copies of The Final Empire), so the forty
 * ended at book 3 and the rail showed two books of ten. Duplicates Hardcover
 * marks itself (`canonical_id`) are now left out by the query, and the choice
 * is made over the whole series before anything is cut.
 */
export async function seriesHardcover(series: string, limit = 60, accepted: readonly string[] = ENGLISH_ONLY): Promise<BookCard[]> {
  const s = series.trim().slice(0, 100);
  if (s.length < 2) return [];
  const found = await graphql(
    `query ($q: String!) { search(query: $q, query_type: "Series", per_page: 5, page: 1) { results } }`,
    { q: s },
    BROWSE_BUDGET_MS,
  );
  const docs = searchDocuments(found?.search?.results).filter((d) => Number.isInteger(Number(d?.id)) && Number(d.id) > 0);
  const exact = docs.find((d) => typeof d?.name === "string" && fold(d.name) === fold(s));
  const pick = exact ?? docs[0];
  if (!pick) return [];
  // One book per position. A translation, a limited edition or a box set is
  // filed at the SAME position as the book it is a copy of (twelve members at
  // positions 0.6 to 1.1 for the Kingkiller Chronicle, probed 2026-10-17); the
  // edition count tells them apart: 108 for The Name of the Wind, 1 for each
  // translation (`pickSeriesMembers`).
  const places = await graphql(
    `query ($id: Int!) { series(where: {id: {_eq: $id}}, limit: 1) { name book_series(where: {book: {canonical_id: {_is_null: true}, book_status_id: {_in: [1, 2]}}}, order_by: [{position: asc_nulls_last}, {book: {editions_count: desc_nulls_last}}], limit: 300) { position details book { id title editions_count compilation is_partial_book canonical_id book_category_id image { url } } } } }`,
    { id: Number(pick.id) },
    BROWSE_BUDGET_MS,
  );
  const rows = ((places?.series?.[0]?.book_series ?? []) as any[]).filter((r) => !isPieceOfBook(r?.book?.title));
  const members = pickSeriesMembers(rows, Math.min(60, Math.max(limit, 1)));
  if (!members.length) return [];
  const data = await graphql(
    `query ($ids: [Int!]!) { books(where: {id: {_in: $ids}}, limit: ${members.length}) { ${LIST_FIELDS} } }`,
    { ids: members.map((m) => m.id) },
    BROWSE_BUDGET_MS,
  );
  const byId = new Map<number, any>(((data?.books ?? []) as any[]).map((b) => [Number(b?.id), b]));
  const out: BookCard[] = [];
  for (const m of members) {
    const b = listable(byId.get(m.id), accepted);
    if (b) out.push({ ...hardcoverCard(b), seriesPart: m.part });
  }
  return out;
}

/** How many requests `authorSeriesHardcover` makes: find the author, the author's books with their series, then those series' places. */
export const AUTHOR_SERIES_HARDCOVER_REQUESTS = 3;

/** One series of an author's page: its name and its books in reading order, each with its place. */
export interface AuthorSeries { name: string; books: BookCard[] }

/** What a series card is built from when a whole author's series are read at once: no tags, no editions. */
const PLACE_FIELDS = `position details book { id title release_date release_year editions_count compilation is_partial_book canonical_id book_status_id book_category_id image { url } }`;

/**
 * An author's series, best known first, each in reading order (an author
 * page's rails, 2026-11-29). Three requests whatever the author: the author
 * by search, the author's books with each one's featured series
 * (`pickAuthorSeries`), then the places of every chosen series in one query.
 * The cards are light: a title, a date, a cover and the place. No tags, no
 * editions, no title per language: forty books times eight series with every
 * field is megabytes, and a card in a rail prints none of it.
 *
 * The author is found by SEARCH, because the app can only say the name as it
 * has it: "brandon sanderson" or "j k rowling" off a page's address when the
 * device holds nothing by them, and a name filter needs `_eq` (`_ilike` is
 * disabled), which is Hardcover's exact spelling, "J.K. Rowling". The search
 * forgives case and punctuation (probed 2026-11-29); only a hit whose name
 * folds to the same letters counts, so an actor's name finds the author of a
 * book ABOUT them and gets nothing.
 *
 * A book with no place in the series is kept only with two editions or more:
 * with no editions asked for, that is what tells a book from a translation
 * filed as one (hardcover.ts, `seriesHardcover` reads the languages instead).
 */
export async function authorSeriesHardcover(author: string, maxSeries = 8, perSeries = 40): Promise<AuthorSeries[]> {
  const name = author.trim().slice(0, 100);
  if (name.length < 2) return [];
  const who = await graphql(
    `query ($q: String!) { search(query: $q, query_type: "Author", per_page: 5, page: 1) { results } }`,
    { q: name },
    BROWSE_BUDGET_MS,
  );
  const hit = searchDocuments(who?.search?.results).find((d) => typeof d?.name === "string" && fold(d.name) === fold(name) && Number.isInteger(Number(d?.id)) && Number(d.id) > 0);
  if (!hit) return [];
  const found = await graphql(
    `query ($id: Int!) { books(where: {contributions: {author_id: {_eq: $id}}, canonical_id: {_is_null: true}, book_status_id: {_in: [1, 2]}, is_partial_book: {_eq: false}, compilation: {_eq: false}}, order_by: [{editions_count: desc_nulls_last}], limit: 150) { id editions_count book_category_id featured_book_series { position series { id name } } } }`,
    { id: Number(hit.id) },
    BROWSE_BUDGET_MS,
  );
  // Two more than are shown: an umbrella among them is dropped once the places are read.
  const picked = pickAuthorSeries(found?.books, maxSeries + 2);
  if (!picked.length) return [];
  const data = await graphql(
    `query ($ids: [Int!]!) { series(where: {id: {_in: $ids}}, limit: ${picked.length}) { id name book_series(where: {book: {canonical_id: {_is_null: true}, book_status_id: {_in: [1, 2]}}}, order_by: [{position: asc_nulls_last}, {book: {editions_count: desc_nulls_last}}], limit: 300) { ${PLACE_FIELDS} } } }`,
    { ids: picked.map((s) => s.id) },
    BROWSE_BUDGET_MS,
  );
  const origin = hardcoverCoverOrigin();
  const byId = new Map<number, any>(((data?.series ?? []) as any[]).map((s) => [Number(s?.id), s]));
  const read: (AuthorSeries & { parts: number[] })[] = [];
  for (const s of picked) {
    const rows = ((byId.get(s.id)?.book_series ?? []) as any[])
      .filter((r) => !isPieceOfBook(r?.book?.title) && (typeof r?.position === "number" || Number(r?.book?.editions_count) >= 2));
    const rowOf = new Map<number, any>(rows.map((r) => [Number(r?.book?.id), r.book]));
    const books: BookCard[] = [];
    const parts: number[] = [];
    for (const m of pickSeriesMembers(rows, perSeries)) {
      const b = parseHardcoverBook(rowOf.get(m.id), origin);
      if (!b?.cover) continue;
      books.push({ ...hardcoverCard(b), seriesPart: m.part });
      if (m.part.kind === "main") parts.push(m.id);
    }
    // A rail opens with part 1 and part 2. A series that does not is a translation's own numbering
    // (Robert Jordan's "La Rueda del Tiempo" starts at 8, the Finnish one at 13, probed 2026-11-29),
    // and a name in brackets is an edition of another series ("… (Split Volume Edition)").
    const numbers = new Set(books.map((b) => (b.seriesPart?.kind === "main" ? b.seriesPart.position : null)));
    if (numbers.has(1) && numbers.has(2) && !s.name.includes("(")) read.push({ name: s.name, books, parts });
  }
  return dropUmbrellaSeries(read).slice(0, maxSeries).map(({ name: seriesName, books }) => ({ name: seriesName, books }));
}

/**
 * Books due in a month (YYYY-MM): the calendar's upcoming books, which Open
 * Library knows next to nothing about. Hardcover's own order, most shelved
 * first, which is what its site uses too. ⚠️ That number is the sort key of
 * the request and nothing else: it is not asked for, stored or shown.
 */
export async function upcomingHardcover(month: string, limit = 60, accepted: readonly string[] = ENGLISH_ONLY): Promise<BookCard[]> {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return [];
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return [];
  const from = `${month}-01`;
  const to = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`;
  const data = await graphql(
    `query ($from: date!, $to: date!, $n: Int!) {
       books(where: {release_date: {_gte: $from, _lt: $to}, book_status_id: {_in: [1, 2]}, canonical_id: {_is_null: true}},
             order_by: [{users_count: desc}, {id: asc}], limit: $n) { ${LIST_FIELDS} } }`,
    { from, to, n: Math.min(60, Math.max(limit, 1)) },
    BROWSE_BUDGET_MS,
  );
  return cards(data?.books, accepted).slice(0, limit);
}
