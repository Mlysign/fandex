// Home's feed as one answer, and a list's cards with their Fandex ids
// (2026-12-13, docs/data-fetch).
//
// Home asked for four calendar months, three TMDB lists from the device, the
// recent games, and then which of all those cards Fandex holds: nine requests
// before a rail could draw. Everything in that list is the same for everybody
// in a country, and the Worker's cron already fetches each part once a day or
// more (calendar.ts, intakeFeeds.ts). `GET /v1/home` hands them over together:
//   months  the four stored calendar months, spliced in as they are stored
//   lists   the popular lists the intake feed fetched that day, as cards
//   held    which of all those cards the catalog holds, with id and slug
// A month or a list that is not stored is null, and the app asks for that one
// the way it always did.
//
// `held` is also what a calendar month now carries (calendar.ts). It is read
// when the answer is made, in one statement over the stored lists, so nothing
// is parsed here: the lists are JSON inside SQLite and stay there.

import { DEFAULT_COUNTRY, normalizeCountry } from "@/lib/countries";
import { nowSeconds } from "./d1";
import { shiftMonth, validMonth } from "./calendar";
import type { Env } from "./env";

/** The popular lists Home reads, by the name the app knows them under. */
export const HOME_LISTS = ["films1", "films2", "shows", "games"] as const;
export type HomeList = (typeof HOME_LISTS)[number];
const listKey = (name: HomeList) => `home_list:${name}`;
/** A list is fetched once a day; three days covers a provider that is down for two. */
const LIST_TTL_SECONDS = 3 * 86_400;
/** Months either side of the one asked for: last month to two ahead, as Home draws them. */
export const HOME_MONTHS = [-1, 0, 1, 2] as const;

/** A popular list's card, the shape the app's own provider calls answer with. */
export interface HomeCard {
  source: string; sourceId: string; type: string; title: string;
  releaseDate: string | null; posterUrl: string | null; votes: number;
  score?: number | null; rating?: number | null; genres: string[];
}

/** Keep a list the feed just fetched. One row write a list a day. */
export async function keepHomeList(db: D1Database, name: HomeList, cards: HomeCard[]): Promise<void> {
  if (!cards.length) return;
  await db.prepare(
    `INSERT INTO kv (key, value, expires_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at`,
  ).bind(listKey(name), JSON.stringify(cards), nowSeconds() + LIST_TTL_SECONDS).run();
}

// Which of the cards in these stored lists the catalog holds. The cards are
// read out of the stored JSON by SQLite; each is one primary-key probe into
// `media_links`, a second into `provider_aliases` only on a miss (an id that
// answered as another one, as /v1/lookup does it), and one into `media_items`
// for the slug of a held one. ?1 region, ?2 the months as a JSON list,
// ?3 the kv keys of the popular lists as a JSON list (an empty one for none).
const HELD_SQL = `
  SELECT json_group_array(json_object('source', s, 'type', t, 'id', sid, 'mediaItemId', mid, 'slug', slug)) held
    FROM (SELECT x.s, x.t, x.sid, x.mid, m.slug slug
            FROM (SELECT c.s, c.t, c.sid,
                         COALESCE(l.media_item_id,
                           (SELECT a.media_item_id FROM provider_aliases a
                             WHERE a.source = c.s AND a.source_id = c.sid AND a.media_type = c.t)) mid
                    FROM (SELECT i.value ->> 'source' s, i.value ->> 'type' t, i.value ->> 'sourceId' sid
                            FROM json_each(?2) w
                            CROSS JOIN calendar_month cm ON cm.region = ?1 AND cm.month = w.value
                            CROSS JOIN json_each(cm.payload, '$.items') i
                          UNION
                          SELECT i.value ->> 'source', i.value ->> 'type', i.value ->> 'sourceId'
                            FROM json_each(?3) w
                            CROSS JOIN kv k ON k.key = w.value
                            CROSS JOIN json_each(k.value) i) c
                    LEFT JOIN media_links l ON l.source = c.s AND l.source_id = c.sid AND l.media_type = c.t) x
            CROSS JOIN media_items m ON m.id = x.mid
           WHERE x.mid IS NOT NULL)`;

/** The held cards of these stored months (and popular lists), as a JSON list. "[]" when none is. */
export async function heldJson(db: D1Database, region: string, months: string[], lists: readonly HomeList[] = []): Promise<string> {
  const row = await db.prepare(HELD_SQL).bind(region, JSON.stringify(months), JSON.stringify(lists.map(listKey))).first<{ held: string | null }>();
  return row?.held ?? "[]";
}

/** Home's answer for a country and the month it is in, as a JSON string, or null for a month that cannot be asked for. */
export async function homeJson(env: Env, regionRaw: string | null | undefined, monthRaw: string | null | undefined, now = new Date()): Promise<string | null> {
  const region = normalizeCountry(regionRaw) ?? DEFAULT_COUNTRY;
  const month = monthRaw ?? "";
  if (!validMonth(month, now)) return null;
  const months = HOME_MONTHS.map((by) => shiftMonth(month, by));
  const at = Math.floor(now.getTime() / 1000);
  const [stored, lists, held] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare("SELECT cm.month, cm.built_at, cm.payload FROM json_each(?2) w CROSS JOIN calendar_month cm ON cm.region = ?1 AND cm.month = w.value").bind(region, JSON.stringify(months)),
    env.DB.prepare("SELECT k.key, k.value FROM json_each(?1) w CROSS JOIN kv k ON k.key = w.value WHERE k.expires_at IS NULL OR k.expires_at > ?2").bind(JSON.stringify(HOME_LISTS.map(listKey)), at),
    env.DB.prepare(HELD_SQL).bind(region, JSON.stringify(months), JSON.stringify(HOME_LISTS.map(listKey))),
  ]);
  const byMonth = new Map((stored.results as { month: string; built_at: number; payload: string }[]).map((r) => [r.month, r]));
  const byKey = new Map((lists.results as { key: string; value: string }[]).map((r) => [r.key, r.value]));
  // The stored texts are spliced in, never parsed.
  const monthsJson = months.map((m) => {
    const r = byMonth.get(m);
    return `${JSON.stringify(m)}:${r ? `{"builtAt":${r.built_at},"data":${r.payload}}` : "null"}`;
  }).join(",");
  const listsJson = HOME_LISTS.map((n) => `${JSON.stringify(n)}:${byKey.get(listKey(n)) ?? "null"}`).join(",");
  const heldList = (held.results[0] as { held: string | null } | undefined)?.held ?? "[]";
  return `{"region":${JSON.stringify(region)},"month":${JSON.stringify(month)},"months":{${monthsJson}},"lists":{${listsJson}},"held":${heldList}}`;
}
export const HELD_SQL_FOR_TEST = HELD_SQL;
