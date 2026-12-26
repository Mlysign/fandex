/**
 * The store reviewer's sign-in: one demo account behind a username and a password.
 *
 * Google Play's reviewers need a login that works at any time and from
 * anywhere without a one-time code. Every real way in fails that: Trakt mails
 * a code, Google and Discord question an unknown device. So this is a way in to
 * ONE fixed account and to nothing else (docs/worker.md, "The reviewer login").
 *
 *   • OFF without its secret. `REVIEW_PASSWORD` is set with `wrangler secret
 *     put`, never in this public repo. Unset, the route is a 404 and a session
 *     minted earlier stops working too (`actingSession`, index.ts).
 *   • THE ACCOUNT HEALS ITSELF. Everybody with the password shares it, and
 *     trying account deletion is part of a review. Each sign-in makes the
 *     account again if it is gone and puts back the demo titles it lacks. What
 *     is there is left alone, so two reviewers do not undo each other's work.
 *   • IT TOUCHES NOBODY ELSE. No provider can be connected to it (a reviewer's
 *     own Google would become everybody's way in, or fold the demo account into
 *     a real one), its votes on tags are refused and its score report is not kept.
 */

import { createSession, type SessionUser } from "./auth/session";
import { all, nowSeconds } from "./d1";
import type { Env } from "./env";
import { applyStateWrite, parseStateWrite } from "./me";

/** The app reads the provider name to hide what this account may not do (mobile/src/lib/reviewAccount.ts). */
export const REVIEW_USER: SessionUser = {
  userId: "5704e000-0000-4000-8000-000000000001",
  provider: "review",
  displayName: "Demo",
};
/** Public on purpose: the password is the secret. */
export const REVIEW_USERNAME = "fandex-review";
/** A shorter password leaves the login off: nothing but the per-address limiter slows a guess down. */
export const REVIEW_PASSWORD_MIN = 16;

/** The password, trimmed: a value piped into wrangler brings its line break along. */
const password = (env: Env): string => env.REVIEW_PASSWORD?.trim() ?? "";

export const reviewLoginOn = (env: Env): boolean => password(env).length >= REVIEW_PASSWORD_MIN;
export const isReviewUser = (userId: string): boolean => userId === REVIEW_USER.userId;

const digest = (s: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));

/** Compared as digests, in constant time, so the time an answer takes says nothing about the password. */
async function matches(env: Env, username: string, given: string): Promise<boolean> {
  const [asked, held] = await Promise.all([
    digest(`${username.trim().toLowerCase()}\n${given.trim()}`),
    digest(`${REVIEW_USERNAME}\n${password(env)}`),
  ]);
  return crypto.subtle.timingSafeEqual(asked, held);
}

/** A session for the demo account, or null for a wrong login. A wrong one writes nothing. */
export async function reviewLogin(env: Env, username: string, given: string): Promise<{ token: string; user: SessionUser } | null> {
  if (!reviewLoginOn(env) || !(await matches(env, username, given))) return null;
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO users (id) VALUES (?)").bind(REVIEW_USER.userId),
    env.DB.prepare("INSERT OR IGNORE INTO user_identities (provider, provider_user_id, user_id, display_name) VALUES (?, ?, ?, ?)")
      .bind(REVIEW_USER.provider, REVIEW_USERNAME, REVIEW_USER.userId, REVIEW_USER.displayName),
  ]);
  try {
    await restoreDemoTitles(env);
  } catch (e) {
    // A thinner library is a worse demo, a refused sign-in is a failed review.
    console.warn("review_seed_failed", { error: e instanceof Error ? e.message : String(e) });
  }
  return { token: await createSession(env, REVIEW_USER), user: REVIEW_USER };
}

// ── The demo library ─────────────────────────────────────────────────────────

/**
 * `{type}/{slug}` and the rating; null is a wishlist title. Slugs never change
 * (worker/CLAUDE.md), and one the catalog does not hold is skipped. Good and bad
 * on purpose: a score needs both. All of them were in the catalog on 2026-12-26.
 */
