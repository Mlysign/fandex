# The Fandex Worker and D1

_Phase 1 of [app-plan.md](app-plan.md), built 2026-10-04. This is the reference for `worker/`: what
runs there, what it costs, and the rules that are specific to it. The reasons behind the direction
are in app-plan.md; the settled calls are in [decisions.md](decisions.md)._

## What exists

| Thing | Where | Notes |
|---|---|---|
| Worker `fandex-api` | `https://api.fandex.org` (custom domain, 2026-10-23), `https://fandex-api.fandex-worker.workers.dev`, and `https://fandex.org/v1/*` | Free plan. The Android app uses `api.fandex.org` from 0.3.11; older APKs use the workers.dev address, which stays on. ⚠️ `caches.default` does nothing on workers.dev, which is why the custom domain exists: every edge-cached route (game search, browse and facets, shelves, covers) went to the provider on every call from the app. The website's Worker hands `/v1/*` to this one through a service binding ([website.md](website.md)), so a browser on fandex.org calls its own origin. |
| D1 database `fandex` | id `6daba7e4-ea55-4c72-b297-eb92ada8c581`, EU jurisdiction | 110 MB of a 500 MB cap after the seed. Bound as `DB`. |
| D1 database `fandex-raw` | id `13e0e034-f242-4236-89a4-b1face80cfc0`, EU jurisdiction | Bound as `RAW` (2026-12-26). One table, `link_raw`: each link's provider answer, nothing else. Its migrations are `worker/migrations-raw/`. → "Two databases" |
| R2 `fandex-backups` (EU) | bound as `BACKUPS` | `railway/` holds snapshots of the old database, `d1/{day}/` the nightly export. |
| R2 `fandex-covers` (EU) | bound as `COVERS` | Book covers copied from Hardcover (2026-10-17), under `hardcover/{path}`, served at `/v1/cover/hardcover/{path}`. Not exported: every object can be fetched again. R2's free tier is 10 GB, 1 million writes and 10 million reads a month; a cover is 50 to 150 KB, so about 100,000 of them fit. |
| Cloudflare access | Wrangler, by OAuth | Logged in from Nils's machine through his browser. No API token exists, and none should be minted for a session. |

Everything is created with `--jurisdiction eu`. An EU bucket has its own S3 endpoint
(`https://<account>.eu.r2.cloudflarestorage.com`) and every `wrangler r2` command needs
`--jurisdiction eu`, or it answers "bucket not found".

## Two databases

D1 Free holds 500 MB in ONE database (5 GB and ten databases an account) and past it refuses every
write, a rating included. The main one was at 420 MB on 2026-12-26, a third of it the providers'
raw answers, which no client reads. They moved to `fandex-raw` that day (Nils: split, delete nothing): 31,621 texts, each compared before its old copy went. After it: 238 MB and 198 MB.

- **`src/catalog/rawStore.ts` is the only module that knows where a text lives.** `media_links` keeps
  the row, with `raw_data = ''` and the text's length in `raw_size` (migration 0016).
- **No transaction spans two databases, so the text is stored first** and the main batch after it. A
  run cut short leaves a newer text or a text no link names, never a link without one. A failed
  call to `fandex-raw` throws: a missing answer read as an empty one would derive an empty title.
- **A text still in `media_links.raw_data` wins** over the one in `fandex-raw`: a row that has not
  moved, or one a seed, an undo file or a restore put there. The link's next write moves it.
- **SQL that reads inside a text runs in `fandex-raw`, by keys the main database chose** (`pickRaw`):
  the walks, release dates, streaming services. There is no join across the two.
- **A deleted title's texts go by a sweep** (`runRawSweepStep`, ten-minute trigger, 200 a run, a week's
  rest after a lap), since no cascade crosses over. Texts younger than an hour stay.
- **What a page asks of it:** the device's own country is served from `item_doc` and never opens
  `fandex-raw`. Another country, the release dates and the streaming lists do. If it is down, a
  title's page answers with the stored doc.
- Both databases share the account's 5 million reads and 100,000 writes a day. A refresh costs one row write
  more than before.
- ⚠️ **Rolling the Worker back past 2026-12-26** needs the texts back in the main rows first: the old
  code takes `''` for an empty answer. Cloudflare's Time Travel on `fandex` does it for the first
  seven days, at the price of what people wrote since.

## Routes

Public, no session:

