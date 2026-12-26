// The catalog write path on D1: find or create the item a provider payload
// belongs to, store the link, and re-derive what clients are served.
//
// A port of src/lib/matcher.ts, and the rules are the same ones:
//
//   • identity is (source, source_id, media_type). A provider id is unique only
//     WITHIN a media type, so every lookup that turns one into an item carries
//     the type.
//   • a thin (list-payload) write is insert-only and never touches a stored link.
//   • a slug is assigned once, when the row is created, and never changes.
//
// What is different is the database. D1 has no interactive transaction: a
// read-then-write is two round trips and another request can land between them.
// So the guard is the schema, not a lock:
//
//   • creating an item is ONE batch (item + link + doc + cross ids). A batch is
//     atomic, and the link's primary key is the provider identity, so of two
//     requests resolving the same new title exactly one batch commits. The
//     loser gets a constraint error, re-reads the link and returns the winner.
//   • the slug's uniqueness is the (type, slug) index, checked the same way.
//
// And the cost model is different. Every row written here is one of the
// 100,000 a day the free plan allows, so nothing is rewritten that did not
// change: cross ids are diffed rather than deleted and re-inserted.
//
// The provider's raw answer goes to a second database, ahead of the batch that
// writes the link (rawStore.ts, which says why in that order).

import { projectRawData, PROJECTION_VERSION } from "@/lib/sources/project";
import { parseStored, storedJson } from "@/lib/sources/compact";
import { normalizeSource } from "@/lib/sources/normalize";
import { normalizeName } from "@/lib/normalize";
import { extractYear } from "@/lib/merge";
import { extractCrossIds, mergeRawData } from "@/lib/matcherPure";
import { slugCandidate } from "@/lib/publicUrl";
import { NO_CORRECTIONS, type TagCorrections } from "@/lib/tagVotes";
import type { MediaType, Source } from "@/types";
import { all, first, isConstraintError, stmt } from "../d1";
import { addToPoolCountSql } from "../keptCounts";
import { paceOfDerived, paceStatement } from "../moodPace";
import { CORRECTIONS_SQL, parseCorrections, type CorrectionRow } from "./corrections";
import { storeRaw, withRaw, type LinkKey, type Stores } from "./rawStore";
import { buildVector, deriveItem, DERIVE_VERSION, type ParsedLink } from "./derive";
import { seasonRowsFromTmdb, storeShowSeasons } from "./seasons";

export interface SourceItem {
  source: Source;
  sourceId: string;
  type: MediaType;
  title: string;
  releaseDate: string | null;
  rawData: any;
  /** A provider LIST payload: insert-only, stamped projection_version 0. */
  thin?: boolean;
}

export interface UpsertResult {
  id: string;
  created: boolean;
}

export interface UpsertOptions {
  /**
   * 1 for a row created by an on-demand resolve. It keeps the row out of the
   * scoring pool (the delta sync serves `browsed = 0` only) until somebody acts
   * on it, and the user-state write path promotes it. Only read on CREATE: an
   * existing row is never demoted by someone browsing past it.
   */
  browsed?: 0 | 1;
}

interface LinkRow {
  source: string;
  source_id: string;
  media_type: string;
  release_date: string | null;
  last_synced: number;
  raw_data: string;
}

interface ItemRow {
  id: string;
  type: string;
  slug: string | null;
  created_at: number;
}

const SLUG_CANDIDATES_PER_TRY = 4;
const MAX_CREATE_ATTEMPTS = 3;

