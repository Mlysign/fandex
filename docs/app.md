# The Fandex app

_Phase 2 of [app-plan.md](app-plan.md), started 2026-10-04. This is the reference for `mobile/`:
what is built, how it is put together, and what comes next. The Worker it talks to is
[worker.md](worker.md)._

## What is built

An Expo app (SDK 57, React Native 0.86, expo-router) that runs as an Android app and, from the same
code, in a browser.

| Screen | Does | Data from |
|---|---|---|
| Home (`/`) | The type filter, then rails: Up next, Recommended for you (See all opens Recommendations since 2026-11-26), Popular right now, Upcoming, Popular people. A guest panel when signed out. Recommended (2026-10-17) is the green band and nothing under it, chosen from the whole catalog copy on the device (every title not in your library, scored with its full facets) and the calendar's upcoming titles, filling in three tiers: still to come, out in the last year, the rest (`lib/useHomeRails.ts`, `recommend` and `tierOf` in `lib/homeFeed.ts`). No rail at all when nothing is a strong match, which is the case for an account whose own average sits near the top. **Since 2026-10-18 Recommended and Upcoming give each media type on screen an even share** (`balanceByType`: the types are dealt in turn, each out of its own ranking, a short type's slots going to the others), because a catalog that is a third games made a rail that was all games. **Since 0.3.79 (2026-12-05) nothing in them is pinned**: each type's share is a fresh hand every six hours (`rotateRailFresh`, `keepTop: 0`) and the type that leads takes turns, where each type's best title used to lead every day (Metro 2039 and 3 Body Problem for weeks). The rail last drawn is kept on the device (`KEPT_RECOMMENDED_KEY`, forgotten at sign-out) and shown on a start while the copy is scored again, 3.5 s on the Pixel 8. Home no longer waits for the books and board games trending lists past `TRENDING_WAIT_MS` (2.5 s); a feed drawn without one is not kept. **A new season you are waiting for** (the calendar's rule, `lib/seasonPremieres.ts`) is always in Upcoming (up to `MAX_OWN_UPCOMING`, 7), joins Recommended's first tier scored from the show's row (a show in your library is otherwise skipped), and labels a trending card "Season n" (since 0.3.42, 2026-11-07). Popular people rotates a fresh hand every six hours out of a pool of 150 (`rotateRailFresh`), ranked by role and by how well known the titles are, book authors included. Nobody is pinned first, and the rail follows the type filter (2026-12-13): only Games showing is game directors and writers, only Books is authors, from a pool per medium (`peoplePool`, `lib/popularPeople.ts`). | Worker `/v1/calendar` (four months) and `/v1/lookup`, on-device SQLite, Trakt for Up next, `/catalog/people.json` from the site build, `/v1/catalog/baseline` (the match's baseline, asked for daily, `lib/ScoreProvider.tsx`) |
| Discovery (`/recommendations`, 2026-11-26; named Discovery and in the bottom bar in Search's slot since 0.3.71) | What Fandex would pick for you and why, as rails: "Your best matches" (Home's Recommended rail at thirty titles), then "Because you like X" rails without end (since 0.3.92), one per tag, person, studio or franchise Fandex highly or very highly recommends (`discoveryFacets`, `lib/recommend.ts`), in a daily shuffle weighted so stronger ones tend to come higher, each built as the reader nears it (`railFeed`, `lib/seekOut.ts`); the kinds take turns (a person, studio or tag rail that is three quarters one RECOMMENDED franchise gives its slot to that franchise, since 0.3.80), each rail with its label's sentence and See all to that facet's page. A rail never carries a title the score puts below your usual, and since 0.3.72 holds only green-scored titles (the high band) wherever it has four or more, topped up with the best of the rest otherwise. Every empty state says which it is. Its address stays `/recommendations`: `/discover` is Search's. Until 0.3.70 the rails were "Because you seek out X", from the pull fit alone. → `docs/fandex-score.md` §3.7.2 | On-device SQLite (`lib/RecommendProvider.tsx`, `lib/CandidatePoolProvider.tsx`, the facet index of `lib/related.ts`), Worker `/v1/catalog/baseline` It opens with the mood picker since 2026-12-23 (not in an APK yet) → [mood-picker.md](mood-picker.md) |
| Search (`/discover`) | Out of the bottom bar since 0.3.71: a round search button at the right of the header bar on Home, the calendar and Discovery (`SubBar`'s `searchButton`, a phone's only; a wide window keeps the top bar's search box). One field, one grid of poster cards, five sorts (and Recommendation since 0.3.71, as on Wishlist and a facet's page: `byRecommendation`). With nothing typed it opens on Picks (`lib/picks.ts`, 2026-10-30): a shuffled hand of the top fifth of each type by your Fandex Score, or the damped crowd rating without one, dealt one type at a time, leaving out your library, DLC and each type's least voted quarter. A new hand each visit (a fresh start, or back after ten minutes away), kept while you look. Typing searches the device at once and the databases a moment later, merged, by Popularity. Since 0.3.60 a title is found by its other names too (the original, a romanization, English, the country's language: "Kimi no Na wa" finds Your Name.), shown once and titled in the country's language: every screen's `catalog.title` is written that way (`lib/localTitles.ts`), and TMDB is asked in that language. | On-device SQLite, TMDB direct, Worker `/v1/search/games` |
| Wishlist (`/wishlist`) | Three tabs: Wishlist, Progress, Library. A grid with search within, five sorts and month dividers by release date; Progress is the next episode per show with a tick. Asks for sign-in when signed out. | On-device SQLite; Trakt for Progress |
| Calendar (`/calendar`) | A month grid that fits the screen, a day's titles in a rail under it, three sources (wishlist, library, popular), a list view, swipe between months. Your own films are placed by the day they open in your country (`lib/regionalDates.ts`), the day the popular cards already carry. A later season of a show sits under Library on its first day, only when you have watched every episode before it (`lib/seasonPremieres.ts`, the rule in decisions.md 2026-11-07). | Worker `/v1/calendar` and `/v1/catalog/release-dates`, on-device SQLite |
| Item page | Art, ratings, description, people, platforms, where to watch, tags, links. The header line is the full release date for your country, a show's season count, the runtime and the credit (no "dir."); no per-source date list and no Runtime row since 2026-11-05, and Status only when it is not "Released". Your Fandex Score (since 2026-10-27 the number again, read as what you would rate it): since 0.3.51 a seal at the end of the ratings group by the title (every outside rating a circle with its provider's logo, IGDB its critics' score alone, your rating in gold; on the title's last line when the title fits beside it, else on the media type's line, `TitleBlock` in `ItemPage.tsx`). **Since 0.3.69 the seal of a scored title is the recommendation medallion** (`RecMedallion`, the same 88 px, the score under "Fandex Score", shaped and coloured by how strongly Fandex recommends the title; docs/fandex-score.md §3.7.2), and so is the score on every card: the D5 seal across the poster's lower edge (`cardFace.tsx`), where a pill in the meta row was. The plain score seal stays for the states without a label. The seal's ? opens the Why sheet (`ScoreSeal.tsx`): a ring of what moved the number, then the rows ("7.6 avg · 41 titles", whole points), then how strongly it is recommended with what speaks for it and against, ending with a link to `/score`, "How the score works", where the explanation and how right the number has been on your own ratings live. A card's long press opens the same sheet since 0.3.54. Also since 2026-11-05: the facts table's people, studios and franchise are chips, a description over 360 characters clamps to six lines with "Read more", and the language row says "Original language" (whether a dub in your language exists: no provider says). Signed in: rate it 1 to 10 (tap the rating again to clear it), wishlist it, remove it from the library, hide it from suggestions. Last: the series rail ("Harry Potter books", "The Dark Knight series": the provider's own set of this medium, oldest first, since 2026-10-18), "More from {franchise}" and "More like this", picked on the device from its catalog copy (`lib/related.ts`). The Collection, Franchise or Series fact links to the franchise's page. On a wide browser window the artwork has thumbnails and arrows. The trailer plays in place: YouTube's embed in a browser, and on a device in a web view (`react-native-webview`, from the first APK built after 2026-11-03) that mounts on tap and unmounts on blur or background; its page is given fandex.org as origin, since YouTube refuses an embed with no referrer (error 153). The page's title is in the country's language since 0.3.60 (`displayTitle` over `merged.titles`). | Worker `/v1/items`, on-device SQLite, Trakt |
| You (`/profile`) | Who you are, three counts, rows to Insights, Import, Settings and Support, Sign out. Lighter than the site's page since 2026-10-17 (Nils): no "Recently added" and "Coming up", no Wishlist or Your ratings rows, which the tabs already are; no recommendations rail since 2026-11-05 (Home has it). Signed out it is the sign-in card. | On-device SQLite, Worker `/v1/me` |
| Insights (`/insights`) | Your taste in numbers, from the rows on the device. Nils's own mockup since 0.3.68 (2026-11-29; Miro, "Insights mockups", Version B): **an overview** (a ring of your library by medium, solid for rated and striped for held and not rated, the count per medium beside it), **one histogram** of your ratings narrowed by a row of media types (a bar lists its titles), **one facet list** on four tabs (tags, people, studios, franchises; chips for a tag's category or a person's role; "at least N titles"; three columns that each sort: Completion, Rating, Recommendation; five rows and "Show all" opening the rest in a windowed sheet), and **taste by era** as before. A row is one tag, franchise, person or studio, a person's roles folded into one (`lib/recommend.ts`): how many of the titles Fandex holds are in your library (`completionOf`, from the facet index), your average as the score learns it, and the recommendation seal holding the score impact (`components/RecSeal.tsx`). The list replaces "What you seek out" and the three rating sections (`components/SeekOut.tsx` and `lib/insightsImpacts.ts`'s readers went with them; "Distribution by type" is the media row over the one histogram). No chart wears a media colour unless it is about that medium: the ring and the media row are. | On-device SQLite |
| Tag, person, studio, franchise (`/tag/{key}`, `/person/{key}`, `/studio/{key}`, `/franchise/{key}`) | What it is, and every title in the catalog that carries it. Signed in (Nils's mockup "Facet Page Mockups", Version A, since 0.3.68): two circles beside the back button (how much of it is in your library, and your average), and under the name the recommendation medallion with its label and a sentence on how you rate it and how often you pick it; its ? opens how the label came about (`components/RecSeal.tsx`, `lib/recommend.ts`). With no label to show the medallion is drawn empty and the line beside it says why. Signed out, and on the website's static page, the strip of numbers stays (titles, the crowd's average). A franchise page (2026-10-18) is the franchise after the taxonomy: bundled names folded, hand-made attaches in, detaches out, reached from the score panel's chips, the item page's Collection fact and See all on its "More from" rail. A tag page folds its bundled spellings the same way (since 0.3.37, `lib/tagBundles.ts`), and a bundled spelling's address opens its main tag, so its titles, rated count and average are the set its impact learned from; Insights' tag rows fold them too. It opens with a carousel per series (the books, the films, the games; `lib/franchiseSeries.ts`, read the same way as the series rail below) and everything else in the grid under "Everything else". Since 2026-10-18 the list can be narrowed by media type (a row of circles under the numbers) and by the same Filters sheet Search has, and sorted four ways; a page opens unnarrowed. A title nobody holds shows a Fandex Score estimated from the page's own facet (an author, a franchise, a tag) where it used to show the crowd's rating; a title Fandex holds outside the device's copy is scored from Fandex's stored facets, the number its own page shows (since 2026-11-26, `holdCards` in `lib/homeFeed.ts`). On a person's or a studio's page each card says what they did on that title under its name ("Director · Writer", "as Tony Stark", "Author", "Publisher"; `lib/creditLine.ts`, since 2026-10-17): the roles the catalog files them under, and the part played where TMDB names it. | On-device SQLite, TMDB direct, Worker `/v1/facet/books` and `/v1/facet/games` |
| Settings (`/settings`) | Connected accounts (sync Trakt, disconnect any of them), country, default types, your platforms, download, sign out everywhere and delete, the home-screen widget, and for an admin the links to `/dev` and what the device holds. No Account card since 2026-11-05 (Nils: redundant; Sign out of this device is on the You tab). Import is a row on the You tab ([app-parity.md](app-parity.md)). On a phone, a "Notifications" section with the three reminder switches (the row below). | Worker `/v1/me`, `/v1/me/prefs`, `/v1/me/identities/{provider}`, `/v1/me/export`, Trakt, on-device SQLite |
| Admin (`/dev/overview` and the rest; Settings has one "Open admin" button) | Two groups since 2026-12-07 (Nils): **Numbers** you read and **Score settings** you edit, in the bar on every page (`DashHeader`, `components/dev/parts.tsx`). **Every number lives on one page.** **Overview** (`/dev/overview`) answers four questions in order (Nils, 2026-12-07): how many people use Fandex (accounts today, week, month; phones a day; website page views a day), from which devices (pages by Android app, phone, tablet or computer browser, `pagesByPlace`), how often they come back (daily share of the month's accounts, still active four weeks on, accounts by last visit, visit lengths), and what they do (**website and app on one chart per kind of page**, `pagesByKind` in `lib/pageKinds.ts`, plus the share stats). Then the two gates and one line per page. Fixed windows: 30 days, 90 for retention. The website's route templates and the app's screen keys are one list there; a new page kind goes in `PAGE_KINDS`, `normalizePathKey` (Worker) and `screenKey` together. **Website** (`/dev/analytics`, was Traffic): page views on fandex.org per day, crawlers turned away, how they arrived. **App** (`/dev/usage`, was Usage, `lib/usageReport.ts`): the usage counters from `GET /v1/admin/usage`: retention tables, reminders, first start, Why?, server failures, and since 2026-12-13 three charts of Cloudflare's daily limits (rows written, rows read, requests: one bar a day as a share of the limit, a segment per requestor, `LimitBars`, `lib/loadReport.ts`, from `GET /v1/admin/load`) and above them the database's size per day in MB with a red line at 500 MB (`SizeBars`, the same route's `size`; a day measured by the Worker is split into provider answers, title data and the rest, a day loaded from Cloudflare's history is one grey bar); "reminder arrived" is the one plan signal a closed app cannot see. **Accounts** (`/dev/users`, was Users): accounts by name and country, signups, libraries; a row opens **`/dev/account?id=`**, one person (`GET /v1/admin/users/{id}`): what they hold per kind, how they rate, 12 weeks of activity, and their taste (tags, people, studios, series among their rated titles). The privacy policy says the operator sees names and single accounts (2026-12-07). **Score check** (`/dev/score`): the score's goalpost chart summed over every device, per medium, with the how-it-works picture. **Weights** (`/dev/weights`) and **Taxonomy** (`/dev/taxonomy`), both `components/dev/ScoreSettings.tsx`, were the two tabs of `/dev/scoring`, which now redirects: the engine's weights with an on-device preview; categories, the tag table (category, spellings, shown name), franchises (members, bundles, suggestions), and Review, which proposes tag categories, tag bundles (one tag spelled two ways, an acronym, a plural, since 0.3.36), franchise merges, new franchises and missing members, and remembers a no. Installs and store ratings are in Play Console, Google searches in Search Console. An admin only: anybody else sees "Nothing here". A new admin page also goes on `mobile/web/worker.ts`'s list, or the website answers its address with the 404 page. | Worker `/v1/admin/*`, `/v1/taxonomy`, on-device SQLite |
| First run (`components/Onboarding.tsx`, 0.3.45, 2026-11-07) | A sign-in that made an account (the Worker's `outcome: "created"`) lands on Home, and two windows open over it: which types you follow (saved as Settings' default types; all on to start, nothing saved if all stay on), then "Rate five titles you know", a grid of the most popular released titles of those types, the types taking turns (`lib/ratingPicks.ts`, keyset paging so a rating does not skip a title), loading more as it scrolls. A tap opens the stars under the grid; Skip becomes Done at five. An account that already holds five ratings skips the grid. Only while the app runs: a restart does not ask again. A sign-in made on You also lands on Home (`signInLanding`, `lib/returnTo.ts`); a pending return to a title still wins. The local "Second test account" answers "created" on its first sign-in, which is how to try it. Since 0.3.83 the admin can also replay both windows on their own account ("Replay first sign-up", Settings' Admin card, `replayOnboarding`): a replay always reaches the grid, saves no type choice, counts only ratings made inside it and sends no usage counts. Its ratings are real ones. | On-device SQLite, Worker `/v1/me/prefs` |
| Release reminders (0.3.61, episodes 0.3.62) | A notification at 09:00 on the day a wishlisted title (any type) comes out in your country, on the day a new season starts of a show you are caught up on (the calendar's rule; hidden shows never), and on the day the next episode of a show you are caught up on airs (TMDB's `next_episode_to_air`, asked at most every six hours per show; a season's first episode is the season's reminder). Day-of only. Three switches in Settings, "Notifications", per phone, both on by default. Set ahead on the phone by expo-notifications (`lib/releaseReminders.ts` plans, `lib/reminderScheduler.ts` sets, `components/ReleaseReminders.tsx` re-plans after every sync and opens the title on a tap): no server, no push service. Android asks for permission once on its own. Not on the website. | On-device SQLite, Worker `/v1/catalog/season-premieres` |
| Home-screen widget | Up next, on the home screen: the next episode per show. Tapping a show opens its page. The tick marks the episode watched in the background, without opening the app, and the row moves on. | Rows the app hands it |

**Books and board games (2026-10-17)** run through every screen above. Their search, popular
rows, calendar entries and facet halves come from the Worker (`/v1/search/books`,
`/v1/browse/books`, `/v1/facet/books`, `api.ts`), never from the provider directly. Board games
are OFF until the Worker has a BGG token: `lib/features.ts` asks `/v1/features` and
`useOfferedTypes()` drops the type from the filters and Settings, and `boardgamesOn()` keeps Search
and Home from asking. A rating of either is stored as source `local` with status `read` or
`played` (`itemActions.ts`, `onTrakt`, `statusFor`): neither provider has a write-back. Every
book page credits Open Library and every board-game page BoardGameGeek, which their terms ask
for. **Hardcover is a second book source since 2026-10-17** (`src/lib/sources/hardcover.ts`,
`docs/worker.md`), on the Worker only, live the same evening (`HARDCOVER_TOKEN`, a key that expires 2027-10-24): its cards come
behind Open Library's in Search and in a book page's "More from" rail, and in the calendar's
months, with a cover the Worker serves (`/v1/cover/hardcover/…`), no votes and no rating. A
card's `source` is `hardcover` then, and the app opens it through `/open/hardcover/book/{id}`
like any other provider card; the Worker turns it into an Open Library work where one exists.
A book page says "Book data from Open Library and Hardcover" when the item carries a Hardcover
link. The app needs no switch of its own: `/v1/features` reports `hardcover`, but nothing reads it. ⚠️ **A new media type is a string-union member, so `tsc` flags almost nothing**: the type
lists are `MEDIA_TYPES` (site), `TYPE_LABEL`/`TYPE_PLURAL`/`color.media` (`theme.ts`),
`TYPE_ICONS` (`typeIcons.ts`, typed as a full `Record`, so it does fail), `TYPES` in
`mobile/web/build.mjs` and `worker.ts`, and the Worker's `TYPES`, `SOURCES` and `MEDIA_TYPES`.
**One book per language** (Nils, 2026-10-17): Open Library files a translation as a work of its
own, so an author's page listed the Stormlight Archive once per language. Every shelf answer now
keeps the works with an English edition or no language given, and drops split editions and box
sets (`isWholeBook`, `src/lib/sources/bookPure.ts`). **A book's series comes off its editions**
when the search row names none (`seriesFromEditions`, one more Open Library request when a book is
first fetched): that is what puts "The Way of Kings" in "The Stormlight Archive", gives the page
its Series fact and "More from" rail, and the score its franchise facet. The rail asks Open
Library by both series fields and joins the answers; coverage is Open Library's (three of the
five Stormlight novels, 2026-10-17), and a book the catalog holds joins the rail through its
facet whatever Open Library's index says.

A person's picture opens a full-screen gallery of every photo TMDB holds of them
(`PhotoGallery.tsx`).

Opening a calendar card or a search result goes through `/open/{source}/{type}/{id}`, which asks the
Worker to resolve the provider id (fetching the title if nobody holds it) and then replaces itself
with the item page, so Back returns to the list.

### Not run yet

The first full run on the Pixel 8 (2026-10-04: catalog sync, Trakt sign-in and sync, rating,
Up next, the widget and its background tick, the score) is in `docs/archive/history.md` (grep
"verified on the Pixel 8"); the product review of 2026-10-23 covered the rest of the screens.
⚠️ **Not run:** the code sign-in
since it was reworked ("Use a code instead", the prefilled link, tap to copy), "Sign in to Trakt
again" after Trakt drops a token, and a Trakt token refresh (a token lasts a day; none had expired).

The Trakt app is "Release Calendar" at `developer.trakt.tv/apps` (not under trakt.tv Settings any
more), and editing it needs GitHub connected there, which Nils did. **The redirect is
`https://fandex.org/auth/trakt` since 0.3.82** (2026-12-07), because Trakt flags `fandex://` as
insecure (any app can claim it) and its edit page says custom schemes "only work on Development
apps". The answer reaches the app one of two ways. On a Play install Android has verified
fandex.org for the app (`/.well-known/assetlinks.json`, Play's signing certificate; `app.json`'s
`intentFilters`, that one path only, so a phone browser's own sign-ins on fandex.org are never
taken), and the address opens the app itself. Anywhere else (the sideloaded debug build, or Chrome
declining to hand over a redirect no tap started) the page opens in the browser and hands the query
on to `fandex://auth/trakt` before anything renders (`TRAKT_SITE_HANDS_ON`, `lib/trakt.ts`). PKCE
is what makes that second leg safe: a code is useless without the verifier. `AuthProvider` listens
for both. ⚠️ `fandex://auth/trakt` stays listed on Trakt until no phone runs an app older than
0.3.82, and so tokens issued under it can still be refreshed; then it can go, with the two dead
Railway and `/api/` ones.

### Driving the phone from a session

The helpers that did the above are not in the repo (they hold a session's paths), so this is what
they do. Every tap is found by its text in a `uiautomator dump` and is made only when
`dumpsys window` says `org.fandex.app` has focus: a blind coordinate tap once landed three taps on
the home screen and in the Google app. `adb install` hangs without output while Play Protect asks
"App zum Sicherheitsscan senden?"; the install script answers "Nicht senden", found the same way.
⚠️ With the phone LOCKED the same hang has no dialog to answer: it times out and nothing is installed
(2026-10-11). Check `dumpsys window` for the launcher or an app in front before starting an install.
The bundle task does not see an environment variable as an input, so a build that changes one
re-runs it by name: `gradlew :app:createBundleReleaseJsAndAssets --rerun assembleRelease`.
`EXPO_PUBLIC_TRAKT_SYNC_DRY_RUN=1` at build time makes the Trakt sync log what it would change and
write nothing; that is how the sync was proven before it was allowed to delete.

## How it is put together

- **Sync guards, since 2026-10-23 (0.3.11).** Every change of session token (sign-in, sign-out,
  join, disconnect) bumps a counter in `AuthProvider.tsx`; a row pull or Trakt sync captures it
  and writes nothing, and signs nobody out, once it has moved. A Trakt sync reads the device's
  rows before the slow Trakt download and leaves out any row that changed during it
  (`withoutRowsChangedDuringRun`), and an automatic run skips the full download when
  `/sync/last_activities` has not moved. Rows are pulled per kind (`stateSync.ts`): a rating no
  longer re-downloads the episode rows. One Trakt token refresh at a time (a Web Lock across
  browser tabs). A Trakt write's `not_found` makes the row `local`. A row pull or catalog sync
  asked for while one runs runs again after it, and the catalog's progress bumps `revision` at
  most every 2.5 s.
- **Steam syncs from the device too, since 2026-10-23** (`steamSync.ts`), for an account that has
  Steam connected (since 0.3.64 anybody can connect it from Settings, "Steam connect" below). The Worker reads the library and wishlist with its key (`GET /v1/me/steam`); the device
  maps each app id to a catalog title through `/v1/lookup` and `/v1/resolve/steam/game/{appid}`
  (25 resolves a run, the rest wait and block deletes), and writes `source = 'steam'` rows: `owned`,
  or `played` with the last-played time, and the wishlist. The Trakt sync's guards apply: the
  session counter, rows edited during the run are left alone, and a run deleting more than a tenth
  of the Steam rows is refused. It runs with the Trakt sync (start, return to the app when six hours
  old) and from Settings' Steam Sync button; a private Steam profile shows how to make it public.
- **Rating and Save have a feel, since 0.3.37 (2026-11-06)**, ported from Nils's Bubblewrap game.
  Every number is in `lib/feel.ts`; the stars and Save's pop are `components/feel.tsx`. Haptics go
  through a local module, `modules/fandex-haptics` (a click with a softer tick 34 ms behind it,
  checked per phone; `hapticTier()` says which path fired). Not expo-haptics: on Android its
  "impact" is a 50 ms buzz. The stars are one touch target for the whole row; a picker stays open
  until the pop has played (`onSettled`), the rating already saved on release. A browser pauses
  animation in a hidden tab, so an animation measured in a hidden browser pane reads frozen.
  **0.3.38 spread it wider:** cards, people, the tab bar's icons and Up next's tick box sink under
  the finger, ease back if the touch becomes a scroll, and pop on a tap (`components/pressFeel.ts`,
  plain react-native because `cardFace` and `AppNav` are in the website's server render; their
  haptic goes in the app's own code, as the tab tick in `(tabs)/_layout.tsx`). `Sheet` animates
  itself on the emphasized curve instead of the modal's linear slide, a popover grows in from its
  control, and Up next's rows and the calendar's day rail move with Reanimated layout transitions
  (the week offset is a margin, not a transform, so the transition carries it). Up next's list
  has `overScrollMode="always"`: Android draws the stretch only on a list that scrolls by default.
  **0.3.39:** a show page's tick (`EpisodeTracker.tsx`) never waits for Trakt. The box ticks and
  pops on the tap, `SavingDots` sit by the episode's date while the save runs, and saves for the
  screen queue in tap order. A tick still on its way is kept in `pending` and laid over every
  re-read of `episode_state`, or one save landing would blink another tick off.
  **0.3.41:** the folded type filter fans out (`fanOut` in `SubBar.tsx`) and its chips pop with a
  click. A rail or grid whose cards change runs them through `components/flip.tsx`: the cards
  going fade for 150 ms, then the new list draws and each card that stays starts at its old cell
  (worked out from its old index: grid rows are separate views, so a card moving up a row is a
  new view) and slides to its new one. A grid with month dividers fades instead. Home's sections
  are Reanimated views that fade in and out and slide to close a gap.
- **Memory is pictures, not data** (measured 2026-10-23, RV31, 0.3.16 on the Pixel 8). The
  Hermes heap is 38 MB with the catalog copy, the profile and Home's rail pool loaded
  (`fandex_pool` and `fandex_index` in `adb logcat -s ReactNativeJS` carry it). `dumpsys meminfo`
  reads about 310 MB on a cold Home and 600 MB after Search and ten titles, and about 190 MB of
  that is the GPU's cache (`Graphics`), which falls to 93 MB once the app is hidden and to 0 under
  `adb shell am send-trim-memory org.fandex.app COMPLETE`. So quote PSS with the app in front
  and say so. What is held for real is the decoded posters of every mounted screen (about 80 MB:
  the tabs stay mounted) and the native views. A rail on a device is a windowed `FlatList`
  (`RailFrame`), the title page's hero holds three slides, and `Img` uses Glide's memory cache
  (`cachePolicy="memory-disk"`).
- **The score profile waits only for a FILL of the catalog copy** (`CatalogSync.filling`), not for
  the delta every start asks for: waiting on that kept Home's Recommended rail on its skeleton
  for a network round trip, 17 s on the start that hit a start-over.
- **The API address** is `https://api.fandex.org` (`lib/config.ts`) unless a build sets
  `EXPO_PUBLIC_API_URL`; the website's build sets `/`.

- **The screens are ports of the old site's components**, not designs of their own: `src/components/kit.tsx`, `cards.tsx`, `SubBar.tsx`, `AppNav.tsx` and `UpNext.tsx` each name the file they came from, and their numbers are that file's. What is and is not at parity is [app-parity.md](app-parity.md).
- **Every screen is a child of `src/app/(tabs)/_layout.tsx`**, the item page and Settings too. That layout draws the navigation around the navigator (a bar at the bottom under 768 px, across the top from there) and switches the navigator's own tab bar off. A screen outside that folder has no navigation. ⚠️ These screens stay mounted, so one that takes an address parameter has to reset itself when the parameter changes: the item screen clears its item at the start of each load.
- **A card's state is one query for the whole list** (`lib/cards.ts`, `useCardStates`), and its two buttons go through the item page's write path. A card for a title nobody holds yet (a calendar or search result) asks the Worker to find or fetch it first.
- **The type filter is one choice for the whole app**, kept in the `meta` table under the site's own key, `rr_type_filter` (`lib/typeFilter.tsx`). **One tap on a type's circle narrows a full row to that type** (2026-10-18, Nils's three stories: "only this type", "hide this type", "these two only"); from a narrowed row a tap adds or drops a type, dropping the last one goes back to your default types, a long press hides one type from a full row, and the logo circle ("Your types") drops the pick so Settings' default types show again and, on a phone, closes the row (a chevron closes it without changing anything). Until 0.3.45 the logo circle picked every type, which turned on what Settings had off (Nils, 2026-11-07). A pick that lands on exactly the default is stored as no pick; one that covers every type when the default does not is stored as every type (`lib/typePick.ts`).
- **The calendar's weeks start on Monday** (2026-10-18), in the grid and in the list view's "This week".
- **The widget's heading is an eyebrow**, small and mono (2026-10-18), so the rows get the room.
- **A browser check proves nothing about the Android build.** The same component runs on both
  and a prop one accepts can crash the other: `accessibilityRole="navigation"` is fine on the web
  and killed the app at launch on the phone, with tsc, the tests and the site all green
  (`AppNav.tsx` sets it on the web only). A change to a shared component is not checked until an
  APK with it has opened on the device.
- **A data attribute is written `dataSet={{ item: 'grid' }}`, never `data-item="grid"`.**
  react-native-web keeps a bare `data-*` prop in the server render and drops it in the browser,
  so the static page gets its layout and the running app silently does not. `part()` in
  `components/itemLayout.ts` is the helper.
- **Every write transaction goes through `inTransaction` (`lib/db.ts`), never
  `db.withTransactionAsync` directly.** expo-sqlite's helper is a BEGIN and a COMMIT on the one
  shared connection, and nothing stops a second caller starting in between: its BEGIN fails, its
  ROLLBACK cancels the first caller's work, and that one then dies with "cannot rollback - no
  transaction is active". The catalog download and the pull of your rows overlap in any tab or
  install that is still downloading, and what the screen showed was "Could not refresh your
  library" over 0 titles. `inTransaction` queues them.
- **A re-read keeps the screen; only another page blanks it** (2026-10-18). Rating a title can bring it
  into the catalog copy, which bumps `catalog.revision` a few seconds later; a screen that set its list
  to null on that bump redrew the grid at the top. `FacetScreen` and the item page's rails remember which
  page they were showing (a ref) and reset only when that changes.
- **A provider card carries its genres** (`CardItem.genres`: Open Library subjects, TMDB genre ids by
  name through `@/lib/tmdbGenres`, IGDB genres and themes from the Worker), so a facet page estimates a
  Fandex Score for a title nobody holds from them and the page's own facet (`estimateFacets`,
  `lib/facetImpact.ts`). The Worker's game routes key their edge cache on `GAME_CARD_VERSION`; bump it
  when `gameCard` changes, or the old shape is served for up to a week.
- **A screen that shows your rows must say when they are still arriving.** A fresh tab or a new
  sign-in has an empty copy for some seconds. Insights said "No rated items" and the episode
  tracker said "0 of 19 watched" in that window, and a tick made from the second one would have
  been a second play on Trakt. `auth.rowsSyncing` is the flag; the tracker disables its ticks on
  it. Its sibling: after a failed write, read the device again. Putting back a snapshot taken
  before the request paints over rows that arrived while it was out.
- **The website counts pageviews, the app does not** (`lib/pageview.ts`). One POST to `/v1/t/pv` per page opened, sent
  only by the web build on fandex.org. ⚠️ Never send it from Android: the request has no Origin, the Worker files it
  under "crawler", and the privacy policy says the app is not counted. A static title page counts itself with an
  inline script and leaves the path in `window.__fxpv`, so the app does not count the same visit when it starts there.
- **The widget's text is a picture** (`modules/up-next-widget`, `WidgetText.kt`). A launcher does not load another
  app's font files: `android:fontFamily="@font/…"` on a widget's TextView compiles, installs and is drawn in Roboto.
  The text is drawn in the app's process with its own fonts and handed over as a bitmap, cut to the widget's width,
  with the words set as the content description. Each row is the app's Up next row; change the two together.
- **A sheet pads its foot by the system bar's inset** (`kit.tsx`, `Sheet`). Android draws a modal edge to edge, and
  without it the last row sits under the navigation bar.
- **Where a title can be watched or played is its own table, filled per country** (`lib/platforms.ts`,
  `item_platform`). The Worker's `/v1/catalog/platforms?region=` answers for the whole pool at once;
  the device asks once a day and again when the account's country changes, because a streaming
  line-up belongs to a country. Names become the site's platform keys (`@/lib/platformKeys`) on the
  device. The filter sheet's "Available on" and the Settings picker both read `usePlatformIndex()`,
  which is null until the copy is read: treat null as "not known yet", never as "on nothing".
- **No air date means not aired** (`lib/upNext.ts`, `readProgress`, and the two list queries). Trakt lists the first
  episode of an announced season with a placeholder title and `first_aired: null`; reading that as "out" put shows in
  Up next that nobody can watch. The site had the same rule and the same fault.
- **The series rail reads the PROVIDER'S franchise key, before bundles and hand-made attaches** (`lib/related.ts`, `seriesForItem`, `FacetIndex.byRawIp`): TMDB's collection is the eight Harry Potter films, Open Library's series the seven books, and the mixing into one 40-title franchise is Fandex's. So a title attached by hand never joins a series rail, by design; it is in "More from". The rail needs three titles of one medium, is cut to 20 by crowd attention, reads oldest first, and is left out when it would repeat the franchise rail. Its title names the medium when the provider's key is the franchise's ("Harry Potter books") and the series when it sits inside a bigger one ("The Dark Knight series").
  - **A card in a franchise's rail says which part of its series it is, and the rail is in order** (`lib/seriesParts.ts`, 0.3.75, 2026-11-29; Nils: a card prints no title, so nothing said which are the main titles or which comes first). The type chip holds it where a new season says "Season 3": "Part 2" for a numbered part, else "Novella", "Short story", "Collection", "Side story" or "Spin-off". "More from" reads the numbered parts 1, 2, 3, then what a provider placed between them, then everything else OLDEST first (it was newest first from 2026-08-23), and a line under its title says the page's own place ("This is part 2."). Since 0.3.76 the page's own title is a card in its rails too, at its place (Nils: on Dune: Part Two "that part is currently missing in the rail, and I just want to see the entire thing"); never a rail of that one card alone, and it carries no mark of its own beyond that line. Only what a provider states is printed: a book's place is Hardcover's (`seriesPart` on a series answer's card, [worker.md](worker.md)), a film's number is its place in its TMDB collection by release date (`releaseOrderNumbers`; Star Wars 1977 is part 1, The Phantom Menace part 4), and a film is a spin-off when it is in the franchise by a hand attach alone (`FacetIndex.filed`) and the franchise's own collection numbers its films (Rogue One). A film in no collection still gets the numbered films of the collection named like its franchise (`tmdbCollectionNamed`). **A game gets no number**: IGDB's collections mix main and side games and state no order. A held card takes its place from the provider's card of the same title (`titleIndex`), and the series rail is left out once every one of its titles is a placed part, since "More from" then opens with exactly those. The franchise page's cards carry the same labels, without the spin-off one.
  - **A book's page has "Where to buy"** (0.3.78, 2026-11-29; Nils): Amazon, Kindle and Audible rows in the "Where to watch" row style, after it in the page's order, on every book. `buyLinks` (`src/lib/buyLinks.ts`) makes them from the page's `region`, the book's `titles`, its first author and `editionIsbns` (a print ISBN-10 per language, from Hardcover): plain links, the logo square holds three letters until the shops have brand marks. A line under the rows says so when the edition is not in the country's language.
  - **An author's page has a rail per series of the author's** (0.3.77, 2026-11-29; Nils: "If I go to Brandon Sanderson, I want to see the rails for all his book series"): `providerFacet` asks `/v1/facet/books?kind=author-series` for anybody Open Library knows a book by (an actor's page asks nothing), the series' cards join the page's cards so the type row, filters and sort reach them, and `authorSeriesRails` (`lib/franchiseSeries.ts`) puts each series in a carousel in reading order with "Everything else" under them. A page card stands in for the provider's copy of the same title, a card is in one rail only, two cards make a rail, and a rail's cards carry no credit line (cards of two heights otherwise). A series holds books the author did not write (The Wheel of Time on Sanderson's page shows all fourteen).
  - **A request whose answer the app reads something new from carries a new `v`** (`SHELF_ANSWER` in `lib/api.ts`, 0.3.77). Android keeps a GET's answer on the phone for as long as `Cache-Control` says (an hour for a shelf), across an app update: 0.3.75 read a series' places from an answer kept from before the Worker sent any, and Mistborn showed two books and no parts for an hour.
  - **The franchise page's carousels are the same split** (`lib/franchiseSeries.ts`, 2026-10-18; in part order since 0.3.75, and a book Hardcover placed joins the books carousel whether or not Fandex holds it): a provider key of this page cut to one medium, three titles or more, oldest first; a page that would be one carousel and an empty grid stays a grid. A title the device does not hold joins its franchise's own series when it came from TMDB's collection, and from Open Library only when the Worker holds it (that search returns box sets and books about Harry Potter); a game it does not hold goes in the grid. ⚠️ **A game's series is its IGDB collection, not its franchise** (`seriesOfFacet`, since 2026-10-18): IGDB files every Harry Potter game under one franchise, and its collections split the 2001 to 2011 tie-ins ("Harry Potter") from the LEGO games ("Lego Harry Potter"), with Hogwarts Legacy in none. They ride on the franchise facet as `series`: `[]` is in none, absent is not known (stored before collections were asked for), which falls back to the franchise. The same reading feeds the item page's series rail.
- **A facet page is the device's rows first, then TMDB's** (`lib/facetProviders.ts`, `FacetScreen.tsx`). The catalog
  copy holds what somebody acted on, so a director's page built from it alone showed one film. The page asks TMDB from
  the device for the rest (a filmography, or discover by company, genre or keyword) and gives each title the Worker
  already knows its Fandex id through `/v1/lookup`. A title without one opens through `/open/tmdb/…`, which is what
  creates it. Films and shows only.
  - **A person's completion ring counts the whole filmography** (0.3.90, 2026-12-14; Nils: Ti West read 100%, 4 of 4,
    over a list of twenty). Once TMDB has answered, `yours` in `FacetScreen.tsx` counts the device's own cards plus
    TMDB's released films and shows, and the sheet behind the ring says so; with TMDB down it counts the device's
    own as before. A studio's and a tag's ring stay on the device's own cards: their provider cards are the first
    pages of a search, not a full list. What you rated is counted as before.
  - **A person's Insights row counts the same** (0.3.91): both go through `beyondOwn` (`lib/filmography.ts`).
    Insights asks TMDB for the people its list is showing, at most 200 (those on the most of your titles), two
    requests a person and four at a time (`lib/useFilmographyCounts.ts`); the credits are kept a week per person and
    a visit to the person's page refreshes them. A row shows "…" until its answer is in, and the device's own count
    where TMDB could not say or the person is past the 200. The kept credits are deleted at sign-out, since which
    people were kept follows from the library. Seen on the local stack: Stanley Kubrick 5 of 24 on both. One gap:
    a library title the device's catalog copy lacks is counted as yours on the page and not on the row.
  - **The page asks Fandex to hold its top 20** (0.3.90): a person's or a studio's page sends its most popular cards
    as `want` on its lookup (`holdCards`, `WANT_TOP`), and the Worker stores the ones it lacks for somebody signed
    in ([worker.md](worker.md), lane 4), so they carry a real score on a later visit.
- **A show's episodes come from two places.** The Worker's `/v1/shows/{id}/episodes` holds the
  seasons (stored from TMDB at ingest and by a cron walk since 2026-10-30, `docs/worker.md`), and
  episode lists only for seasons somebody opened on the old site. For the rest the
  item page asks TMDB from the device when a season is opened (`tmdbSeasonEpisodes`), which is
  when the site asked. How many you have watched is counted from your own rows, never from the
  episode list, so a season whose list is not loaded still reads right.
- **`mobile/` is its own package.** Excluded from the root's `tsconfig.json`; the root's
  `npm run lint` covers it (its generated folders are ignored in `eslint.config.mjs`). CI runs
  `tsc` and the tests as the `app` job.
- **Two import prefixes.** `~/…` is the app's own `mobile/src`. `@/…` is the SITE's `src`, one
  directory up, so the app can import the site's pure modules unchanged (`metro.config.js` and
  `tsconfig.json` both map it). Today that is `normalize.ts` and `countries.ts`. A site module
  imported here must not reach `@/lib/db` or anything Node-only: the Worker's rule.
- **The item page is two files, and the split is the website's.** `src/components/ItemPage.tsx`
  is the title as everybody sees it and knows nothing about who is looking: no database, no
  session, no router. `src/app/(tabs)/item/[id].tsx` loads the item and passes what is yours (your state,
  your score, the rating row) in as `personal`. The website renders `ItemPage` alone to HTML, so
  anything device-only imported there breaks that build. `mobile/ssr-probe/` is the proof it
  renders on a server, and where its CPU cost was measured (docs/app-plan.md, "The website").
  The screen answers two addresses: `/item/{id}`, the app's own, and `/{type}/{slug}`, the public
  one (`src/app/(tabs)/[type]/[slug].tsx` re-exports it). On the website it may start under a static
  copy of the same page and removes that copy once the item is on screen (`src/lib/prerender.ts`).
- **The device holds a copy of the scoring pool** in SQLite (`expo-sqlite`, also on the web).
  `catalogSync.ts` pulls the Worker's delta a page at a time and advances its cursor in the same
  transaction that writes the page, so a sync that dies half way resumes from the last page that
  landed whole. **A device with nothing starts from files on fandex.org** (`startFromFiles`, since
  2026-10-11; [website.md](website.md), "The catalog as files") and then asks the Worker once for
  what changed since the site was built. A later sync is one request that usually returns nothing.
  ⚠️ An app built with `EXPO_PUBLIC_API_URL` set (the local test stack) never reads those files:
  they are the production catalog. If the device ends up holding more titles than the Worker's
  pool, a title was removed upstream and the sync starts over, once; a start-over that did not
  help is not tried again for a day.
- **Two sorts are the old site's, in `lib/sortCards.ts`.** "Rating" is the vote-damped average
  (`bayesRating`), so a single 10.0 does not lead. "Popularity" across types ranks each title
  WITHIN its own type and interleaves, because a game's count includes Steam reviews and is not on
  a film's scale: unsorted, 35 of the first 48 were games. With one type chosen it is the plain count.
- **A title's address is `/{type}/{slug}`** (`itemHref` in `lib/cards.ts`, which `cardHref` uses),
  the public one, so the address bar is the one to share. `/item/{id}` is the fallback for a title
  with no slug, and for one `/open/…` just had the Worker fetch. A new link to a title goes
  through `itemHref`; four places did not and stayed on the old address after the cards moved.
- **What you hid is left out of every list that chooses for you, and a name still finds it**
  (`lib/hidden.ts`): Home's rails, Up next, the widget, and Search while nothing is typed. A new
  list that picks titles for the viewer owes the same filter.
- **A button that stays on or off spreads `toggled(on)`, a checkbox `checked(on)`** (`lib/a11y.ts`).
  react-native-web writes nothing for `accessibilityState.selected` on a button, so in a browser
  the state was not in the page at all.
- **Episodes are tracked through Trakt.** A tick goes to Trakt before anything is saved, so the
  tracker gives an account with no Trakt the episode list without boxes and says why.
- **The Scoring admin reads the taxonomy past the browser's cache** (`api.taxonomy`, `no-store`).
  The route is `max-age=300`, and a reload inside those five minutes showed the page from before
  its own save.
- **Every screen names its browser tab** with `usePageTitle` (`lib/pageTitle.ts`). On focus and
  not on mount: the tab screens all stay mounted, so on mount the last one to render would win.
- **Trakt being busy is not "No connection".** A rate-limited preflight is a 429 that the browser
  reports as a failed fetch. `traktGet` throws `TraktBusyError` for a 429, and for a failed fetch
  while the browser says it is online; Up next stops asking for that run and says so.
- **The device holds a copy of your rows**, replaced wholesale when the Worker says they changed
  (`stateSync.ts`). The replace deletes, so every page is fetched into memory first and the delete
  and the inserts are one transaction: a pull that fails leaves the library as it was. That is the
  prune invariant, on the device.
- **Signing in has two flows, and neither needs the client secret.** On Android the default opens
  Trakt's consent page in a browser tab, which returns to the app through `https://fandex.org/auth/trakt` (above) with a
  code the app exchanges itself (with PKCE and a `state` check). One tap for somebody already
  signed in to Trakt. `src/app/auth/trakt.tsx` exists only so the router has a screen for that
  address. The fallback, and the web build's only flow, is Trakt's device flow: a short code,
  confirmed at trakt.tv. "Open Trakt" opens the page with the code already filled in, and tapping
  the code copies it. **Anything a person would have to retype must be copyable by tapping it.**
  The Trakt tokens stay on the device (`expo-secure-store` on Android,
  `localStorage` in a browser). The Worker is handed the access token once, asks Trakt whose it is,
  and returns a Fandex session, which the app sends as a bearer header from then on.
- **Trakt syncs from the device** (`traktSync.ts`). It pulls the seven Trakt lists, matches each
  title to the catalog (`POST /v1/lookup` by Trakt id and TMDB id, then `resolve` by TMDB id for
  the few nobody holds, 25 a run), compares with the account's rows whose source is `trakt`, and
  sends the difference through `PUT /v1/me/state`. It runs on opening the app when the last sync
  is over six hours old, after signing in, and from the You tab. **The prune invariant is on the
  device now**, and has four guards: one failed page throws before anything is compared; the
  comparison is against the Worker's rows, pulled fresh first; a title still waiting to be matched
  blocks every delete for that run; and a run that would delete more than a tenth of what the
  account holds is refused. Only `trakt` rows are touched, and an episode ticked in Fandex
  (sources other than `trakt` alone) is never deleted.
- **A write goes to Trakt, then the Worker, then the device's copy** (`itemActions.ts`), and a
  step that fails stops the ones after it. The rules are the site's: a rating marks the title
  watched or played, is written to every row that already carries a score (the rating shown is
  the average across providers), and takes the title off the wishlist; clearing a rating keeps
  the title in the library. Films and shows live on Trakt when the device is signed in to it.
  Games have no provider that takes a rating, so theirs are source `local`. Steam's rows are
  never written or deleted by a rating; only the Steam sync writes them. ⚠️ **TMDB gets no write-back**: the app has no TMDB user
  session, so a rating changed here is not changed on TMDB.
- **Up next asks Trakt, one show at a time** (`upNext.ts`). The Worker's episode catalog stopped
  being filled when the site did, so the device asks `/shows/{id}/progress/watched` and keeps the
  answer in `up_next`. A show is asked again when its ticked-episode count moves, or after six hours
  (watched in the last four months) or a week (older), and on the day a new season of a caught-up show starts and the day after
  (`withPremieres`, from `/v1/catalog/season-premieres`). A run asks about twelve shows, most
  recently watched first; the screen runs up to six passes a visit. The order is the site's: an
  entry sits at the later of "you watched the one before" and "this one aired". ⚠️ "Watched" is
  the later of Trakt's `last_watched_at` and this device's own newest tick for the show: Trakt's
  value lagged a tick made seconds earlier, and a show ticked again and again stayed in second
  place. The tab and the widget share that one ORDER BY and it has to stay the same in both.
  ⚠️ **Trakt's progress can predate a tick made a moment ago** and name that episode as next. Kept,
  it carried the new count and stood for six hours (The Rehearsal, 2026-11-11). When Trakt names an
  episode this device ticked in the last 15 minutes, the device's rows answer as they do without
  Trakt (TMDB), and Trakt is asked again two minutes later (`tickedSince`).
  ⚠️ **Most shows carry no Trakt id** (1,415 of 1,706 pool shows on 2026-11-02): for those the
  device asks Trakt `/search/tmdb/{id}?type=show` once and keeps the answer in `trakt_show`
  ("none" is asked again after a week). A tick names the show by its Trakt id or else its TMDB id,
  from the catalog copy or the page's own item (a show outside the pool is not in the copy), and
  saves nothing when Trakt lists it under `not_found`.
- **Without Trakt on the device, episodes are Fandex's own** (since 0.3.40, 2026-11-07). A tick
  goes to the Worker and the device only, source `local`; Up next asks TMDB's `/tv/{id}` instead
  of Trakt (`localProgress`, `nextLocalEpisode` in `upNext.ts`): the next episode is the one after
  the LATEST you watched, if TMDB's `last_episode_to_air` says it is out, and its title comes from
  the season's list. A show with no TMDB id is stored as caught up. The next full Trakt sync on a
  device that has Trakt sends every `local` tick to Trakt's history with its own time and marks
  it `trakt` at once (`pushLocalEpisodes` in `traktSync.ts`), only after a run that matched every
  title, so an episode Trakt already holds is never a second play. A show Trakt does not know is
  not offered again for a week (`trakt_push_missed` in `meta`). Checked on the local stack with a
  test account: ticks saved as `local`, Up next from TMDB, the calendar's season rule both ways.
  The send to Trakt is tested by unit tests only (no test account has Trakt).
- **The widget is Kotlin in a local Expo module** (`mobile/modules/up-next-widget`), autolinked
  through `expo.autolinking.nativeModulesDir` in `package.json`. That is what keeps it out of the
  generated `android/` folder: the module carries its own manifest entries, layouts and classes,
  so `expo prebuild` cannot wipe it and no config plugin is needed. It is a classic `RemoteViews`
  list, not Glance, to add no dependency. **It holds no logic**, and four things about it are
  each the shape of something that went wrong:
  - **The tick runs the app's own JavaScript in the background, and opens nothing** (Nils,
    2026-10-04: "i dont want it to open anything"). The tap lands on `WidgetTapActivity`, which
    draws nothing and finishes inside `onCreate`; it hands the episode to `UpNextTickReceiver`,
    which starts the headless task `FandexUpNextTick` (`src/headless.ts`, registered in
    `index.js` before the router) and holds `goAsync()` until it finishes. The task calls the
    same `markEpisodeWatched` the Up next tab calls, so the Trakt token, its refresh and the
    write path exist once. A receiver, not a service: a backgrounded app may not start a
    service and a cached one is frozen within seconds, and a receiver in `goAsync()` is neither.
    From a killed process the task answered in about a second.
  - **A list in a widget has ONE tap template**, so one component takes both taps (open a show,
    tick an episode) and tells them apart by the address the row fills in
    (`widget://open/{id}`, `widget://tick/{id}/{season}/{episode}`). The template is mutable, and
    Android 14 only allows a mutable one that names its component.
  - ⚠️ **On Android 12 and later the rows travel INSIDE the widget's one update**
    (`RemoteCollectionItems`, `UpNextWidgetProvider`), not through the list service and a separate
    "data changed" call. The Pixel launcher defers and replays those two channels apart: once the
    rows were new and the taps dead (below), and on 2026-10-20 the taps new and the rows old (a
    tick moved One Piece to the top; the top row still read Sunny and opened One Piece). Every
    redraw runs on one background thread, in order, because a row reads its poster from the
    network the first time. `UpNextWidgetService` is kept for Android 11 and older only.
  - **The widget does not read the app's SQLite file.** Android's SQLite and the one expo-sqlite
    ships are two copies of the library, and two copies on one file in one process do not see
    each other's locks. The app hands the widget its rows (`publishWidget` → `setRows` → a small
    JSON file), whenever it writes `up_next`.
  - ⚠️ **Android defers a widget update sent while the launcher is hidden**, which is whenever
    the app is in front, and on the Pixel launcher the deferred frame did not replace the old
    one: the rows changed and the taps did not. After an app update or a force-stop (either
    cancels every tap a widget has registered) the widget showed the right episodes and every
    tap on it failed, with nothing in any log but the launcher's "Cannot send pending intent …
    ActivityNotFoundException", which it throws for ANY failure. So the app publishes the rows
    again 1.5 s after it goes to the background (`AuthProvider`), when the launcher is showing.
    A widget whose taps are dead and whose rows are right is this, not the tap's target.
  - ⚠️ **The background task opens its OWN database connection** (`useNewConnection: true`).
    Without it expo-sqlite hands back the one connection the app's provider is using, and the
    task's `closeAsync()` closed the app's database: Nils's first tick worked and every call
    after it, in the app and in the next tick, was rejected. Both connections set
    `busy_timeout` (in `migrate`), so a tick that meets the app's own write waits for it.
  - ⚠️ **The receiver clears the "marking" flag itself when the task ends**, whatever the
    JavaScript did. The task used to be trusted to rewrite the rows, and when it died before
    it could, the row sat at "Marking S1 E8 watched…" with no tick and could never be tapped
    again. A flag set in Kotlin is cleared in Kotlin.
  - ⚠️ **The flag also runs out by itself after 35 s** (`busySince`, `UpNextStore.BUSY_MAX_MS`), with an alarm
    that redraws the widget then (`redrawAfterTick`). The receiver lives in the app's process, so a process
    Android ended mid-tick left the row filled and dead (likely what happened on 2026-12-25: both ticks were saved,
    the row stayed on the second). And what is next is waited for at most 10 s (`withDeadline`,
    `lib/deadline.ts`): with no answer the show leaves the list until the app's next run asks again.
  ⚠️ The module needs `com.facebook.react:react-android` on its own classpath for the headless
  API; the Expo gradle plugin does not provide it. ⚠️ The build copies `mobile/modules/` and
  `mobile/index.js` to the short build path too.
- **The Fandex Score is computed on the device** (`fandexScore.ts`, `ScoreProvider.tsx`). It is a
  port of the site's `buildProfile` and `computeFandexScore` with the database taken out: pure
  functions of the titles you rated (with the catalog copy's raw facets), the taxonomy from
  `/v1/taxonomy` (kept in SQLite, re-asked with its ETag on every start and every return to the app, at most once a minute; the Worker answers an unchanged one with a 304 off one kept row) and the facets of the title
  being scored. The profile is rebuilt when your rows, the catalog copy or the taxonomy change.
  The port was proven to give the old site's exact numbers by `scripts/probe-app-score.mjs`,
  which went with the site on 2026-10-23 (tag `old-site-final`); since the same day the app
  departs from them on purpose (a rated title scored without its rating, `softRange`).
  `fandexScore.test.ts` is what guards it now. Keep `fandexScore.ts` erasable TypeScript
  importing through `@/` only, so a script can load it under plain Node to backtest it.
  A title that is not a catalog row (a calendar card, a search result) has no facets on the
  device and so no score until it is opened.
- **The Trakt token is refreshed on the device**, without a secret. The redirect sent with the
  refresh has to be the one the token was issued under, which the device does not record, so it
  tries the site's address, the app's own (before 0.3.82) and then the out-of-band URN.
- **Two public values ship in the app**, as `EXPO_PUBLIC_*`: the TMDB key (TMDB's terms allow it)
  and the Trakt client id (public by construction). `node mobile/scripts/sync-env.mjs` writes them
  into `mobile/.env` from the repo's `.env` without printing them. Anything `EXPO_PUBLIC_*` is
  readable in the bundle; the Trakt client secret, the Twitch secret and the Steam key must never
  get that prefix.
- **The database schema is stepped**, and each step stamps its own version number. Never stamp
  the newest number at the end of `migrate()`: a build with the constant bumped and the step
  missing then marks the database current without creating a table.
- **The design tokens are the site's** (`docs/design/fandex-handoff/02-tokens.json`), as React
  Native values in `src/theme.ts`. Fonts are the same three families, loaded with `expo-font`.
- **The native Android project is generated**, not committed (`mobile/android` is in
  `mobile/.gitignore`). `npx expo prebuild --platform android` recreates it from `app.json`.

## App language (2026-12-21)

The app's own texts follow a setting of their own, "Language" in Settings, in one section with the country since 2026-12-26 (Nils) but separate from it (the country keeps release dates and where to watch). It is kept on the device (`lib/i18n/store.ts`: expo-sqlite's kv-store, localStorage on the web), shown signed out too (as "App language", on its own), and on a first start taken from the phone's languages (`pickLanguage`). Titles follow it: `titleLanguagesForApp` gives the title keys, best first, to `pointTitlesAt` and to TMDB's `language`.

- `lib/i18n/core.ts`: `APP_LANGUAGES` (eight full, the rest titles only), `t`, `tn` (Intl.PluralRules), `num`, `textRecord`. `index.tsx`: the provider, `useT()`, `DICTIONARIES`, `hasTexts`. A language with no file shows English texts and its own titles ("Titles only" in the list).
- `de.ts` is keyed by the English text. A new language is a file beside it plus a line in `DICTIONARIES`; `i18n.test.ts` then lists every missing key. Since 2026-12-22 all eight have one (es, fr, pt as Brazilian, it, zh-Hans, ja), machine translated in the informal form (tú, tu, você, tu); no native speaker has read them. A second machine check on 2026-12-23 fixed wrong meanings, terms and lengths. Terms to keep: Japanese TV番組 for shows (ドラマ leaves out anime) and リリース日 for a release date; Chinese 剧集 is a show, 分集 or 集 an episode, 发行日期 a release date; Italian `righe` for rails, never `file`. Chinese titles stay English (no stored Chinese titles).
- Dates: month and weekday names are one space-separated text each (`lib/dates.ts`), a short month's pattern says `{mon}` and a whole one's `{month}`, Chinese and Japanese counts go in 万 and 億 (`compactCount`), and the patterns (`{day}. {month} {year}`) are texts too.
- Not translated on purpose: the admin and dev screens, provider notices (`about.ts`), What's new, the launch pages (`LaunchPages.tsx`, the website's own). The legal links open `/legal/de/…` in German, `/legal/en/…` otherwise.
- Not yet seen on the phone (no APK has it yet): that a switch keeps the screen you are on (it does on the web), Hermes' `Intl.PluralRules`, and Chinese and Japanese line breaking.

## Commands

From `mobile/`:

| Task | Command |
|---|---|
| Run in a browser | `npm run web` (or the `app-web` launch config, port 8081). ⚠️ It talks to the LIVE API. |
| Run in a browser against a Worker on this machine, with test accounts | `npm run web:local` (or `app-web-local`), after `node worker/scripts/dev-stack.mjs` and with `worker-local` running → [worker.md](worker.md), "The test accounts" |
| Build and publish the website | `node mobile/web/publish.mjs`, from the repo root → [website.md](website.md) |
| Typecheck | `npx tsc --noEmit` |
| Tests | `npm test` |
| Write `.env` from the repo's | `npm run env` |
| Generate the Android project | `npx expo prebuild --platform android` |
| Build an APK | see below |

### Building the APK

⚠️ **It cannot be built where the repo lives.** The repo's path is 91 characters, and the native
build's object files pass Windows' 260-character limit (`ninja: error: manifest 'build.ninja' still
dirty after 100 tries` is how that reads). Two things that look like fixes and are not: a `subst`
drive letter mapped to `mobile/` fails because Expo's autolinking does not look for `package.json`
at a drive root, and one mapped to the repo root fails because Node resolves the drive back to the
real path and Gradle then sees two different roots.

What works is a real short path. Copy `mobile/` and the site's `src/` side by side into one, and
build there. After the first copy only `mobile/src`, `mobile/modules`, `mobile/package.json` and
the site's `src` need copying again; a new native dependency also needs its whole folder under
`node_modules` (its `build/` is the JavaScript, do not leave it out).

⚠️ From Git Bash (the Bash tool included) prefix both copies with `MSYS_NO_PATHCONV=1`, or MSYS
rewrites `/E` as `E:/` and robocopy copies nothing while the build goes on with the old source
(0.3.22's first build, 2026-10-27, carried 0.3.21's code). Check the log says files were copied.

⚠️ Quote every Windows path. Unquoted, bash eats the backslashes: `C:\fx\mobile` becomes
`C:fxmobile`, a folder inside the repo, and the copy filled it with 1.2 GB (2026-11-02). Never
`/XD android` on its own either: it also skips `modules/up-next-widget/android`, the widget's code.

```bash
MSYS_NO_PATHCONV=1 robocopy mobile 'C:\fx\mobile' /E /XD 'android\build' 'android\app\build' 'android\.gradle' .expo
```

```bash
MSYS_NO_PATHCONV=1 robocopy src 'C:\fx\src' /E
```

⚠️ The copy also brings over the READ-ONLY attribute OneDrive puts on folders, and Gradle cannot
delete a read-only folder: `Unable to delete directory …\node_modules\…\build\pluginDescriptors`,
a different library each run (2026-10-27, five failed builds; `attrib -R … /S /D` from Git Bash does
not help, MSYS rewrites `/S` too). Delete the Gradle build folders under `node_modules` before
building (they are caches; the libraries recompile), and stop a daemon a failed build left behind
(`gradlew --stop`, or kill the `jbr\bin\java.exe` process) before trying again:

```bash
cd C:\fx\mobile\node_modules && find . -type d -name build -prune \( -path "*/android/*" -o -path "*gradle-plugin*" \) -exec rm -rf {} +
```

Then, in `C:\fx\mobile\android`, with `JAVA_HOME` set to `C:/Program Files/Android/Android
Studio/jbr` (the JDK inside Android Studio) and `ANDROID_HOME` to `%LOCALAPPDATA%/Android/Sdk`:

```bash
./gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The first build downloads the NDK and compiles every native library: 13 minutes for all four
architectures on Nils's machine (2026-10-04, 119 MB APK). `-PreactNativeArchitectures=arm64-v8a`
builds for a phone only, which is faster and a quarter of the size. The APK lands in
`android/app/build/outputs/apk/release/`. A release build bundles the JavaScript, so it runs
without a dev server. It is signed with the debug keystore Expo generates, which is fine for
sideloading and is not a Play upload key.

**The version lives in `mobile/app.json`** since 2026-10-23: `version` (`0.3.17`) and
`android.versionCode` (`317`, minor times 100 plus patch). Gradle reads it from
`android/app/build.gradle`, which only `npx expo prebuild --platform android --no-install` rewrites
(a cold build after it: 4 min for arm64 on 2026-10-23). Raise both for every APK and name the
file after `version`; before that, the APK's file name was the only version. A Play build is the
same build with `bundleRelease -PfandexPlay` and the upload key → [play-store.md](play-store.md).

## Joining two accounts (2026-10-17)

A way in added in Settings (Trakt, Google, Discord) can belong to ANOTHER Fandex account. With no
titles in common the Worker joins them at once and answers with a session for the survivor. With
some in common it answers 409 `merge-required` with a short-lived proof, the overlap and both
accounts' summaries, and nothing changes until the person chooses.

`AuthProvider` keeps that answer in memory (`pendingMerge`, with the Trakt tokens when Trakt was
the way being added, so the joined account keeps syncing Trakt here) and Settings shows
`MergePanel` above the account list: a port of the old site's, both accounts side by side, what
moves with nothing to decide, what overlaps with a few titles, and two buttons with **nothing
preselected**. `completeMerge` posts `/v1/auth/merge`, takes the survivor's session, and replaces
the device's rows with a forced pull. "Not now" drops the proof; so does a reload. The survivor is
the account the added way in belongs to, and its own settings (country, types, platforms) win.

**Trying it locally:** signed in to a local Worker as either test account, Settings offers
"Connect the third test account". The third account signs in "with Discord", so it can be joined to
either of the others, and the connect goes through the real `signIn()`
([worker.md](worker.md), "The test accounts"). Walked through on 2026-10-17: the form, "keep the
other account's copies", the survivor holding the 9 over the 6, and the device showing it.

## Google sign-in (a browser 2026-10-11, the phone 2026-10-29)

`src/lib/google.ts`, `src/app/auth/google.tsx`, the button in `components/SignIn.tsx`,
`startGoogleSignIn` in `lib/AuthProvider.tsx`.

**On the phone (0.3.23) it is the same trip in a browser sheet, as Discord's is.** The sheet goes
to Google with the Web client, comes back to `https://fandex.org/auth/google`, and that page hands
the answer on to `fandex://auth/google` before anything else runs (a `state` starting `app.` is
how it knows; it keeps an "Open the app" button in case the browser wants a tap). The app made the
secret and kept it, so a token read on the way is useless to anyone else. Google does not send a
Web client back to an app's own address, which is why the site sits in the middle. There is no
Android OAuth client and no native module, and the Worker is unchanged. ⚠️ The phone's sign-in
needs the site published with this page: an app newer than the site gets "Signing you in…" on
fandex.org forever.

The whole page goes to Google and comes back to `/auth/google` with an ID token after the `#`.
No script of Google's runs on fandex.org and nothing reaches Google before the button is pressed,
which is why the privacy policy needs no consent step for it. Before leaving, the tab makes a
secret and gives Google its SHA-256 as the `nonce`; on return it sends the token and the secret to
`POST /v1/auth/google`, and the Worker refuses a token whose nonce is not that secret's hash.

- **The button shows only in a build given `EXPO_PUBLIC_GOOGLE_CLIENT_ID`**, in a browser and,
  since 0.3.23, on the phone (`npm run env` in `mobile/` copies it from the repo's `.env`).
- **The address Google returns to must be on the OAuth client**, per origin:
  `https://fandex.org/auth/google`, and `http://localhost:8081/auth/google` for this machine.
  Without it the button leads to Google's "redirect_uri_mismatch" page. `publish.mjs` asks Google
  and refuses to publish a build with the button while the live address is missing.
- **Scope is `openid profile`, never `email`** (docs/decisions.md). The name and picture are kept
  as the display name and avatar; the privacy policy says so.
- **Settings has a Connect row for each way in the account lacks.** Signing in with a provider
  while signed in adds it to the account. This is how an account made with Google gets its Trakt
  library; signing out and in with Trakt would make a second account, and joining two is not built.
- **`finish()` asks the Worker before it keeps Trakt's tokens.** A Trakt account the Worker
  refuses (it belongs to another Fandex account) must leave no tokens behind, or the next start
  syncs that person's Trakt into this account.

Checked on this machine: the button leaves for Google with the right address; a return with a
made-up token is refused by the local Worker and the screen says so; a return this tab did not
start is refused without asking the Worker; the token is gone from the address bar either way.

**Live on fandex.org since 2026-10-11.** Both return addresses are on the OAuth client. Checked
there the same day, in Nils's Chrome with his account: Google's account chooser named fandex.org,
the token it sent back carried the nonce, the live API answered 200, the tab returned to Settings
still signed in, and nothing was left in the address or the tab's storage. That run was started
from the console, because his browser was signed in and an account with Google already connected
is shown no button. **Not checked: the button pressed by a signed-out visitor on the live site,
and a first-time Google account** (it would create a new Fandex account).

**Google signs you in to Fandex, never to Trakt.** Trakt's tokens stay on the device that got
them (docs/decisions.md, 2026-10-04), and signing out deletes them there (Sign out ends that
device's session; "Sign out everywhere" ends every device's, since 2026-10-23). So a browser signed in with Google holds no Trakt sign-in until one is made in it, and
Up next, ratings and episode ticks, which go to Trakt from the device, answer `TraktAuthError`.
Until 2026-10-15 that read "Trakt needs you to sign in again. You can do that under You", while
Settings showed Trakt as Connected with a Sync button that did nothing: no way to act on it. Now
`TraktAuthError.hadSignIn` separates "never signed in here" from "Trakt dropped it", the message
says "This browser is not signed in to Trakt yet", and Settings shows **Sign in to Trakt** with
a line saying why (`traktSync.onDevice`). Seen on the local stack with a test account given a
Trakt identity row; published to fandex.org the same day. Not in an APK yet.

## Discord sign-in (2026-10-17, switched on the same day)

`src/lib/discord.ts`, `src/app/auth/discord.tsx`, `AuthProvider.startDiscordSignIn`, the button in
`components/SignIn.tsx` and Settings' Connect row. The Worker's half is `POST /v1/auth/discord`
(`worker/src/auth/verify.ts`, `verifyDiscordToken`).

**On the phone a code and PKCE since 0.3.84** (audit row B3): the sheet asks for `response_type=code`
with an S256 challenge, comes back to `https://fandex.org/auth/discord?code=…&state=app.…`, the
page hands the query on to `fandex://auth/discord`, and the app exchanges the code with the
verifier it kept at `discord.com/api/oauth2/token`, with no client secret (Discord's `none`
method, accepted for any app with an S256 verifier: a made-up code with a verifier answers
`invalid_grant`, without one `invalid_client`, read 2026-12-09). The token it gets goes to the
Worker as before. Until 0.3.83 the phone used the browser's implicit grant and the page handed a
TOKEN on to `fandex://`, which any app can register; the page still hands a fragment on, for
those older apps.

In a browser, Discord's implicit grant, scope `identify`: the browser goes to Discord and comes back to
`/auth/discord` with an access token after the `#`, and never leaves the tab. Before 0.3.84 **the phone's browser sheet came back
to `https://fandex.org/auth/discord` too**, with a `state` starting `app.`, and that page handed
the fragment on to `fandex://auth/discord` at once (`APP_RETURN` in `lib/discord.ts`, an "Open
the app" button if the browser wants a tap). Discord gives an implicit-grant token only to an
https address: sent to `fandex://auth/discord` directly it answered "Redirect URI is not
supported by client" after the person said yes (Nils, 2026-10-24), though that address is listed. The Worker asks Discord's `/oauth2/@me` whose token it
is and which application it was issued to, and refuses one issued to any other app. **No client
secret is used anywhere**, which is why the leaked `DISCORD_CLIENT_SECRET` can be reset without
touching the Worker. A `state` made before leaving and checked on return stops a planted token.
The privacy policy says so in both languages since 2026-10-17.

**Switched on 2026-10-17.** The application Fandex lists the three return addresses
(`https://fandex.org/auth/discord`, `http://localhost:8081/auth/discord`,
`fandex://auth/discord`), beside the old site's two. The button shows only in a build with
`EXPO_PUBLIC_DISCORD_CLIENT_ID` in `mobile/.env`, which `npm run env` (`scripts/sync-env.mjs`)
copies from `DISCORD_CLIENT_ID`. Discord answers an unlisted address with an error page only after
the person has logged in, so no publish check can catch a missing one (Google's can).
⚠️ **A new `EXPO_PUBLIC_*` value needs a cleared bundler cache to reach a build.** Metro inlines it
when it transforms a file and keeps the result: the first publish after adding this one went out
with no button. `build.mjs` passes `--clear` since; for an APK run
`gradlew :app:createBundleReleaseJsAndAssets --rerun assembleRelease`. Check the value is in the
bundle, not that the build passed.

## Steam connect (0.3.64, 2026-11-22)

`src/lib/steam.ts`, `src/app/auth/steam.tsx`, `AuthProvider.startSteamConnect` and
`finishSteamConnect`, `useSteamConnect` in `components/SignIn.tsx`, and a Connect row in Settings
for a signed-in account with no Steam identity. The Worker's half is `POST /v1/auth/steam`
([worker.md](worker.md), "Connecting Steam").

**Steam is a connection, never a way in.** The row appears only with a session, and the Worker
refuses without one. Steam speaks OpenID 2.0: the browser goes to Steam's page and comes back to
`/auth/steam` on fandex.org with `openid.*` values in the address. `lib/steam.ts` makes a `secret`
and a `state` (its SHA-256), keeps the secret on the device (never in an address) and compares
the `state` twice on return, with the address the page was opened with and with the one inside
Steam's signed `return_to`. The values go to the Worker unchanged, with the secret. **On the
phone** a browser sheet opens, Steam returns to `https://fandex.org/auth/steam` with a `state`
starting `app.`, and the site hands the answer on to `fandex://auth/steam`; the Worker accepts
only the site's own return page. After a connect the device pulls its rows and runs the first
Steam library sync at once.

## Usage counts (built 2026-11-22, switched off)

`lib/usageCounts.ts`, `components/UsageCounts.tsx`, a "Share anonymous usage counts" switch in
Settings. **Off: `USAGE_COUNTS_LIVE = false`**, and while it is false nothing is counted or sent
and the switch is not shown. It flips after the privacy text is approved, and the Worker has its
own switch (`USAGE_COUNTERS`, [worker.md](worker.md)). Counts are a map in memory; when the app
goes to the background they go out as one batch (`POST /v1/t/usage`) with the visit's length as a
bucket, at most 20 batches a UTC day, never retried. No token, install id or device id travels
with it. Once-a-day flags (`day`, `day:why`, `day:reminder`) give the share of devices that did
something, without knowing any device. What may be sent is `APP_COUNT_KEYS` in the Worker's
`usage.ts`; a new count is added there and in the privacy policy in the same change. The website
sends none of this (it has the pageview beacon).

## Android permissions

`app.json` blocks `SYSTEM_ALERT_WINDOW`, `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE`
(`blockedPermissions`): the app uses none of them, and a library can add them to the manifest.

## Known problems

- **The widget's look and feel is not right yet** (Nils, 2026-10-04: "the ux not feeling and
  looking great"). He deferred the pass and has not said which part. Ask before changing it.
  It is text only, the row swaps to "Marking … watched" for about a second, and it does not
  use the app's fonts.
- **The web build is live as fandex.org since 2026-10-10** ([website.md](website.md)) and was checked there signed out: the calendar, Browse after a full catalog sync, the item page, an unknown address, the You tab. Still not looked at in a browser: sign-in, the Library, the score, rating and saving.
- **Seen twice on the phone, fixed on a diagnosis that could not be reproduced on demand:** Search listed nothing and
  every prepared statement failed with a NullPointerException, half a minute after an update landed while the app was
  in the background. The log showed the app's root started twice in one process. expo-sqlite gives every opener of
  one file the same native connection, so the first root's provider closing it takes it from the second. The Android
  screen now opens a connection of its own (`OWN_CONNECTION` in `src/app/_layout.tsx`). Two installs over a
  backgrounded app were clean afterwards, one of them with two roots; the failure was intermittent before, so that is
  evidence and not proof. A force-stop and reopen cleared it each time.
- **Seen once, not explained:** during a look at the live site with saves blocked, the Trakt sync
  logged `Database not found - nativeDatabaseId[2]` once, after I had moved between pages by
  writing to `history` from the console. Not seen in normal use.

- **A second browser tab runs on a database in memory.** expo-sqlite's web build keeps its files behind exclusive handles on a whole storage folder, so only the first tab of a site can open the stored database; a second tab threw at start and never drew anything (seen on fandex.org, 2026-10-10). `mobile/patches/expo-sqlite+57.0.7.patch` makes the library try four times (a reloaded page's old worker lets go within a second) and then carry on in memory. That tab fetches the catalog and your rows again, about thirty requests, and forgets them when it closes. ⚠️ Tried first and thrown away: a file per tab (the lock is on the folder) and a hand-over between tabs with a Web Lock (it deadlocked behind a background tab). The better fix is one database worker shared by every tab.
- **A fast reload in a browser can fail to open the database.** The SQLite file is locked by the
  page that opened it, and a reload starts the new page before the old one has let go
  (`NoModificationAllowedError`, then `Invalid VFS state` on a retry inside the same page). The app
  reloads itself quietly up to four times, which got through every time it was provoked, and shows
  an error with a retry after that. A proper fix is to wait on the old page's release before
  opening. Android is not affected.
- **The web build's SQLite runs without cross-origin isolation, and the website sends no such headers on purpose.** Checked on the live build: `crossOriginIsolated` is false and the catalog synced. Safari has no `COEP: credentialless` at all, so the app has to work without it anyway. The dev server still sends the two headers (`metro.config.js`), which is why `Trailer.web.tsx` marks its frame `credentialless`.
