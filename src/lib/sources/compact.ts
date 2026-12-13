// How a stored TMDB record is written down (2026-12-13).
//
// Two of a record's fields were most of its bytes and said the same thing many
// times over. "Where to watch" named every streaming service in every country
// with its name and logo path, so Netflix was written out twenty times in one
// film; release dates carried four fields a date, most of them empty. On the
// live database a stored record was 18.3 KB on average, 8.0 KB of it the first
// and 3.5 KB the second, and D1 Free holds 500 MB in one database.
//
// `packRaw` writes those two fields compactly and `unpackRaw` gives back the
// record as it was. LOSSLESS, by construction: a field is packed only when it
// has exactly the shape the packed form can say, checked value by value, and
// anything else is left as it is. Nothing is looked up anywhere else: a
// record's services are named once inside the record itself, so a record reads
// the same whatever happens to any other.
//
// Everything that reads a stored record in code goes through `parseStored`.
// Two queries read inside a record in SQL (worker/src/catalog/read.ts): they
// name both forms, and the paths they use are the constants below.

/** The packed forms carry this key with this value, and nothing else does: TMDB sends neither field with a `c`. */
const PACKED = 1;

type Json = any; // provider payloads: shaped by the provider, checked here field by field

const isObject = (v: unknown): v is Record<string, Json> => !!v && typeof v === "object" && !Array.isArray(v);
const hasExactly = (o: Record<string, Json>, keys: readonly string[]) => {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
};

// ── Where to watch ───────────────────────────────────────────────────────────
//
// Stored (after project.ts):   { results: { DE: { flatrate: [{ provider_id, provider_name, logo_path }, …],
//                                                 offerType: "flatrate", link: "https://…/watch?locale=DE" }, … } }
// Packed:                      { c: 1, b: "https://…/watch?locale=",
//                                p: { "8": ["Netflix", "/x.png"], … },
//                                r: { DE: ["flatrate", [8, 337]], … } }
// A service's name and logo are written once in `p`; a country names its
// services by id; the link is the shared start `b` plus the country's code.

const PROVIDER_KEYS = ["provider_id", "provider_name", "logo_path"] as const;

function packWatch(w: Json): Json {
  if (!isObject(w) || !hasExactly(w, ["results"]) || !isObject(w.results)) return w;
  const regions = Object.entries<Json>(w.results);
  if (!regions.length) return w;
  const providers: Record<string, [string, string | null]> = {};
  const packed: Record<string, [string, number[]]> = {};
  let base: string | null = null;
  for (const [iso, region] of regions) {
    if (!isObject(region) || typeof region.offerType !== "string" || typeof region.link !== "string") return w;
    const bucket = region.offerType;
    if (bucket === "offerType" || bucket === "link" || !hasExactly(region, [bucket, "offerType", "link"]) || !Array.isArray(region[bucket])) return w;
    // The link is the same for every country but for its last characters, the country's code.
    if (!region.link.endsWith(iso)) return w;
    const start = region.link.slice(0, region.link.length - iso.length);
    if (base === null) base = start;
    else if (base !== start) return w;
    const ids: number[] = [];
    for (const p of region[bucket]) {
      if (!isObject(p) || !hasExactly(p, PROVIDER_KEYS)) return w;
      if (!Number.isInteger(p.provider_id) || typeof p.provider_name !== "string") return w;
      if (p.logo_path !== null && typeof p.logo_path !== "string") return w;
      const known = providers[String(p.provider_id)];
      // One name and one logo for an id inside a record, or the record says more than the packed form can.
      if (known && (known[0] !== p.provider_name || known[1] !== p.logo_path)) return w;
      providers[String(p.provider_id)] = [p.provider_name, p.logo_path];
      ids.push(p.provider_id);
    }
    packed[iso] = [bucket, ids];
  }
  return { c: PACKED, b: base, p: providers, r: packed };
}

function unpackWatch(w: Json): Json {
  if (!isObject(w) || w.c !== PACKED || !isObject(w.r) || !isObject(w.p) || typeof w.b !== "string") return w;
  const results: Record<string, Json> = {};
  for (const [iso, entry] of Object.entries<Json>(w.r)) {
    const [bucket, ids] = entry as [string, number[]];
    results[iso] = {
      [bucket]: ids.map((id) => {
        const [name, logo] = w.p[String(id)] as [string, string | null];
        return { provider_id: id, provider_name: name, logo_path: logo };
      }),
      offerType: bucket,
      link: w.b + iso,
    };
  }
  return { results };
}

// ── Release dates ────────────────────────────────────────────────────────────
//
// Stored:   { results: [{ iso_3166_1: "DE", release_dates: [{ certification: "12", descriptors: [], iso_639_1: "",
//                                                             note: "", release_date: "2024-03-01T00:00:00.000Z", type: 3 }] }] }
// Packed:   { c: 1, r: [["DE", [[3, "2024-03-01", "12"]]]] }
// A date is [type, day, certification, note, language, descriptors], with the
// empty ones cut from the end. The time of day is cut only when it is midnight.