export const DEMO_TITLES: Record<string, number | null> = {
  "movie/the-matrix": 9, "movie/inception": 9, "movie/interstellar": 9, "movie/arrival": 10,
  "movie/blade-runner-2049": 9, "movie/dune": 8, "movie/mad-max-fury-road": 8, "movie/ex-machina": 9,
  "movie/alien": 8, "movie/the-grand-budapest-hotel": 7, "movie/knives-out": 8, "movie/parasite": 9,
  "movie/spirited-away": 8, "movie/whiplash": 8, "movie/the-dark-knight": 8, "movie/pulp-fiction": 7,
  "movie/gladiator": 7, "movie/la-la-land": 5, "movie/twilight": 3, "movie/cats": 2,
  "movie/transformers-the-last-knight": 3,
  "show/breaking-bad": 9, "show/severance": 10, "show/chernobyl": 9, "show/arcane": 9, "show/dark": 9,
  "show/stranger-things": 7, "show/ted-lasso": 6, "show/the-idol": 2,
  "game/the-witcher-3-wild-hunt": 9, "game/hades": 9, "game/portal-2": 10, "game/disco-elysium": 9,
  "game/mass-effect-2": 9, "game/celeste": 7, "game/hollow-knight": 8, "game/stardew-valley": 6,
  "game/redfall": 3, "game/fallout-76": 4,
  "book/dune": 9, "book/project-hail-mary": 9, "book/the-hobbit": 7,
  "movie/dune-part-two": null, "movie/her": null, "movie/get-out": null,
  "show/andor": null, "show/fleabag": null, "game/elden-ring": null, "game/hades-ii": null,
};
/** A show half way through, unrated, for Progress and Up next. */
export const DEMO_EPISODES = { title: "show/the-bear", season: 1, episodes: [1, 2, 3] };

const doneStatus = (type: string) => (type === "movie" || type === "show" ? "watched" : type === "book" ? "read" : "played");

/** The demo titles (`?1`, `[[type, slug], …]`) the catalog holds and the account (`?2`) has no row for: three key lookups a title. */
export const MISSING_SQL = `SELECT m.id, m.type, m.type || '/' || m.slug key
       FROM json_each(?1) j
      CROSS JOIN media_items m INDEXED BY idx_media_items_type_slug ON m.type = j.value ->> 0 AND m.slug = j.value ->> 1
      WHERE NOT EXISTS (SELECT 1 FROM user_item_state s WHERE s.user_id = ?2 AND s.media_item_id = m.id)
        AND NOT EXISTS (SELECT 1 FROM user_episode_state e WHERE e.user_id = ?2 AND e.media_item_id = m.id)`;

/** Save the demo titles the account has no row for, through the same write (and budgets) as anybody's import. */
async function restoreDemoTitles(env: Env): Promise<void> {
  const wanted = [...Object.keys(DEMO_TITLES), DEMO_EPISODES.title].map((key) => key.split("/"));
  const missing = await all<{ id: string; type: string; key: string }>(
    env.DB,
    MISSING_SQL,
    [JSON.stringify(wanted), REVIEW_USER.userId],
  );
  if (!missing.length) return;
  const show = missing.find((m) => m.key === DEMO_EPISODES.title);
  await applyStateWrite(env, REVIEW_USER.userId, parseStateWrite({
    items: {
      upsert: missing.map(({ id, type, key }) => {
        const rating = DEMO_TITLES[key];
        return rating === null
          ? { mediaItemId: id, source: "local", relation: "wishlist" }
          : { mediaItemId: id, source: "local", relation: "library", status: doneStatus(type), rating };
      }),
    },
    episodes: { upsert: show ? DEMO_EPISODES.episodes.map((episode) => ({ mediaItemId: show.id, season: DEMO_EPISODES.season, episode, watchedAt: nowSeconds(), sources: ["local"] })) : [] },
  }));
}
