// Hardcover helpers with no imports: the record a Hardcover book is kept as,
// the parsers that build it from the API's answers, and the address a copied
// cover is served from. The fetching half is sources/hardcover.ts.
//
// ⚠️ FACTS ONLY. Hardcover's API Rules (hardcover.app/pages/policies, read
// 2026-10-17) let a professional project use "facts (about books, editions,
// series, etc)" and nothing other users made: no ratings, no reviews, no lists,
// no counts of readers. The parsers below are the whole guarantee: a record
// holds exactly the fields named in `HardcoverBook`, so a rating cannot reach
// the catalog by accident. Do not add `rating`, `ratings_count`, `users_count`
// or `lists_count` here.

/** Where Hardcover serves its images. A cover is COPIED from here, never linked (their rules). */
export const HARDCOVER_ASSETS = "https://assets.hardcover.app/";

/**
 * Where a copied cover is served from: the API's public address. The website
 * hands /v1/* to the API Worker, so this address answers from anywhere; the
 * Worker overrides it with `COVER_ORIGIN` for a local run.
 */
export const DEFAULT_COVER_ORIGIN = "https://fandex.org";

/**
 * What a cover's path under assets.hardcover.app looks like: a folder, a
 * numeric id, a file name that is a hash, a uuid or a numbered size. Probed
 * 2026-10-17: `editions/19454574/9509867934646082.jpg`,
 * `edition/30399253/4012102f….jpeg`, `edition/31571207/601b0d78-4db6-….jpg`,
 * `external_data/60951398/fcce5973….jpeg`, `books/1/291303-L.jpg`,
 * `authors/142979/6691222-L.jpg`. Both spellings of a folder occur. Anything
 * else is refused by the cover route. Not `users/`: that folder holds what
 * Hardcover's members upload, which is neither a fact about a book nor
 * something to serve from fandex.org (2026-10-23).
 *
 * `book_mappings/7332415/e3dcf34c….jpeg` since 2026-11-29: a folder Hardcover
 * started serving book covers from. A cover there read as "no cover", and a
 * list drops a book without one, so The Hero of Ages and The Alloy of Law were
 * missing from every list that should have held them.
 */
export const HARDCOVER_COVER_PATH = /^(editions?|books?|book_mappings|external_data|images?|authors?)\/\d{1,12}\/[A-Za-z0-9_-]{1,96}\.(jpe?g|png|webp)$/;

/** A Hardcover book as the catalog keeps it. Every field is a fact about the book. */
export interface HardcoverBook {
  id: number;
  title: string;
  subtitle: string | null;
  /** hardcover.app/books/{slug}. */
  slug: string | null;
  description: string | null;
  /** YYYY-MM-DD, or the year alone when Hardcover only knows that. */
  releaseDate: string | null;
  authors: string[];
  series: { name: string; position: number | null } | null;
  /** ISBN-13s, from the editions. What a book is matched on across providers. */
  isbns: string[];
  /** The cover as FANDEX serves it (/v1/cover/hardcover/…), or null. Never a Hardcover address. */
  cover: string | null;
  /** Hardcover's genres and tags, as plain names. */
  tags: string[];
  /** Hardcover's moods ("Dark", "Reflective"), as plain names. Absent on a record stored before 2026-11-02. */
  moods: string[];
  pages: number | null;
  editionsCount: number | null;
  compilation: boolean;
  /** Set when Hardcover filed this book as a duplicate of another. */
  canonicalId: number | null;
  /**
   * The title per language (ISO 639-1) off the editions (hardcover.ts, `parseBook`), {} when
   * none names one. Absent on a record that was not asked for them, or stored before 2026-11-21.
   */
  titles?: Record<string, string>;
  /**
   * A print edition's ISBN-10 per language (ISO 639-1), what "Where to buy" opens at Amazon
   * (hardcover.ts, `printIsbnsByLanguage`). {} when none; absent on a record stored before 2026-11-29.
   */
  printIsbns?: Record<string, string>;
}

/** The asset path of a Hardcover image address, or null for any other address. */
export function hardcoverCoverPath(url: unknown): string | null {
  if (typeof url !== "string" || !url.startsWith(HARDCOVER_ASSETS)) return null;
  const path = url.slice(HARDCOVER_ASSETS.length).split("?")[0];
  return HARDCOVER_COVER_PATH.test(path) ? path : null;
}

