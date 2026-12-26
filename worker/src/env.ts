// The Worker's bindings. Written by hand rather than taken from `wrangler types`
// because that file only knows what is in wrangler.jsonc, and the secrets are
// deliberately not.
export interface Env {
  DB: D1Database;
  /** The providers' raw answers, D1 `fandex-raw`. Only src/catalog/rawStore.ts and SQL that reads inside a text touch it. */
  RAW: D1Database;
  BACKUPS: R2Bucket;
  /**
   * Not a binding: index.ts sets it on each request's copy of the env. True
   * when the caller holds no valid session, for the caps that keep a share for
   * accounts and the cron (budget.ts, `spendShared`). Absent for the cron.
   */
  anonymousCaller?: () => Promise<boolean>;

  // Secrets (see scripts/push-secrets.mjs).
  JWT_SECRET: string;
  /** The store reviewer's password (src/reviewLogin.ts), at least 16 characters. Unset switches that login off. Never in this repo. */
  REVIEW_PASSWORD?: string;
  TMDB_API_KEY: string;
  TWITCH_CLIENT_ID: string;
  TWITCH_CLIENT_SECRET: string;
  /** One or more Google OAuth client ids, comma-separated. Public values. */
  GOOGLE_CLIENT_ID: string;
  TRAKT_CLIENT_ID: string;
  /** Discord application id. Public: it is in every Discord sign-in address. Unset turns Discord sign-in off. */
  DISCORD_CLIENT_ID?: string;
  /** BoardGameGeek application token (boardgamegeek.com/applications). Unset switches board games off. */
  BGG_TOKEN?: string;
  /** Hardcover Personal Access Token (hardcover.app/account/api, read scopes). Unset leaves books on Open Library alone. */
  HARDCOVER_TOKEN?: string;
  /** Steam Web API key (steamcommunity.com/dev/apikey). Unset: Steam libraries do not sync. Never in the app. */
  STEAM_API_KEY?: string;
  /** Steam calls allowed per UTC day across everyone. Optional; src/steam.ts has the default. */
  DAILY_STEAM_CAP?: string;

  /** Copied book covers (src/covers.ts). R2 `fandex-covers`. */
  COVERS: R2Bucket;

  // Plain vars (wrangler.jsonc).
  ALLOWED_ORIGINS: string;
  /** New catalog rows the Worker may create per UTC day. Optional; catalog/resolve.ts has the default. */
  DAILY_FETCH_CAP?: string;
  /** Titles a day that opening a page may queue for a refresh (freshness.ts). Default 300. */
  DAILY_VIEW_REFRESH_CAP?: string;
  /** "1" stops NEW accounts from being created (auth/signin.ts). Existing ones sign in as before. */
  SIGNUPS_OFF?: string;
  /** "1" parks the cron's catalog walks and refreshes (cron.ts `walksOff`). The backup, housekeeping and the calendar keep running. */
  WALKS_OFF?: string;
  /** Counted pageviews allowed per UTC day. Optional; telemetry.ts has the default. */
  DAILY_PAGEVIEW_CAP?: string;
  /** "1" switches the usage counters on (usage.ts). Anything else, or unset, is off. */
  USAGE_COUNTERS?: string;
  /** Row writes the usage counters may spend per UTC day. Optional; usage.ts has the default. */
  DAILY_USAGE_CAP?: string;
  /** Fandex user ids that may call /v1/admin/*, comma separated. Unset means nobody. */
  ADMIN_USER_IDS?: string;
  /** User-state row writes allowed per UTC day across everyone. Optional; me.ts has the default. */
  DAILY_USER_WRITE_CAP?: string;
  /** Calendar month builds allowed per UTC day. Optional; calendar.ts has the default. */
  DAILY_CALENDAR_CAP?: string;
  /** Baseline titles the walk may fetch per UTC day. Optional; baseline.ts has the default. */
  DAILY_BASELINE_CAP?: string;
  /** Titles intake may store a day (src/intake.ts). */
  DAILY_INTAKE_CAP?: string;
  /** Sightings of a title the catalog lacks that are written a day (src/intake.ts, `noteSeen`). */
  DAILY_SEEN_CAP?: string;
  /** Titles a signed-in page open may queue a day (src/intake.ts, `wantTitles`). */
  DAILY_WANT_CAP?: string;
  /** "1" parks intake and its feeders, read at call time: set with `wrangler secret put`, no deploy. */
  INTAKE_OFF?: string;

  // Rate limiters (wrangler.jsonc `ratelimits`). Optional so a test or a local
  // run without them degrades to "allowed" rather than throwing.
  RL_RESOLVE?: RateLimit;
  RL_AUTH?: RateLimit;
  RL_WRITE?: RateLimit;
  /** The open read routes that cost many rows a call: the catalog delta and lookup. */
  RL_READ?: RateLimit;
  /** Catalog delta pages served per UTC day. Optional; index.ts has the default. */
  DAILY_DELTA_CAP?: string;
  /** Refs /v1/lookup may answer per UTC day. Optional; index.ts has the default. */
  DAILY_LOOKUP_CAP?: string;
  /** Films POST /v1/catalog/release-dates answers per UTC day. Optional; index.ts has the default. */
  DAILY_DATES_CAP?: string;
  /** Units all small saves (ratings, ticks, hides) may spend per UTC day, and one account's share. Optional; me.ts has the defaults. */
  DAILY_SMALL_SAVES_CAP?: string;
  DAILY_SMALL_SAVES_PER_USER?: string;
  /** User-state row writes one account may make per UTC day. Optional; me.ts has the default. */
  DAILY_USER_WRITE_CAP_PER_USER?: string;
  /** Rows one account may read from its own state per UTC day (audit D2). Optional; me.ts has the default. */
  DAILY_USER_READ_CAP_PER_USER?: string;
  /** "1" switches voting on tags on (src/votes.ts), once the privacy policy names it. */
  TAG_VOTES?: string;
  /** Votes per UTC day, everybody together and one account's share. Optional; votes.ts has the defaults. */
  DAILY_VOTES_CAP?: string;
  DAILY_VOTES_PER_USER?: string;
  /** New titles one account may put into the shared pool per UTC day (audit D11). Optional; me.ts has the default. */
  DAILY_PROMOTIONS_PER_USER?: string;
  /**
   * "1" lets a Worker on a loopback host sign in as a test account (src/devLogin.ts).
   * ⚠️ Only ever in `.dev.vars`. Never in wrangler.jsonc, never pushed as a secret.
   */
  DEV_LOGIN?: string;
  /** "0" or "false" turns IGDB off everywhere. Default on. Read by src/lib/sources/igdb.ts. */
  IGDB_ENABLED?: string;
  /** "0" or "false" turns Hardcover off with the token in place. Default on. Read by src/lib/sources/hardcover.ts. */
  HARDCOVER_ENABLED?: string;
  /** Hardcover requests allowed per UTC day across every route. Optional; src/hardcover.ts has the default (their free plan allows 5,000). */
  HARDCOVER_DAILY_CAP?: string;
  /** Of those, how many the cron's book walk may use a day (`runHardcoverWalkStep`). Default 600. */
  HARDCOVER_WALK_DAILY_CAP?: string;
  /** Cover copies allowed per UTC day (one per cover, ever). Optional; src/covers.ts has the default. */
  DAILY_COVER_CAP?: string;
  /** Where a copied cover is served from, in a card and in a stored record. Unset: the public site. */
  COVER_ORIGIN?: string;
}
