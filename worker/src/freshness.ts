// Keeping stored titles fresh, for every source a title can be fetched again
// from (`REFETCH_SOURCES`, catalog/resolve.ts: TMDB, IGDB, Open Library,
// Hardcover, BGG today, and any source added there later).
//
// Until 2026-11-29 only TMDB was refreshed on a timer (the six-month cap of
// its terms, and titles not out yet). A game, a book or a board game stayed
// as it was first stored, and opening a title's page fetched nothing (Nils:
// "I expect that the data is occasionally updated"). Three jobs now:
//
//   Upcoming   a pool title not out yet, or out in the last 30 days, from any
//              source: daily from 90 days before its date, once more on the
//              day itself, weekly when further out, monthly while undated.
//   Sweep      every pool title, once its copy is 90 days old.
//   On view    a title somebody opens whose copy is 30 days old is put on a
//              short queue the every-minute trigger works through. The page
//              answers from what is stored at once; the next visit sees the
//              fresh copy.
//
// What a refresh costs: one provider call, then the upsert a resolve makes
// (the link, the item, its doc: about five row writes). Every job is capped per
// run, so the day's ceiling is fixed whatever the catalog's size: two fetches a
// ten-minute run shared with the TMDB refreshes (288 a day) and one a minute for
// the sweep and one for the queue (1,440 each). Measured on 2026-11-29, about
// 180 pool links are upcoming and 12,300 can be fetched again, so the sweep
// averages about 140 a day; the queue is capped at 300 titles a day.
//
// None of them scans the links table on every run (no index on its age: one
// would cost a write on every link update). The upcoming list is collected once
// a day and only its rows are read after that; the sweep walks the links in key
// order, 40 a run, with a cursor; the queue reads the opened title's own links.
//
// ⚠️ A failed fetch never moves `last_synced`. That column is the stored copy's
// age and TMDB's six-month cap counts from it (cron.ts, the retention refresh).
// The title goes on a skip list for three days instead.

import { getSteamStoreTags, getSteamTagMap } from "@/lib/sources/steam";
import type { MediaType } from "@/types";
import { capFrom, kvGet, kvSet, spend } from "./budget";
import { upsertMediaItem } from "./catalog/ingest";
import { linkKeyOf, pickRaw, type LinkKey } from "./catalog/rawStore";
import { fetchFromProvider, REFETCH_SOURCES, useSharedIgdbToken, type ResolveSource } from "./catalog/resolve";
import { all, first, nowSeconds } from "./d1";
import type { Env } from "./env";

type Key = [source: string, sourceId: string, mediaType: string];

const DAY = 86_400;
const keyOf = linkKeyOf;
const asKey = (l: LinkKey): Key => [l.source, l.source_id, l.media_type];
/** The sources as SQL literals. They are this file's own constants, never input. */
const SOURCES_SQL = REFETCH_SOURCES.map((s) => `'${s}'`).join(", ");
const isoDay = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 10);

/**
 * A title somebody opened is not in the pool, and a refresh must not put it
 * there: only acted-on rows belong in the scoring pool every device shares.
 * An upsert keeps an existing row's `browsed` as it is.
 */
const REFRESH_UPSERT = { browsed: 1 } as const;

// ── One refresh ──────────────────────────────────────────────────────────────

/**
 * Fetch one link's title again and store it. Throws when the provider has nothing usable, with the stored row untouched.
 *
 * The fresh record is merged over the stored one (`mergeRawData`, shallow), so
 * what other walks added to it and the provider does not send (a game's Steam
 * tags, its Wikidata people) is kept. A game's Steam tags are asked for again
 * in the same refresh and ride in the same write (Nils, 2026-11-29: "should we
 * not also update the tags from Steam?").
 */