const DATE_KEYS = ["certification", "descriptors", "iso_639_1", "note", "release_date", "type"] as const;
const MIDNIGHT = "T00:00:00.000Z";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type PackedDate = [number, string, string?, string?, string?, Json[]?];

function packDate(d: Json): PackedDate | null {
  if (!isObject(d) || !hasExactly(d, DATE_KEYS)) return null;
  if (typeof d.type !== "number" || typeof d.certification !== "string" || typeof d.iso_639_1 !== "string" || typeof d.note !== "string") return null;
  if (!Array.isArray(d.descriptors) || typeof d.release_date !== "string" || !d.release_date.endsWith(MIDNIGHT)) return null;
  const day = d.release_date.slice(0, -MIDNIGHT.length);
  if (!DAY.test(day)) return null;
  const out: Json[] = [d.type, day, d.certification, d.note, d.iso_639_1, d.descriptors];
  if (!d.descriptors.length) {
    out.pop();
    if (d.iso_639_1 === "") {
      out.pop();
      if (d.note === "") {
        out.pop();
        if (d.certification === "") out.pop();
      }
    }
  }
  return out as PackedDate;
}

const unpackDate = (p: PackedDate): Json => ({
  certification: p[2] ?? "", descriptors: p[5] ?? [], iso_639_1: p[4] ?? "", note: p[3] ?? "",
  release_date: p[1] + MIDNIGHT, type: p[0],
});

function packDates(r: Json): Json {
  if (!isObject(r) || !hasExactly(r, ["results"]) || !Array.isArray(r.results) || !r.results.length) return r;
  const out: [string, PackedDate[]][] = [];
  for (const country of r.results) {
    if (!isObject(country) || !hasExactly(country, ["iso_3166_1", "release_dates"])) return r;
    if (typeof country.iso_3166_1 !== "string" || !Array.isArray(country.release_dates)) return r;
    const dates: PackedDate[] = [];
    for (const d of country.release_dates) {
      const packed = packDate(d);
      if (!packed) return r;
      dates.push(packed);
    }
    out.push([country.iso_3166_1, dates]);
  }
  return { c: PACKED, r: out };
}

/** One country's dates as a query read them out of a packed record (`RELEASE_DATES_PACKED_PATH`), in TMDB's own shape. */
export function unpackDateList(list: Json): Json {
  return Array.isArray(list) ? list.map((d) => (Array.isArray(d) ? unpackDate(d as PackedDate) : d)) : list;
}

function unpackDates(r: Json): Json {
  if (!isObject(r) || r.c !== PACKED || !Array.isArray(r.r)) return r;
  return { results: (r.r as [string, PackedDate[]][]).map(([iso, dates]) => ({ iso_3166_1: iso, release_dates: dates.map(unpackDate) })) };
}

// ── The record ───────────────────────────────────────────────────────────────

const WATCH = "watch/providers";

/** A record as it is written to the database. Only TMDB's has anything to pack. */
export function packRaw(source: string, data: Json): Json {
  if (source !== "tmdb" || !isObject(data)) return data;
  const watch = data[WATCH] === undefined ? undefined : packWatch(data[WATCH]);
  const dates = data.release_dates === undefined ? undefined : packDates(data.release_dates);
  if (watch === data[WATCH] && dates === data.release_dates) return data;
  // The same keys in the same order, so a record reads the same but for the two fields.
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(data)) out[k] = k === WATCH ? watch : k === "release_dates" ? dates : v;
  return out;
}

/** A stored record as the provider's code reads it. A record that was never packed comes back as it is. */
export function unpackRaw(data: Json): Json {
  if (!isObject(data)) return data;
  const w = data[WATCH];
  const r = data.release_dates;
  const packedW = isObject(w) && w.c === PACKED;
  const packedR = isObject(r) && r.c === PACKED;
  if (!packedW && !packedR) return data;
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(data)) out[k] = k === WATCH && packedW ? unpackWatch(v) : k === "release_dates" && packedR ? unpackDates(v) : v;
  return out;
}

/** The text to store for a record. */
export const storedJson = (source: string, data: Json): string => JSON.stringify(packRaw(source, data));

/** A stored record's text, read. Throws on text that is not JSON, as JSON.parse does. */
export const parseStored = (text: string): Json => unpackRaw(JSON.parse(text));

/** True when the text holds a record in a packed form: what the rewrite walk skips. */
export const isPackedText = (text: string): boolean => text.includes('"c":1,"b":') || text.includes('"release_dates":{"c":1,');

/**
 * The paths the two SQL readers use, beside the unpacked ones they always had
 * (worker/src/catalog/read.ts). Change a packed form above and these with it.
 */
export const RELEASE_DATES_PACKED_PATH = "$.release_dates.r";
export const WATCH_PACKED_REGIONS_PATH = `$."${WATCH}".r`;
export const WATCH_PACKED_PROVIDERS_PATH = `$."${WATCH}".p`;
