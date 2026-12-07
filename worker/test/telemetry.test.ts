import { beforeEach, describe, expect, it } from "vitest";
import {
  analyticsSnapshot, classifyReferrer, countPageView, deviceClass, flushPageViews, isCrawlerUserAgent, isDataCenterNetwork, isSameOriginBeacon, normalizePathKey,
} from "../src/telemetry";
import { count, db, env, wipe } from "./helpers";

beforeEach(wipe);

const NOW = new Date("2026-10-11T09:00:00Z");
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36";

/** A beacon as a browser on fandex.org sends it. */
const beacon = (headers: Record<string, string> = {}) =>
  new Request("https://fandex.org/v1/t/pv", {
    method: "POST",
    headers: { "user-agent": CHROME, origin: "https://fandex.org", "sec-fetch-site": "same-origin", ...headers },
  });

describe("what kind of page an address is", () => {
  it("never keeps a slug or an id", () => {
    expect(normalizePathKey("/movie/the-matrix")).toBe("/[type]/[id]");
    expect(normalizePathKey("/item/11111111-2222-4333-8444-555555555555")).toBe("/[type]/[id]");
    expect(normalizePathKey("/person/keanu-reeves?x=1#top")).toBe("/person/[slug]");
    expect(normalizePathKey("/legal/de/privacy")).toBe("/legal/[locale]/[doc]");
    expect(normalizePathKey("/Wishlist/")).toBe("/wishlist");
    expect(normalizePathKey("")).toBe("/");
    expect(normalizePathKey("/some/odd/long/path")).toBe("other");
  });

  it("is not a page for the API, a file, or the admin pages", () => {
    expect(normalizePathKey("/v1/health")).toBeNull();
    expect(normalizePathKey("/favicon.ico")).toBeNull();
    expect(normalizePathKey("/dev/analytics")).toBeNull();
  });
});

describe("who sent the beacon", () => {
  it("takes a browser on our own page, by either marker", () => {
    expect(isSameOriginBeacon({ origin: "https://fandex.org", secFetchSite: "same-origin", host: "fandex.org" })).toBe(true);
    // Safari before 16.4 sends no Sec-Fetch-Site.
    expect(isSameOriginBeacon({ origin: "https://fandex.org", secFetchSite: null, host: "fandex.org" })).toBe(true);
    expect(isSameOriginBeacon({ origin: null, secFetchSite: "same-origin", host: "fandex.org" })).toBe(true);
  });

  it("refuses another site, a script with no markers, and a malformed origin", () => {
    expect(isSameOriginBeacon({ origin: "https://evil.example", secFetchSite: null, host: "fandex.org" })).toBe(false);
    expect(isSameOriginBeacon({ origin: "https://fandex.org", secFetchSite: "cross-site", host: "fandex.org" })).toBe(false);
    expect(isSameOriginBeacon({ origin: null, secFetchSite: null, host: "fandex.org" })).toBe(false);
    expect(isSameOriginBeacon({ origin: "not a url", secFetchSite: null, host: "fandex.org" })).toBe(false);
  });

  it("knows the agents that name themselves, and treats no name as one", () => {
    expect(isCrawlerUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isCrawlerUserAgent("curl/8.4.0")).toBe(true);
    expect(isCrawlerUserAgent("")).toBe(true);
    expect(isCrawlerUserAgent(CHROME)).toBe(false);
  });
});

describe("where a visit came from", () => {
  it("is one of five words", () => {
    expect(classifyReferrer("")).toBe("direct");
    expect(classifyReferrer("https://www.google.de/search?q=fandex")).toBe("search");
    expect(classifyReferrer("https://old.reddit.com/r/movies")).toBe("social");
    expect(classifyReferrer("https://fandex.org/discover", "fandex.org")).toBe("internal");
    expect(classifyReferrer("https://example.org/a")).toBe("other");
    expect(classifyReferrer("nonsense")).toBe("other");
  });
});