export async function refreshLink(env: Env, link: LinkKey, now = nowSeconds()): Promise<void> {
  useSharedIgdbToken(env);
  const item = await fetchFromProvider(env, link.source as ResolveSource, link.media_type as MediaType, link.source_id);
  if (!item) throw new Error("no answer");
  if (item.source === "igdb") {
    const steam = await freshSteamTags(env, link.source_id, item.rawData);
    if (steam) item.rawData = { ...item.rawData, ...steam };
  }
  await upsertMediaItem(env, item, REFRESH_UPSERT);
  // A merged work or a duplicate answers under another id, and the upsert stored that one.
  // The asked link must still count as fetched, or it is due again on every run.
  if (item.sourceId !== link.source_id) {
    await env.DB.prepare("UPDATE media_links SET last_synced = ? WHERE source = ? AND source_id = ? AND media_type = ?")
      .bind(now, link.source, link.source_id, link.media_type).run();
  }
}

/** Steam's tag id → name list, shared with the Steam walk (cron.ts), kept a week. */
export const STEAM_TAG_MAP_KEY = "steam_tag_map";
const STEAM_TAG_MAP_SECONDS = 7 * DAY;
const STEAM_APP = /store\.steampowered\.com\/app\/(\d+)/;

/** Steam's id → name list of tags, from kv or asked once a week. */
export async function steamTagMap(env: Env, apiKey: string): Promise<Record<number, string>> {
  try {
    const kept = JSON.parse((await kvGet(env.DB, STEAM_TAG_MAP_KEY)) ?? "null") as Record<number, string> | null;
    if (kept) return kept;
  } catch { /* asked again */ }
  const map = await getSteamTagMap(apiKey);
  await kvSet(env.DB, STEAM_TAG_MAP_KEY, JSON.stringify(map), STEAM_TAG_MAP_SECONDS);
  return map;
}

/**
 * A game's Steam tags as Steam votes them now, as the two keys the Steam walk
 * stores (`steamAppId`, `steamTags`), or null to leave the stored ones as they
 * are: no Steam key, no Steam page for the game, or Steam not answering for it.
 * The app id is the game's Steam page in its fresh IGDB record, else the one
 * stored, else a Steam link of the old stack. Never throws: the IGDB half of
 * the refresh stands either way.
 */
