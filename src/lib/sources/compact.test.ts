import { describe, expect, it } from "vitest";
import { isPackedText, packRaw, parseStored, storedJson, unpackDateList, unpackRaw } from "./compact";

// A stored TMDB record is written compactly and read back as it was
// (compact.ts). The rule under test is "lossless": whatever goes in comes back
// equal, and a shape the packed form cannot say is left alone.

const provider = (id: number, name: string, logo: string | null = `/${id}.png`) => ({ provider_id: id, provider_name: name, logo_path: logo });
const link = (iso: string) => `https://www.themoviedb.org/movie/500-reservoir-dogs/watch?locale=${iso}`;
const date = (over: Record<string, unknown> = {}) => ({ certification: "", descriptors: [], iso_639_1: "", note: "", release_date: "1992-09-02T00:00:00.000Z", type: 3, ...over });

const record = () => ({
  id: 500, title: "Reservoir Dogs",
  "watch/providers": { results: {
    DE: { flatrate: [provider(9, "Amazon Prime Video"), provider(8, "Netflix")], offerType: "flatrate", link: link("DE") },
    US: { rent: [provider(8, "Netflix"), provider(2, "Apple TV", null)], offerType: "rent", link: link("US") },
  } },
  release_dates: { results: [
    { iso_3166_1: "DE", release_dates: [date({ certification: "18" }), date({ type: 5, note: "Blu-ray", release_date: "1999-01-01T00:00:00.000Z" })] },
    { iso_3166_1: "US", release_dates: [date({ iso_639_1: "en", descriptors: ["Violence"] }), date()] },
  ] },
  credits: { cast: [{ name: "Harvey Keitel" }] },
});

const roundTrip = (data: unknown) => parseStored(storedJson("tmdb", data));

describe("a packed record", () => {
  it("comes back as it was, key for key and in the same order", () => {
    const original = record();
    const text = storedJson("tmdb", original);
    expect(parseStored(text)).toEqual(original);
    expect(JSON.stringify(parseStored(text))).toBe(JSON.stringify(original));
    expect(text.length).toBeLessThan(JSON.stringify(original).length);
    expect(isPackedText(text)).toBe(true);
  });

  it("names a service once and a country's services by id", () => {
    const packed = packRaw("tmdb", record());
    expect(packed["watch/providers"]).toEqual({
      c: 1, b: "https://www.themoviedb.org/movie/500-reservoir-dogs/watch?locale=",
      p: { "9": ["Amazon Prime Video", "/9.png"], "8": ["Netflix", "/8.png"], "2": ["Apple TV", null] },
      r: { DE: ["flatrate", [9, 8]], US: ["rent", [8, 2]] },
    });
  });

  it("writes a date as type, day and what is filled in, cutting only empties from the end", () => {
    const packed = packRaw("tmdb", record());
    expect(packed.release_dates).toEqual({ c: 1, r: [
      ["DE", [[3, "1992-09-02", "18"], [5, "1999-01-01", "", "Blu-ray"]]],
      ["US", [[3, "1992-09-02", "", "", "en", ["Violence"]], [3, "1992-09-02"]]],
    ] });
    expect(unpackDateList(packed.release_dates.r[0][1])).toEqual(record().release_dates.results[0].release_dates);
  });

  it("leaves the rest of the record, and another provider's record, untouched", () => {
    const original = record();
    expect(packRaw("tmdb", original).credits).toBe(original.credits);
    expect(packRaw("igdb", original)).toBe(original);
    expect(unpackRaw(original)).toBe(original);
    expect(isPackedText(JSON.stringify(original))).toBe(false);
  });

  it("packing a packed record changes nothing", () => {
    const packed = packRaw("tmdb", record());
    expect(packRaw("tmdb", packed)).toBe(packed);
  });
});

describe("a shape the packed form cannot say is left as it is", () => {
  const watchOf = (results: unknown) => ({ ...record(), "watch/providers": { results } });
  const datesOf = (results: unknown) => ({ ...record(), release_dates: { results } });
  const base = record()["watch/providers"].results;

  const odd: [string, unknown][] = [
    ["a service with a field more", watchOf({ DE: { ...base.DE, flatrate: [{ ...provider(9, "Prime"), display_priority: 1 }] } })],
    ["one id under two names", watchOf({ DE: base.DE, US: { rent: [provider(8, "Netflix basic")], offerType: "rent", link: link("US") } })],
    ["one id under two logos", watchOf({ DE: base.DE, US: { rent: [provider(8, "Netflix", "/other.png")], offerType: "rent", link: link("US") } })],
    ["a link that does not end in the country", watchOf({ DE: { ...base.DE, link: "https://example.org/watch" } })],
    ["links with two different starts", watchOf({ DE: base.DE, US: { ...base.US, link: "https://www.themoviedb.org/movie/501/watch?locale=US" } })],
    ["two buckets in one country", watchOf({ DE: { ...base.DE, rent: [provider(2, "Apple TV")] } })],
    ["a bucket that is not the named one", watchOf({ DE: { rent: [provider(9, "Prime")], offerType: "flatrate", link: link("DE") } })],
    ["no link", watchOf({ DE: { flatrate: [provider(9, "Prime")], offerType: "flatrate" } })],
    ["a key beside results", { ...record(), "watch/providers": { results: base, id: 500 } }],
    ["a time that is not midnight", datesOf([{ iso_3166_1: "DE", release_dates: [date({ release_date: "1992-09-02T20:00:00.000Z" })] }])],
    ["a date with a field missing", datesOf([{ iso_3166_1: "DE", release_dates: [{ certification: "12", release_date: "1992-09-02T00:00:00.000Z", type: 3 }] }])],
    ["a date with a field more", datesOf([{ iso_3166_1: "DE", release_dates: [date({ premiere: true })] }])],
    ["a null note", datesOf([{ iso_3166_1: "DE", release_dates: [date({ note: null })] }])],
    ["a country with a field more", datesOf([{ iso_3166_1: "DE", release_dates: [date()], primary: true }])],
    ["a day that is not a day", datesOf([{ iso_3166_1: "DE", release_dates: [date({ release_date: "soonT00:00:00.000Z" })] }])],
  ];

  it.each(odd)("%s", (_name, data) => {
    expect(roundTrip(data)).toEqual(data);
    expect(JSON.stringify(roundTrip(data))).toBe(JSON.stringify(data));
  });

  it("and the field beside it is still packed", () => {
    const data = odd[0][1] as ReturnType<typeof record>;
    const packed = packRaw("tmdb", data);
    expect(packed["watch/providers"]).toBe(data["watch/providers"]);
    expect(packed.release_dates.c).toBe(1);
  });

  it("empty lists, a missing field and a record that is not an object", () => {
    for (const data of [{ id: 1 }, { id: 1, "watch/providers": { results: {} }, release_dates: { results: [] } }, null, "text", [1, 2]]) {
      expect(roundTrip(data)).toEqual(data);
    }
  });
});