describe("counting a pageview", () => {
  it("counts a browser's view once, by kind of page and signed in or not", async () => {
    expect(await countPageView(env, beacon(), { path: "/movie/the-matrix", ref: "https://www.google.com/" }, false, NOW)).toBe("counted");
    expect(await countPageView(env, beacon(), { path: "/movie/alien", ref: "" }, false, NOW)).toBe("counted");
    expect(await countPageView(env, beacon(), { path: "/wishlist" }, true, NOW)).toBe("counted");
    const rows = await db.prepare("SELECT path_key, authed, count FROM page_view_daily ORDER BY path_key, authed").all();
    expect(rows.results).toEqual([
      { path_key: "/[type]/[id]", authed: 0, count: 2 },
      { path_key: "/wishlist", authed: 1, count: 1 },
    ]);
    const refs = await db.prepare("SELECT ref_class, count FROM referrer_daily ORDER BY ref_class").all();
    expect(refs.results).toEqual([{ ref_class: "direct", count: 2 }, { ref_class: "search", count: 1 }]);
    expect(await count("crawler_view_daily")).toBe(0);
  });

  it("turns a script away and keeps only how many", async () => {
    expect(await countPageView(env, beacon({ "user-agent": "python-requests/2.31" }), { path: "/" }, false, NOW)).toBe("crawler");
    const noMarkers = new Request("https://fandex.org/v1/t/pv", { method: "POST", headers: { "user-agent": CHROME } });
    expect(await countPageView(env, noMarkers, { path: "/" }, false, NOW)).toBe("crawler");
    expect(await count("page_view_daily")).toBe(0);
    expect((await db.prepare("SELECT count FROM crawler_view_daily").first<{ count: number }>())?.count).toBe(2);
  });

  it("turns away a real browser sent from a data centre, and lets a home network and Private Relay through", async () => {
    const from = (asn: number) => {
      const r = beacon();
      Object.defineProperty(r, "cf", { value: { asn } });
      return r;
    };
    expect(isDataCenterNetwork(16509)).toBe(true); // AWS
    expect(isDataCenterNetwork(24940)).toBe(true); // Hetzner
    expect(isDataCenterNetwork(3320)).toBe(false); // Deutsche Telekom
    expect(isDataCenterNetwork(13335)).toBe(false); // Cloudflare: WARP and Private Relay are people
    expect(isDataCenterNetwork(36183)).toBe(false); // Akamai's Private Relay
    expect(isDataCenterNetwork(undefined)).toBe(false);
    expect(await countPageView(env, from(16509), { path: "/person/keanu-reeves", ref: "" }, false, NOW)).toBe("crawler");
    expect(await countPageView(env, from(3320), { path: "/person/keanu-reeves", ref: "" }, false, NOW)).toBe("counted");
    expect((await db.prepare("SELECT count FROM page_view_daily").first<{ count: number }>())?.count).toBe(1);
    expect((await db.prepare("SELECT count FROM crawler_view_daily").first<{ count: number }>())?.count).toBe(1);
  });

  it("counts nothing for an address that is not a page, or a body that is not a beacon", async () => {
    expect(await countPageView(env, beacon(), { path: "/dev/users" }, true, NOW)).toBe("not-a-page");
    expect(await countPageView(env, beacon(), { path: 42 }, false, NOW)).toBe("bad-request");
    expect(await countPageView(env, beacon(), null, false, NOW)).toBe("bad-request");
    expect(await count("page_view_daily")).toBe(0);
  });

  it("stops at the day's cap and says so", async () => {
    const capped = { ...env, DAILY_PAGEVIEW_CAP: "2" };
    expect(await countPageView(capped, beacon(), { path: "/" }, false, NOW)).toBe("counted");
    expect(await countPageView(capped, beacon(), { path: "/" }, false, NOW)).toBe("counted");
    expect(await countPageView(capped, beacon(), { path: "/" }, false, NOW)).toBe("capped");
    expect((await db.prepare("SELECT count FROM page_view_daily").first<{ count: number }>())?.count).toBe(2);
  });
});