async function freshSteamTags(env: Env, igdbId: string, fresh: any): Promise<{ steamAppId: number; steamTags: string[] } | null> {
  if (!env.STEAM_API_KEY) return null;
  try {
    const fromFresh = Number(STEAM_APP.exec(JSON.stringify(fresh?.websites ?? []))?.[1]);
    let appid = fromFresh > 0 ? fromFresh : 0;
    if (!appid) {
      const [stored] = await pickRaw<{ appid: number | null }>(
        env.RAW, { source: "igdb", media_type: "game" }, [igdbId], { select: "json_extract(r.raw_data, '$.steamAppId') AS appid" },
      );
      appid = Number(stored?.appid) > 0 ? Number(stored!.appid) : 0;
    }
    if (!appid) {
      const link = await first<{ steam_id: string }>(
        env.DB,
        `SELECT s.source_id AS steam_id FROM media_links g CROSS JOIN media_links s ON s.media_item_id = g.media_item_id AND s.source = 'steam'
          WHERE g.source = 'igdb' AND g.source_id = ? AND g.media_type = 'game' LIMIT 1`,
        [igdbId],
      );
      appid = Number(link?.steam_id) > 0 ? Number(link!.steam_id) : 0;
    }
    if (!appid) return null;
    const found = await getSteamStoreTags(env.STEAM_API_KEY, [appid], await steamTagMap(env, env.STEAM_API_KEY));
    const hit = found.get(appid);
    return hit ? { steamAppId: appid, steamTags: hit.tags } : null;
  } catch (e) {
    console.warn("steam_tags_refresh_failed", { igdb: igdbId, error: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

const SKIP_KEY = "refresh_skip";
/** A title whose fetch failed is left alone this long, by every job here. */
export const REFRESH_SKIP_SECONDS = 3 * DAY;
const SKIP_MAX = 300;

async function readSkip(env: Env, now: number): Promise<Record<string, number>> {
  let skip: Record<string, number> = {};
  try { skip = JSON.parse((await kvGet(env.DB, SKIP_KEY)) ?? "{}") ?? {}; } catch { skip = {}; }
  for (const [k, until] of Object.entries(skip)) if (!(until > now)) delete skip[k];
  return skip;
}

/** Refresh each in turn. A failure keeps the stored copy and goes on the skip list. */
async function refreshEach(env: Env, due: LinkKey[], now: number, label: string): Promise<{ refreshed: number; failed: number; done: LinkKey[] }> {
  let refreshed = 0;
  let failed = 0;
  let skip: Record<string, number> | null = null;
  const done: LinkKey[] = [];
  for (const link of due) {
    try {
      await refreshLink(env, link, now);
      refreshed++;
    } catch (e) {
      failed++;
      skip ??= await readSkip(env, now);
      skip[keyOf(link)] = now + REFRESH_SKIP_SECONDS;
      console.warn(`${label}_failed`, { source: link.source, id: link.source_id, type: link.media_type, error: e instanceof Error ? e.message : String(e) });
    }
    done.push(link);
  }
  if (skip) {
    // Full: keep the entries that expire last, the others are nearly due again anyway.
    const kept = Object.entries(skip).sort((a, b) => b[1] - a[1]).slice(0, SKIP_MAX);
    await kvSet(env.DB, SKIP_KEY, JSON.stringify(Object.fromEntries(kept)));
  }
  return { refreshed, failed, done };
}

// ── Upcoming ─────────────────────────────────────────────────────────────────

/** A title counts as near from this many days after its date… */
export const UPCOMING_RECENT_DAYS = 30;
/** …to this many days before it, and is refetched once its copy is a day old. */
export const UPCOMING_NEAR_DAYS = 90;
export const UPCOMING_NEAR_REFRESH_DAYS = 1;
/** Dated further out than that, once a week. */
export const UPCOMING_FAR_REFRESH_DAYS = 7;
/** No date yet, once a month: most undated books and games are old, not coming. */
export const UPCOMING_UNDATED_REFRESH_DAYS = 30;

const UPCOMING_SET_KEY = "upcoming_set";
/** The list of upcoming titles is collected again after this long, which is what lets a date that moves into the window count. */
const UPCOMING_SET_SECONDS = DAY;
const UPCOMING_SET_MAX = 2000;
const UPCOMING_IDLE_KEY = "upcoming_idle";
/** How long to stop looking after a run finds nothing due, or after a fetch fails. */
const UPCOMING_IDLE_SECONDS = 3600;

/** The pool titles that are not out yet, out in the last month, or undated, from every source: one scan a day. */
async function upcomingSet(env: Env, now: number): Promise<Key[]> {
  const kept = await kvGet(env.DB, UPCOMING_SET_KEY);
  if (kept) { try { return JSON.parse(kept) as Key[]; } catch { /* collected again */ } }
  const rows = await all<LinkKey>(
    env.DB,
    `SELECT l.source, l.source_id, l.media_type
       FROM media_links l CROSS JOIN media_items mi ON mi.id = l.media_item_id
      WHERE l.source IN (${SOURCES_SQL}) AND (mi.browsed = 0 OR mi.intake_lane IS NOT NULL)
        AND (l.release_date IS NULL OR l.release_date = '' OR l.release_date >= ?)
      LIMIT ?`,
    [isoDay(now - UPCOMING_RECENT_DAYS * DAY), UPCOMING_SET_MAX],
  );
  const set = rows.map(asKey);
  await kvSet(env.DB, UPCOMING_SET_KEY, JSON.stringify(set), UPCOMING_SET_SECONDS);
  return set;
}

/**
 * Refetch pool titles that are not out yet, or only just, from every source.
 * Daily from 90 days before the date, and once more on the day itself however
 * fresh yesterday's copy was; weekly further out; monthly while undated. The
 * day itself goes first. `slots` is what the TMDB retention refresh left of
 * the run: that one is a condition of TMDB's terms, this one is freshness.
 */
export async function runUpcomingRefreshStep(env: Env, slots: number, now = nowSeconds()): Promise<{ refreshed: number; failed: number }> {
  if (slots <= 0 || (await kvGet(env.DB, UPCOMING_IDLE_KEY))) return { refreshed: 0, failed: 0 };
  const set = await upcomingSet(env, now);
  const skip = await readSkip(env, now);
  const today = isoDay(now);
  const due = set.length ? (await all<LinkKey>(
    env.DB,
    // From the list inward, by primary key: a few hundred rows read, never the table.
    `SELECT l.source, l.source_id, l.media_type
       FROM json_each(?1) j CROSS JOIN media_links l
         ON l.source = j.value ->> 0 AND l.source_id = j.value ->> 1 AND l.media_type = j.value ->> 2
      WHERE (l.release_date IS NULL OR l.release_date = '' OR l.release_date >= ?2)
        AND l.last_synced < CASE
          WHEN l.release_date = ?3 THEN ?4
          WHEN l.release_date BETWEEN ?2 AND ?5 THEN ?6
          WHEN l.release_date IS NULL OR l.release_date = '' THEN ?7
          ELSE ?8 END
      ORDER BY (l.release_date = ?3) DESC, l.last_synced
      LIMIT ?9`,
    [
      JSON.stringify(set), isoDay(now - UPCOMING_RECENT_DAYS * DAY), today,
      // On the day: anything fetched before the day began.
      Math.floor(now / DAY) * DAY,
      isoDay(now + UPCOMING_NEAR_DAYS * DAY), now - UPCOMING_NEAR_REFRESH_DAYS * DAY,
      now - UPCOMING_UNDATED_REFRESH_DAYS * DAY, now - UPCOMING_FAR_REFRESH_DAYS * DAY,
      slots + Object.keys(skip).length,
    ],
  )).filter((l) => !skip[keyOf(l)]).slice(0, slots) : [];

  if (!due.length) {
    await kvSet(env.DB, UPCOMING_IDLE_KEY, "1", UPCOMING_IDLE_SECONDS);
    return { refreshed: 0, failed: 0 };
  }
  const { refreshed, failed } = await refreshEach(env, due, now, "upcoming_refresh");
  // A provider that is down is not retried every ten minutes.
  if (failed) await kvSet(env.DB, UPCOMING_IDLE_KEY, "1", UPCOMING_IDLE_SECONDS);
  return { refreshed, failed };
}

// ── The sweep ────────────────────────────────────────────────────────────────

/** A pool title is fetched again once its copy is this old. TMDB's own cap is 180 days; its retention refresh at 150 stays. */
export const SWEEP_AFTER_DAYS = 90;
/** Links read a run, in key order. */
export const SWEEP_PAGE = 40;
const SWEEP_CURSOR_KEY = "sweep_cursor";
const SWEEP_IDLE_KEY = "sweep_idle";
/** Set while a lap has found something due, so the lap's end knows whether to rest. */
const SWEEP_LAP_KEY = "sweep_lap_busy";
/** After a lap with nothing left due, stand down this long. */
const SWEEP_IDLE_SECONDS = 6 * 3600;

/**
 * Walk the pool's links in key order, a page a run, and fetch again the ones
 * whose copy is older than `SWEEP_AFTER_DAYS`, `slots` at most. A lap over the
 * whole catalog is about 330 runs; past the end it starts over, and after a
 * lap with nothing due it stands down for six hours.
 */
export async function runSweepStep(env: Env, slots = 1, now = nowSeconds()): Promise<{ refreshed: number; failed: number; read: number }> {
  if (slots <= 0 || (await kvGet(env.DB, SWEEP_IDLE_KEY))) return { refreshed: 0, failed: 0, read: 0 };
  let after: Key = [REFETCH_SOURCES[0], "", ""];
  try {
    const raw = await kvGet(env.DB, SWEEP_CURSOR_KEY);
    const c = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(c) && c.length === 3 && c.every((x) => typeof x === "string") && REFETCH_SOURCES.includes(c[0] as ResolveSource)) after = c as Key;
  } catch { /* from the start */ }

  // One source at a time. With the sources as a list the planner left the key's
  // range and read 940 rows for a page of 40; on one source it reads the 40 links
  // and their 40 items (measured on the live database, 2026-11-29).
  const page = await all<LinkKey & { last_synced: number; browsed: number }>(
    env.DB,
    `SELECT l.source, l.source_id, l.media_type, l.last_synced,
            -- A series part or a classic intake holds (lanes 5 and 6) is kept like a pool title.
            CASE WHEN mi.intake_lane >= 5 THEN 0 ELSE mi.browsed END AS browsed
       FROM media_links l CROSS JOIN media_items mi ON mi.id = l.media_item_id
      WHERE l.source = ? AND (l.source_id, l.media_type) > (?, ?)
      ORDER BY l.source_id, l.media_type
      LIMIT ?`,
    [...after, SWEEP_PAGE],
  );
  const skip = await readSkip(env, now);
  const cutoff = now - SWEEP_AFTER_DAYS * DAY;
  const dueAll = page.filter((l) => l.browsed === 0 && l.last_synced < cutoff && !skip[keyOf(l)]);
  const due = dueAll.slice(0, slots);
  const { refreshed, failed } = due.length ? await refreshEach(env, due, now, "sweep_refresh") : { refreshed: 0, failed: 0 };
  // This lap found work: it does not rest at its end. One write, the first time only.
  if (due.length && !(await kvGet(env.DB, SWEEP_LAP_KEY))) await kvSet(env.DB, SWEEP_LAP_KEY, "1");

  // More due in this page than the run could take: the next run starts right after the last one taken.
  if (dueAll.length > due.length) {
    await kvSet(env.DB, SWEEP_CURSOR_KEY, JSON.stringify(asKey(due[due.length - 1])));
  } else if (page.length < SWEEP_PAGE) {
    // The end of this source: the next one, or past the last, start over.
    const next = REFETCH_SOURCES[REFETCH_SOURCES.indexOf(after[0] as ResolveSource) + 1];
    if (next) {
      await kvSet(env.DB, SWEEP_CURSOR_KEY, JSON.stringify([next, "", ""]));
    } else {
      await env.DB.prepare("DELETE FROM kv WHERE key = ?").bind(SWEEP_CURSOR_KEY).run();
      // A lap that found nothing due anywhere rests. Remembered across the lap's runs.
      const lapBusy = await kvGet(env.DB, SWEEP_LAP_KEY);
      if (!due.length && !lapBusy) await kvSet(env.DB, SWEEP_IDLE_KEY, "1", SWEEP_IDLE_SECONDS);
      await env.DB.prepare("DELETE FROM kv WHERE key = ?").bind(SWEEP_LAP_KEY).run();
    }
  } else {
    await kvSet(env.DB, SWEEP_CURSOR_KEY, JSON.stringify(asKey(page[page.length - 1])));
  }
  return { refreshed, failed, read: page.length };
}

// ── On view ──────────────────────────────────────────────────────────────────

/** A title somebody opens is queued for a refresh once its copy is this old. */
export const VIEW_REFRESH_AFTER_DAYS = 30;
/** Titles a day at most that a view may queue: a stranger opening pages sets no more than this. */
export const DEFAULT_DAILY_VIEW_REFRESH_CAP = 300;
const VIEW_QUEUE_KEY = "view_refresh_queue";
const VIEW_QUEUE_MAX = 100;

async function readQueue(env: Env): Promise<Key[]> {
  try {
    const q = JSON.parse((await kvGet(env.DB, VIEW_QUEUE_KEY)) ?? "[]") as unknown;
    return Array.isArray(q) ? q.filter((k): k is Key => Array.isArray(k) && k.length === 3) : [];
  } catch { return []; }
}

/**
 * A title's page was opened. When a link of it can be fetched again and its
 * copy is older than `VIEW_REFRESH_AFTER_DAYS`, queue it. Runs after the page
 * has answered (`ctx.waitUntil`); a few rows read, and a write only when
 * something new joins the queue. Never throws.
 */
export async function noteItemViewed(env: Env, itemId: string, now = nowSeconds()): Promise<boolean> {
  try {
    const links = await all<LinkKey & { last_synced: number }>(
      env.DB,
      `SELECT source, source_id, media_type, last_synced FROM media_links
        WHERE media_item_id = ? AND source IN (${SOURCES_SQL})`,
      [itemId],
    );
    const stale = links.filter((l) => l.last_synced < now - VIEW_REFRESH_AFTER_DAYS * DAY);
    if (!stale.length) return false;
    const skip = await readSkip(env, now);
    const queue = await readQueue(env);
    const held = new Set(queue.map((k) => `${k[0]}:${k[2]}:${k[1]}`));
    const fresh = stale.filter((l) => !held.has(keyOf(l)) && !skip[keyOf(l)]);
    if (!fresh.length) return false;
    if (!(await spend(env.DB, "view_refresh", capFrom(env.DAILY_VIEW_REFRESH_CAP, DEFAULT_DAILY_VIEW_REFRESH_CAP), fresh.length))) return false;
    // Full: the newest views win, the oldest entries wait for the sweep.
    const next = [...queue, ...fresh.map(asKey)].slice(-VIEW_QUEUE_MAX);
    await kvSet(env.DB, VIEW_QUEUE_KEY, JSON.stringify(next));
    return true;
  } catch (e) {
    console.warn("view_refresh_note_failed", { error: e instanceof Error ? e.message : String(e) });
    return false;
  }
}

/** Work through the queue of opened titles, `slots` a run, oldest first. */
export async function runViewRefreshStep(env: Env, slots = 1, now = nowSeconds()): Promise<{ refreshed: number; failed: number }> {
  const queue = await readQueue(env);
  if (!queue.length || slots <= 0) return { refreshed: 0, failed: 0 };
  const take = queue.slice(0, slots).map(([source, source_id, media_type]) => ({ source, source_id, media_type }));
  // Fetched by another job since it was queued: nothing to do for it.
  const ages = await all<LinkKey & { last_synced: number }>(
    env.DB,
    `SELECT l.source, l.source_id, l.media_type, l.last_synced
       FROM json_each(?1) j CROSS JOIN media_links l
         ON l.source = j.value ->> 0 AND l.source_id = j.value ->> 1 AND l.media_type = j.value ->> 2`,
    [JSON.stringify(take.map(asKey))],
  );
  const stillStale = new Set(ages.filter((l) => l.last_synced < now - VIEW_REFRESH_AFTER_DAYS * DAY).map(keyOf));
  const due = take.filter((l) => stillStale.has(keyOf(l)));
  const out = due.length ? await refreshEach(env, due, now, "view_refresh") : { refreshed: 0, failed: 0 };
  // Read again: a view may have added to the queue while the fetch ran.
  const taken = new Set(take.map(keyOf));
  const rest = (await readQueue(env)).filter(([source, source_id, media_type]) => !taken.has(keyOf({ source, source_id, media_type })));
  await kvSet(env.DB, VIEW_QUEUE_KEY, JSON.stringify(rest));
  return { refreshed: out.refreshed, failed: out.failed };
}