| Route | Does |
|---|---|
| `GET /v1/health` | D1 answers (`{ok,time}`, all a stranger gets since 2026-12-07, audit D13). To an admin's Bearer token also today's budget counters (`fetches`, `userWrites`, `hardcover` against Hardcover's 5,000 a day, `covers` copied today) and `openProviderCircuits`: which providers this isolate has stopped asking. ⚠️ Per isolate, so an empty list is no proof a provider is up. Answers `HEAD` too. |
| `GET /v1/catalog/delta?since&after&limit&count` | The scoring pool as a delta, oldest change first. The app's on-device catalog is kept current with this. A device with nothing starts from the website's `/catalog/` files instead ([website.md](website.md)), so a first visit is one call here and not thirty-one. |
| `GET /v1/catalog/baseline` | Which pool titles are the score's baseline (`src/baseline.ts`, 2026-10-26): `{"draw":1,"items":[[id, type, added], …]}`, `added` 1 for a title only the draw put in the pool (the website gives it no page). Kept in `kv` (`baseline_json`, as `etag\nbody`) for six hours; building it reads every baseline row and its item (about 15,000), under `RL_RESOLVE` and 24 builds a day. ETag, so a device that has it gets a 304. `Cache-Control: no-cache`. |
| `GET /v1/catalog/mood-pace` | Every pool title's moods and pace (`src/moodPace.ts`, 2026-12-23): `{"groups":[[pace, moods, [id, …]], …]}`, either half null where it is not known. ETag, kept in `kv` six hours. Behind `RL_RESOLVE`, and 24 builds a day at most. The table is `item_mood_pace` (migration 0014); ingest writes the pace, a walk on the minute trigger fills it once per `PACE_VERSION` (25 titles a run), `scripts/mood-sweep` the moods. → [mood-picker.md](mood-picker.md) |
| `GET /v1/taxonomy` | Tag categories, overrides, both alias tables, franchise overrides, display names, scoring config. ETag. Served from a copy kept in `kv` (`taxonomy`, `taxonomy_etag`): an unchanged device gets a 304 for one row read, where building it reads about 8,300 rows. An admin write keeps it again, the sweep script drops it, and it expires after an hour, which bounds SQL run by hand. When it has expired, one caller claims the rebuild (the etag's expiry moves a minute on, in a statement only one caller can win) and the others answer with the copy that just expired; a failed rebuild lets the claim run out. `Cache-Control: no-cache`. |
| `GET /v1/items/{id}` and `/v1/items/{type}/{slug}` | One item: vector, raw facets, merged detail, and `moodPace` (`{pace, moods}` as stored, or null). `?region=` re-merges for that country. |
| `GET /v1/items/{id}/votes` | How many people said yes and no to each of its tags, and what came of it (`src/votes.ts`). Counts only. 404 while `TAG_VOTES` is not `"1"`. |
| `GET /v1/resolve/{tmdb\|igdb\|openlibrary\|hardcover\|bgg}/{type}/{id}` | The item a provider id maps to. Fetches it from the provider if nobody holds it. Each provider takes only its own types and id shape (`TARGETS` in `catalog/resolve.ts`): an Open Library work is `OL…W`, a BGG or Hardcover id is digits. A Hardcover id is asked at Open Library by its ISBNs first: a work found there is the item, with the Hardcover link attached to it; only a book Open Library has no edition of is created under the Hardcover id ([decisions.md](decisions.md), 2026-10-17). 404 while Hardcover is off. |
| `POST /v1/lookup` | Up to 2,000 provider ids at once: which are held, with each held title's `slug` since 2026-10-17 (one primary-key read each), so a card links `/{type}/{slug}`. Never fetches. A call costs at least 20 units of the daily `lookup_refs` cap (`LOOKUP_MIN_UNITS`), however few refs it carries. A library sync calls this, then `resolve` for the misses. With `"facets": true` (at most 300 refs, since 2026-11-07) each held title also carries its raw facets from `item_doc`, one more primary-key read each (asserted in `routes.test.ts`): the app asks it only for the cards its catalog copy lacks, so a popular title outside the pool is scored as its page is. |
| `GET /v1/shows/{id}/episodes` | Stored seasons and episodes. 404 for an id that is not a show. Edge-cached ten minutes per show (keyed on the id alone); what reaches the database meets `RL_READ`. |
| `GET /v1/browse/games?page[&window=recent]` | Upcoming games, most anticipated first, 40 a page, pages 1 to 10: the Search feed. With `window=recent`, the last sixty days' games, most rated first: Home's trending. Card fields only. Edge-cached six hours per page and day; an empty page is never cached. Measured 2026-10-15: 4 ms CPU on a miss. Reads and writes no D1 row. |
| `GET /v1/facet/games?kind=tag|studio|franchise&q` | A tag's games (theme, keyword or genre containing it), a studio's (company name containing it), or a franchise's (IGDB franchise or collection named exactly that, since 2026-10-17: a game page's "More from" rail), most rated first, 40. The old site's tag query took 4.3 to 4.7 s at IGDB and still does (4.8 s measured), so the answer is edge-cached a week, empty ones included. A failed IGDB call is a 502 and never cached. 4 ms CPU. |
| `GET /v1/search/games?q` | IGDB search. The Twitch secret stays on the Worker. `<` and `>` are dropped from the query: IGDB refuses them, and a refusal counts toward shutting game search for everybody. |
| `GET /v1/features` | Which provider-fed types and sources this Worker can serve: `{"books":true,"boardgames":<BGG_TOKEN set>,"hardcover":<HARDCOVER_TOKEN set and not switched off>,"tagVotes":<TAG_VOTES is "1">}`. The app hides a type answered false. Not cached. |
| `GET /v1/search/{books,boardgames}?q` (books also `&region`) | Open Library search (filtered by `relevantBooks`: every typed word in the title or authors, no summaries or study guides) or BGG search. Card fields, rating on 0-100, authors since 2026-10-17. Edge-cached a day under `CACHE_VERSION` (bump it when what a shelf answers changes); an empty answer is never cached. Board games answer 503 `not-configured` without `BGG_TOKEN`. Rate-limited on `RL_RESOLVE`. **With `HARDCOVER_TOKEN`, Hardcover's search is asked alongside** (two requests since 2026-11-03: the search, then the hits' edition languages by id) and its cards follow Open Library's, less the books Open Library already answered with (the same ISBN-13, or the same title and author: `mergeBookCards` in `src/lib/sources/bookPure.ts`). A Hardcover card carries no votes and no rating (its readers' numbers are theirs) and a cover served by this Worker. Hardcover failing, off, or over its day's budget leaves Open Library's answer as it is; Open Library failing answers Hardcover's alone. **Since 2026-11-21 a translation's title finds the book and a book is one card:** the Open Library search asks for the edition each work matched on (`editions.title`, `editions.language`), which counts as its title for `relevantBooks` ("der weg der könige" finds The Way of Kings); `mergeBookCards` follows sameness through, so a translation filed as its own work folds into the book through Hardcover's ISBNs; and every card is titled for `?region=` (`titleCardsFor`: the country's languages, then English). |
| `GET /v1/browse/{books,boardgames}` | Open Library's weekly trending, or BGG's hot list: Home's and Search's popular books and board games. Fresh six hours, then served stale for up to three days while a fresh list is fetched behind the answer (since 2026-12-05: Open Library takes 2.5 to 6.5 s, Home waited on it, and the key held the day, so the first visit after midnight paid it). Open Library only. |
| `GET /v1/facet/books?kind=tag|person|studio|franchise&q&region` | A subject's, an author's, a publisher's or a series' books: the book half of a tag, person, studio and franchise page. Same caching. A series (`franchise`) also asks Hardcover, which holds every member in order including the ones not out yet: three requests since 2026-11-29 (find the series by search, read ALL its places with a few light fields, then the chosen books in full; `SERIES_HARDCOVER_REQUESTS`), merged the same way. Each card says its place as `seriesPart: {position, kind}` (`main` for a whole number from 1, else `novella`, `short`, `collection` or `side` by Hardcover's book category), and the answer is in reading order: the numbered parts, then what sits between them by position, then the unplaced (`orderSeriesCards`), up to 60. Once Hardcover has placed two books, a card it did not place is left out: Open Library's series search is loose, and beside Mistborn it answered a study of fantasy literature and two box sets. Hardcover files a translation, a limited edition or a box set as a book of its own at the SAME position as the original (twelve members at positions 0.6 to 1.1 for the Kingkiller Chronicle, probed 2026-10-17), so one book per position is kept, the one with the most editions (108 against 1); a compilation with a position or with `details` naming its books ("1-3") is a box set and is dropped (`pickSeriesMembers`). ⚠️ Before 2026-11-29 one query asked forty rows with every field, and a series lists each translation as a row: The Mistborn Saga has 60 rows before book 4, so the answer ended at book 2. Marked duplicates (`canonical_id`) are now left out by the query. Every Hardcover list card needs a cover: a record without one was always one of those copies. ⚠️ Covers come from a folder list (`HARDCOVER_COVER_PATH`); `book_mappings/` joined it 2026-11-29, and until then a book whose cover sat there (The Hero of Ages, The Alloy of Law) read as coverless and was in no list. Two books a series places apart never merge on the title before a colon ("Mistborn: The Final Empire", "Mistborn: Secret History"; `mergeBookCards`). **`kind=author-series`** (2026-11-29) answers an author's series for an author page's rails: `results` is a list of `{name, books}`, best known first, each in reading order with `seriesPart` on every book, up to eight series of forty. Hardcover alone, three requests (`authorSeriesHardcover`): the author by search (the app may only know "j k rowling"; a hit counts when its name folds to the same letters), the author's books with each one's FEATURED series (`pickAuthorSeries`: at least two numbered parts of the author's own, ranked by their edition counts), then every chosen series' places in one query, with light fields only. Left out: an umbrella that holds another chosen series' parts and more (The Cosmere), a series that does not open with parts 1 and 2 (a translation's own numbering), a name in brackets (an edition of another series). ⚠️ A box set is told by its `details` naming several books ("1-3", "1, 8"), never by Hardcover's `compilation` flag, which is wrong both ways (The Shadow Rising is flagged; reading it gave The Wheel of Time a French split volume as part 4). The app sends `v` on these requests (its reading of the answer, ignored here): see docs/app.md. |
| `GET /v1/cover/hardcover/{folder}/{id}/{file}` | A book cover copied from Hardcover, whose rules forbid hot-linking (`src/covers.ts`). The first request fetches it from `assets.hardcover.app`, puts it in R2 `fandex-covers` and counts one against `cover` (1,000 a day); every later one is served from R2, a year in the edge cache, `immutable`. Only Hardcover's own path shape is accepted (a folder, a numeric id, a hashed file name), only an `image/*` under 3 MB is kept, and a new copy is refused while Hardcover is off; a held one still serves. Rate-limited on `RL_RESOLVE`. Answers `HEAD`. |
| `GET /v1/home?month&region` | Home's four months, popular lists and held cards in one answer (`src/home.ts`). |
| `GET /v1/calendar/{YYYY-MM}?region` | With `held`, which of its cards the catalog holds (2026-12-13). The month's popular releases, 40 cards, plus up to 5 of the month's books when the ranking placed none (`BOOK_FLOOR`, 2026-10-18: a book's reach is a tiny bucket, so no book ever placed and Home's Upcoming never showed one). |
| `GET /v1/me/state/votes` · `votes` in `PUT /v1/me/state` (sent alone) and in `/v1/me/state/counts` | Your votes on titles' tags (migration 0015). 100 a day per account, 2,500 together, in a budget of their own. The rule is `SETTLE_SQL`; a result waits in `item_corrections` and the minute trigger derives the title again. `GET` and `PUT /v1/admin/corrections` list the results and settle a tag by hand. → [community-votes.md](community-votes.md) |
| `GET /v1/me/state/follows` · `follows` in `PUT /v1/me/state` and in `/v1/me/state/counts` | What you follow or avoid (`user_facet_follows`, migration 0007): a tag, person, studio or franchise by the score's facet id, with a mode and a label. The device syncs it like hidden titles; the score's pull axis reads it (`docs/fandex-score.md` §3.7). Counted live in `counts` (a handful of rows), not among the kept counts. |
| `PUT /v1/me/score-report` | The score's goalpost (`score_report`, migration 0006, `src/scoreReport.ts`): per medium, twelve counts of (rating − score ÷ 10) and per band (high, usual, low; the column is still named `labels`) how many rated titles the score put there and how many were an 8 or more. `SCORE_VERSION` 3 since 2026-10-27. A device sends it about once a day (`lib/ScoreProvider.tsx`); one row per medium per user, replaced. Behind the write limiter and the account's share of the day's writes. No title and no rating is in it; the privacy policy says so. |
| `GET /v1/admin/users/{id}` | One account for `/dev/account` (`accountDetail`, `admin.ts`, 2026-12-07): names per provider, country, settings, counts and average rating per type, ratings by whole point, adds and ratings per week (12 weeks), episodes, hidden, follows, and the facets of its rated titles (`item_doc.facets` through `json_each`, aliased `fkind`/`fkey` because `json_each` has its own `key`). That account's rows only, never kept in `kv`. Admin only (404 otherwise). The privacy policy says the operator can see this. |
| `GET /v1/admin/score` | Every user's score report summed, per medium and in all, for `/dev/score`. Sums in SQL over `json_each`; rows read are users × media at most. Admin only (404 otherwise). |
| `GET /v1/catalog/season-premieres?month=YYYY-MM` | Every stored season after the first that starts that month (`show_seasons`, through `idx_show_seasons_air`, migration 0009: 8 rows read for November 2026 against 5,829 without it). The same for everybody; the device keeps the shows you are caught up on. |
| `POST /v1/catalog/release-dates` | `{region, ids}`, up to 200 item ids: the films among them whose date in that country differs from the catalog's one date. The calendar places your own films with it. Behind `RL_READ` and a daily cap in films asked about (`date_films`, `DAILY_DATES_CAP`, 200,000; 503 `budget-exhausted` past it). |

A real route asked with the wrong method answers 405 with an `Allow` header (the `PUBLIC_ROUTES`
table in `src/index.ts`); an address that is no route at all stays 404.

Sign-in: `POST /v1/auth/google {idToken, nonce}`, `POST /v1/auth/trakt {accessToken}`,
`POST /v1/auth/discord {accessToken}` (since 2026-10-17: Discord's `/oauth2/@me` must name our `DISCORD_CLIENT_ID` as the application; no client secret),
`POST /v1/auth/steam {params, secret}` (since 2026-11-22, below: connect only), `POST /v1/auth/review {username, password}` ("The reviewer login" below), `POST /v1/auth/merge {mergeToken, resolution}`, `POST /v1/auth/logout` (bumps `session_epoch`: every
device signs out; what "Sign out everywhere" and apps before 0.3.15 send) and
`POST /v1/auth/logout?scope=device` (since 2026-10-23: clears this browser's cookie only; the app's
"Sign out"). A token a device forgot stays valid until it expires, 30 days.
A route that answers GET answers HEAD the same, without the body (2026-10-23).

### The reviewer login

`POST /v1/auth/review {username, password}` opens ONE demo account for the app stores' reviewers
(`src/reviewLogin.ts`, 2026-12-26). Google wants a login that is reusable, works from anywhere and
asks for no code, and no real way in does that: Trakt mails a code since 2026. The page is
`/auth/review` in the app and on the website (`mobile/src/app/auth/review.tsx`), linked from nowhere.

- **On and off:** `npx wrangler secret put REVIEW_PASSWORD` in `worker/`, typed by Nils, 16 characters
  or more. `npx wrangler secret delete REVIEW_PASSWORD` switches it off: the route is a 404 and
  sessions it gave out stop working. The username is `fandex-review`, public in the source.
- **Shared and self-healing.** Each sign-in makes the account again if a reviewer deleted it and puts
  back the demo titles it has no row for (`DEMO_TITLES`, by slug, through `applyStateWrite` and its
  budgets). Existing rows are left as they are.
- **Closed to the outside:** connecting a provider and voting answer 403 `demo-account`, and its score
  report is dropped. A new route that lets one account affect others asks `isReviewUser` too.
- Wrong guesses meet `RL_AUTH` (ten a minute per address) and write nothing. No daily cap: a stranger
  could spend it and lock the reviewer out.

### The test accounts (a developer's machine only)

`POST /v1/dev/login {account?}` signs in as one of three fixed accounts, `smoketest` (the default),
`plain` or `third`, creating it on first use (`src/devLogin.ts`), when the answer's `outcome` is `created` as a real first sign-in's is (since 2026-11-07, so the app's first-run windows can be tried; delete the account in Settings to see them again). `third` signs in "with Discord"
so it can be joined to the others: `{account, connect: true}` with a session adds that account's way
in to the signed-in one through the real `signIn()`, which is how joining accounts is tried here. It exists so a rating, a hide, a changed
setting, a download or a deleted account can be tried without touching a real one. Their identity
is `google` with a made-up id, so they hold no Trakt and nothing they do leaves the machine.

Two gates, and both must hold or the route is a 404:

1. `DEV_LOGIN` is `"1"`. ⚠️ **It lives in `worker/.dev.vars` and nowhere else.** `wrangler dev`
   reads that file and `wrangler deploy` never does. It must never be a `vars` entry in
   `wrangler.jsonc` and never be pushed as a secret; `push-secrets.mjs` does not know the name.
2. The request's host is `localhost`, `127.0.0.1` or `[::1]`. Checked on both live hosts on
   2026-10-11, with and without a forged `Host` header: 404 and 403, never a session.

`node worker/scripts/dev-stack.mjs` prepares everything: `.dev.vars` (the flag, the first test
account as the only admin, a session secret of this machine's own, the provider keys copied from
`.env` with names and lengths printed and never a value), the migrations on the LOCAL D1, and the
catalog from `data/d1-seed` without the files that hold anybody's library. Then `npm run dev:local`
here and `npm run web:local` in `mobile/`, or the launch configurations `worker-local` and
`app-web-local`, and "Test account" on a sign-in card. The app shows that button only when its API
address is a loopback one (`LOCAL_API` in `mobile/src/lib/config.ts`).

⚠️ **The test pool reads `.dev.vars` too.** After `dev-stack.mjs` has run, every test's `env`
carries `DEV_LOGIN=1`. A test of what a deployed Worker does must build its own environment
(`{ ...env, DEV_LOGIN: undefined }`), or it passes in CI and fails here.

Your rows, session required: `GET /v1/me`, `PUT /v1/me/prefs`,
`GET /v1/me/state/{items|episodes|hidden|counts}`, `PUT /v1/me/state`, `GET /v1/me/export`,
`DELETE /v1/me`, `DELETE /v1/me/identities/{provider}`, `GET /v1/me/steam`. Since 2026-11-22 every
signed-in GET meets `RL_READ` per account (the paged item and episode pulls keep their own key),
`PUT /v1/me/prefs` meets `RL_WRITE` and spends one unit of the account's share of the day's
writes, and `GET /v1/me/export` is ten a day per account (`export:{userId}`, 429 past it).

**Steam** (2026-10-23, `src/steam.ts`): `GET /v1/me/steam` reads the account's owned games and
wishlist from the Steam Web API with the Worker's `STEAM_API_KEY` (a Web API key may never ship
in the app) and answers `{library:[{appid,playtime,lastPlayed}], wishlist:[{appid,addedAt}]}`.
Whole or an error: either Steam call failing is a 502, and a **private profile** (no `games` in
Steam's answer) is a 409 `steam-private`, never an empty library, because the device deletes what
the answer leaves out. Rate-limited per account, `spend("steam", …)` per call pair.
`GET /v1/resolve/steam/game/{appid}` answers a Steam app with the IGDB game IGDB's
`external_games` maps it to, and keeps the app id in `provider_aliases`; an app IGDB has no game
for is a 404.

`GET /v1/catalog/platforms?region=` lists, for every pool title, the game platforms or the
streaming services of one country, as names. Built once a day per country and kept in `kv`
(`platforms:games`, `platforms:streaming:{REGION}`), so a request after the first is two row reads.
A build is under a second. **Measured on live D1 on 2026-10-11: 5,800 rows read for the games and
13,853 for one country's streaming** (an earlier "about 5,000" here was the first version of the
query). The same answer with the item page's last fallback step (any country TMDB lists) read
179,000, which is why that step is left out. A build meets the rate limiter and a cap of 40 a day,
so the most a day of builds can read is about 560,000 rows; reading a built one meets neither.

**A film has one date in the catalog and another per country.** The catalog's date (`media_items`,
the vector, every list on a device) is TMDB's worldwide one. A country's date is picked by
`pickRegionalReleaseDate` in `src/lib/sources/normalize.ts`: the earliest cinema date, limited or
wide, then digital, then a premiere. That is the date TMDB's regional discover answers with, so the
calendar's popular cards, the item page (`?region=`) and `release-dates` agree. Checked on the live
Worker 2026-10-10: 12 of 12 held calendar films for Germany and 12 of 12 for the US. ⚠️ All three
must go through that one function. Before it, the item page took the earliest date of any kind and
showed a festival screening as the release (7 of 48 German calendar films). Of 200 pool films, 136
have a German date that is not the catalog's, so the lists are a day or more off for most films;
whether they should follow the country is an open question in TASKS.md.

⚠️ **`release-dates` took the API down on its first day (2026-10-10).** Its join, left to the
planner, read every TMDB link in the catalog on each call: 110,394 rows a call and 3.86 million in
35 calls, which with the day's other traffic passed D1's 5 million. Every query then failed until
midnight UTC. The query now names its join order and its index (`RELEASE_DATES_SQL`), and a test
holds the plan and the count. **Measured on live D1 on 2026-10-11: 438 rows for 50 films with DE,
975 with a country none of them lists**, so 9 to 20 rows a film (the country's place in TMDB's list
is what varies; the local D1 said four) and at most about 3,900 for a full call of 200.

`POST /v1/t/pv` is the pageview beacon (`src/telemetry.ts`): `{path, ref}` from a page on fandex.org. It keeps a
daily total per kind of page, signed in or not, and per class of referrer, and nothing that identifies anybody.
A request that is not a browser on our own origin (by `Origin` or `Sec-Fetch-Site`, then by user agent, then from a data-centre network by `cf.asn`, `DATA_CENTER_ASNS`) is counted
only as a crawler turned away. The page sends the beacon only after a touch, click, key, mouse move or wheel (since 2026-12-06), and anonymous views up to 2026-12-06 are left out of every figure, signed-in views kept (`ANON_TRUSTED_FROM_DAY`). Views are gathered in the isolate and written together (below), capped at 5,000 views a day
(`DAILY_PAGEVIEW_CAP`), and it answers 200 whatever it decided. ⚠️ The privacy policy's "Usage statistics" section
describes exactly this. Change one and the other is wrong.

**Usage counters** (`src/usage.ts`, migration `0010_usage_daily.sql`, 2026-11-22), **ON since
2026-11-29**: `USAGE_COUNTERS` is `"1"`, set as a secret (`wrangler secret put`) after the privacy
text Nils approved was published, so `wrangler secret delete USAGE_COUNTERS` switches them off
without a deploy. `usage_daily` is
`(day, key, n)`, a `WITHOUT ROWID` table with no user id and no device id, so erasure and export
have nothing to find in it and it never gets such a column. A count waits in the isolate and is
written with the others at most every 30 seconds, against its own daily budget `usage`
(`DAILY_USAGE_CAP`, 3,000 row writes). Over it the counts are dropped. The server counts accounts
active per day and per ISO week, signups and links per provider, a signup week's return, the kind
of each `/v1` request (`req:<kind>`), and a failure (5xx or 429) both by status (`err:502`) and by the kind that failed (`fail:<kind>`, since 2026-12-06; `fail:resolve` and `fail:cover` are providers not answering). `POST /v1/t/usage` takes the
app's batch (`{counts:{key:n}}`) with no session read. Only keys in `APP_COUNT_KEYS` are kept and
one batch adds at most 200 to a count. It answers 200 whatever it decided, and is limited on
`RL_WRITE` per address. `GET /v1/admin/usage?days=` (admin, 7 to 90 days) returns the counters
plus three figures worked out from rows the accounts already hold: the media-type mix, each
signup week's share with five ratings in seven days, and first entries in a new media type.

**The Worker counts what it spends of Cloudflare's daily limits, by requestor** (`src/load.ts`,
migration `0011_load_daily.sql`, 2026-12-13). The database an entry point hands on is wrapped
(`meteredDb`), so every query's `rows_read` and `rows_written` are added to a tally for `cron`,
`build` (the site build, by its User-Agent `fandex-build`), `user` (a request with a sign-in
token: the data-fetch grammar's User and App together, which no request tells apart) or `other`
(no token). Tallies are written at most every five minutes, one row per requestor, at most 2,000
times a day each (`MAX_FLUSHES_PER_DAY`), and kept 90 days. An evicted isolate loses up to five
minutes, so a day can read slightly under Cloudflare's own figure. `GET /v1/admin/load?days=`
(admin, read fresh) returns the rows and the three limits; the App page draws them. Days before
2026-12-13 are Cloudflare's own daily totals (`who = 'past'`, loaded once from its GraphQL
analytics, which keeps 31 days and names no requestor).