export async function upsertMediaItem(stores: Stores, item: SourceItem, opts: UpsertOptions = {}): Promise<UpsertResult> {
  const result = await upsertLink(stores, item, opts);
  // A full TMDB show payload carries the season list the episode tracker draws.
  // The projection drops it from the blob, so this is the one place it is read.
  const seasons = item.source === "tmdb" && item.type === "show" && !item.thin ? seasonRowsFromTmdb(item.rawData?.seasons) : null;
  if (seasons) {
    // The title is stored. A failed season write leaves the show as it was and
    // must not fail the resolve that brought it in; the cron walk retries it.
    try {
      await storeShowSeasons(stores.DB, result.id, seasons);
    } catch (e) {
      console.warn("show_seasons_store_failed", { id: result.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return result;
}

async function upsertLink(stores: Stores, item: SourceItem, opts: UpsertOptions): Promise<UpsertResult> {
  const db = stores.DB;
  for (let attempt = 0; attempt < MAX_CREATE_ATTEMPTS; attempt++) {
    // 1. The exact link, type included.
    const existing = await first<{ media_item_id: string }>(
      db,
      "SELECT media_item_id FROM media_links WHERE source = ? AND source_id = ? AND media_type = ?",
      [item.source, item.sourceId, item.type],
    );
    if (existing) {
      // A thin write never degrades a stored link.
      if (item.thin) return { id: existing.media_item_id, created: false };
      await writeLinkAndRederive(stores, existing.media_item_id, item, PROJECTION_VERSION);
      return { id: existing.media_item_id, created: false };
    }

    // 2. An existing item this is another source's view of.
    const matchId = await findMatchingItem(db, item);
    if (matchId) {
      await writeLinkAndRederive(stores, matchId, item, linkVersion(item));
      return { id: matchId, created: false };
    }

    // 3. A new item.
    try {
      return { id: await createItem(stores, item, opts.browsed ?? 0), created: true };
    } catch (e) {
      // Someone else created the link or took the slug between our read and our
      // batch. Loop: the re-read at the top finds their row, or a new slug is picked.
      if (!isConstraintError(e) || attempt === MAX_CREATE_ATTEMPTS - 1) throw e;
    }
  }
  throw new Error("upsertMediaItem: gave up after repeated conflicts");
}

/**
 * Attach a link to an item already identified, with no title matching. The
 * link's media_type comes from the TARGET row, not the payload: this function's
 * whole job is "attach to the item I found", so the target is the authority.
 */
export async function linkSourceToItem(stores: Stores, mediaItemId: string, item: SourceItem): Promise<string> {
  const db = stores.DB;
  const owner = await first<{ type: string }>(db, "SELECT type FROM media_items WHERE id = ?", [mediaItemId]);
  const mediaType = (owner?.type ?? item.type) as MediaType;
  const typed: SourceItem = { ...item, type: mediaType };

  // A link never moves between items here: one that exists is refreshed where it is.
  const existing = await first<{ media_item_id: string }>(
    db,
    "SELECT media_item_id FROM media_links WHERE source = ? AND source_id = ? AND media_type = ?",
    [item.source, item.sourceId, mediaType],
  );
  const target = existing?.media_item_id ?? mediaItemId;
  await writeLinkAndRederive(stores, target, typed, PROJECTION_VERSION);
  return target;
}

// Current for a detail payload, 0 for a list payload so the first detail read refetches it.
function linkVersion(item: SourceItem): number {
  return item.thin ? 0 : PROJECTION_VERSION;
}

async function findMatchingItem(db: D1Database, item: SourceItem): Promise<string | null> {
  const normalized = normalizeName(item.title);
  const year = extractYear(item.releaseDate);
  const incomingEntries = Object.entries(extractCrossIds(item.source, item.rawData)); // [namespace, id]

  // 1. A definitive cross-id match: an incoming (namespace, id) already mapped
  //    to an item of the same type is the same work, whatever the titles say.
  if (incomingEntries.length) {
    const ors = incomingEntries.map(() => "(e.source = ? AND e.external_id = ?)").join(" OR ");
    const hit = await first<{ media_item_id: string }>(
      db,
      `SELECT e.media_item_id
         FROM media_external_ids e JOIN media_items mi ON mi.id = e.media_item_id
        WHERE mi.type = ? AND (${ors})
        LIMIT 1`,
      [item.type, ...incomingEntries.flat()],
    );
    if (hit) return hit.media_item_id;
  }

  // 2. Title + year among same-type candidates, EXCLUDING any that carries a
  //    conflicting id (same namespace, different id): a different work sharing
  //    the title.
  const candidates = await all<{ id: string; release_date: string | null }>(
    db,
    "SELECT id, release_date FROM media_items WHERE type = ? AND norm_title = ? LIMIT 40",
    [item.type, normalized],
  );
  if (!candidates.length) return null;

  const idsByCandidate = new Map<string, Map<string, string>>();
  if (incomingEntries.length) {
    const rows = await all<{ media_item_id: string; source: string; external_id: string }>(
      db,
      `SELECT media_item_id, source, external_id FROM media_external_ids
        WHERE media_item_id IN (${candidates.map(() => "?").join(",")})`,
      candidates.map((c) => c.id),
    );
    for (const r of rows) {
      let m = idsByCandidate.get(r.media_item_id);
      if (!m) idsByCandidate.set(r.media_item_id, (m = new Map()));
      m.set(r.source, r.external_id);
    }
  }

  // A game's providers (IGDB, Steam, RAWG) share no cross id, so for a game the
  // title and the year are the whole match, and both must be there: an undated
  // IGDB entry is a cancelled or unannounced one, and it joined the Remake's
  // RAWG link under "Final Fantasy VII" (RV11, 2026-10-23). Nearest year first,
  // so of two same-title games in the window the right one wins, not the first
  // row the index returns.
  const strictYear = item.type === "game";
  if (strictYear && !year) return null;
  const distance = (c: { release_date: string | null }) => {
    const y = extractYear(c.release_date);
    return year && y ? Math.abs(year - y) : Infinity;
  };
  candidates.sort((a, b) => distance(a) - distance(b));

  // A book with a year missing on either side joins only on an author both
  // name (audit D11). Open Library is editable and many of its works carry no
  // date, so a title alone let anybody's import fold one book into another
  // that shares its name.
  const bookAuthors = item.type === "book" ? authorKeys(normalizeSource(item.source, item.rawData, "book").authors) : null;
  let candidateAuthors: Map<string, Set<string>> | null = null;
  const sharesAuthor = async (id: string): Promise<boolean> => {
    if (!bookAuthors?.size) return false;
    candidateAuthors ??= await authorsOf(db, candidates.map((c) => c.id));
    const theirs = candidateAuthors.get(id);
    return !!theirs && [...bookAuthors].some((a) => theirs.has(a));
  };

  for (const c of candidates) {
    const candidateYear = extractYear(c.release_date);
    if (strictYear && !candidateYear) continue;
    if (year && candidateYear && Math.abs(year - candidateYear) > 1) continue;
    const cmap = idsByCandidate.get(c.id);
    if (cmap && incomingEntries.some(([ns, id]) => cmap.has(ns) && cmap.get(ns) !== id)) continue;
    if (bookAuthors && !(year && candidateYear) && !(await sharesAuthor(c.id))) continue;
    return c.id;
  }
  return null;
}

/**
 * An author as a key two providers agree on: the surname, folded. "F. Herbert"
 * and "Frank Herbert" are one author, as isSameHardcoverBook has it.
 */
function authorKeys(names: string[] | undefined): Set<string> {
  const out = new Set<string>();
  for (const n of names ?? []) {
    const parts = normalizeName(n).split(/\s+/).filter(Boolean);
    if (parts.length) out.add(parts[parts.length - 1]);
  }
  return out;
}

/** The authors each of these items' merged records name, as author keys. One read of their docs. */
async function authorsOf(db: D1Database, ids: string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (!ids.length) return out;
  const rows = await all<{ id: string; authors: string | null }>(
    db,
    `SELECT media_item_id id, json_extract(merged, '$.authors') authors FROM item_doc WHERE media_item_id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  for (const r of rows) {
    let names: unknown = [];
    try { names = r.authors ? JSON.parse(r.authors) : []; } catch { /* no authors */ }
    out.set(r.id, authorKeys(Array.isArray(names) ? names.filter((x): x is string => typeof x === "string") : []));
  }
  return out;
}

function parseLink(l: LinkRow): ParsedLink {
  let data: any = {};
  try { data = parseStored(l.raw_data); } catch { /* a corrupt blob derives as empty, like a missing one */ }
  return { source: l.source as Source, sourceId: l.source_id, releaseDate: l.release_date, lastSynced: l.last_synced, data };
}

/** The (namespace, id) pairs an item's links carry, as "ns\u0000id" keys. */
function crossIdKeys(links: ParsedLink[]): Set<string> {
  const keys = new Set<string>();
  for (const l of links) {
    for (const [ns, id] of Object.entries(extractCrossIds(l.source, l.data))) keys.add(`${ns}\u0000${id}`);
  }
  return keys;
}

const UPSERT_DOC_SQL = `
  INSERT INTO item_doc (media_item_id, vector, facets, merged, derive_version, derived_at)
  VALUES (?, ?, ?, ?, ?, unixepoch())
  ON CONFLICT(media_item_id) DO UPDATE SET
    vector = excluded.vector, facets = excluded.facets, merged = excluded.merged,
    derive_version = excluded.derive_version, derived_at = excluded.derived_at`;

const keyOfItem = (item: SourceItem): LinkKey => ({ source: item.source, source_id: item.sourceId, media_type: item.type });

async function createItem(
  { DB: db, RAW: raw }: Stores,
  item: SourceItem,
  browsed: 0 | 1,
): Promise<string> {
  const projected = projectRawData(item.source, item.rawData);
  const now = Math.floor(Date.now() / 1000);
  const link: ParsedLink = {
    source: item.source, sourceId: item.sourceId, releaseDate: item.releaseDate, lastSynced: now, data: projected,
  };
  const derived = deriveItem(item.type, [link], NO_CORRECTIONS);
  // The MERGED title, not the source's: matcher.ts ran remergeItem before
  // ensureItemSlug for the same reason. The slug is built from the title the
  // page will show, and it never changes afterwards.
  const title = derived.canonical.title;
  // The year is the slug's collision tie-break, so look past a canonical date
  // the merge could not find to the one the link row carries.
  const slug = await pickFreeSlug(db, item.type, title, derived.canonical.releaseDate ?? item.releaseDate);

  const id = crypto.randomUUID();
  const vector = buildVector(derived, { id, slug, createdAt: now });

  // First, and outside the batch. A create that loses its race leaves the text
  // of the link the winner just made: the same title from the same provider.
  const text = storedJson(item.source, projected);
  await storeRaw(raw, keyOfItem(item), text);

  const statements: D1PreparedStatement[] = [
    stmt(
      db,
      `INSERT INTO media_items (id, type, title, norm_title, release_date, poster_url, slug, browsed, vote_count, vote_average, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, item.type, title, normalizeName(title), derived.canonical.releaseDate, derived.canonical.posterUrl,
       slug, browsed, derived.voteCount, derived.voteAverage, now, now],
    ),
    // A plain INSERT, deliberately not an upsert: a primary-key conflict here is
    // the signal that another request created this title first, and it has to
    // fail the whole batch so no orphan item row is left behind.
    stmt(
      db,
      `INSERT INTO media_links (source, source_id, media_type, media_item_id, title, release_date, last_synced, projection_version, raw_data, raw_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?)`,
      [item.source, item.sourceId, item.type, id, item.title, item.releaseDate, now, linkVersion(item), text.length],
    ),
    stmt(db, UPSERT_DOC_SQL, [
      id, JSON.stringify(vector), JSON.stringify(derived.facets), JSON.stringify(derived.merged), DERIVE_VERSION,
    ]),
    paceStatement(db, id, paceOfDerived(derived)),
  ];
  for (const key of crossIdKeys([link])) {
    const [ns, ext] = key.split("\u0000");
    statements.push(stmt(
      db,
      "INSERT OR IGNORE INTO media_external_ids (source, external_id, media_item_id) VALUES (?, ?, ?)",
      [ns, ext, id],
    ));
  }
  // A title created straight into the pool makes the pool one larger. In the
  // batch, so a create that loses its race adds nothing.
  if (browsed === 0) statements.push(db.prepare(addToPoolCountSql("1")));
  await db.batch(statements);
  return id;
}

/**
 * The first slug candidate nobody of this type holds. One query for the first
 * few candidates rather than one per candidate. A lost race needs no special
 * handling: the retry re-reads, and the slug that was taken in between now
 * shows as taken.
 */
async function pickFreeSlug(
  db: D1Database,
  type: MediaType,
  title: string,
  releaseDate: string | null,
): Promise<string> {
  for (let base = 0; base < 48; base += SLUG_CANDIDATES_PER_TRY) {
    const candidates: string[] = [];
    for (let i = 0; i < SLUG_CANDIDATES_PER_TRY; i++) candidates.push(slugCandidate(title, releaseDate, base + i));
    const unique = [...new Set(candidates)];
    const taken = new Set(
      (await all<{ slug: string }>(
        db,
        `SELECT slug FROM media_items WHERE type = ? AND slug IN (${unique.map(() => "?").join(",")})`,
        [type, ...unique],
      )).map((r) => r.slug),
    );
    const free = unique.find((c) => !taken.has(c));
    if (free) return free;
  }
  return `${slugCandidate(title, releaseDate, 0)}-${Date.now().toString(36)}`;
}

/**
 * What the item's links look like, as one string: their number, their sync
 * times and their sizes (a link's text lives in the other database, so its
 * length is kept beside it as `raw_size`). Asked when the links are read and again at the head
 * of the write batch.
 */
export const LINKS_TOKEN_SQL =
  `SELECT COUNT(*) || ':' || COALESCE(SUM(last_synced), 0) || ':' || COALESCE(SUM(COALESCE(raw_size, LENGTH(raw_data))), 0) AS token
     FROM media_links WHERE media_item_id = ?`;
/**
 * Fails its batch when the links moved since the token was taken: json() of a
 * string that is not JSON raises. The argument is built from the row, not a
 * literal, so SQLite cannot evaluate it once up front as a constant. Binds
 * (token, mediaItemId), in that order.
 */
export const LINKS_GUARD_SQL = `SELECT CASE WHEN t.token = ? THEN 1 ELSE json(t.token || ' links moved') END FROM (${LINKS_TOKEN_SQL}) t`;
const LINK_WRITE_ATTEMPTS = 3;

/**
 * Store (or refresh) one link on an existing item, then recompute everything
 * derived from the item's links. One read batch, one write batch.
 *
 * D1 has no transaction across the two, so a second writer can land between
 * them: a cron refresh and a resolve attaching another source to the same
 * item. The later batch would then derive the item from a link set without the
 * other's link. The write batch opens with a guard that fails it when the links
 * moved, and the whole read and derive is done again.
 */
async function writeLinkAndRederive(
  stores: Stores,
  mediaItemId: string,
  item: SourceItem,
  projectionVersion: number,
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await writeLinkAndRederiveOnce(stores, mediaItemId, item, projectionVersion);
      return;
    } catch (e) {
      if (attempt >= LINK_WRITE_ATTEMPTS || !(e instanceof Error) || !/malformed JSON/i.test(e.message)) throw e;
    }
  }
}

async function writeLinkAndRederiveOnce(
  { DB: db, RAW: raw }: Stores,
  mediaItemId: string,
  item: SourceItem,
  projectionVersion: number,
): Promise<void> {
  const [itemRes, linksRes, extRes, tokenRes, corrRes] = await db.batch([
    stmt(db, "SELECT id, type, slug, created_at FROM media_items WHERE id = ?", [mediaItemId]),
    stmt(
      db,
      "SELECT source, source_id, media_type, release_date, last_synced, raw_data FROM media_links WHERE media_item_id = ?",
      [mediaItemId],
    ),
    stmt(db, "SELECT source, external_id FROM media_external_ids WHERE media_item_id = ?", [mediaItemId]),
    stmt(db, LINKS_TOKEN_SQL, [mediaItemId]),
    stmt(db, CORRECTIONS_SQL, [mediaItemId]),
  ]);
  const token = (tokenRes.results as { token: string }[])[0]?.token ?? "";
  const row = (itemRes.results as ItemRow[])[0];
  if (!row) throw new Error(`writeLinkAndRederive: no media_items row ${mediaItemId}`);

  const now = Math.floor(Date.now() / 1000);
  // Every text the item has, in one read. The incoming payload goes over the
  // link's own stored one: a sparser answer keeps what a fuller one brought.
  const stored = await withRaw(raw, linksRes.results as unknown as LinkRow[]);
  const isOwn = (l: LinkRow) => l.source === item.source && l.source_id === item.sourceId && l.media_type === item.type;
  const projected = projectRawData(item.source, mergeRawData(stored.find(isOwn)?.raw_data, item.rawData));
  const incoming: ParsedLink = {
    source: item.source, sourceId: item.sourceId, releaseDate: item.releaseDate, lastSynced: now, data: projected,
  };
  // Every other link on the item, plus the incoming one in place of its old self.
  const links = [...stored.filter((l) => !isOwn(l)).map(parseLink), incoming];

  const text = storedJson(item.source, projected);
  await storeRaw(raw, keyOfItem(item), text);

  const statements: D1PreparedStatement[] = [
    stmt(db, LINKS_GUARD_SQL, [token, mediaItemId]),
    // ON CONFLICT leaves media_item_id alone: a link never moves between items here.
    stmt(
      db,
      `INSERT INTO media_links (source, source_id, media_type, media_item_id, title, release_date, last_synced, projection_version, raw_data, raw_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?)
       ON CONFLICT(source, source_id, media_type) DO UPDATE SET
         title = excluded.title, release_date = excluded.release_date, last_synced = excluded.last_synced,
         projection_version = excluded.projection_version, raw_data = '', raw_size = excluded.raw_size`,
      [item.source, item.sourceId, item.type, mediaItemId, item.title, item.releaseDate, now, projectionVersion, text.length],
    ),
    ...rederiveStatements(db, row, links, extRes.results as { source: string; external_id: string }[], parseCorrections(corrRes.results as CorrectionRow[])),
  ];
  await db.batch(statements);
}

/**
 * Derive one existing item again from the links it already has, with nothing
 * new stored: the cron's re-derive after a DERIVE_VERSION bump (cron.ts,
 * runRederiveStep). One read batch, one write batch, guarded like a link write:
 * when another writer moved the links in between, the guard fails the batch
 * and this returns false, which is fine, since that writer derived the item
 * under the current version itself. False too when a link's text is nowhere (a
 * restore without the raw database): deriving without it would strip the title,
 * and the refresh that fetches the text again derives it.
 */
export async function rederiveItem({ DB: db, RAW: raw }: Stores, row: ItemRow): Promise<boolean> {
  const [linksRes, extRes, tokenRes, corrRes] = await db.batch([
    stmt(
      db,
      "SELECT source, source_id, media_type, release_date, last_synced, raw_data FROM media_links WHERE media_item_id = ?",
      [row.id],
    ),
    stmt(db, "SELECT source, external_id FROM media_external_ids WHERE media_item_id = ?", [row.id]),
    stmt(db, LINKS_TOKEN_SQL, [row.id]),
    stmt(db, CORRECTIONS_SQL, [row.id]),
  ]);
  const token = (tokenRes.results as { token: string }[])[0]?.token ?? "";
  const stored = await withRaw(raw, linksRes.results as unknown as LinkRow[]);
  if (stored.some((l) => !l.raw_data)) {
    console.warn("rederive_text_missing", { id: row.id });
    return false;
  }
  const links = stored.map(parseLink);
  try {
    await db.batch([
      stmt(db, LINKS_GUARD_SQL, [token, row.id]),
      ...rederiveStatements(db, row, links, extRes.results as { source: string; external_id: string }[], parseCorrections(corrRes.results as CorrectionRow[])),
    ]);
    return true;
  } catch (e) {
    if (e instanceof Error && /malformed JSON/i.test(e.message)) return false;
    throw e;
  }
}

/**
 * The statements that bring media_items, item_doc and media_external_ids in
 * line with `links`. Shared by the write path above and the cron's re-derive.
 */
export function rederiveStatements(
  db: D1Database,
  row: ItemRow,
  links: ParsedLink[],
  storedExternalIds: { source: string; external_id: string }[],
  corrections: TagCorrections,
): D1PreparedStatement[] {
  const derived = deriveItem(row.type as MediaType, links, corrections);
  const vector = buildVector(derived, { id: row.id, slug: row.slug, createdAt: row.created_at });

  const statements: D1PreparedStatement[] = [
    stmt(
      db,
      `UPDATE media_items
          SET title = ?, norm_title = ?, release_date = ?, poster_url = ?,
              vote_count = ?, vote_average = ?, updated_at = unixepoch()
        WHERE id = ?`,
      [derived.canonical.title, normalizeName(derived.canonical.title), derived.canonical.releaseDate,
       derived.canonical.posterUrl, derived.voteCount, derived.voteAverage, row.id],
    ),
    stmt(db, UPSERT_DOC_SQL, [
      row.id, JSON.stringify(vector), JSON.stringify(derived.facets), JSON.stringify(derived.merged), DERIVE_VERSION,
    ]),
    paceStatement(db, row.id, paceOfDerived(derived)),
  ];

  // Cross ids: write the difference only. matcher.ts deleted and re-inserted the
  // whole set on every sync, which on D1 would spend four row writes per id to
  // change nothing.
  const want = crossIdKeys(links);
  const have = new Set(storedExternalIds.map((r) => `${r.source}\u0000${r.external_id}`));
  for (const key of want) {
    if (have.has(key)) continue;
    const [ns, ext] = key.split("\u0000");
    statements.push(stmt(
      db,
      "INSERT OR IGNORE INTO media_external_ids (source, external_id, media_item_id) VALUES (?, ?, ?)",
      [ns, ext, row.id],
    ));
  }
  for (const key of have) {
    if (want.has(key)) continue;
    const [ns, ext] = key.split("\u0000");
    statements.push(stmt(
      db,
      "DELETE FROM media_external_ids WHERE source = ? AND external_id = ? AND media_item_id = ?",
      [ns, ext, row.id],
    ));
  }
  return statements;
}