describe("the traffic snapshot", () => {
  it("adds the range up, zero-fills the days, keeps signed-in views and leaves out old anonymous ones", async () => {
    const LATER = new Date("2026-12-20T09:00:00Z");
    await db.batch([
      db.prepare("INSERT INTO page_view_daily (day, path_key, authed, count) VALUES ('2026-12-13', '/', 0, 40)"),
      db.prepare("INSERT INTO page_view_daily (day, path_key, authed, count) VALUES ('2026-12-13', '/[type]/[id]', 1, 5)"),
      db.prepare("INSERT INTO page_view_daily (day, path_key, authed, count) VALUES ('2026-12-20', '/[type]/[id]', 0, 7)"),
      // Scrapers posing as browsers, before 2026-12-07: never in a chart or a gate, only in the note about it.
      db.prepare("INSERT INTO page_view_daily (day, path_key, authed, count) VALUES ('2026-12-01', '/person/[slug]', 0, 9000)"),
      // A signed-in view that same day is a person: kept.
      db.prepare("INSERT INTO page_view_daily (day, path_key, authed, count) VALUES ('2026-12-01', '/wishlist', 1, 3)"),
      // Before the first gate: left out whoever it was.
      db.prepare("INSERT INTO page_view_daily (day, path_key, authed, count) VALUES ('2026-08-01', '/', 1, 500)"),
      db.prepare("INSERT INTO referrer_daily (day, ref_class, count) VALUES ('2026-12-01', 'direct', 9000)"),
      db.prepare("INSERT INTO referrer_daily (day, ref_class, count) VALUES ('2026-12-20', 'search', 4)"),
      db.prepare("INSERT INTO crawler_view_daily (day, count) VALUES ('2026-12-20', 13)"),
      db.prepare("INSERT INTO users (id, created_at, last_seen_at) VALUES ('u1', ?, ?)").bind(Math.floor(LATER.getTime() / 1000) - 3600, Math.floor(LATER.getTime() / 1000) - 60),
    ]);
    const s = await analyticsSnapshot(db, 30, LATER);
    expect(s.series).toHaveLength(30);
    expect(s.series.find((p) => p.day === "2026-12-01")).toEqual({ day: "2026-12-01", anon: 0, authed: 3, total: 3 });
    expect(s.series.at(-1)).toEqual({ day: "2026-12-20", anon: 7, authed: 0, total: 7 });
    expect(s.series.find((p) => p.day === "2026-12-13")).toEqual({ day: "2026-12-13", anon: 40, authed: 5, total: 45 });
    expect(s.gates).toMatchObject({ pageviews30d: 55, wau: 1 });
    expect(s.topPages).toEqual([{ pathKey: "/", count: 40 }, { pathKey: "/[type]/[id]", count: 12 }, { pathKey: "/wishlist", count: 3 }]);
    expect(s.referrers.find((r) => r.refClass === "search")?.count).toBe(4);
    expect(s.referrers.find((r) => r.refClass === "direct")?.count).toBe(0);
    expect(s.referrers).toHaveLength(5);
    expect(s.crawler).toMatchObject({ blockedInRange: 13, busiestDay: { day: "2026-12-20", count: 13 }, since: "2026-12-20" });
    expect(s.crawler.sharePct).toBeCloseTo((13 / 68) * 100);
    expect(s.excluded).toEqual({ pageviews: 9500, throughDay: "2026-12-06", inRange: true });
    expect(s.gap).toBeNull();
    expect(s.users).toMatchObject({ total: 1, dau: 1, wau: 1, mau: 1 });
    expect(s.users.signups.at(-1)).toEqual({ day: "2026-12-20", count: 1 });
  });

  it("answers for an empty database", async () => {
    const s = await analyticsSnapshot(db, 7, NOW);
    expect(s.gates.pageviews30d).toBe(0);
    expect(s.crawler.sharePct).toBeNull();
    expect(s.topPages).toEqual([]);
  });
});

describe("views gathered and written together", () => {
  it("writes one row per kind of page, however many views came in", async () => {
    const waiting: Promise<unknown>[] = [];
    const defer = (p: Promise<unknown>) => { waiting.push(p); };
    for (let i = 0; i < 40; i += 1) {
      expect(await countPageView(env, beacon(), { path: `/movie/film-${i}`, ref: "" }, false, NOW, defer)).toBe("counted");
    }
    expect(await countPageView(env, beacon({ "user-agent": "curl/8" }), { path: "/" }, false, NOW, defer)).toBe("crawler");
    // Nothing is written until the wait is over, and one wait covers them all.
    expect(await count("page_view_daily")).toBe(0);
    expect(waiting.length).toBe(1);
    await flushPageViews(db);
    expect((await db.prepare("SELECT path_key, authed, count FROM page_view_daily").all()).results).toEqual([
      { path_key: "/[type]/[id]", authed: 0, count: 40 },
    ]);
    expect((await db.prepare("SELECT n FROM daily_budget WHERE kind = 'pageviews'").first<{ n: number }>())?.n).toBe(41);
    expect((await db.prepare("SELECT count FROM crawler_view_daily").first<{ count: number }>())?.count).toBe(1);
  });

  it("holds the cap against what it has not written yet", async () => {
    const capped = { ...env, DAILY_PAGEVIEW_CAP: "3" };
    const defer = () => {};
    for (let i = 0; i < 3; i += 1) expect(await countPageView(capped, beacon(), { path: "/" }, false, NOW, defer)).toBe("counted");
    expect(await countPageView(capped, beacon(), { path: "/" }, false, NOW, defer)).toBe("capped");
    await flushPageViews(db);
    expect(await countPageView(capped, beacon(), { path: "/" }, false, NOW, defer)).toBe("capped");
    expect((await db.prepare("SELECT count FROM page_view_daily").first<{ count: number }>())?.count).toBe(3);
  });
});

describe("the device a browser says it is", () => {
  it("tells a phone, a tablet and a computer apart", () => {
    expect(deviceClass("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148")).toBe("phone");
    expect(deviceClass("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36")).toBe("phone");
    expect(deviceClass("Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36")).toBe("tablet");
    expect(deviceClass("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15")).toBe("tablet");
    expect(deviceClass("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36")).toBe("computer");
    expect(deviceClass(null)).toBe("computer");
    // Chrome's client hint wins over a user agent it has frozen.
    expect(deviceClass("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36", "?1")).toBe("phone");
  });

  it("files a series page and the app's other screens as their own kinds", () => {
    expect(normalizePathKey("/franchise/star-wars")).toBe("/franchise/[slug]");
    expect(normalizePathKey("/recommendations")).toBe("/recommendations");
    expect(normalizePathKey("/score")).toBe("/score");
  });
});