**The database's size is recorded once a day** (`recordDbSize` in `load.ts`, from the
housekeeping step, migration `0012_db_size_daily.sql`, 2026-12-13): what D1 reports, plus the bytes
in `media_links.raw_data` and in `item_doc`, which were 122 MB and 73 MB of 268 MB that day, and
since migration 0016 the size of `fandex-raw`. The two sums read every row of both tables, 28,375 rows and under half a second, so nothing else may call
it. D1 has no `dbstat`, so a size per table cannot be asked for. The same route answers it as
`size`, against 500 MB (`DB_SIZE_LIMIT_BYTES`).

**`GET /v1/admin/users` and `GET /v1/admin/usage` answer from a copy kept for an hour** (`keptAdminAnswer`
in `index.ts`, `kv` keys `admin:*`, since 2026-11-22), and deleting an account removes the copies.

⚠️ `GET /v1/admin/users` groups every row of `user_item_state` several times over. **Measured on live D1 on 2026-10-11:
30,597 rows read per view** with one account of 2,484 state rows, so about twelve rows read per state row, and it grows
with every account. 160 views would spend the day. Fine for one admin and one account; before there are more accounts it
needs one pass over the table instead of four, or an answer kept in `kv`. Keep the page off any timer.

Admin, session required and the user id in `ADMIN_USER_IDS`, 404 otherwise: `GET /v1/admin/analytics`, `GET /v1/admin/usage`, `GET /v1/admin/users`,
`PUT /v1/admin/scoring`, `PUT`, `POST` and `DELETE /v1/admin/categories[/{id}]`, `POST` and `DELETE`
on `/v1/admin/tag-overrides`, `/v1/admin/tag-aliases`, `/v1/admin/ip-aliases`, `/v1/admin/ip-overrides`
and `/v1/admin/labels`, and `GET`, `POST` and `DELETE /v1/admin/suggestions/dismissed`: the Review section's
proposals somebody said no to (`taxonomy_suggestion_dismissed`, migration 0003, one row write a denial), answered
as the whole list of `[kind, ref]`. The proposals themselves are worked out on the device and stored nowhere.
Every other write answers with the taxonomy as stored. An alias is stored flat:
the target is resolved to its own canonical first and whatever pointed at the alias is re-pointed.
A franchise attach by name goes through `ipKey` and then through the bundles. `/v1/me` carries `admin: true` for an admin.