/** The address Fandex serves a copied cover from. */
export function hardcoverCoverUrl(path: string | null, origin: string = DEFAULT_COVER_ORIGIN): string | null {
  return path ? `${origin.replace(/\/+$/, "")}/v1/cover/hardcover/${path}` : null;
}

/** An ISBN as ISBN-13 digits, or null when it is neither an ISBN-10 nor an ISBN-13. */
export function isbn13(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const s = String(raw).replace(/[-\s]/g, "").toUpperCase();
  if (/^\d{13}$/.test(s)) return s;
  if (!/^\d{9}[\dX]$/.test(s)) return null;
  const body = `978${s.slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

// 40 since 2026-11-21: a book's translations' ISBNs too, what folds a translation's own work into it.
const ISBN_CAP = 40;

/** Distinct ISBN-13s from a list of raw ISBNs, capped. */
export function isbnList(raws: unknown): string[] {
  const out: string[] = [];
  for (const r of Array.isArray(raws) ? raws : []) {
    const n = isbn13(r);
    if (n && !out.includes(n)) out.push(n);
    if (out.length >= ISBN_CAP) break;
  }
  return out;
}

const int = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * A release date as the catalog keeps dates. ⚠️ January 1st reads as the year
 * alone, as Open Library's does (`bookDate`): a book whose day Hardcover does
 * not know carries "YYYY-01-01", and the calendar must not put every such book
 * on New Year's Day.
 */
export function hardcoverDate(date: unknown, year: unknown): string | null {
  const out = hardcoverDateAsGiven(date, year);
  // "0030" for Der Kanon mechanischer Seelen (2026-10-23): no date rather than a
  // wrong one. bookPure's plausibleBookYear, written out: this file imports nothing.
  const y = out ? Number(out.slice(0, 4)) : NaN;
  return out && y >= 1450 && y <= new Date().getUTCFullYear() + 5 ? out : null;
}

function hardcoverDateAsGiven(date: unknown, year: unknown): string | null {
  if (typeof date === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date.trim());
    if (m) return m[2] === "01" && m[3] === "01" ? m[1] : `${m[1]}-${m[2]}-${m[3]}`;
  }
  // The search index carries the date as seconds since 1970 (`release_date_i`).
  if (typeof date === "number" && date > 1e8 && date < 1e11) {
    const iso = new Date(date * 1000).toISOString().slice(0, 10);
    return iso.endsWith("-01-01") ? iso.slice(0, 4) : iso;
  }
  const y = int(year);
  return y && y < 3000 ? String(y) : null;
}

/** Author names off a contributions list (authors and writers only), else the plain names list. */
export function hardcoverAuthors(contributions: unknown, names: unknown): string[] {
  const out: string[] = [];
  const add = (v: unknown) => { const s = str(v); if (s && !out.includes(s) && out.length < 6) out.push(s); };
  for (const c of Array.isArray(contributions) ? contributions : []) {
    const role = str(c?.contribution);
    if (role && !/author|writer/i.test(role)) continue;
    add(c?.author?.name ?? c?.name);
  }
  if (!out.length) for (const n of Array.isArray(names) ? names : []) add(n);
  return out;
}

/** `cached_tags` as an object, whether it came as one or as its JSON text. */
function cachedTagsObject(cached: unknown): Record<string, unknown> | null {
  let obj: any = cached;
  if (typeof obj === "string") { try { obj = JSON.parse(obj); } catch { obj = null; } }
  return obj && typeof obj === "object" && !Array.isArray(obj) ? obj : null;
}

/** Distinct names off lists of `{tag}` objects or plain strings, capped. */
function tagNames(cap: number, ...lists: unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const v of Array.isArray(list) ? list : []) {
      const s = str(typeof v === "object" && v ? (v as any).tag ?? (v as any).name : v);
      if (!s || s.length > 40 || seen.has(s.toLowerCase())) continue;
      seen.add(s.toLowerCase());
      if (out.length < cap) out.push(s);
    }
  }
  return out;
}

/**
 * Genre and tag names off `cached_tags` (a JSON object keyed by category:
 * Genre, Mood, Tag, Content Warning) or off the search index's plain lists.
 * A content warning is never taken: it is not a tag. Moods are their own list
 * (`hardcoverMoods`), so the twelve here cannot crowd them out.
 */
export function hardcoverTags(cached: unknown, genres?: unknown, tags?: unknown): string[] {
  const obj = cachedTagsObject(cached);
  return tagNames(12, obj?.Genre, obj?.genre, obj?.Tag, obj?.tag, genres, tags);
}

/**
 * Mood names off `cached_tags` or the search index's `moods` list. Taken since
 * 2026-11-02 (Nils: a book page was missing Hardcover's moods): they are what
 * readers tagged the book with, the same kind of fact as its genres and tags,
 * and the taxonomy files them under Mood / Tone as it does Trakt's.
 */
export function hardcoverMoods(cached: unknown, moods?: unknown): string[] {
  const obj = cachedTagsObject(cached);
  return tagNames(6, obj?.Mood, obj?.mood, moods);
}

/** The series a book is filed under, the featured one first. */
function seriesOf(d: any): HardcoverBook["series"] {
  const rows = [d?.featured_book_series, ...(Array.isArray(d?.book_series) ? d.book_series : [])];
  for (const r of rows) {
    const name = str(r?.series?.name ?? r?.name);
    if (name) return { name, position: typeof r?.position === "number" ? r.position : null };
  }
  // The search index: an object for the featured series, and plain names.
  const featured = str(d?.featured_series?.name ?? d?.featured_series?.series?.name) ?? str(Array.isArray(d?.series_names) ? d.series_names[0] : null);
  if (!featured) return null;
  const pos = typeof d?.featured_series_position === "number" ? d.featured_series_position : null;
  return { name: featured, position: pos };
}

/**
 * Where a book sits in its series (2026-11-29, Nils: a series rail said neither
 * which books are the main ones nor their order). `main` is a numbered part,
 * the rest is what Hardcover files beside them: a novella, a short story, a
 * collection of them, or any other book at a position between two parts.
 */
export type SeriesPartKind = "main" | "novella" | "short" | "collection" | "side";
export interface SeriesPart {
  /** Hardcover's position: 1, 2, 3 for the parts, 2.5 for what sits between two. Null when it files none. */
  position: number | null;
  kind: SeriesPartKind;
}

/** Hardcover's `book_categories` ids, read off the table 2026-11-29: 2 Novella, 3 Short Story, 8 Collection. */
const CATEGORY_KIND: Record<number, SeriesPartKind> = { 2: "novella", 3: "short", 8: "collection" };

/**
 * A `book_series` row's place in the series. A whole number from 1 up is a
 * part whatever the book's category (a series of novellas numbers them 1 to
 * 4); anything else is named by its category, and "side" when that says only
 * "Book" (The Witcher's Season of Storms, at 0.2).
 */
export function hardcoverSeriesPart(position: unknown, categoryId: unknown, compilation?: unknown): SeriesPart {
  const pos = typeof position === "number" && Number.isFinite(position) && position >= 0 ? position : null;
  if (pos != null && Number.isInteger(pos) && pos >= 1) return { position: pos, kind: "main" };
  const kind = (typeof categoryId === "number" ? CATEGORY_KIND[categoryId] : undefined) ?? (compilation === true ? "collection" : "side");
  return { position: pos, kind };
}

/** Two numbers with a hyphen or an en dash between them, as Hardcover writes a range. By its code: this file holds no such dash. */
const RANGE = new RegExp("\\d\\s*[-" + String.fromCharCode(0x2013) + "]\\s*\\d");

/**
 * A box set, filed in the series at the place of its first book: its
 * `details` name several books, as a range ("1-3", "4-6") or a list ("1, 8").
 * Probed 2026-11-29: The Mistborn Saga holds four of them at position 1.
 *
 * ⚠️ Not the `compilation` flag. Hardcover has it wrong both ways: The Shadow
 * Rising (64 editions, details "4") is flagged a compilation, and "Wheel of
 * Time Premium Boxed Set II" (details "4-6") is not. Reading the flag gave
 * The Wheel of Time a French split volume as its part 4.
 */
export function isSeriesBoxSet(row: { position?: unknown; details?: unknown; book?: { compilation?: unknown } | null }): boolean {
  const details = typeof row?.details === "string" ? row.details : "";
  return RANGE.test(details) || details.includes(",");
}

/** How the parts of a series are ordered: the numbered parts, then what sits between them, then the unplaced. */
export function seriesPartRank(p: SeriesPart): number {
  return p.kind === "main" ? 0 : p.position != null ? 1 : 2;
}

/**
 * The books of a series, one per place, out of its `book_series` rows: no box
 * set, no split volume, no duplicate, no book without a cover, and of several
 * at one position the one with the most editions (a translation filed as a
 * book of its own has one, the book itself a hundred). Parts first in their
 * order, then what has a position between them, then the rest. `cap` cuts
 * after the order is made, so a long series loses its unplaced extras first.
 */
export function pickSeriesMembers(rows: unknown, cap = 60): { id: number; part: SeriesPart }[] {
  const best = new Map<string, { id: number; editions: number; part: SeriesPart }>();
  for (const r of Array.isArray(rows) ? (rows as any[]) : []) {
    const b = r?.book;
    const id = int(b?.id);
    if (!id || b?.is_partial_book === true || b?.canonical_id != null || isSeriesBoxSet(r)) continue;
    if (!hardcoverCoverPath(b?.image?.url)) continue;
    const part = hardcoverSeriesPart(r?.position, b?.book_category_id, b?.compilation);
    const key = part.position != null ? `pos:${part.position}` : `id:${id}`;
    const editions = int(b?.editions_count) ?? 0;
    const held = best.get(key);
    if (!held || editions > held.editions) best.set(key, { id, editions, part });
  }
  return [...best.values()]
    .sort((a, b) => seriesPartRank(a.part) - seriesPartRank(b.part) || (a.part.position ?? 0) - (b.part.position ?? 0) || b.editions - a.editions)
    .slice(0, cap)
    .map(({ id, part }) => ({ id, part }));
}

/**
 * The series an author's page shows a rail for, best known first, out of the
 * author's books with each one's FEATURED series (2026-11-29, Nils: "If I go
 * to Brandon Sanderson, I want to see the rails for all his book series").
 *
 * The featured series is Hardcover's own answer to "which series is this book
 * a part of": The Final Empire is in The Mistborn Saga, in its Original
 * Trilogy and in The Cosmere, and its featured one is the trilogy. So an
 * umbrella like The Cosmere, which would swallow every other rail, is the
 * featured series of only the few books that are in nothing smaller.
 *
 * A series counts when at least two of the author's books are numbered parts
 * of it, which leaves out the anthology he has one story in and a translation
 * filed as a series of its own. Ranked by those books' edition counts, a fact
 * about a book that says how widely it is published.
 */
export function pickAuthorSeries(books: unknown, max = 8): { id: number; name: string }[] {
  const groups = new Map<number, { name: string; parts: number; editions: number }>();
  for (const b of Array.isArray(books) ? (books as any[]) : []) {
    const f = b?.featured_book_series;
    const id = int(f?.series?.id);
    const name = str(f?.series?.name);
    if (!id || !name) continue;
    if (hardcoverSeriesPart(f?.position, b?.book_category_id).kind !== "main") continue;
    const g = groups.get(id) ?? { name, parts: 0, editions: 0 };
    g.parts += 1;
    g.editions += int(b?.editions_count) ?? 0;
    groups.set(id, g);
  }
  return [...groups.entries()]
    .filter(([, g]) => g.parts >= 2)
    .sort((a, b) => b[1].editions - a[1].editions || a[0] - b[0])
    .slice(0, Math.max(0, max))
    .map(([id, g]) => ({ id, name: g.name }));
}

/**
 * Series without the umbrellas among them: a series that holds every numbered
 * part of another series in the list, and more, is that one's umbrella (The
 * Cosmere over The Stormlight Archive and both Mistborn series). Its rail
 * would repeat the others' books under numbers that are its own, 1 to 36.
 * `parts` are the ids of a series' numbered parts.
 */
export function dropUmbrellaSeries<T extends { parts: readonly number[] }>(list: readonly T[]): T[] {
  const sets = list.map((s) => new Set(s.parts));
  return list.filter((s, i) => !list.some((t, j) =>
    j !== i && t.parts.length >= 2 && t.parts.length < s.parts.length && t.parts.every((id) => sets[i].has(id))));
}

/**
 * One book off the GraphQL `books` table, as a record. Null for a row without
 * an id or a title, and for one Hardcover has deleted (status 3). A duplicate
 * (status 4, or a `canonical_id`) is returned with `canonicalId` set, so the
 * caller can follow it.
 */
export function parseHardcoverBook(d: any, coverOrigin: string = DEFAULT_COVER_ORIGIN): HardcoverBook | null {
  const id = int(d?.id);
  const title = str(d?.title);
  if (!id || !title || d?.book_status_id === 3) return null;
  const isbns = isbnList([
    ...(Array.isArray(d?.editions) ? d.editions.flatMap((e: any) => [e?.isbn_13, e?.isbn_10]) : []),
    ...(Array.isArray(d?.isbns) ? d.isbns : []),
  ]);
  return {
    id,
    title,
    subtitle: str(d?.subtitle),
    slug: str(d?.slug),
    description: str(d?.description),
    releaseDate: hardcoverDate(d?.release_date ?? d?.release_date_i, d?.release_year),
    authors: hardcoverAuthors(d?.contributions, d?.author_names),
    series: seriesOf(d),
    isbns,
    cover: hardcoverCoverUrl(hardcoverCoverPath(d?.image?.url ?? d?.cached_image?.url), coverOrigin),
    tags: hardcoverTags(d?.cached_tags, d?.genres, d?.tags),
    moods: hardcoverMoods(d?.cached_tags, d?.moods),
    pages: int(d?.pages),
    editionsCount: int(d?.editions_count),
    compilation: d?.compilation === true,
    canonicalId: int(d?.canonical_id) === id ? null : int(d?.canonical_id),
  };
}

/**
 * The documents of a search answer. The field is Typesense's response
 * (`{found, hits: [{document}]}`); a plain list of documents is accepted too,
 * so a change of wrapper does not read as "no results".
 */
export function searchDocuments(results: unknown): any[] {
  let r: any = results;
  if (typeof r === "string") { try { r = JSON.parse(r); } catch { return []; } }
  const hits = Array.isArray(r?.hits) ? r.hits : Array.isArray(r) ? r : [];
  return hits.map((h: any) => (h && typeof h === "object" && "document" in h ? h.document : h)).filter((d: any) => d && typeof d === "object");
}

/** A book that is the book itself: not a piece of one, not a duplicate, not a deleted row. */
export function isWholeHardcoverBook(b: HardcoverBook | null, raw?: any): b is HardcoverBook {
  return !!b && b.canonicalId == null && raw?.is_partial_book !== true;
}

/** A title or a name folded for comparison: accents, case, punctuation, a leading article and a trailing "(…)" gone. */
function foldForMatch(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\s*\([^)]*\)\s*$/, "").replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/^(the|a|an) /, "");
}

const surname = (name: string): string => foldForMatch(name).split(" ").pop() ?? "";

/** What a book held under another provider is matched on. */
export interface HardcoverMatchWant {
  title: string;
  authors: string[];
}

/**
 * Whether a Hardcover record is the book wanted. The title must be the same
 * once folded; a prefix is not enough ("Dune" is not "Dune Messiah"). An
 * author must be shared (by surname) when both sides name one. Found by ISBN,
 * a book with no author on one side passes on the title; found by a text
 * search it never does, since the title alone is all such a hit shares.
 */
export function isSameHardcoverBook(b: HardcoverBook, want: HardcoverMatchWant, byIsbn: boolean): boolean {
  const t = foldForMatch(want.title);
  if (!t || foldForMatch(b.title) !== t) return false;
  const wanted = new Set(want.authors.map(surname).filter(Boolean));
  const theirs = b.authors.map(surname).filter(Boolean);
  if (!wanted.size || !theirs.length) return byIsbn;
  return theirs.some((s) => wanted.has(s));
}

/**
 * The record among `candidates` that is the book wanted, or null. Of several
 * (a translation filed as a book of its own shares the title), the one with
 * the most editions: 108 for The Name of the Wind against 1 for each copy.
 */
export function pickHardcoverBook(candidates: (HardcoverBook | null)[], want: HardcoverMatchWant, byIsbn: boolean): HardcoverBook | null {
  let best: HardcoverBook | null = null;
  for (const b of candidates) {
    if (!b || b.canonicalId != null || b.compilation || !isSameHardcoverBook(b, want, byIsbn)) continue;
    if (!best || (b.editionsCount ?? 0) > (best.editionsCount ?? 0)) best = b;
  }
  return best;
}