`DELETE /v1/me/identities/{provider}` removes one way of signing in and the wishlist and library
rows that came from it (episode rows stay, as on the site). It refuses the last identity with
`409 only-login`. It ends every session and answers with a new token, minted from an identity that
is still there, so the caller stays signed in. The rows it deletes are charged to the day's
`user_writes` budget before anything is deleted.

A session is a JWT. The app sends it as `Authorization: Bearer`; a browser on an allowed origin
also gets it as an `HttpOnly` cookie. **Only a Bearer token acts for a user** (`actingSession` in
`index.ts`, audit 2026-11-22): sign-in, merge, `/v1/me/*` and the admin routes read it and nothing
else. The cookie is read for two things, the pageview beacon (signed in or not) and logout.
Every client sends the Bearer token on every call (`mobile/src/lib/api.ts`). A state-changing
request on a cookie session must carry an `Origin` we serve.

**Connecting Steam** (`POST /v1/auth/steam`, `connectSteam` in `index.ts`, 2026-11-22). Steam is
a connection and never a way in: with no Bearer session the answer is 401 before Steam is asked
anything, so no account can be created from it. Which account gets the identity is decided by the
session, as for every provider, and an identity another account owns goes through the merge rules.
Steam signs people in with OpenID 2.0. The client sends the `openid.*` values Steam put on our
return page, with a `secret`; `verifySteamOpenId` (`auth/verify.ts`) checks the answer names
Steam's endpoint and a SteamID64, that `claimed_id` and `identity` agree, that the fields that
matter are in the signed list, that `return_to` is `/auth/steam` on an origin in `ALLOWED_ORIGINS`
and that its `state` is the SHA-256 of the `secret` (a phone's `state` starts `app.`). The nonce
must be under five minutes old. Then it asks Steam `check_authentication` and takes only a whole
line `is_valid:true`. A used answer is remembered ten minutes in `kv` (`steam-answer:…`, written
only after Steam has confirmed it). The Worker holds no state for the flow. The identity is the
SteamID64; the profile name comes from `GetPlayerSummaries` for one unit of the `steam` budget,
and a failure there never fails the connect. Rate-limited on `RL_AUTH`. An account holds one
identity per provider (a second one answers `provider-taken`), and Steam can never be the last
one (`409 only-login` on removal).

## What it reuses

Sixteen of the site's modules run in the Worker unchanged, imported from `../src/lib`: the
normalisers, the projection, the merge, the facet extraction, the tag categoriser, the slug rules,
the HTTP helper with its circuit breaker, the TMDB and IGDB clients, the month feed and its
ranking. None of them imports `@/lib/db`.

`node worker/scripts/verify-derive.mjs <snapshot.db>` proves the port: it derives every pool item
with the Worker's code and compares the result byte for byte with what the site stored. On the
2026-10-04 snapshot, 4,506 of 4,507 were identical. The one that differed was the site's own cache
being behind (a vote count that changed without changing the blob's length).

Two things were split out of the site for this, with no behaviour change there:
`src/lib/matcherPure.ts` (cross ids and the raw-data merge, out of `matcher.ts`) and
`setIgdbTokenStore` in `sources/igdb.ts` (so every isolate shares one Twitch token through D1).
`httpFetch` now returns `HttpResponse`, a `Response` whose `json()` is typed `any`, because the
Workers runtime types it `unknown`.

## Limits, and what was measured against them

Free plan, read 2026-10-04: 100,000 requests a day, **10 ms of CPU per request and per cron run**,
50 subrequests and 50 D1 queries per invocation, 100 bound parameters per statement, 100 KB per
statement, 2 MB per value. D1: 500 MB per database, 5 million rows read a day, **100,000 rows
written a day**, and past either daily figure every query fails until midnight UTC.

**Row writes are the scarce thing.** Every index a write touches is one more row written. The
schema is built around that: a natural key is the primary key of a `WITHOUT ROWID` table (one
write) where the site had a uuid plus a `UNIQUE` index (three). The seed's cost was predicted at
79,770 writes and D1 reported 79,770.

| What | Row writes |
|---|--:|
| A new catalog item | about 12 |
| A re-sync of an existing item | 3, plus any cross id that changed |
| One user state row | 1 |
| A calendar month | 1 |
| Each `spend()` on a budget | 1 |

Five budgets stop a stranger spending the day's writes, or a provider's day: `fetch` (new titles,
500 a day since 2026-12-08; the busiest real day was 176), `user_writes` (40,000 rows a day across everyone), `calendar` (150 month builds a
day), `hardcover` (requests to Hardcover, 4,000 a day of the 5,000 their free plan allows, one
per top-level query field; `HARDCOVER_DAILY_CAP`) and `cover` (covers copied from Hardcover,
1,000 a day; `DAILY_COVER_CAP`). They live in `daily_budget` and are read at call time. Over the
Hardcover budget, a book route answers Open Library's half alone and says nothing. The cron's
Hardcover walk also counts each request against `hardcover_walk` (600 a day,
`HARDCOVER_WALK_DAILY_CAP`), so it can never spend what search and the calendar need. Hardcover's budget is spent on `resolve`
too (`spendHardcover`): with it gone a Hardcover resolve answers nothing, as the shelves do.

More limits, all since the audit of 2026-11-22. Each is a plain fact about the route:

| What | Limit |
|---|---|
| A merge of two accounts (`mergeCharge`, `auth/signin.ts`) | 40 a day across everybody (`merges`), 3 a day into one account (`merges:{id}`), and its rows come out of the shared `user_writes` cap. Past any of them: 503 `budget-exhausted` (`MergesExhausted`) and nothing has moved. |
| A save (`PUT /v1/me/state`) | Rows, plus one more unit per 200 characters of review text (`REVIEW_CHARS_PER_UNIT`, `me.ts`). |
| A lookup call | At least 20 units of `lookup_refs`. |
| Release dates | `date_films`, 200,000 films a day (`DAILY_DATES_CAP`). |
| Exports | 10 a day per account. |
| Usage counters | `usage`, 3,000 row writes a day (`DAILY_USAGE_CAP`), and they are off. |
| Signed-in reads (D2, 2026-12-08) | `user_reads:{id}`, 200,000 rows a day per account (`DAILY_USER_READ_CAP_PER_USER`): every state read and the export are charged what they return. Past it: 429 `read-budget-exhausted` until the UTC day turns. The largest library (2,832 titles, 13,596 episodes) reads about 17,000 rows a full pull. |
| Callers with no account (D9, 2026-12-08) | May take half (`ANON_SHARE`) of `lookup_refs`, `fetch`, `delta_pages`, `date_films`, `calendar` and `hardcover`, counted also in `{kind}:anon` (`spendShared`, `spendSoftShared` in `budget.ts`). The rest of the day is the accounts' and the cron's. |
| New titles into the pool (D11, 2026-12-08) | `promotions:{id}`, 5,000 a day per account (`DAILY_PROMOTIONS_PER_USER`). Past it the rows still save; the titles stay out of the pool until a later write names them. A refused charge is given back (`spendOrGiveBack`). |
| An account's own day counters | `user_writes:{id}`, `small_saves:{id}`, `export:{id}`, `merges:{id}`, `user_reads:{id}` and `promotions:{id}` in `daily_budget` carry the account's id, so erasure and a merge delete them (`accountBudgetKinds`, `account.ts`). |

**CPU, measured on the live Worker with `wrangler tail`:**

| Request | CPU |
|---|--:|
| Item detail, lookup, state read, stored calendar month | 1 to 4 ms |
| Release dates for 200 films | 0 to 2 ms |
| Catalog delta, 150 rows | 3 ms |
| Catalog delta, 200 rows | 5 to 8 ms |
| Resolve that fetches from TMDB or IGDB | 4 to 7 ms warm, up to 19 ms on a fresh isolate |
| Calendar month build | 4 to 5 ms warm, up to 20 ms on a fresh isolate |

⚠️ **The fetch paths run past 10 ms on a cold isolate.** Cloudflare tolerates a Worker that goes
over infrequently and terminates one that does it consistently (error 1102). In about fifty
requests none was terminated. The reads, which are nearly all the traffic, are far inside the
limit. If 1102 ever shows up in the logs, the answer is Workers Paid at $5 a month, which lifts
the limit to 30 seconds; the plan already names that as the fallback for the website. ⚠️ Nils decided
on 2026-11-22 that hosting stays on the free plan, so a limit hit is met with a switch or a lower
cap, never by buying the limit back.

The read paths stay cheap because **nothing is parsed on a read**. An item's vector, facets and
merged detail are serialised when the row is written, and a read splices those strings into the
response. Lists are aggregated to JSON inside SQLite.

## Rules specific to the Worker

Each of these is a way the Worker differs from the site, and each has a test.

- **The open routes that read many rows have a limiter and a daily cap** (2026-10-23,
  `test/hardening.test.ts`). `POST /v1/lookup` takes up to 2,000 refs with no sign-in and
  `GET /v1/catalog/delta` up to ~400 rows a page; both sit behind `RL_READ` (120 a minute per IP,
  an IPv6 caller keyed by its /64) and `spend()` (`DAILY_LOOKUP_CAP` 300,000 refs,
  `DAILY_DELTA_CAP` 4,000 pages), together under half of D1's 5M reads. A signed-in state page is
  limited per user. A refused budget is remembered in the isolate, so a burst past a cap costs
  no row writes. **One account's share of the day's state writes** is
  `DAILY_USER_WRITE_CAP_PER_USER` (15,000 of the shared 40,000). **A small save has a budget of its
  own** (since 2026-11-22, `me.ts`): a state write of at most 10 units (`SMALL_SAVE_MAX_UNITS`: a
  rating, a tick, a hide, a follow) spends `DAILY_SMALL_SAVES_CAP` (15,000 units a day for
  everybody) and `DAILY_SMALL_SAVES_PER_USER` (1,000), never the import budget, so a day of big
  imports cannot stop ratings. `/v1/health` reports both, to an admin, as `userWrites` and `smallSaves`.
- **A cap on READS is counted in the isolate** (`spendSoft` in `budget.ts`, since 2026-11-22): the
  delta pages, the lookup refs and the release-dates films. The count is written at most every
  30 seconds, one row for all the calls in between, so the cap can run over by what the isolates
  took in since their last write. Anything that writes rows or calls a provider stays on `spend`.
  A lookup and a release-dates call each cost at least 20 units.
- **Three switches for a day the budgets cannot carry** (read at call time, set with
  `wrangler secret put`, no deploy): `SIGNUPS_OFF=1` refuses NEW accounts with 503
  `signups-closed` while everybody who has one signs in and connects as before,
  `DAILY_FETCH_CAP` is no longer in `vars`, so it is set like every other cap, and
  `WALKS_OFF=1` parks every cron walk and refresh of the catalog (`walksOff` in `cron.ts`):
  the every-minute trigger does nothing, the ten-minute one keeps the backup, housekeeping
  and the calendar. Each walk keeps its cursor, so deleting the secret resumes it.
- **Page views are gathered in the isolate** (`telemetry.ts`, since 2026-11-29) and written ten
  seconds after the first one, one row per kind of page. The Traffic page writes what is
  waiting before it reads.
- **A provider id that answered as another is kept in `provider_aliases`** (migration 0004): an
  Open Library work merged into another, a Hardcover duplicate, an IGDB port opened as its main
  game. Resolve writes it, and resolve and lookup read it, so a library sync stops fetching it.
- **A link write is guarded against a second writer** (`writeLinkAndRederive` in
  `catalog/ingest.ts`): the write batch opens with a statement that fails it when the item's
  links moved since they were read, and the read and derive run again (three tries).
- **Covers are checked by their bytes** (JPEG, PNG, WebP) and served with a sandbox CSP; the
  `users/` folder (member uploads) is refused.
- **Sign-in:** a Trakt identity is keyed on Trakt's `ids.uuid` from `/users/settings`, and a row
  still keyed by username moves to it on its owner's next sign-in. A join that would fold away an
  account holding any titles always answers `merge-required`, overlap or not.
- **Taxonomy rows say who made them** (migration 0005): `source` is `'hand'` on every admin
  write and by default, `'sweep'` on the weekly sweep's inserts, and the sweep's undo deletes
  only `'sweep'` rows carrying its run's stamp.
- **A projection bump is walked by the cron** (`runProjectionRefreshStep`): v4 (2026-10-23) keeps
  every TMDB writer job (`src/lib/crewJobs.ts`), and the TMDB links stored before it are refetched
  four a run in key order until `kv` `tmdb_projection_cursor` reads `done:4`. A future bump that
  changes what TMDB blobs keep needs only the version raised: the cursor carries its version, so
  the walk starts over by itself.
- **`wrangler dev` sends every request under the first `routes` host** (`api.fandex.org`), which
  the test login's loopback gate refuses; `npm run dev:local` passes `--local-upstream
  localhost:8787` for that reason.
- **The cron's housekeeping** drops `daily_budget` rows older than 30 days and calendar months
  outside what a request may ask for, once a UTC day. Since 2026-12-08 (audit D10) it also drops
  up to 100 browsed titles (`browsed = 1`) that nobody fetched or refreshed for 90 days and that
  no account holds, hid or watched an episode of, nor the baseline nor an IP override names; their
  links, doc and seasons go by cascade. It reads every title once (11,708 rows read, measured
  live). It records the database's size in `kv` (`db_size_bytes`, shown to an admin as `dbBytes`
  on `/v1/health`) and logs `db_size_high` past 400 MB. 267 MB on 2026-12-13; D1 Free holds 500 MB in one database (5 GB is the account's total). A failed TMDB refresh no longer moves
  `last_synced` (the stored copy's age, which TMDB's six-month cap counts from); the link is set
  aside in `kv` for a week instead, and a failure past 180 days logs `tmdb_retention_overdue`.

- **D1 has no interactive transaction.** A read followed by a write is two round trips. The guard
  is the schema: creating an item is one batch whose link insert is a plain `INSERT` on the
  provider identity, so of two requests resolving the same new title one batch commits and the
  other re-reads. `db.batch()` is atomic; use it for anything that must apply whole.
- **A user_id column is what makes a table personal**, as on the site. `userScopedTables()` reads
  it out of the `CREATE TABLE` text, because D1 refuses `pragma_table_info()` as a table function.
  Erasure and merge both use that list. A catalog table must never have the column.
- **No provider token is stored.** `user_identities` has no token column. The Trakt token a client
  sends to sign in is used for one request to Trakt and dropped.
- **The Google ID token's audience is pinned to our client id.** Without that, a token a user gave
  any other site would sign that site's operator into their Fandex account.
- **A Google ID token is accepted only with the secret behind its nonce** (2026-10-11). The token
  comes back from Google in the browser's address and is good for an hour, so on its own it proves
  too little. The client makes a secret, has Google write its SHA-256 into the token, and sends
  both; `verifyGoogleIdToken` refuses a token without a matching one, and the route answers 400
  when no nonce is sent at all. Do not make the argument optional: `publish.mjs` reads that 400 as
  "this API checks the nonce" before it publishes a Google button.
- **The prune invariant lives on the client.** `PUT /v1/me/state` takes explicit upserts and
  explicit deletes and never infers one from the other. There is no "replace everything from
  source X" call, on purpose.
- **A resolved title is not in the pool.** `/v1/resolve` creates rows with `browsed = 1`. Writing
  state for a title promotes it to `browsed = 0` and bumps `updated_at`, which is what carries it
  to every device on the next delta sync.
- **The delta cursor is `(updated_at, id)` as a row value**, not `a > ? OR (a = ? AND b > ?)`. Only
  the row-value form is a range seek on the partial index; the other reads the whole pool on every
  sync, and D1 bills each row. A final page hands back a cursor a few seconds in the past so a
  write in the same second is not skipped.
- **Two counts are kept, and whatever changes what they count drops them** (`src/keptCounts.ts`,
  migration 0002). A device asks for its state counts before every pull and for the pool's size at
  the end of every catalog sync, nearly always to hear "nothing changed". Counting each time read
  14,899 and 4,561 rows a call (2026-10-10: 1.33 million and 611,000 in the day). Now each is
  counted once and kept: the state counts on the user's row (`counted_items`, `counted_episodes`,
  `counted_hidden`, as `count:newest`, NULL for "count again"), the pool's size in `kv` under
  `pool_count` with a day's expiry. Measured on the local D1 at the real sizes: **1 row** for an
  ask when nothing changed; 14,896 for the first ask after all three tables changed, 12,414 after
  one episode is ticked; 4,563 for the first sync after the pool changed. A device is sent the
  same numbers as before, because a kept number is always one the old COUNT produced.
  - The drop rides in the writer's own batch. A state write adds at most one row write (none if
    the count was already dropped) and, when a pool count is kept, a look-up of 3 rows per title
    written to ask whether the write will promote one (6,001 rows for 2,000 titles, the same as
    the promotion itself).
  - ⚠️ **A statement that writes `user_item_state`, `user_episode_state`, `user_hidden_items`, or
    that puts a title into the pool or takes one out, must drop the count in the same batch.**
    `test/keptCounts.test.ts` lists every such statement in `src/` and fails on a new one.
  - ⚠️ **The pool's size must never be answered too low.** A device holding more titles than the
    number it is given throws its catalog away and downloads it again, on every sync while the
    number stays low. An addition that forgets `DROP_POOL_COUNT_SQL` is that bug.
  - ⚠️ **The same goes for SQL run by hand**, and for a rollback: the old code writes without
    dropping. After either, run `UPDATE users SET counted_items = NULL, counted_episodes = NULL,
    counted_hidden = NULL` and `DELETE FROM kv WHERE key = 'pool_count'`. Both are safe at any time
    and cost one recount each.
  - Not triggers, though a trigger could not be forgotten: D1 reports a trigger's row changes as
    the changes of the statement that fired it (an upsert of two rows reported three), and the
    state write tells the client what it applied and skipped from that number. A test pins it.
  - The count is asked for on the LAST page of a sync only, and always was (`done && withCount`).
    For a device that is up to date the first page is the last, so asking on the first page only
    would have saved nothing: the 134 counts on 2026-10-10 were 134 syncs, not 134 pages.
- **The cron is a state machine.** One trigger, every ten minutes, a few steps each run, cursors
  in the `kv` table. Four jobs: the nightly export to R2, the TMDB refresh (links older than 150
  days, inside TMDB's six-month cap), the upcoming refresh, one calendar month; plus the one-off
  walks below (the projection, Steam's tags, Wikidata's people, the re-derive),
  which park for good when done. IGDB is not refreshed on a timer; its retention question is open.
- **Every source is kept fresh since 2026-11-29** (`src/freshness.ts`, Nils: "I expect that the data
  is occasionally updated"), for every source `fetchFromProvider` can fetch (`REFETCH_SOURCES`:
  TMDB, IGDB, Open Library, Hardcover, BGG; a source added to `TARGETS` joins with no other change).
  Steam, RAWG, Trakt and IMDb links are seed data with no detail fetch and are not refreshed. A
  refresh is merged over the stored record (`mergeRawData`, shallow), so what other walks added
  and the provider does not send is kept (a game's `wikidata`, `collections`). **A game's Steam
  tags are asked for again in the same refresh** (`freshSteamTags`: the app id from the fresh IGDB
  websites, else the stored `steamAppId`, else a Steam link; one `GetItems` call, the tag list
  shared with the Steam walk under `steam_tag_map`) and ride in the same write. No key, no Steam
  page, or Steam not answering leaves the stored tags as they were.
  Three jobs, each capped per run, a failure never moving `last_synced` (three days on `refresh_skip`):
  **upcoming** (ten-minute trigger, the TMDB refresh's leftover slots): a pool title not out yet or
  out in the last 30 days, daily from 90 days before its date, once more on the day itself (first in
  the queue), weekly further out, monthly undated. Its list is collected once a day (`upcoming_set`,
  12,610 rows read measured) and each run reads only those rows. **The sweep** (every-minute
  trigger, one fetch a run): every pool link once 90 days old, walked one source at a time in key
  order, 40 a run (80 rows read measured; a list of sources made the planner read 940), resting six
  hours after a lap with nothing due. **On view** (`noteItemViewed`, after the item read answers):
  a link 30 days old is queued (`view_refresh_queue`, 100 at most, `spend('view_refresh')` 300 a
  day, `DAILY_VIEW_REFRESH_CAP`), and the every-minute trigger fetches one a run; about 10 rows read
  a view. Priced 2026-11-29 on the live pool: about 180 upcoming links and 12,300 fetchable ones,
  so about 55 upcoming and 140 sweep fetches a day, under 2,500 row writes. The text below is the
  TMDB-only upcoming job this replaced.
- **A pool title that is not out yet is refetched daily when near and weekly when far**
  (`runUpcomingRefreshStep`, now in `src/freshness.ts` for every source). Near is from 30 days after its date to 90 days before it; far is
  later than that or undated. Measured 2026-10-10: 63 such titles of 1,674 TMDB links, 11 of them
  near, so about 18 fetches and 55 row writes a day, and one scan of 1,741 rows read when it looks.
  A run fetches two titles at most across both refreshes, the 150-day one first, so 288 a day is
  the ceiling and past it the cadence stretches instead of the cost growing. ⚠️ A failed fetch
  here never moves `last_synced`: the six-month cap is counted from that column. The title goes
  on a skip list in `kv` for three days. Not covered: a title nobody acted on (`browsed = 1`),
  any game, and a running show's next season, whose first air date is long past.
- **Steam's voted tags reach the pool's games through a cron walk** (`runSteamTagsStep`,
  2026-10-25). Every pool IGDB game that names a Steam page (in its websites, or through a Steam
  link of the old stack) and carries no `steamTags` yet is taken three a run by `source_id` after
  the `steam_tags_cursor` row in `kv`; one `GetItems` call answers the batch, the tag names come
  from `GetTagList` kept a week in `kv` (`steam_tag_map`), and each game is stored again with
  `steamTags` and `steamAppId` merged onto its IGDB payload, which re-derives its facets (the
  voted tier, `docs/fandex-score.md` §3.9) and moves it in the delta sync. A game Steam does not
  answer for is stored with `steamTags: []`, so the walk moves past it. 1,313 games on
  2026-10-25, three row writes each, about a day and a half of runs. Past the last id the cursor
  reads `done`; delete the row to walk again. Needs `STEAM_API_KEY`; a failed Steam call leaves
  the cursor.
- **A game's people come from Wikidata through a cron walk** (`runWikidataPeopleStep`,
  2026-10-25). IGDB has no credits. Every pool IGDB game without a `wikidata` key yet is taken
  three a run by `source_id` after the `wikidata_people_cursor` row in `kv`; one SPARQL request
  joins the batch on the Steam app id (P1733) and the IGDB slug (P5794) and reads director (P57),
  game designer (P287) and writer (P50, P58), four names a role at most; each game is stored
  again with `wikidata` merged onto its IGDB payload (`src/lib/sources/wikidata.ts`), which
  re-derives its facets (director, creator, writer). A game Wikidata does not know is stored with
  empty lists, so the walk moves past it. Measured on the pool of 2026-10-25: Wikidata knows
  1,998 of 2,675 games and lists a person for 418 of them (256 directors, 165 designers, 114
  writers; Kojima 18 games, Miyamoto 9, Druckmann 8, Todd Howard 8). Three row writes a game,
  about two days of runs; past the last id the cursor reads `done`. A failed request leaves the
  cursor. After the Steam walk in a run, so a game asked here carries its app id already.
- **A show's seasons are stored from TMDB** (`worker/src/catalog/seasons.ts`, 2026-10-30). Until
  then only the seeded shows had `show_seasons` rows, and every show resolved later opened on
  "Fandex has no episode list for this show yet" (The Legend of Korra). Ingest stores the
  numbered seasons (not season 0, Specials) of every full TMDB show payload it is given, before
  the projection drops them from the blob: a resolve, the retention refresh and the projection
  walk, with no extra TMDB call. Only changed rows are written, a season missing from a payload
  keeps its row, and a season whose episode count moved has its stored episode list dropped so
  the device asks TMDB again. The shows stored before that are walked once
  (`runShowSeasonsStep`): six a run by `source_id` after `show_seasons_cursor` in `kv`, one plain
  `/tv/{id}` call each, on both triggers (after the projection walk, and after Wikidata on the
  fast one). A 404 or other per-show error moves past the show; an open TMDB circuit stops the
  run where it is. Past the last id the cursor reads `done`. Plan and rows read are asserted in
  `test/seasons.test.ts` (27 rows read for a batch of three over 25 links). Not covered: a show
  with no TMDB link.
- **Open Library books get their Hardcover link from a cron walk** (`runHardcoverWalkStep`,
  `src/hardcoverWalk.ts`, 2026-11-02). Until then only a book opened from a Hardcover card had one,
  so Dune Messiah's page showed none of Hardcover's genres or moods. Three books a run on the
  every-minute trigger, after the seasons walk. First, Hardcover links whose record has no
  `titles` (a title per language off the editions, 2026-11-21; before that this half filled in
  `moods`) are asked again and their titles, moods and ISBNs merged in (parks a day once none are
  left, `hardcover_editions_idle`). Since 2026-11-29 the same half also asks every link without
  `printIsbns` (a print edition's ISBN-10 per language, what "Where to buy" opens at Amazon), so
  each stored Hardcover book is asked once more, one request each. Then Open Library books with no Hardcover link, by `source_id` after
  `hardcover_walk_cursor`: one `editions(where: {isbn_13: {_in}})` request by the work's ISBNs,
  else one search for title plus first author, and a hit counts only with the same folded title
  and a shared author surname (`isSameHardcoverBook`). A hit on no other item is attached with
  `linkSourceToItem`; a miss, or a Hardcover book already on another item, is stamped
  `hardcoverChecked` on the Open Library record and asked again after 180 days. A failing book is
  moved past unstamped; an open circuit or a spent budget stops the run where it is. At the end of
  a pass the cursor goes back to `""` and the walk parks a day (`hardcover_walk_idle`), which is how
  books stored since are reached. Not in the resolve path on purpose: a tap would wait on a second
  provider and pay a second re-derive. Plan and rows read asserted in `test/hardcoverWalk.test.ts`.
  ⚠️ The ISBN query's shape (`editions` at the top level with `_in`) was written from Hardcover's
  schema and not probed live: if Hardcover refuses it as a query, each lookup logs
  `hardcover_isbn_query_refused` and goes on to the search, at the price of a wasted request.
- **A changed merge rule is true on the next item read, and nothing re-derives on a timer unless
  asked.** `DERIVE_VERSION` (`catalog/derive.ts`) stamps every stored doc. An item read re-merges
  a doc with an older stamp from its blobs, whatever the region, and the next write of the item
  re-stamps it. ⚠️ That heals `merged` only. A bump that changes the vector or the facets reaches a
  device as rows are refreshed, which is 150 days for a TMDB link, unless the re-derive walk is
  switched on: `runRederiveStep` (2026-10-25) derives every pool item whose doc is behind again
  from the links it has, ten a run in `media_items.id` order (`rederive_cursor` in `kv`, parked at
  `done:{version}`), each one read batch, one guarded write batch and three row writes (the item
  row, its pool index, the doc). It runs only while `kv` `rederive_go` holds the version as a
  string, so the writes are priced and agreed before they are spent:
  `INSERT INTO kv (key, value) VALUES ('rederive_go', '5')` (the version to walk for). Version 7
  (2026-11-29, a book's catalogue headings) was walked on Nils's go the same day: 11,526 pool items
  behind (most still on 5), about 35,000 row writes at about six items a minute. Stamping the
  non-books to 7 without the walk would have been cheaper and wrong: a version-5 doc's stored
  `merged` lacks version 6's keyword list, which only the read's re-merge supplies. Version 6
  (2026-11-26, a title's page lists the keyword tier past the cap) moves `merged` only, so it needs
  no walk: every read heals, at one more query and a merge for a game or a book. The pool of
  2026-10-25 was 4,614 items, about 14,000 writes over three days of runs. Since 2026-11-21 the
  walk and the TMDB projection refetch also run on the every-minute trigger (five items and three
  links a run there, after the Hardcover walk): on the ten-minute trigger alone a bump took nine
  days to reach the pool. Version 5 (11,521 items) was through in under a day.
- **A title's names in other languages** (`src/lib/titles.ts`, 2026-11-21): the merged doc and the
  vector carry `titles` (a display title per language, ISO 639-1, `""` for "the same as the
  title") and `aka` (names that only find it). They come from TMDB's `translations` and its home
  countries' `alternative_titles` (`PROJECTION_VERSION` 5 keeps exactly what
  `tmdbTitleNames` reads), IGDB's `alternative_names`, and a book's editions at Hardcover
  (`title_editions`, one edition per language) and Open Library (`/works/{id}/editions.json`).
  Books stored before it got theirs from two walks, the Hardcover one above and one over Open
  Library that finished on 2026-11-22 and was removed on 2026-12-26 (4 of 1,227 books whose
  editions failed to load get their titles when they are next resolved).
- **Intake stores the titles the server's own lists name, before anybody opens them**
  (`src/intake.ts`, `src/intakeFeeds.ts`, migration 0013, 2026-12-13; the reasoning is
  `docs/data-fetch/index.html`). Feeders put provider ids into `intake_queue` with a lane, and
  `runIntakeStep` on the every-minute trigger (odd minutes, and the even ones for lane 1 alone, so a title a screen lacks does not wait for the walks; about 110 an hour measured) stores three a run (two when one is a
  game) through `resolveItem` as HELD titles (`browsed = 1`, `media_items.intake_lane` set):
  answered by `/v1/lookup` with facets, on no phone, with no page on fandex.org.

  | Lane | What | Fed by |
  |---|---|---|
  | 1 screen | this and the next two months of the calendar, the first page of each popular list | `feedIntake` (calendar.ts), `runPopularFeedStep` |
  | 2 calendar | the calendar's months three and four | `feedIntake` |
  | 3 popular | the popular lists' second pages, most awaited games | `runPopularFeedStep`, one list a ten-minute run, each once a day |
  | 4 seen | a title a screen-sized lookup named on two different days | `noteSeen`, from a `POST /v1/lookup` of at most 100 refs. ⚠️ Not the `facets` lookup: the app sends that one only for cards it knows are held, so it never names a missing title (the first build listened there and heard nothing). **And at once, with no second day, the top 20 of a person's or a studio's page for somebody signed in** (`wantTitles`, 2026-12-14): the app sends them as `want` on the page's lookup, most popular first, and a Bearer session is the gate (the website is public, and a crawler walking person pages must not choose what is stored). Budget `DAILY_WANT_CAP` (600 a day, kind `want`), refused past the size where lane 4 stops. Not the full filmography: about 19 KB a title (262 MB over 13,782 titles, live, 2026-12-14) against room for roughly 8,800 more |
  | 5 series | the rest of a TMDB film collection the pool holds a part of; a game series' twelve most rated games at IGDB; a book series' first twenty books at Hardcover (three requests of its own budget) | `runSeriesFeedStep` (films), `runSeriesNamesFeedStep` (games and books, by the `ip` facet of a pool title), two asks a run each, a lap a week |
  | 6 deep | each medium's most voted-on titles, from the top down (films, games, shows, books 7 : 6 : 4 : 3); books are Open Library's most read by its reading log (`mostReadOpenLibrary`, the baseline draw's query) | `runDeepFeedStep`, a page a run while under 200 wait |

  Budgets: `DAILY_INTAKE_CAP` (1,600 titles a day, its own kind, never the users' `fetch`), and the
  database's size as the daily housekeeping wrote it to `kv` (`db_size_bytes`): lanes 5 and 6 stop
  at 350 MB, lane 4 at 375, everything at 400 (400, 430 and 450 until 2026-12-26). The size is the main
  database's; `fandex-raw` started at 198 MB and grows about two thirds as fast, so near 280 when the main one is at 350. `INTAKE_OFF=1` (`wrangler secret put`) parks intake
  and every feeder without a deploy. A failed fetch parks its row (lane + 100) for three days, three
  times; a title the provider does not have stays parked 90 days so a list does not ask again.
  A sighting (lane 50, the day in `rank`) is never read by the step, costs nothing when a lookup
  names nothing new, is capped by `DAILY_SEEN_CAP` (400 a day) and is forgotten after 30 days.
  It holds a provider id and a day, and nothing of the caller: the privacy text says so.
  An intake title is kept fresh like a pool title (the upcoming set, the sweep, the Steam, Wikidata
  and re-derive walks all read `browsed = 0 OR intake_lane IS NOT NULL`). Housekeeping drops one of
  lanes 1 to 4 after 120 days without a fetch and never one of lanes 5 and 6; a title a person acts
  on moves to the pool as before.
- **The stored months on screen feed intake by themselves, once an hour** (`runStoredMonthsFeedStep`,
  `calendar.ts`, 2026-12-13). `feedIntake` runs only when the cron BUILDS a month, which left out
  every month built before intake existed, by a request, or for a region no signed-in user saved:
  Germany's December had 13 of 44 cards held and none waiting. The step reads the cards of months
  -1 to +2 in every stored region, leaves out what is held and queues up to 300 in lane 1.
  Measured live: 2,732 rows read a run with 30 months stored.
- **Home is one answer, and a list carries its ids** (`src/home.ts`, 2026-12-13).
  `GET /v1/home?month=YYYY-MM&region` hands over the four stored calendar months Home draws
  (last month to two ahead), the popular lists the intake feed fetched that day (`films1`, `films2`,
  `shows`, `games`, kept in `kv` as `home_list:*` for three days) and `held`: which of all those
  cards the catalog holds, with id and slug, as `/v1/lookup` would answer. A month or list that is
  not stored is `null` and the app asks for it as before. Stored texts are spliced, never parsed;
  `held` is one statement over the stored JSON (measured in `home.test.ts`: under 400 rows for 80
  cards). The edge keeps an answer ten minutes a country; a build sits behind `RL_READ` and counts
  500 against `DAILY_LOOKUP_CAP`. A calendar month carries the same `held` for its own cards.
  Seen on the local stack: Home made 3 Worker requests a country (the answer, books, one lookup)
  where it made about 9, and none to TMDB.
- **A stored TMDB record is packed, and reads as it was** (`src/lib/sources/compact.ts`,
  2026-12-13). "Where to watch" names a service once and a country's services by id; a release date
  is `[type, day, certification, note, language, descriptors]` with empty ones cut from the end.
  Lossless by construction: a field is packed only when it has exactly the shape the packed form can
  say, anything else is left as it is. Checked on every live record before it went live: 5,482 of
  5,482 came back identical, 85.0 MB became 46.4 MB. Code reads a record through `parseStored` and
  writes it through `storedJson`; the two queries that read inside a record in SQL
  (`RELEASE_DATES_SQL`, the streaming query of `catalogPlatformsJson`) name both forms. The records
  stored before were rewritten by a walk that finished in December 2026 and is gone.
- **The baseline walk puts the score's random draw into the pool** (`runBaselineStep`,
  `src/baseline.ts`, migration 0008, 2026-10-26). `scripts/baseline-draw.mjs` lists every title a
  provider knows above a vote floor (TMDB films with 200+ votes, shows with 100+, IGDB games with a
  rating count of 10+, Open Library works with 100+ reading-log entries), draws 2,500 films, 1,500
  shows, 2,500 games and 1,000 books at random with a seed, and writes them to `baseline_items` as
  pending (SQL for `wrangler d1 execute --remote --file`). The walk resolves each through
  `resolveItem`, so it is stored and tagged like any pool title, then promotes it into the pool
  (`browsed = 0`, the kept pool size dropped in the same batch) and records whether the draw is what
  put it there (`added`). It runs on its own every-minute cron trigger (`* * * * *`, which skips the
  minutes the ten-minute one runs in), three titles a run, about a dozen queries each against the
  free plan's 50, and spends its own daily budget (`baseline`, `DAILY_BASELINE_CAP`, 2,500 titles,
  about 30,000 row writes), never the users' `fetch`. It waits for `kv` `baseline_go` set to the
  draw number, goes round three times for titles a provider failed on, then parks
  (`baseline_cursor`) and restarts the Steam and Wikidata walks, which the same trigger then runs
  so the drawn games get their tags in hours. Draw 1 went in on 2026-10-26: 7,500 titles, about
  three days to walk.
- **`kv` holds the Twitch app token and is never exported.** The export skips tables by name and a
  test fails if `kv` reaches the bucket.
- **The export pages by key, and must never page by `OFFSET`.** An offset is read past, so chunk
  k cost k chunks and a table cost the square of its size. On 2026-10-15 it was the biggest reader
  of the day: about 230,000 of 290,000 rows, 109,000 of them to export 12,414 episode rows. At ten
  accounts with that history it would have spent the whole 5 million on its own. Measured on live
  D1 after the change: a chunk 9,000 rows in reads 1,001. ⚠️ How the chunk's last key is taken
  matters as much: a window function over the chunk read 3,002 and an `ORDER BY` inside the
  aggregate 2,001, because D1 counts every row through a temporary table. `cron.test.ts` asserts
  the total.
- **Tests run inside workerd against a local D1.** That is the same SQLite build as production,
  which matters because the SQL leans on row values, `json_each` and `WITHOUT ROWID`. The
  compatibility date must not be newer than the workerd the test pool bundles.

## Commands

Run from `worker/` unless a path says otherwise.

| Task | Command |
|---|---|
| Tests | `npm test` |
| Typecheck | `npx wrangler types` once, then `npx tsc --noEmit` |
| Deploy | `npx wrangler deploy` |
| A Worker and database on this machine, with test accounts | `node worker/scripts/dev-stack.mjs` (from the repo root, `--reseed` to start over), then `npm run dev:local` |
| Move provider answers from the main database to `fandex-raw` | `node worker/scripts/move-raw.mjs --local\|--remote [--empty] [--limit n]` (from the repo root). Copies each text still in `media_links`, reads it back and compares; with `--empty` it then blanks the main copy of what compared equal. Safe to stop and to repeat. After a seed, an undo or a restore. |
| Query the local database | `npx wrangler d1 execute fandex --local --json --command "…"` |
| Apply a migration | `npx wrangler d1 migrations apply fandex --remote` (or `fandex-raw`), and BEFORE the deploy that needs it |
| What read the most rows today | `npx wrangler d1 insights fandex --timePeriod 1d --sort-type sum --sort-by reads --limit 15 --json` (answers while D1 refuses queries) |
| Query D1 | `npx wrangler d1 execute fandex --remote --command "…"` |
| Fold duplicate titles into the one they duplicate | `node worker/scripts/fold-items.mjs <pairs.json> --local\|--remote [--apply]`. Refuses if a user row sits on a duplicate; with `--move-user-rows` it moves a library or wishlist row the kept title lacks and drops one it already has word for word, and still refuses two that disagree. Backs every deleted row up to `data/backups/`, drops the kept counts. Rehearse with `--local` first. Then add each old address to `mobile/web/folded.json` and publish the site, or the old address opens "not found". |
| Fold, split and re-derive titles from a plan by slug | `node worker/scripts/regroup-items.mjs <plan.json> --local\|--remote [--persist-to dir] [--apply] [--snapshot out.sql]`. Where `fold-items.mjs` deletes a duplicate's links, this MOVES a link the kept title lacks and re-derives every title whose links changed, so it also splits a title holding two works' links. Writes the backup, the change, an undo and a report to `data/backups/` before anything runs, and prints the redirects for `folded.json`. Rehearse on a local D1 given the same titles: `--snapshot` from `--remote`, load it into a fresh `--persist-to` folder with a SHORT path (a long one fails with "internal error"), run with `--local --persist-to`. The RV11 plan is `worker/scripts/rv11-game-twins.json`. |
| Rows a query reads | the same with `--json`: `meta.rows_read`. ⚠️ Not with `--file`, which reports the upload and not the query. |
| Logs with CPU time | `npx wrangler tail fandex-api --format json` |
| Set secrets from `.env` | `node worker/scripts/push-secrets.mjs` (from the repo root) |
| Snapshot Railway to R2 | `node scripts/snapshot-prod-to-r2.mjs` (from the repo root) |
| Build the D1 seed | `node worker/scripts/build-seed.mjs data/prod-snapshots/rr-YYYY-MM-DD.db` |
| Check the port against the site | `node worker/scripts/verify-derive.mjs <snapshot.db>` |

`push-secrets.mjs` reads `.env` and pipes the values to Wrangler on stdin. It prints names and
lengths, never a value. `JWT_SECRET` is generated there once and is not the Railway site's.

The seed is `data/d1-seed/*.sql`, applied in filename order with
`npx wrangler d1 execute fandex --remote --file=… --yes`. It holds one person's library, so it
lives under `data/`, which git ignores.

## Backup and restore

Railway was deleted on 2026-10-05, so D1 is the only live copy of the library. Three things stand
behind it:

| Copy | Covers | Where |
|---|---|---|
| D1 Time Travel | The last 7 days, any minute, each database for itself. The answer to a bad write or a bad migration. | Cloudflare, built in |
| The nightly export | Every row of every table that cannot be rebuilt, as of about 01:20 UTC. No provider blobs, no derived docs. | R2 `fandex-backups/d1/{day}/` |
| The base | The catalog's content as of 2026-10-04: every blob and doc. | `data/d1-seed/`, rebuilt from `rr-2026-10-04.db` (R2 `railway/` and `data/prod-snapshots/`) with `build-seed.mjs` |

`fandex-raw` has Time Travel and no nightly export: TMDB, IGDB and the others can serve it again. One full
copy of 2026-12-26 is on Nils's PC (`data/backups/fandex-raw-2026-12-26.sql`, 149 MB, loaded into an
empty SQLite that day: 31,621 rows, integrity ok); `npx wrangler d1 export fandex-raw --remote` makes another. ⚠️ If only
the main database is lost, run the drill with `--raw-intact`, so that every link points at the text
still held there and no older base text wins over it.

⚠️ **The base is part of the backup set for good. Never delete `rr-2026-10-04.db`.** The export
leaves the blobs out because TMDB and IGDB can serve them again. RAWG, Steam and Trakt blobs
cannot be refetched (RAWG is retired, the Worker holds no Steam or Trakt credential), and they
exist only in that snapshot.

**The drill: `node worker/scripts/restore-drill.mjs`** (from the repo root). It downloads a day,
applies the base to a local scratch SQLite, lays the export over it, and checks keys, foreign
keys, the manifest's row total and the personal tables against live D1. `--emit-sql` also writes
the files a real restore would apply and loads them into an empty database to prove they do.
It is local on purpose: a scratch D1 would spend the day's row writes, which the live database
shares.

**Passed 2026-10-05** on that day's export: 52 objects, 37,610 rows, all 18 tables restored to
the exported count, no duplicate keys, no broken foreign key, and `user_item_state` (2,482),
`user_episode_state` (12,411) and `user_hidden_items` (1) identical to live row for row.
**Passed again 2026-12-07** on that day's export: 103 objects, 85,880 rows, 24 tables, every row
restored, keys and foreign keys intact; `user_item_state` (3,233) and `user_hidden_items` (7)
identical to live, `user_episode_state` (13,596) the same count with 7 rows changed since the
export. The drill runs on Node's own `node:sqlite` since that day (`better-sqlite3` left with
the old site and broke it). ⚠️ The refetch below has grown: 7,334 titles came back with no doc
(7,216 in the pool; 3,810 TMDB, 2,667 IGDB links without a blob), and 235 of the account rows
point at one. A restore today brings back every library, and the catalog's content for those
titles only after a refetch (built 2026-12-09, below).
**Passed again 2026-12-09** on that night's export (finished 02:50 UTC): 103 objects, 86,113
rows, 24 tables, every row restored, keys and foreign keys intact; the three personal tables
match live apart from the 2 to 3 rows written since the export. The refetch: 7,342 titles
without a doc (7,222 of the 11,587 in the pool), 240 account rows on one of them.

What it showed a real restore still needs:

- **The refetch is built into the restore (2026-12-09).** The export keeps a link's
  `last_synced` and drops its blob, so a restored link claimed a fresh copy it did not hold. The
  drill's step 2b sets each link's age to the copy it now holds: 0 with no blob, the base's own
  time under a base blob. The emitted SQL carries that, and the Worker's jobs then refetch with no
  restore code of their own: the sweep (pool titles, one a minute), the queue of opened titles and
  TMDB's oldest-first refresh. On 2026-12-09's export: 8,208 links set to 0, 4,326 set back to the
  base, 11,026 pool links due to the sweep, **about 8 days** until every pool title has its
  details again. A title somebody opens is queued at once (300 a day). `freshness.test.ts` proves
  the sweep rebuilds a bare title's blob and doc. Not rebuilt by it: what other walks add (Wikidata
  people, IGDB collections), which their own cursors would have to be reset for.
- **A day of row writes.** Applying the emitted files to a new D1 is about what the seed cost
  (80,000), so on the free plan a restore is a day on which nothing else may write.
- The export pages by KEY since 2026-10-15 (it was `OFFSET`), so a write between two cron runs
  can no longer export a row twice or skip one: a chunk starts after the last key written,
  whatever was inserted or deleted before it. A row added behind the cursor is simply not in that
  day's export. The drill still counts duplicates and compares the total with the manifest.
- ⚠️ `wrangler r2 object list` returned nothing useful, so the drill walks each table's chunks by
  key until one is missing. A failed download throws; it is never read as the end of a table.

## Not built yet

- **Dropping stale rows.** A `browsed = 1` row nobody acted on should be dropped, not refreshed,
  once it is 150 days old. The first such row is due in March 2027. Needs the same schema-derived
  "is anything pointing at this" check erasure uses, before anything deletes. ⚠️ Two costs to
  price first. Deleting ONE title read 24,834 rows on the local D1 with 12,411 episode rows in
  the table (2026-10-10): the cascade looks through every state row, because no index on the
  state tables leads with `media_item_id`. And a deleted pool title has to drop `pool_count`.
- **`franchise_members`**: 10,841 rows, built as `data/d1-seed/90_franchise_members.deferred.sql`
  and not applied. The franchise rail is phase 5.
