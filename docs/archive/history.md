# Project history archive

Everything finished and resolved, in one place — moved out of the active
[TASKS.md](../../TASKS.md), the old root IMPROVEMENTS.md (now deleted, folded
into TASKS.md's audit-summary paragraph), and the old root BUGS.md, 2026-07-18
(and consolidated from three separate archive files into this one the same
day) to keep the working docs short. Nothing here is open; it's a decision/why
record — root causes, commit hashes, verification steps. If you're planning
new work, you want [TASKS.md](../../TASKS.md), not this file. Grep this file
for a keyword rather than reading it end to end. (Internal `[IMPROVEMENTS.md]`
links below are historical artifacts pointing at the "Audit findings archive"
section further down this same file.)

**Contents:** Phases 0–6 (completed execution history) → closed QA/nav/
smoketest findings + H2 (data-model hardening, done) → the five audit passes
(D#/A#/U#/P#/S#, all resolved) → the closed bug tracker → the old budget/
decisions/changelog.

P17) are carried forward live in TASKS.md — they also still appear below for
full history.

---

## The database split in two (2026-12-26)

- **Why:** 421 of D1 Free's 500 MB, 145 MB of it raw provider answers no client reads. Nils's go the same morning: split, delete nothing. PR 140, version d750cfed. How it works: docs/worker.md, "Two databases".
- **Order:** both migrations, copy and compare (31,620 texts; the first run died on wrangler's "fetch failed" at 28,800 and the second finished), deploy, copy again, live checks and an 11-minute tail without an error, a full export of `fandex-raw` loaded back, then the old copies blanked (31,583; the new Worker had moved the rest itself). Restore point of `fandex` from just before, good until 2027-01-02: `00002689-000007fa-0000514d-dbc4a7a2605ed54fde18ad9842ddc0d0`.
- **Result:** `fandex` 238 MB, `fandex-raw` 198 MB. The day cost about 80,000 of the 100,000 row writes.
- **Removed:** four finished one-off walks (Open Library series and titles, IGDB collections, the record packing).

---

## Back at the PC after the OneDrive move (2026-12-26)

- **The checkout:** OneDrive applied the move of 21 Dec on this PC only when it was switched on, while the weekly sweep was pushing, so `.git` and five root files stayed in the old folder. Nothing was unpushed; `.git` was copied over, the five files restored and the worktree `C:\fx\site` repaired. The gradle upload key path and the Claude memory folder follow the new path.
- **Live:** migrations 0014 and 0015, the Worker, 10,307 mood rows, fandex.org published by hand, and voting on tags.
- **Built:** 0.3.92. **Drafts in Play:** the listing in seven more language codes.
- **Measured:** votes do not worsen the score (docs/community-votes.md, "The Fandex Score").

---

## Checked on the phone by Nils (2026-11-13)

- **On 0.3.55 and 0.3.56:** the in-app trailer's picture and fullscreen (the blank panel was the player at zero width, `Trailer.tsx`); a tick on a show's page, in Up next and from the page to the widget all reach the other places at once (0.3.55 for Trakt's stale "next", 0.3.56 for Up next's tick reaching the page, 05fc563).
- **Rings of Power S3E1** reached the top of Up next on its premiere day (0.3.40's `withPremieres`, first time seen live).
- **The "action adventure" tag page lists Game of Thrones** through the bundled "Action & Adventure" spelling (0.3.37), and a tag page he knows looks right.
- **The feel of 0.3.37, 0.3.38 and 0.3.41** (star picker, haptics, press and pop, eased sheets, filter motion) and the widget's smaller heading: "all fine", no numbers to change.
- **Google sign-in on the phone** (0.3.23's browser sheet via fandex.org): fine.
- **Two profile builds on 0.3.49's first start (2026-11-07), closed in 0.3.57.** Not reproduced on 0.3.56: five starts, two of them the first after an install, built once each. The one trigger that rebuilds for nothing was the baseline list, re-asked once a day and a dependency of the profile effect though only the hidden pull fit reads it; under `PULL_SHOWN` false it neither rebuilds nor holds the first build back now (`pullBaseline` in `ScoreProvider.tsx`). Not proven to be 0.3.49's cause. A taxonomy change, a catalog delta or a row sync still rebuild, and should. If a second `fandex_profile` shows on a start again, log which dependency moved.
- **The list header** no longer flickers when a thumb stays down after scrolling (0.3.11), and **a tick made on the widget itself** moves its rows on (0.3.26's rows inside the widget's own update): both work.

## Other emptied, and the weekly sweep made to keep it so (2026-11-06)

- **Nils: "there are still hundreds of tags in the other category ... make it empty".** It held 5,562 (4,493 of them on one title), all arrived since Other was emptied on 2026-10-18, mostly book subjects and TMDB keywords. The weekly sweep's worklist listed only Other tags on three or more titles, so it never saw the rest.
- Sorted by eight subagents reading every tag with its titles (`scripts/taxonomy-sweep/other-brief.md`), every call on three or more titles read again and 70 of the rest sampled; one change ("first person narrative" from perspective to storytelling). 2,303 to theme, 1,153 character, 522 setting, 426 genre, 404 meta, 364 object, 113 audience, 110 mood, 57 mechanics, 34 artstyle, 32 source, 27 mode, 4 perspective. Report and undo: `docs/archive/taxonomy-sweeps/2026-11-06-2009.md`.
- **New category Storytelling** (weight 0.5, what Other weighs) for Hardcover's reader impressions: strong or weak character development, loveable or diverse characters, plot or character driven, slow or medium paced (13 tags, on up to 237 books each). Nothing else needed a new one.
- **The score barely moved** (backtest on Nils's library with and without the moves): games' average miss 1.58 → 1.59, every other medium the same to two decimals, the up gain 1.28 → 1.27. Nothing refitted.
- **A bundled tag now counts as one tag on its page and in Insights** (Nils: "do grouped tags share the same rating average and impact?"). The score already folded bundles, but the tag page gathered only its own spelling and Insights grouped by raw spelling, so "action adventure" missed every show TMDB files under "Action & Adventure" while its impact counted them. `mobile/src/lib/tagBundles.ts`; a bundled spelling's address opens its tag. Franchises were checked the same way and were already right (score, page, impact, "More from"); only the Why sheet's link used the shown name, so a franchise or tag under a chosen name led nowhere. Commit 07857eb, shipping in the next APK and the next nightly site build.
- **The bundles checked, and the weights tested** (Nils: "make sure the bundles are up to date and hooked up correctly; end the sweep with a thorough test if the weighting should be adjusted"). `scripts/taxonomy-sweep/check-bundles.mjs`: no chain and no self-bundle among 686 tag and 158 franchise bundles, but 53 bundles counted in a category their spelling said they should not (a bundle counts under its main tag). 18 moved (12 main tags with no row of their own to character, among them android, monster, soldier, princess; spin off to source; road trip to theme; graphic novels to audience; and three sweep rows by SQL, `2026-11-06-bundle-cats.sql`), 36 kept and recorded as decided, the hand-set ones among them (animals, lion and insects stay Character). `apply.mjs` lost a run of only skips until then. `scripts/score-tune.mjs` searched every weight and found nothing that held on titles it never saw; gains stayed (docs/fandex-score.md §3.11). The weekly task does all of this since.
- **The weekly sweep now sorts every Other tag:** `prepare.mjs` writes all of them to `other.txt`, in 700-line chunks past that, the scheduled task hands one chunk to each subagent with the brief, and `join-other.mjs` checks every output against its input and appends the moves to `actions.json`.

## The Review queue cleared by an AI pass, and tag bundles added to Review (2026-11-06, 0.3.36)

- **Nils asked for the 401 Review cards to be decided** ("I don't know if Warriors: A Vision of Shadows is the same thing as Warriors universe"). Every card was judged on its titles, creators and years and applied through `scripts/taxonomy-sweep/apply.mjs`: 21 franchise bundles (Vision of Shadows and the Super Editions into Warriors, Percy Jackson, Mistborn, the article pairs), 405 attaches (the 225 joins less 36 wrong ones, and 76 new franchises), 112 denials. Publisher imprints from Open Library ("Thorndike Press large print", "Ulverscroft", "G.K. Hall", "Viking compass editions") were never made franchises; the book and film behind each card got its own (Friday Night Lights, 11/22/63, Naked Lunch, My Cousin Rachel, One Flew Over the Cuckoo's Nest, Ben-Hur, and others). Reports and undo files: `docs/archive/taxonomy-sweeps/2026-11-06*.md`.
- **A hand-made bundle undone:** "the warriors" → "warriors" (2026-10-27) put Rockstar's 2005 game The Warriors in the Warriors cat books' rail. Deleted and denied, `2026-11-06-warriors.sql` and its undo.
- **Review never proposed bundling two tags** (Nils: "RPG and role-playing game are the same tag"). New card kind `tag-alias` (`tagAliasSuggestions` in `mobile/src/lib/taxonomySweep.ts`, the Worker's `SUGGESTION_KINDS`): the same letters without spaces or punctuation, a bracket holding the initials of its words, an acronym written in capitals, a plural, and a short synonym list. Tightened on the live vocabulary before shipping: lower-case acronyms read "gore" as "georgian or regency era", library qualifiers ("Identity (Psychology)") matched their subject, and stripping non-Latin letters made "2D-платформер" into "2D". The first run made 601 cards: 579 accepted, 22 denied where the forms mean different things (blue and blues, Marines and marine, Classes and class, Securities and security). Tags 13,459 → 12,881, aliases 108 → 686, no chained alias. Review then held 0 cards.
- **`apply.mjs` learned `deny`, `--limit kind:N`, and a free report name** (two runs in one minute overwrote the first run's undo name until then).

## Shows' cast, the Hardcover walk and book languages confirmed live; 0.3.34 on the phone (2026-11-06)

- **Shows with no cast** (TASKS.md item 6, the `aggregate_credits` fill): Adolescence's API row has 8 cast
  (Stephen Graham, Owen Cooper, ...). The site was published the same day and its page lists them.
- **The Hardcover walk** went out with the Worker deploy of 2026-11-05 (06:44 UTC), as did the book
  languages of 2026-11-03. On 2026-11-06 both walks were idle (`hardcover_walk_idle`,
  `hardcover_moods_idle` in `kv`, cursor reset), 851 of 1,239 books carry a Hardcover link, and Dune
  Messiah has dark, reflective and tense as voted tags (reflective is filed under `other`, not `mood`).
  Whether the unprobed ISBN query was ever refused is not known: it falls back to the search, and the
  walk was idle by the time anyone tailed it.
- **Book languages:** `/v1/search/books?q=die alchemisten&region=DE` answers Hardcover's German
  edition titles ("Der Meister der Elixiere: Die Alchemisten Saga 1"), so the `editions { language }`
  shape is right.
- **0.3.34 on the Pixel 8, over adb:** Insights shows a spinner, then the overview and every rating box
  filled within about two seconds. The in-app trailer plays sound (an AAudio player in Fandex's uid,
  holding audio focus), no error 153, and Back stops it. `screencap` cannot see the video surface, so
  the picture and fullscreen were left for Nils. Search opened on Picks in about 2.7 s, its first hand
  unrated and not on the wishlist.
- **Three phone checks over adb (0.3.35), nothing written:** the Harry Potter book page has a "Harry Potter
  books" rail and the film page a "Harry Potter films" rail, each followed by "More from Harry Potter"
  (the show, Quidditch Champions, Hogwarts Legacy); one tap on Movies in Home's type filter left only
  film cards, and the logo circle brought every type back and closed the row; on Fargo, season 4's
  first episode's details opened the sheet (still, season and episode, date, 64 min, TMDB 6.4, synopsis,
  Mark unwatched and Close as separate buttons), and Close left the count at 31 of 51.
- **Search's Picks, signed in (0.3.35):** the hand at 17:54 (Eagle Strike, Thronebreaker, My Big Fat
  Greek Wedding, Reaper) stayed on a return after 18 s, and a return after 16 minutes on Home dealt a new
  one (The Anthropocene Reviewed, FireFall, Terminator: Dark Fate, Killjoys), unrated and not wishlisted.
- **The facet page's failed-provider line (PR #58)**, on `app-web-local` with the local Worker stopped:
  `/tag/wizards` said "Couldn't load more books or games just now. Try again", the empty state pointed
  at it, and after starting `worker-local` one press filled the page (78 titles, books and games).
- **The gains refit, with books tagged:** `--fit-gains` on Nils's library (1,759 rated, pool 11,513)
  gave 1.28 up and 5.24 down against the live 1.3 and 5.3, so nothing changed. Against 2026-10-27:
  films off by 1.41 / within one 43% (1.40 / 44%), games 1.58 / 40% (1.63 / 38%), shows 1.70 / 36%
  (1.69 / 36%). Books: 26 rated, off by 1.47 against 1.50 for guessing, order ρ −0.18 (too few to read).

## The remote sessions' work shipped, and the planet tag's count (2026-11-02)

- **Shipped:** the widget fix of 2026-10-20 merged (`0029dca`; rows inside the widget's own update,
  first compiled in 0.3.26), the Worker deployed with the show season fill, the site published with
  Search's Picks, 0.3.26 on the phone. The season fill finished the same day: every TMDB show has
  `show_seasons` rows (The Legend of Korra, 4). Dependabot PR #40 (React Native 0.86 to 0.88) closed
  and minor bumps of RN, reanimated, worklets and React ignored.
- **The planet tag page said "9 rated", Taste 4** (`f308d77`, 0.3.27). The 4 carry a stored `planet`
  tag (Alien³, Dune: Part Two, Treasure Planet, Riddick). The page also counted its live provider
  cards: Star Wars, Revenge of the Sith and Interstellar from TMDB discover, where "planet" is keyword
  11, 14 and 17, past the 8 Fandex keeps, and Bastion and Ratchet & Clank: Rift Apart from IGDB's
  contains-match. The rated tile and the crowd line now read the stored-facet titles only. Checked on
  the local stack: a test account's Interstellar, rated 8 and only a provider card there, is no longer
  counted.

---

---

## Product review, 2026-10-23: the fixes (RV1 to RV35)

A journalist-style pass over fandex.org and the native app, logged as RV1 to RV35 in TASKS.md and
decided by Nils the same day (docs/decisions.md, "Added 2026-10-23, the product review"). Commits
`223b004` (score), `ad6b781` (search, add-ons), `90af976` (catalog), `26aaa32` (app and API),
`dd7e009` (docs). Live the same evening: Worker, `worker/scripts/mark-addons.sql` (656 games) and
`data-fixes-2026-10-23.sql` (three slugs, one year) on D1, the website, APK 0.3.15.

- **The Fandex Score (RV1 to RV5).** Backtested on his 1,707 ratings: rank correlation 0.84 as
  shown, 0.29 left-out; no retune of prior, `ip`, minimum count or top-N beat 0.29; ridge
  regression over the same facets 0.28; crowd alone 0.42; crowd plus taste-as-difference 0.44,
  turned down (taste only). Fixed: a rated title is scored leave-one-out (`computeFandexScore`
  subtracts its rating from the baseline and each facet's sums); `softRange` bends the sum into
  0 to 100 past halfway to the edge (max 99.2 on his catalog, was 129); the reason line names the
  row that agrees with the band; no profile rebuild while the catalog copy fills; plain copy.
- **Search (RV6 to RV8).** IGDB gets the term accent-folded; asked for 50, re-ranked: exact title
  (with votes or hype), known games by votes plus hypes, add-ons, the unrated. Books: one card
  per book within Open Library's answer, no "Summary of…" companions.
- **Add-ons (RV10, RV23).** `addon: true` on a game's vector from IGDB `game_type` 1, 3, 5, 6, 7,
  12, 13, 14; rails and Recommended skip them, a search puts them last. Recommended keeps
  wishlisted titles, two a rail.
- **Catalog (RV12 to RV20).** Cyrillic and Greek romanized in `slugify` only; Markdown out of
  book descriptions (`plainDescription`, normalizer and item page); a book year outside 1450 to
  five years ahead is none; a game's date is its earliest (`DERIVE_VERSION` 3); ignored tag
  categories hidden; platform chips through `platformLabel`, PS Vita folded; no RAWG chip, one
  Steam pill; per-source dates only a week apart or more; no crowd number under 20 votes.
- **App, site, API (RV21 to RV35).** Undo toast on Remove from library (the removal waits);
  `logout?scope=device`, "Sign out everywhere" the old call; a phone's busy calendar day is a
  poster and "+N"; "Sign in" on the guest panel; books in the tagline; country from the time
  zone, own age rating first; rail titles `<h2>`; meta descriptions cut at a word; a month three
  days stale rebuilt after answering; 404 for a non-UUID show, HEAD on GET routes, 413 named.
  RV33 needed nothing: the second `User-agent: *` group is Cloudflare's managed AI-crawler block,
  and same-agent groups merge (RFC 9309).
- **Typo-tolerant search (RV9), 2026-10-24, APK 0.3.17.** When an exact search of four letters
  or more finds under five titles, Search adds the titles one slip per word away
  (`mobile/src/lib/fuzzySearch.ts`: one insertion, deletion, substitution or swap; words under
  four letters exact; a query word may be the start of a title word). Same day: the phone's
  Discord sign-in returns through fandex.org (Discord refuses a token to `fandex://`), the site's
  CSP is enforced after a clean signed-in check, the Hardcover key renewed (to 2027-10-24, old
  one revoked), and remasters stay folded (decisions.md).
- **Browser Back (RV24), fixed later the same night.** On the web expo-router pushes a browser
  entry only when the tab navigator's history grows (`fork/useLinking.js`). `backBehavior
  "history"` kept one entry per screen and every title shares one item screen, so Home → Valheim
  → Search → Ocarina moved Valheim's entry instead of adding one, the browser REPLACED Search, and
  Back went to Valheim. Now `fullHistory` plus `lib/tabHistory.ts` (`UNSTABLE_router`): every
  visit is a step with its params, title → title too, and `router.replace` really drops the
  screen it replaces (expo-router's own sliced the history by the route's index, so it only
  jumped: the old SM76 trap). Second bug found on the way, patched in
  `mobile/patches/expo-router+57.0.24.patch`: the browser's own Back did not move the memory
  history's `index`, so the next replace overwrote the entry Forward needed and Forward rebuilt
  every screen (Search lost its query, the arrow went Home). Checked on the local stack: the RV24
  path, Back/Forward/arrow in any mix, title → title, `/open/…` from Home and a failed one, a
  direct load.
- **Duplicate and mis-merged games (RV11), fixed later the same night.** 105 game titles removed
  and 13 re-derived on live D1 by a new `worker/scripts/regroup-items.mjs`, which moves links
  between titles where `fold-items.mjs` could only delete them. The rule came from IGDB's
  `game_type`: ports and same-title remasters fold into their main game, remakes stay apart. Three
  titles were chimeras, links of two works on one row: `/game/final-fantasy-vii` (a cancelled
  Super Famicom concept with the Remake's RAWG link), `/game/dead-space` (a 2011 mobile game with
  the remake's links), `system-shock` (the 1994 IGDB entry with the 2023 remake's Steam and RAWG).
  Rehearsed on a local D1 holding the same 193 titles, undone and compared there. His library:
  no rating lost, 9 rows moved, 2 dropped as the same fact twice; 1,961 → 1,956 library and
  1,707 → 1,705 rated, because five games had been counted twice. 104 old addresses 301 through
  `mobile/web/folded.json`. The cases, the counts and the undo command:
  [rv11-game-twins-2026-10-23.md](rv11-game-twins-2026-10-23.md).
- **Why the chimeras formed (2026-10-24).** The old site attached IGDB to a RAWG or Steam title
  by a name search that always took the best-scoring hit: exact title +100, no parent +50, a
  wrong year at most -15, an undated entry nothing, so FF7's undated Super Famicom concept beat
  the 1997 game. That code is gone. The Worker's `findMatchingItem` kept the other half, a title
  match when either side has no year: for a game both years are now required, nearest year
  first (`worker/test/ingest.test.ts`), Worker deployed. A scan of every title's IGDB entry
  against its RAWG and Steam links found four more (Pokémon Gold/Silver on Stadium 2, The
  Settlers on its mobile game, Black Desert Online on a bundle, a 2016 RAWG page on Valve's
  Deadlock), fixed with `regroup-items.mjs` after a local rehearsal; his rows moved with their
  links, 1,956 → 1,955 library titles, ratings unchanged.
- **The app's memory and the blank Recommended rail (RV31), fixed later the same night, APK
  0.3.16.** Measured with `dumpsys meminfo` on the Pixel 8, the same script before and after
  (cold start, 30 flings through Search, ten title pages each scrolled and its hero swiped, back
  Home). The JS side is small: the Hermes heap is 38 MB with the catalog copy, the profile and the
  rail's pool loaded. What held the memory was pictures. (1) The title page's hero mounted every
  slide: a game screenshot is IGDB `t_1080p`, decoded at 1920 × 1080 (8 MB) and again as a GPU
  texture, so a game with ten took the app from 671 to 952 MB (Gothic 1 Remake). Now only the slide
  on screen and its neighbours. (2) Every rail mounted every card, 65 posters on Home with three in
  view per rail, and their decodes queued ahead of the ones on screen. A rail on a device is now a
  windowed `FlatList` (`RailFrame`). (3) expo-image's default `cachePolicy` ('disk') skips Glide's
  memory cache on Android, so a poster on two screens was two bitmaps; now `memory-disk`.
  Results, 0.3.15 → 0.3.16: Home cold 404 → 309 MB; Search after scrolling 623 → 565; ten title
  pages mean 674 → 615, peak 744 → 699; back on Home 697 → 603. About 190 MB of what remains is
  the GPU's cache: 93 MB once the app is hidden, 0 after `send-trim-memory … COMPLETE`.
  The blank rail was its skeleton, not missing posters. The profile waited while the catalog sync
  was "syncing", and every start runs a delta sync, so the rail waited for a network round trip
  (0.9 s on Wi-Fi, 17 s on the start that hit RV11's start-over). Only a real fill waits now
  (`CatalogSync.filling`: no finished sync on record, or `SyncProgress.refill`); the profile is
  ready 0.7 s after the JS starts and the rail's 2,050 titles are scored 0.5 s later. A pool run
  a newer profile replaced also kept scoring the whole catalog; it now stops between chunks.

## The app verified on the Pixel 8 (2026-10-04, moved out of docs/app.md 2026-10-24)


Everything below ran on Nils's Pixel 8 on 2026-10-04, from the release APK, against the live Worker
and his real Trakt account. The signed-out screens were also run in a browser.

| What | Result |
|---|---|
| First catalog sync, calendar, search, browse, item page, Back | Work. 4,559 titles on the device. |
| Sign in through Trakt's page in a browser tab | Works: back in the app, signed in, library present. |
| Trakt sync | First as a test run that writes nothing: 1,217 watched and 12,396 episodes matched the seeded rows exactly. The real run removed one watchlist row Trakt no longer had and updated 86 episodes with a later play. A second run found nothing to do. |
| Wishlist, rate, clear the rating, remove from the library | Run on one unreleased game (Fandex only) and one unreleased film (written to Trakt), then undone. A Trakt sync afterwards found the account exactly as before. |
| Up next | Lists the next episode per show, and agrees with Trakt's own home-screen widget. |
| The widget | Added from the You tab through the launcher's own sheet. It shows the same shows as the Up next tab, and tapping one opens that show's page, including after a reinstall and a force-stop. The background tick was run from a killed process with a made-up show id: the task started, opened the database, read the session and failed where it should (no such show), in about a second, with the launcher still in front. Nils then ticked real episodes on it: the first was marked, the next stuck at "Marking…" (the two faults under "How it is put together"), and after the fix two ticks in a row ran with the app open behind the launcher and the library untouched. |
| Fandex Score | The profile builds on the phone in 280 ms from 1,680 rated titles (15,243 facets with an opinion, the site's exact figure). Scores show on Browse, the wishlist and the item page with its breakdown. `scripts/probe-app-score.mjs` compared the app's maths with the site's over the same account: **4,559 of 4,559 titles identical**. |

**Real ticks were Nils's to run, and he ran them** (2026-10-04): in the app, and on the widget in the background, several in a row, with the row moving on and the ticked show moving to the top.

## The app plan, day one: a backup off Railway, the Cloudflare Worker and D1, and the start of the Expo app (2026-10-04)

`644ddc2` `bc3f2d2` `6e2325b`. One session, phases 0 to 2 of `docs/app-plan.md`. The live
references are `docs/worker.md` and `docs/app.md`; what is still open is `TASKS.md` item 0.
This entry is the record of what was tried and why, for a grep. Incident detail →
[[cloudflare-worker-d1]], [[expo-app-phase2]].

### Step 0, the backup

A consistent snapshot of the Railway database (`VACUUM INTO`, 236 MB, `integrity_check ok`,
`user_version` 32) was taken, streamed back over `railway ssh` as base64, checksum-verified,
and uploaded to R2 `fandex-backups/railway/`, then read back and verified again.
`scripts/snapshot-prod-to-r2.mjs` repeats it in 40 seconds.

The continuous replica was built as a SECOND Litestream replica beside the Railway one, not
a move. `litestream databases` on the real box listed `s3,r2` for the new config and exited 1
for a deliberately broken one, which is what the entrypoint's fallback rests on. It is inert:
the two R2 secrets were left to Nils, because the dashboard shows a token once and it would
have had to pass through the session. **The restore drill against R2 has NOT run.**

### Phase 1, the Worker and D1

Built, deployed to `fandex-api.fandex-worker.workers.dev`, seeded with 4,560 items and the
one user's rows. 141 tests inside workerd.

- **The port is the site's own code.** Sixteen `src/lib` modules run in the Worker unchanged.
  `verify-derive.mjs` compared every pool item's derived doc with `media_item_projection`:
  4,506 of 4,507 byte-identical, and the one difference was the site's cache being behind on a
  vote count that changed without changing the blob's byte length.
- **The write model held exactly.** Predicted 79,770 row writes for the seed; D1 reported 79,770.
- **D1 keeps the provider blobs** (110 MB of 500), against the plan's "11 MB without blobs".
  Keeping them is what lets an item be re-derived without asking the provider again.
- **CPU, measured:** reads 1 to 4 ms; fetch paths 4 to 7 ms warm and 10 to 20 ms on a cold
  isolate, against a 10 ms limit. Nothing was terminated in about fifty requests.
- **Tried and reverted:** annotating each `res.json()` call site as `any` for the Workers
  runtime types. Replaced by one `HttpResponse` type on `httpFetch`.
- **Probed, not assumed:** D1 refuses `pragma_table_info()` as a table function, which is why
  `userScopedTables()` parses the CREATE TABLE text.

### Phase 2, the app, about a third

An Expo SDK 57 app in `mobile/`. Calendar, search, browse, item pages and the catalog sync
(4,559 titles into on-device SQLite) were verified in a browser against the live Worker.
Trakt device-code sign-in and the library screens were written and **not verified signed in**:
approving the code on Nils's Trakt account was left to him. The Android release APK builds
(arm64, 48 MB) and has not run on a device.

- **The APK cannot be built at the repo's path** (Windows' 260 characters). `subst` to
  `mobile/` fails on Expo autolinking, `subst` to the repo root fails on mixed roots. A real
  short path works: 12m54s for four ABIs.
- **A blank page in the web build was the database file's lock**, held by the previous page on
  a fast reload, and not the migration it was first taken for. The root error boundary now
  reloads quietly.
- **The on-device migration stamped itself current.** A hot reload between bumping the
  constant and adding the step marked the database version 2 with no tables. Each step now
  stamps its own number.

---

## SM50 repaired on prod, the restore drill passed, and the Railway CLI that made both possible (2026-09-01)

`c42baf0` `dffbddb`. Three things that had been "needs a shell on the Railway box" for a
week, all done in one pass once `@railway/cli` was authenticated by Nils's own browser login
(no token stored). Setup and gotchas → [[railway-cli-and-tool-sandbox]].

### The restore drill: PASSED, and no longer due

Generation `c62d7dc17a0fd0cb`, replication lag **369 ms**, snapshot index 6512 plus **475
WAL files** replayed. Restored file **142,024,704 bytes, byte-for-byte the size of live**;
`integrity_check ok` on both; **all eight tables identical**: users 1 · user_identities 5 ·
media_items 4,556 · media_links 8,630 · media_external_ids 7,040 · user_library 1,941 ·
user_watchlist 97 · user_item_state 2,458. Covers migrations 23–26. Scratch file and
uploaded scripts removed; `/app/data/rr.db` never touched.

Repeat after any schema change:

```
railway ssh -- sh -c "litestream restore -config /etc/litestream.yml -o /tmp/restore-test.db /app/data/rr.db"
railway ssh -- sh -c "node /app/verify-restore.mjs /tmp/restore-test.db"   # ship the verifier in first
railway ssh -- sh -c "rm -f /tmp/restore-test.db*"
```

Two checks that CAN be done without the box, and both passed: the schema carries nothing
Litestream's older SQLite would reject (zero aggregate-with-`ORDER BY`, no `string_agg` /
`concat()` / `jsonb_*` / `GENERATED` / `STRICT`; all four schema `ORDER BY`s sit in a
subquery), and the real upgrade path applies clean (a copy of the July backup went
`user_version` **6 → 26** through `scripts/migrate.mjs`, then `integrity_check ok`).

### SM50: applied, and it took three passes to actually be fixed

`--apply` moved 3 links and scrubbed 4 payloads; a re-run reports 0 offenders. **Then
reading the rendered page found two more layers**, which is the reusable lesson: *a data
repair that reports "3 repaired" has not told you the page is right.*

| link | sat on (wrong) | belongs to |
|---|---|---|
| `tmdb:387` SpongeBob SquarePants | Being John Malkovich (movie) | SpongeBob SquarePants (show) |
| `tmdb:67195` Legion | The Raid 2 (movie) | Legion (show) |
| `tmdb:1425` House of Cards | Ratatouille (movie) | House of Cards (show) |

1. **The slugs.** All three movies wore the show's, and slugs are immutable by contract, so
   the link repair cannot touch them (`grep -n slug` on it shows it only READS the column).
   Fixed by the new `scripts/repair-cross-type-slugs.mjs`; the three old urls now 404, which
   is correct because they never named those works, and the `/show/…` urls are untouched.
2. **An `item_ip_override`.** `/movie/being-john-malkovich` rendered a rail headed "More
   from SpongeBob SquarePants" full of Nickelodeon games, written by the 2026-08-14 Wikidata
   sweep while the item still carried the show's title. Removed.

⚠️ **Two "obvious" cleanups that would do real damage**, both measured first: **43 of the 46
slugs shared across types are CORRECT** (slugs are unique per TYPE, so `/game/batman` and
`/movie/batman` are two right answers), and **prod holds 498 ip overrides of which exactly
ONE was wrong** (a crude title-vs-label test flags 53, and 52 are the feature working:
Prometheus → Alien, Andor → Star Wars, every Harry Potter → Wizarding World).

### A false alarm from the same pass, worth keeping for the method

While verifying, I reported that `/movie/being-john-malkovich` rendered no "More like this"
rail where other movies did, and logged it as a pre-existing cosmetic bug. **It was my
measurement.** A real browser shows the rail, and `/api/detail/similar` returns 12 items for
that id. I had been grepping the SERVER HTML with `curl`, and `RelatedRails` is a client
component: it paints from the server render, then upgrades from the API. An item whose
server render fell below `MIN_SIMILAR` therefore has no rail in the HTML and a full one on
screen.

**The rule: `curl` sees the server render, not the page.** Before calling a missing element
a bug, check whether the component that owns it is a client island.

⬜ **What survives as a real, small gap:** on such an item the rail is there for a person and
**invisible to a crawler**, since `/api/` is under the robots `Disallow` and Googlebot
honours that for subresources. That is the standing "a client island fed by `/api/` is
invisible to Google" invariant, hitting a surface nobody had checked. Also unexplained: why
the server render and the API disagree for the same item when both call `buildLocalRails`.

⚠️ **The instructions were wrong and could never have run**: there is no `scripts/`
directory in the runtime image. Ship a script in over SSH, writing it to `/app/` (not
`/tmp`) so Node resolves `better-sqlite3` from `/app/node_modules`. Full recipe →
[[railway-cli-and-tool-sandbox]].

## CATALOG_BROWSE turned on, and crowd stats denormalised onto the row (2026-09-02)

`6b1b835` `ae56f9f`. Two halves of one question: can the catalog serve browse, and can it
be sorted when it does.

**`CATALOG_BROWSE=1` is set and INERT.** The gate is `window >= 200` and the real counts are
`past` **114 / 22 / 196**, `future` **37 / 25 / 72**. It is set in advance so it engages by
itself rather than needing to be watched. ⚠️ **An earlier reading in that session said
426/342/199 and was wrong**; the correction and how a self-consistent wrong number survived
are in [[catalog-growth-execution]].

**Why the future windows can never reach 200**, which rules out resetting the lanes:
`tmdbMoviePage` asks with `region=DE` **and** `with_release_type=2|3`, so "upcoming" means
"already has a scheduled German theatrical date", which really is only a few hundred titles.
`empty` in the backfill means the PROVIDER returned zero rows, so the lane genuinely ran out
at 409. Compounding it, the backfill queries the provider's REGIONAL date while the catalog
stores the MERGED date from `remergeItem`, so an item fetched as "future" often lands in the
past window.

**Migration 27** adds `media_items.vote_count` / `vote_average` / `stats_at`, filled by
`refreshItemStats()` on the catalog timer, 200 rows per 30-minute tick, **zero provider
calls**. It exists because `catalogSectionPage` shipped `voteCount: 0`, which
`decorateSection` turns into `communityVotes: 0`, which the client's Popularity sort reads as
`votesOf(i) = i.communityVotes ?? 0` — every catalog row tied at zero, and a stable sort then
shows ARRIVAL order under a control labelled "Popularity". That is the 2026-08-29 search bug
exactly. Verified on prod: 200/200 non-zero, The Dark Knight 101,598 votes @ 8.8, zero
averages outside 0-10. Rules and traps → `AGENTS.md`.

⚠️ **The boot prune is NOT eating the backfill**, checked so nobody re-chases it: 0 rows
prunable right after a boot, `browsed = 0` → 4,266 and all 259 `browsed = 1` rows pinned. The
backfill writes thin and prunable, `catalogFill.ts` enriches and that promotes to
`browsed = 0`, which is permanent. Only un-enriched rows are swept, so the real cost is
deploy churn.

## gzip /api/ responses, which Next installs a middleware for and then silently filters out (2026-09-01)

`a4edd5d`, live on prod the same day. **`/api/library` went 9.77 MB to 2.23 MB, a 4.39x ratio and
7.55 MB off one request.** It was carried in TASKS.md as "the lever, don't trim anything until it
is pulled" since 2026-08-28, priced there at 8.63 MB, which the payload has since outgrown.

### The bug was Next's, and it takes one line of its own debug output to see

`next.config.ts` leaves `compress` at its default `true`, and
`next/dist/server/lib/router-server.js` really does install the `compression` middleware on **every**
request. Pages come back gzipped. Route handlers do not:

```
GET /discover             -> Content-Encoding: gzip
GET /api/discover/facets  -> no encoding header at all
```

Reproduced against a local `next start` with no proxy in the way, which is what ruled out Railway's
edge before any code was read. Running that same server under `DEBUG=compression`:

```
compression [ 'application/json' ] not compressible
compression no compression: filtered
```

**Note the array.** `compression`'s filter is `compressible(res.getHeader("Content-Type"))` and
`compressible` takes a **string**. The array is Next's own doing: `server/send-response.js` copies a
route handler's Web `Headers` onto the Node response with `res.appendHeader(name, value)`, and
`NodeNextResponse.appendHeader` (`server/base-http/node.js`) is unconditionally
`setHeader(name, [...currentValues, value])`. So every header a route handler sets lands as a
single-element array, the filter rejects it, and the middleware never reaches the size check or
`Accept-Encoding`. Pages never go through `sendResponse`, which is exactly why they are the half
that works. Nothing in our config can reach it either: `compression()` is constructed inside Next
with no options, so its filter is not ours to replace.

The give-away in the headers, worth knowing for next time: the uncompressed `/api/` response's
`vary` lacked `Accept-Encoding`. The middleware adds that BEFORE it checks the size, so its absence
says the request was rejected at the filter, not skipped for being small. The other tell is the
casing: a page's `Vary` is Node's `setHeader`, an `/api/` route's `vary` comes from a Web `Headers`
object, and the two halves of the app were visibly taking different paths.

### What shipped

`src/lib/compressResponse.ts`, wired into `withUser` and `withOptionalUser` (28 routes) plus
`/api/discover` and `/api/facet`, which predate those wrappers, do their own session handling, and
are the two biggest anonymous payloads. Measured on a local prod build against the real database,
and re-measured on prod after deploy:

| route | plain | gzip | ratio |
|---|---|---|---|
| `/api/library` (1,943 items) | 9.77 MB | 2.23 MB | **4.39x** |
| `/api/discover` | 59,393 B | 12,901 B | **4.60x** |
| `/api/calendar/popular` | 10,425 B | 2,387 B | **4.37x** |
| `/api/facet` (person) | 12,221 B | 4,025 B | **3.04x** |
| `/api/discover/facets?q=a` | 1,367 B | unchanged | under the 1,400 B threshold |

Every gzipped body gunzips **byte-identical** to the uncompressed one, carries a correct
`Content-Length`, and gains `Vary: Accept-Encoding`. In the browser, `/api/discover` reports
`encodedBodySize` 14,721 against `decodedBodySize` 64,331, the page renders and the console is clean.

**Railway passes it through unchanged**, which was the one question that could not be answered
locally and the reason this was never bundled into the facet fix: `GET https://fandex.org/api/discover`
answers `Content-Encoding: gzip`, `Content-Length: 12901`, `vary: Accept-Encoding`. No re-buffering,
no stripped header, `Content-Length` intact.

### The rules it keeps, each of which is a way to get this wrong quietly

- **`Vary: Accept-Encoding` always.** Without it any shared cache can hand a gzipped body to a
  client that did not ask for one.
- **The threshold is UTF-8 BYTES, not `String.length`.** Pinned by a test using 500 astral
  characters, where `.length` is 1,000 and the byte length is ~2,000. This repo has already lost a
  cache to that distinction (see the facetCache freshness token).
- **Never double-encode, never touch a `Set-Cookie` response** (copying a `Headers` holding several
  risks collapsing them into one comma-joined value, and every cookie-setting route here answers
  well under the threshold anyway), never touch a non-compressible type.
- **gzip ASYNCHRONOUSLY.** `zlib.gzipSync` on 8 MB blocks the event loop for ~150 ms and this is one
  always-on process serving everybody; the callback form runs on libuv's threadpool. Measured cost
  on the 9.77 MB response: **+133 ms** wall clock, against 7.55 MB less to send.
- **Best-effort throughout.** Reading the body disturbs it, so `res` stops being a valid thing to
  return the moment `arrayBuffer()` succeeds; every later failure falls back to a response rebuilt
  from the buffer, never to `res`.

### What this changes about the trimming plan

`/api/library` carrying ~4.7 MB that only the detail page reads is still true, but it was priced
against the RAW payload. Those fields gzip with everything else, so the real saving is roughly a
quarter of the stated figure, and it still carries the whole risk of dropping a field from a payload
two routes and one component share. **Compression was 5.7x that item on paper and is worth
considerably more than that now.**

## The Fandex Score ramp was written twice, and the tooltip used neither copy (2026-09-01)

`fcfe431`. Nils's feedback item A from the 12th smoke test: `Tooltip.tsx` hardcoded
`var(--color-accent)` for the score, so the explainer's number was **score-independent**. An 88 and
a 30 rendered in the same gold, one line above a band word reading "strong match" or "weak match".
The card and the item page both call `fandexScoreColor()`; the tooltip was the third surface and it
disagreed with the other two.

Fixing that line alone would have left the real problem. `--color-score-high/baseline/low` had been
in `globals.css` since the design landed and **nothing referenced them**, while
`FandexScoreBadge.tsx` carried the same three hexes inline. Two copies of one palette, and only the
copy nobody used had a light theme. `fandexScoreColor()` returns the tokens now.

**Two traps on the way, both already documented, both easy to walk into:**

1. **The tokens had to move OUT of `@theme` into a plain `:root`.** Their only consumer is an inline
   `style={{ color }}` and no utility class names them, so Tailwind v4 tree-shakes them: the `var()`
   would resolve to the empty string, the declaration would be invalid, and every score on every
   card, tooltip and item page would silently inherit its parent's colour, with tsc, lint, the tests
   and the build all green. → [[tailwind-theme-tree-shaking]]
2. **The light values had to move to `:root[data-theme="light"]`.** A plain `:root` and
   `[data-theme="light"]` have EQUAL specificity, and the score block sits later in the file, so the
   dark ramp would have won in light theme. The extra `:root` is what makes the override stick. The
   `--fill-*` tokens already use this shape; the score ramp did not.

**Contrast, measured on `--color-surface-overlay` before changing anything**, since this was not
purely a bug fix:

| | high | baseline | low |
|---|---|---|---|
| dark `#201C18` | 10.43:1 | 10.28:1 | 7.93:1 |
| light `#FFFFFF` | 4.09:1 | 5.92:1 | 3.76:1 |

The tooltip renders the score at 24px, where WCAG's 3:1 large-text bar applies, so all six pass. Two
light values would **not** clear 4.5:1 at body size, which is noted beside the tokens so nobody
reuses the ramp for small light text without re-measuring. In dark it also beats the gold it
replaces (7.03:1) on all three.

**Verified in the browser on real data**, not asserted: the three tokens resolve
(`#5fe39a` / `#cfc9be` / `#f0a04b`), so nothing was tree-shaken, and every card's score paints its
band colour; flipping `data-theme="light"` swaps all three and repaints a live score
`rgb(240,160,75)` to `rgb(185,116,31)`, where it would have stayed dark before. The explainer itself
was opened through the **long-press Sheet**, because its hover twin cannot be triggered in the
browser pane where `(hover: hover)` is false: "Cars", score 56, "weak match", painted
`rgb(240,160,75)` and byte-equal to the same card's badge. It was `#c8a24b` gold before.

Dark theme is otherwise pixel-identical, since the token values are the hexes the component carried.

## PL1 / PL2 / PL3 / PL5 — the platform capability findings, shipped (2026-08-23)

Four of the five `PL` tasks from the `PLATFORMS.md` re-read. PL4 (the Letterboxd
import) is the one still open and stays in TASKS.md. All four landed on
2026-08-23 and reached prod the same day. The full reasoning for each is in its
commit message, which is longer and better than what was in TASKS.md.

- **PL1 — OMDb removed entirely** (`21cfa92`). CC BY-NC 4.0 at every tier, so
  there was no commercial licence to buy and removal was the only option. It
  contributed **zero** to the Fandex Score (which reads facets, and has a test
  forbidding it from reading ratings), and its key had 401'd since before
  2026-08-20, so nothing it provided was reaching a page anyway. Gone:
  `sources/omdb.ts` + its test, `applyOmdbScores`, both call sites, the
  `OMDB_API_KEY` row, the README env row. **Four fields had OMDb as their only
  producer and were deleted from the type rather than left permanently null:**
  `rtScore`, `imdbRating`, `boxOffice`, `awards`. Box office still renders from
  TMDB's revenue (already the fallback); **awards had no second source and is
  simply gone from the item page**; Metacritic survives for games via RAWG and is
  absent for movies and shows, which was accepted. **Certification survives** —
  TMDB appends `release_dates` / `content_ratings` with no extra call, and OMDb
  only unioned into the same field. `imdbId` survives too, from TMDB and Trakt
  external_ids, which PL4's IMDb import matches on. The merge characterization
  snapshots changed, deliberately, because the merged shape lost two fields.
  ⚠️ **`src/lib/noOmdb.test.ts` pins it removed** — a re-add would be one import
  and one call, would pass tsc, lint and the suite, would make the item page look
  *better*, and would only surface as a licence problem once ads ship.
- **PL2 — Trakt's free caps are visible instead of silent** (`9a08b68`). The
  2026 free tier is watchlist 250 / ratings 10k / 5 lists, and nothing inspected
  a rejected write, so a user past 250 got a silent partial push. Surfaced as a
  per-provider sync warning, **not** thrown: the *pull* is what must throw, and a
  throwing push would take the pull down with it and hand `syncProvider` an
  outage under the prune invariant. → `src/lib/traktAccountLimit.test.ts`.
- **PL3 — RAWG dropped from the FACET paths, and deliberately not from browse**
  (`5fdc0c1`). The measurement narrowed the scope: a cold `/tag/{genre}` page
  cost 14 provider requests of which **4 were RAWG**, the homepage cost 0, and
  browse is page-cached, so the entire measured RAWG cost of the app was the
  crawler-driven facet surface. Removed the RAWG tag pull in `facetDetail`'s
  `tagTitles`, the developer/publisher sample, the tag and company pools in
  `publicFacetDetail`, and `rawgJson` itself. **Kept: RAWG as a CONNECTOR** (auth,
  sync adapter, `crossLink`) and `normalizeRawg`, because stored rows must still
  project. ⚠️ **Cutting RAWG from browse too was tried and `discoverFeedSources.test.ts`
  failed — correctly.** Browse is the only place games have two *paginating*
  sources: Steam has no date-windowed pagination primitive, so browse would have
  gone single-source, which is the exact invariant the 2026-08-02 outage bought.
  → `src/lib/noRawgOnFacetPaths.test.ts`.
- **PL5 — Steam's Web API terms read** (`022f94e`). **Commercial use is NOT
  prohibited**, with no non-commercial clause of the OMDb or TMDB kind, which
  makes Steam the only games provider with no monetization cliff. Limit is
  100,000 calls/day, far above anything measured here. Two obligations were
  already met and were *verified* rather than assumed (no outbound Steam link
  carries `nofollow`; the privacy policy names Steam and says what is read). Two
  stayed open and are carried in TASKS.md. ⚠️ **The terms cover
  `api.steampowered.com` and NOT `IStoreQueryService`**, the undocumented store
  endpoint behind the tag search, which remains the larger separate risk. Full
  terms box → `PLATFORMS.md`.

---

## Platform deep dives + the pre-2026-08-20 capability tables (archived 2026-08-20)

PLATFORMS.md was streamlined to three tables (metadata / two-way sync / one-time
import) on Nils's instruction: "I will only read the tables". Everything below is
the prose and the older capability tables it replaced, kept verbatim because the
deep dives cost real research: Hardcover's usage terms, Backloggd's access
method, BoardGameGeek's read-only XML API2, AniList's competing-service clause,
the MB14 per-episode findings and the Steam tag-search investigation.

**Grep this section for `platform deep dives` or a platform name.** The live tables
carry every capability, cost and licence fact; only the reasoning lives here.

## Status legend

✅ `Implemented` live · 🔵 `Hidden` built but hidden in UI · ⬜ `To do` chosen for integration · ❔ `To evaluate` candidate, not decided · ❌ `Rejected` ruled out

## Platforms

Capabilities: **R** read, **W** write, blank = not supported. Rating column for
metadata providers means score read only. **`*`** marks a capability the platform
has in its data model but that is not reachable through a supported official API
(unofficial scraper, closed, or no API — see Notes). Split into **Active**
(actually live in the app) and **Candidates** (evaluated but not built) so a
session working on existing platforms doesn't have to scan 13 speculative rows
it doesn't need — only pull in "Candidates" when actually discussing expanding
to a new platform/media type.

### Active (implemented or hidden)

| Platform | Media | Role | Status | Auth | Wishlist | Library | Rating | Review | Status W | Episodes | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Trakt.tv | movie, show | Connectable | ✅ Implemented | oauth | R/W | R | R/W | | yes | **R/W** | Rating and watched history are separate. **The only platform with per-episode state** (MB14) — see below. |
| Steam | game | Connectable + Metadata | ✅ Implemented | openid | R | R | | | | | Read-only; wishlist pull only. **Also the best TAG source for games** — see below. |
| RAWG | game | Connectable | ✅ Implemented | credentials | R/W | R | R/W | | yes | | No review text. |
| TMDB | movie, show | Connectable | ✅ Implemented | oauth | R/W | R | R/W | | | | No watched concept; library = rated items. Its `/tv/{id}/season/{n}` is the episode CATALOG source, which is a metadata role, not a user one. |
| Letterboxd | movie | Connectable | 🔵 Hidden | oauth | R/W | R | R/W | R | yes | | Hidden until a working API key exists. |
| IGDB | game | Metadata | ✅ Implemented | | | | R | | | | Games catalog + community/critic scores. |
| IMDb | movie, show | Metadata | ✅ Implemented ⚠️ | | | | R | | | | Rating via OMDB — **inherits the OMDB key gap below** (no scores in prod today). |
| Rotten Tomatoes | movie, show | Metadata | ✅ Implemented ⚠️ | | | | R | | | | Critic score, also sourced from OMDB (`Ratings[Source="Rotten Tomatoes"]`) — **inherits the OMDB key gap below**. |
| Metacritic | movie, show, game | Metadata | ✅ Implemented | | | | R | | | | Critic score. |
| OMDB | movie, show | Metadata | ✅ Implemented ⚠️ | apikey | | | R | | | | Feeds IMDb rating, box office, awards. **⚠️ Config, not code: the `OMDB_API_KEY` is currently invalid, so no IMDb/RT scores actually land in prod.** Check this before debugging a missing rating. |

#### Per-episode state — Trakt only (MB14, 2026-08-16)

`capabilities.episodes` is a declared capability like every other column here, and
consumers check it rather than sniffing a response shape. That matters more than
usual: `syncProvider` reads `episodes.read` to decide whether a provider's library
pull is **authoritative** about episodes — i.e. whether an episode missing from it
means "removed upstream". A provider that simply doesn't report episodes must
never be read that way. → [[trakt-sync-completeness]]

- **Read costs nothing extra.** `/sync/watched/shows` already nests
  `seasons[].episodes[]` in the response the library pull makes anyway (only
  `extended=noseasons` suppresses it). Riding on that pull is also what makes the
  prune invariant transfer for free — a pull that throws carries no episode data
  either.
- **Write is one request per batch.** `/sync/history` (and `/sync/history/remove`)
  take a nested shows → seasons → episodes body, so "mark this season seen" is a
  single call, not 24 against a rate-limited API. ⚠️ **A bare `{ ids: { trakt } }`
  at the top level marks the ENTIRE show watched** — the `seasons` array is what
  scopes the write to the listed episodes.
- **⚠️ Two different questions, and they have different answers.** *What have you
  watched* is Trakt and ONLY Trakt — no other provider declares
  `capabilities.episodes.read`, and TMDB has no watched concept at all (its
  "library" is rated items). *What episodes EXIST* is shared metadata that
  **both** can answer, and it needs its own source because
  `/sync/watched/shows` returns only the episodes you HAVE seen — it can never
  say that season 2 has twelve. Conflating the two is how a Trakt-only show
  rendered a blank section on a show Trakt knows everything about
  (2026-08-16, Nils).
- **Catalog source order: TMDB when linked, Trakt otherwise.** TMDB wins on
  stills, overviews and per-season granularity; Trakt's
  `/shows/:id/seasons?extended=full,episodes` returns every season with its
  episodes in ONE public (client-id, no user token) call and is the only source
  for a show nothing ever cross-linked to TMDB.
- **TMDB supplies the catalog, not the state.** Season lists and episode lists come
  from `/tv/{id}` and `/tv/{id}/season/{n}`, filled lazily one show at a time and
  cached a week (`src/lib/episodes.ts`). Deliberately not read out of stored
  `raw_data`: `project.ts`'s keep-list drops `seasons`, so recovering it locally
  would need a `PROJECTION_VERSION` bump plus a full-catalog re-projection.

#### Steam as a game TAG source (2026-08-13)

Steam has by far the best tag vocabulary for games, and it is now what makes a
multi-tag game search work at all. Measured live: `Tower Defense` **4,080**
games · `Deckbuilding` **4,515** · **both together 277**. The same pair returns
**zero** from TMDB, RAWG and IGDB combined — IGDB's keyword list matches a handful
of obscure indies and the other two have no such tag.

- **Search:** `IStoreQueryService/Query/v1` with **`tagids_must_match`** — a list
  of groups that OR within and **AND between**, which is exactly the shape a
  multi-tag filter needs. Tag names resolve via the existing `GetTagList` map.
- **⚠️ `filters.tagids` is silently IGNORED.** It answers HTTP 200 with the whole
  catalog (260,878 records) for every query, so three different tag combinations
  come back byte-identical and all of them look like they worked. A test pins the
  correct key for exactly this reason.
- **`sort: 2`** is measured, not guessed — of sorts 0–5 it is the only one that
  surfaces real titles; the rest are alphabetical or lead with asset flips.
- **Tags were already scored, before any of this.** `normalizeSteam` sets
  `out.tags = d.resolvedTags` and `mergeLinks`' `TAG_SOURCES` already lists
  `steam`, so a Steam link's tags have always reached `extractFacets` and the
  Fandex Score. What was missing was only *search* — tags existed on the ~495
  linked games and nowhere else.
- **Terms:** `IStoreQueryService` is **undocumented** — it is what the store
  front-end uses — but it sits on `api.steampowered.com` behind the existing
  `STEAM_API_KEY`, the same class of dependency as `IStoreBrowseService/GetItems`
  (already used for app details) and rather safer than `searchSteamByName`, which
  scrapes store HTML. It can change without notice. **Re-read Steam's API terms
  on commercial use before flipping `MONETIZATION_ENABLED`** — not a blocker
  while the site is non-commercial, but it is the kind of clause that parked both
  Backloggd and Hardcover.

### Candidates (to do / to evaluate / rejected)

| Platform | Media | Role | Status | Auth | Wishlist | Library | Rating | Review | Status W | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| Hardcover | book (+ audiobook format) | Connectable + Metadata | ⏸️ **Parked 2026-08-03** | personal token only — no OAuth | R/W | R | R/W | R/W | yes | Technically the best books connector, but **parked on its usage terms**, same call as Backloggd: the API is documented as *"only for offline use"*, reachable *"from localhost or APIs"*, with site allowlisting *"a way down the line"*. Also: no OAuth, tokens expire on a shared Jan 1 reset, no app-level credential (which gates the metadata role too), writes undocumented. See deep dive. |
| Open Library | book | Metadata (+ light write) | ⏸️ Postponed with books | account | R/W | R | | | partial | Free open catalog + covers; primary books metadata source. Nothing blocks it — it's postponed only because `book` as a media type is (2026-08-03), and it isn't worth the type's cost on its own. |
| AniList | anime, manga | Connectable + Metadata | ⚠️ Needs Nils | oauth | R/W | R | R/W | R | yes | Capability is fine (OAuth2 shipped, 90 req/min, documented writes). Gated on one TERMS clause barring use in competing list/tracker services — see the deep dive. |
| Google Books | book | Metadata | ❔ To evaluate | apikey / oauth | W | R | | | | Bookshelf write is dated; secondary metadata only. |
| StoryGraph | book | Connectable | ❔ To evaluate | | | | | | | No official API; only a fragile unofficial cookie scraper. |
| MyAnimeList | anime, manga | Connectable | ❔ To evaluate | oauth | R/W | R | R/W | | yes | Alternative / secondary id source to AniList. |
| MusicBrainz / Discogs | music | Metadata | ❔ To evaluate | | | | | | | Album catalog for a future music type. |
| Spotify / Last.fm | music | Connectable | ❔ To evaluate | oauth | | R | | | | User listening data; weak wishlist/rating semantics. |
| Podcast Index / Listen Notes | podcast | Metadata | ❔ To evaluate | apikey | | | | | | Podcast catalog; little standard write-back. |
| BoardGameGeek | board game | Metadata (read-only) | ❔ To evaluate | token (July 2025) | R public | R public | R | | | XML API2 is read-only (no write-back); collection is async + throttled; opens board games as a new type. See deep dive. |
| Backloggd | game | Connectable (read) / Metadata | ❔ To evaluate | none (scrape) | R* | R* | R* | R* | | Unofficial scraper only (public profiles). Built on IGDB ids → a Backloggd wishlist merges/dedupes cleanly with RAWG. Value = merging a user's Backloggd + RAWG wishlists. Blocker is access method, not data. See deep dive. |
| Goodreads | book | Connectable | ❌ Rejected | oauth (closed) | R/W* | R* | R/W* | R/W* | yes* | Full API existed but closed to new keys since Dec 2020, never reopened. Capabilities unreachable. |
| Audible / Libro.fm | audiobook | Connectable | ❌ Rejected | none (no public API) | R/W* | R* | R/W* | | yes* | No public API (only unofficial/reverse-engineered clients). Model audiobooks as a book format instead. |

## Key finding: audiobooks are a format, not a platform

Hardcover, Open Library, and Literal all model an audiobook as an edition of the
same book with a format flag. Adding a `book` media type plus a format facet
(ebook / physical / audiobook) covers audiobooks with no separate integration.
Do not build Audible/Libro.fm connectors. (Still true, and still the right shape —
but `book` itself is postponed as of 2026-08-03, so this is guidance for whenever
books are revived, not a live plan.)

## Priority

**Books are POSTPONED as a media type (Nils, 2026-08-03)** — the connector half
parked on Hardcover's usage terms (see deep dive), and a `book` type with no
connector and no settled catalog source isn't worth the surface it costs. Open
Library alone remains viable whenever books are revived; nothing about it is
blocked, it just isn't worth doing on its own right now.

1. **Anime / manga** — AniList. Capability-ready (OAuth2 shipped, 90 req/min,
   documented write mutations, extends the show model rather than adding a type)
   but **⚠️ gated on a TERMS clause, not on engineering** — its API is barred from
   "competing noncomplementary services of the same nature… Anime/Manga
   list/tracker services". The **metadata-only** half is unaffected and could ship
   independently. See the deep dive at the bottom of this file.
2. **Books** — ⏸️ postponed. Revive via Open Library (metadata, no auth), and
   revisit Hardcover only if it ships OAuth + the site allowlist its docs promise.
3. **Later phase** — music, podcasts, board games.

### What adding a media type actually costs (measured 2026-08-03)

Sized against the real code while evaluating books, so the next type-adding
proposal doesn't have to re-derive it. **A naive grep badly overstates this** —
72 files match a media-type literal, but most are provider-internal (`"movie" |
"tv"` for TMDB/Trakt API shapes) or tests. The genuine app-level enumeration
points are ~10:

`types/index.ts` (the `MediaType` union) · `lib/schemas.ts:12` (`zMediaType`, the
validation gate) · `lib/constants.ts:4` (`TYPE_COLORS`) · `lib/publicUrl.ts:30`
(`PUBLIC_TYPES` → SEO routes + sitemap) · `components/ui/TypeFilter.tsx:25` and
`components/SubBar.tsx:94` (filter defaults) · `lib/insights.ts:124` and
`components/insights/InsightsView.tsx:166` (histograms) · `lib/affiliate.ts`
(one array + three unions) · `app/api/search/route.ts:13`.

Two findings that matter more than the count:

- **No migration is needed.** `media_items.type` is plain indexed TEXT with **no
  CHECK constraint** (`db.ts:112`), so a new type stores fine on an existing DB.
  This removes `migrations.ts` — and its two-apply-path trap — from the job.
- **TypeScript will not help you.** There is exactly **one** `Record<MediaType,
  …>` in the codebase (`constants.ts:4`). Every other site matches on a literal,
  so adding a member to the union **compiles clean everywhere** while silently
  doing nothing in the other nine. Budget for finding them by hand, not by `tsc`.

## Adding a connectable platform

The registry pattern means: implement the `MediaSource` contract, add a `CATALOG`
entry declaring its capabilities, register it in `registry.ts`. No per-provider
`if` branches elsewhere.

1. Add the `SourceMeta` entry to `CATALOG` (label, color, media types, auth, capabilities).
2. Implement an adapter under `src/lib/sources/adapters/`, covering only the methods its capabilities claim.
3. Register it in `SOURCES` in `registry.ts`.
4. Add auth routes and token handling for its auth model.
5. Handle ID resolution (cross-ref via TMDB/ISBN where possible, else search).

## Deep dives (2026-07-14)

Detailed evaluations for platforms where the one-line table row hides an
important caveat.

### Hardcover — verdict: integrate, gate on auth

GraphQL (Hasura) endpoint at `api.hardcover.app/v1/graphql`. Full read/write:
`me { user_books }` filtered by `status_id` (1 want-to-read, 2 reading, 3 read,
5 DNF) gives wishlist + library in one model; ratings, reviews (`review_raw`),
and custom lists are readable; writes go through mutations like `insert_user_book`
and `insert_list_book`, and per the maintainer anything the UI can do is
available (rating + status writes included). Rich metadata (contributors, tags,
series, covers) means it can also be the books database provider.

Two risks before committing:
- **Auth for multi-user.** Documented access is a personal Bearer API key from
  account settings. Whether Hardcover offers a proper third-party OAuth app flow
  is **unconfirmed (<60% confidence)**. If it does not, each user must paste their
  own token — poor onboarding. Verify this first.
- **Stability.** Still self-described as early-access; schema shifts (they already
  removed `_eq` title search for performance). Rate limiting is informal: space
  writes to ~1/sec, concurrent writes to one list error.

#### ⏸️ VERDICT 2026-08-03: **PARKED — same reasoning as Backloggd.** Books are postponed as a media type.

The gate above was checked before writing any code. It failed, and the deciding
factor turned out not to be OAuth at all but Hardcover's own stated usage terms
(see finding 4). Decision by Nils, 2026-08-03: **park Hardcover, and postpone
`book` as a media type entirely.** Revisit if Hardcover ships OAuth + a site
allowlist, which their docs say they intend to.

The gate fails, and four facts turned up that change the shape of the integration: 

1. **No OAuth, and none shipped.** The only documented credential is a personal
   Bearer token the user copies from `hardcover.app/account/api`. OAuth for
   third-party app login exists **only as an open feature request** on
   [Hardcover's public roadmap](https://roadmap.hardcover.app/feature-requests)
   (accessed 2026-08-03). The roadmap's `developer api` post is marked
   **Released (2023-12-23)** — that is the personal-token GraphQL API, *not*
   OAuth; don't read the "Released" label as settling this question.
2. **⚠️ Tokens expire annually AND reset on January 1st** (per the official
   [getting-started docs](https://docs.hardcover.app/api/getting-started/)).
   Not a rolling per-user year — a **synchronised** expiry, so every connected
   user's book sync breaks on the same day. The prune invariant holds (a 401
   makes the pull throw, so nothing gets wiped), but the failure is fleet-wide
   and annual, and re-onboarding means every user manually re-pasting a token.
3. **There is no app-level credential at all** — which gates the *metadata* role
   too, not just the connectable one. Serving catalog reads from one
   Fandex-owned token means using a personal account token as a shared app key,
   against the docs' own instruction that tokens *"are not meant to be shared
   and should be kept private"*. That is the same class of finding that parked
   Backloggd, and it matters more now that H3/H4 make Fandex commercial.

4. **⛔ The deciding fact — their stated usage terms exclude a hosted site.**
   The same docs page says the API is *"only for offline use at this time"*,
   that *"you can only access this API from localhost or APIs"*, and that
   allowlisting specific sites is something they *"hope to"* offer but that is
   *"a way down the line"*. Alongside: *"You own your data. This means you can't
   use the API to access and use someone else's data."* Fandex is exactly the
   case not yet provided for — a hosted, multi-user site. This is the **same
   shape of finding that parked Backloggd**: not a breakage risk we could choose
   to accept, but building against what the provider says its interface is for,
   which matters more now that H3/H4 make Fandex commercial.

**Other constraints found (recorded so a future session doesn't re-derive them):**
60 requests/minute · 30 s query timeout · `_like`/`_ilike`/`_regex`/`_similar`
operators are **disabled**, so title matching must go through their
Typesense-backed `search` query (rich: `isbns`, `genres`, `moods`,
`contribution_types`, `featured_series`, `rating`, `has_audiobook`/`has_ebook`,
`description`, cover `image`) · reads are `user_books(where: {user_id, status_id})`,
confirming the 1/2/3/5 status mapping above · **writes are NOT documented** in
any guide (no mutations page, no `user_books` schema page) — the `insert_user_book`
claim is the maintainer's word, unverified · a documented max query depth of 3
that their own example query appears to exceed, so it needs empirical checking ·
*"we may reset tokens without notice while in beta"* on top of the annual expiry.

**Consequence:** Hardcover cannot be a low-friction connector today, and cannot
cleanly be the books *database* provider either — both roles want an app-level
credential that does not exist. Combined with finding 4, **it is parked.**
If it is ever revived, the remaining open question is whether writes work at all.

### BoardGameGeek — verdict: metadata/read-only only

Official access is XML API2 (`boardgamegeek.com/xmlapi2/`). As of **July 2, 2025**
the XML APIs require registration/authorization and an API token. It is a read
API (things, collection, plays, hot items, geeklists, search) with **no official
write path** for ratings or collection changes. Reading a private collection
needs authentication as that user, and there is no clean OAuth (the frontend uses
a username/password login endpoint + cookie). The collection endpoint is async
(returns 202 "queued", must poll) and the whole API is aggressively throttled.

Value is real but narrow: it opens **board games** as a new media type (nothing
else covers them) with an excellent catalog (ranks, weights, player-count polls,
a CSV ranks dump), but only as read-only public data. Pursue only if board games
are wanted as a category; do not expect write-back.

### Backloggd — verdict: to evaluate (blocked on access method)

No official public API — only an unofficial community scraper working on public
profiles. So there is no OAuth and no write-back, and scraping is fragile plus
ToS-risky.

The reason it stays on the table: **wishlist merging.** Backloggd is built on
**IGDB**, and we already key games on IGDB ids, so a user's Backloggd wishlist
would dedupe and merge cleanly with their RAWG wishlist at the id level with no
extra matching work. If the goal is a single combined game wishlist across
sources, Backloggd read access adds real value. The blocker is purely the access
method (scrape vs official API), not data compatibility.

**Both open questions investigated 2026-08-02 — verdict: PARKED, and the second
question answers itself.**

- **"Are we willing to depend on an unofficial scraper?"** — the deciding fact
  isn't breakage risk, it's Backloggd's own Terms of Service, which state:
  *"You agree to access the Website through the interface we provide."*
  ([terms-of-service](https://backloggd.com/about/terms-of-service/), accessed
  2026-08-02). There is no separate anti-bot or anti-scraping clause, but that
  sentence covers it: a scraper is by definition not the provided interface. So
  this isn't a "risk we could accept" — it's building on a documented ToS breach,
  which matters much more now that H3/H4 make Fandex a commercial site than it
  would have for a private hobby tool.
- **No official API exists and none is announced.** Checked their public dev
  updates through
  [March 2026](https://backloggd.medium.com/developer-update-march-2026-09248137756f)
  (accessed 2026-08-02): active development, but on bundles/editions/moderation —
  no API roadmap item at all.
- The two unofficial tools that exist are both immature and would be the whole
  dependency: [Qewertyy/Backloggd-API](https://github.com/Qewertyy/Backloggd-API)
  exposes a single generic `GET /user/:username` and documents no wishlist field,
  and [BearTS/backloggd-go](https://github.com/BearTS/backloggd-go) self-describes
  as "scraping their calls and scraping their website realtime" with ~14 commits
  and no documented endpoints.
- **"Is the wishlist publicly readable?" — still UNCONFIRMED**, and deliberately
  not chased further: Backloggd does have a per-game Wishlist status and profiles
  are social by design, but neither unofficial tool documents a wishlist endpoint,
  and settling it means fetching a real person's profile page, which isn't worth
  doing for a connector the ToS finding already parks. If the ToS position ever
  changes (an official API, or explicit scraping permission), this is the one
  thing left to check.

**Verdict: park until an official API exists.** Revisit if Backloggd announces
one — the data compatibility argument above is unchanged and still good, so this
is a blocked-on-access decision, not a rejected-on-merit one.

Note it adds no *metadata* we lack (IGDB already covers that) and overlaps the
video-game space Steam and RAWG already handle. The unique value is the user's
Backloggd wishlist/logs, nothing else.

---

### AniList — verdict: ⚠️ NEEDS NILS (a terms question, not a technical one)

Evaluated 2026-08-13. **Terms first, capabilities second** — that ordering is
what this file exists to enforce, and it is what parked both Backloggd and
Hardcover. AniList passes on capability and stalls on one clause.

**The deciding clause, quoted verbatim** ([Terms of Use](https://docs.anilist.co/guide/terms-of-use)):

> "Prohibited from use within competing noncomplementary services of the same
> nature. This includes, but is not limited to Anime/Manga list/tracker services."

Fandex **is** a list/tracker service. It is cross-medium rather than anime-specific,
so the honest reading turns entirely on "noncomplementary" and "of the same
nature", and that is a judgement about intent that the docs do not resolve. Two
defensible readings:

- *Complementary:* Fandex indexes games/movies/shows and would let a user pull
  their existing AniList list in alongside — it drives traffic to AniList and
  competes for nothing, since we would not host anime lists as a destination.
- *Same nature:* the moment anime entries are tracked in Fandex, it is a tracker
  containing anime, and the clause names trackers explicitly.

**This is the same shape of risk as TMDB/Trakt, and it interacts badly with them.**
H3's standing decision is to stay *under the radar* on the free TMDB/Trakt tiers
and specifically **not** to ask about commercial terms. AniList is the opposite
case: its terms invite contact (`contact@anilist.co`), and asking is the only way
to resolve the clause — but asking also creates a written record of what Fandex
is, which is exactly what the under-the-radar posture avoids elsewhere. **That
trade is Nils's call, not a session's.**

**Everything else is genuinely good** — this is not a Hardcover-style dead end:

| Question | Answer |
|---|---|
| Hosted, multi-user third-party client? | **Yes.** No allowlisting, no localhost-only restriction (Hardcover's blocker). |
| Commercial / donation-funded use? | **Free below $150/mo revenue**; above that needs a commercial licence via `contact@anilist.co`. Fandex is at €0, so the threshold is not live. |
| Rate limit | **90 req/min**, with `X-RateLimit-Limit` / `X-RateLimit-Remaining` headers; exceeding it costs a 1-minute timeout. Comfortable — and far better documented than most. |
| Third-party OAuth, shipped? | **Yes**, OAuth2 authorization-code grant. Not the "promised but not shipped" state that killed Hardcover. |
| App-level credential for metadata-only? | **Yes** — the public GraphQL endpoint serves media queries unauthenticated, so the *metadata* role needs no user login. This is the half that could ship independently of the tracker question. |
| Write mutations documented? | **Yes** — `SaveMediaListEntry` and friends are first-class in the docs, unlike Hardcover's entirely undocumented writes. |

**Two further prohibitions to design against if it ever proceeds:** using the API
"as a backup or data storage service" and "hoarding or mass collection of data"
are both explicitly banned. Fandex's thin-write/catalog-pool pattern — which
persists provider rows locally — is precisely the shape those clauses target, so
an AniList integration could **not** reuse `persistDiscoverItems` the way the
TMDB/RAWG paths do. That is a real architectural constraint, not a footnote.

**Recommended next step:** if Nils wants anime, the low-risk half is
**metadata-only** (unauthenticated queries, no user lists, no local hoarding),
which sidesteps the tracker clause entirely. The connectable/tracker half should
not start until the clause is resolved. **Do not open an adapter on the strength
of "the OAuth works" — that was the exact mistake Hardcover taught.**


---

## Public item urls moved to `/{type}/{slug}` (2026-08-21)

Nils, twice in one afternoon, on the same film: **the url I gave you is now a 404.**

**The cause was not the url shape, it was what the url was made of.** The address
segment was the `media_items` uuid, a ROW id. Spider-Man: Brand New Day was a
browsed-only row (`browsed = 1`, nothing rated or wishlisted on it), and the boot
prune deletes exactly those on every container start. Re-opening the title minted
a NEW row with a NEW uuid. So: browse it, get a url, deploy, url 404s, browse it
again, get a different url for the same film. Verified three times, with prod
`uptime` matching each deploy, and Homecoming (a pool item) returning 200
throughout.

Exposure at the time was small and that is the only reason this was cheap: those
urls were never in the sitemap (`listPublicItems` is pool-scoped, a deliberate
PR13 call), and Google had indexed essentially nothing. But item pages carry no
noindex and public facet pages link any title that has a row, browsed ones
included, so there WAS a crawl path to a url that would 404 on the next deploy.

**A title-derived slug survives a delete-and-recreate because it names the work
rather than our storage.** That is why this fixes the churn and is not merely a
prettier url. Nils chose the slug-only option over a provider-id one
(`/movie/tmdb-969681/...`), which would also have fixed it.

What shipped:

- `media_items.slug`, unique per TYPE (a movie and a game may both be
  `spider-man`), assigned by `ensureItemSlug` in matcher.ts's create path after
  `remergeItem` so it uses the merged title, and **immutable** thereafter.
- Migration 19: column (guarded, as `browsed` is), backfill, then the unique
  index. Backfill order is `browsed ASC, created_at, id` so a real catalog item
  wins the bare slug over a title someone scrolled past, and so the whole
  assignment is deterministic.
- `pickSlug`: bare slug, else `-{year}`, else `-{year}-{n}`. **40 of 2,530 titles
  collide within a type** on the real catalog, all genuine remakes. Storing the
  slug is what handles that; computing it at read time would send both Draculas
  to one page.
- Routes: `[type]/[slug]/page.tsx` renders, `[type]/[slug]/[legacy]/page.tsx`
  308s the old 3-segment url and never renders. The segment names read oddly
  because Next requires sibling dynamic segments at one depth to share a name.
- `slug` threaded through every card payload (pool vectors, library, calendar,
  discover, facet pages, both item-page rails, up-next). `publicItemHref` falls
  back to the legacy uuid url when a payload lacks it, so nothing can break; it
  just costs a 308.
- `facet_page_cache` key bumped to `v2:` — the payload gained a field and that
  cache is persisted for 24 h.

Verified: **both apply paths produce byte-identical slugs over 2,636 rows** (the
in-process one via `getDb()`, then a copy rewound to `user_version = 18` and run
through `node scripts/migrate.mjs`), zero duplicate `(type, slug)`, unique index
present. On a real prod build: `/movie/the-matrix` 200; the 3-segment url, a
stale-slug 3-segment url and a bare `/movie/{uuid}` all land on it; canonical,
og:url and JSON-LD all carry the slug url; the sitemap ships 2,538 items with
**zero** uuids; and every card on a facet page and both item-page rails link
slug-first with no uuid links left.

Telemetry note: `normalizePathKey` keeps the key string `/[type]/[id]` for both
arms. Renaming it to `[slug]` would split every item page's history across two
keys in the dashboard for nothing.

**Found while verifying, not fixed:** a facet page ships its item data in the
flight payload but renders **zero `<a href>` in the server HTML** — the grid only
exists after hydration. Googlebot renders, so the links are probably seen, but a
crawler that fetches HTML and stops sees a facet page with no outbound item
links. Related to the open `docs/seo.md` item about item pages linking to no
siblings.
## The item page's two related rails — franchise + "More like this" (2026-08-21)

Two changes to `/api/detail/similar`, one session, both reported by Nils from prod.

**1. The rail never carried your own rating.** The route built each card with title, poster, date and
Fandex Score and then deliberately skipped user state, with a comment saying so: "these are
catalog-wide recommendations, not a list the viewer already curated". That reasoning missed what
`ActionCells` does with it — it reads `rating` / `onWatchlist` to decide whether its two buttons are
INDICATORS or PROMPTS. So a title rated 9 showed a blank "Rate" button here and a 9 on Home, and
rating from the rail read as a first rating rather than a change. Fixed with one
`getUserStateMap()` pass before serializing; anonymous callers return before the queries.

**2. The franchise rail.** Nils: "now that we have franchise data, can we add another carousel
before the 'more like this' carousel that shows all entries of that franchise from all media types?"
Built as `src/lib/franchise.ts` (pure, injected candidate lookup, same shape as `similarItems.ts`)
plus a payload field on the same endpoint, rendered by `RelatedRails.tsx` (was `SimilarRail.tsx`).

Decisions worth keeping:

- **One endpoint, one component, because of the DEDUPE.** An `ip` facet is rare, so it carries a high
  idf, so franchise siblings rank at the very TOP of "More like this" — two rails built independently
  would show the same title twice on one page. The franchise members are dropped from the lower rail
  and `rankSimilar` is asked for `RAIL_CAP + franchiseSize` candidates to absorb the loss (free: its
  cost is the capped per-facet scan, not the final slice).
- **Zero provider calls.** Everything is an in-memory read of the pool the Fandex Score already keeps
  warm. Asking TMDB for the rest of a collection would give a more complete rail, and the item page
  is public and crawlable — the one place a per-view provider call turns into a burnt free tier.
- **Chronological, not ranked, and not filtered to the item's own type.** A franchise is a timeline
  and the rail is an index, not a recommendation. Undated entries sort last.
- **The largest franchise wins when an item carries several** (IGDB's `franchises` is an array).
  Unioning would mislabel the header. Note the case this ISN'T: "Star Wars Collection" and
  "Star Wars" already collapse to ONE key in `ipKey()`, which is the whole cross-media feature.
- **`ipDisplayLabel()`** peels the same trailing words off the DISPLAY string, so the header reads
  "More from Star Wars" rather than TMDB's "Star Wars Collection". It can't be derived from the key:
  `personKey` lowercases and strips punctuation, so "Yu-Gi-Oh!" would come back "yu gi oh".
- **The derived-facet path needed `applyIpFacets()`.** `getCatalogFacets` is alias- and
  override-resolved by `buildEntries`; the `facetCache` fallback for a non-pool item deliberately is
  not, so without it a franchise lookup there misses every bundled spelling and every hand-attached
  show.

**Sized against the real catalog before building** (628 franchises over 2,538 pool items): the median
franchise holds ONE item, only 226 hold more than one, and just 42 span more than one media type. So
most titles show no rail at all, and that is the DATA being thin rather than a bug. Star Wars is the
largest at 24 (11 movies / 6 shows / 7 games) — the cap of 40 truncates nothing today. Verified
logged in on prod's data: Star Wars renders 23 siblings across all three types in date order with his
ratings attached, Fallout's show renders 18 games.

## Litestream outage, the fix, and the restore drill that closed it (2026-08-17 → 2026-08-20)

**Backups were dead for two days and nothing alarmed.** Found in the Railway deploy log while checking something else. Litestream logged this once a second:

```
malformed database schema (user_watchlist) - near "ORDER": syntax error
```

Migration 16 wrote `json_group_array(source ORDER BY source)` into the wishlist view. That is **SQLite 3.44.0+** syntax; **Litestream v0.3.13 embeds ~3.40**, and SQLite parses the whole schema before preparing any statement, so the backup daemon could not run a single query. **Railway volume backups are Pro-plan only** (re-confirmed 2026-08-20: the Backups tab reads "No Backups. This service's volume does not have any backups"), so Litestream was and is the only copy.

Everything else stayed green throughout: 820 tests, lint, `next build`, `/api/health` reporting `db: up`, every read site working. The only process that could not read the schema was the one whose output nobody watches.

**Fixed** (`9d63a68`): the sort moved into a subquery; migration 18 applied it to prod. Verified byte-identical on all 2,023 live rows, through both apply paths, and against a real SQLite 3.40 CLI.

**The 340 MB WAL was this bug, not a benign high-water mark.** Litestream could not advance its read position, so SQLite could not checkpoint past it, which is why `wal_checkpoint(TRUNCATE)` answered `busy: 1` twice. STATUS/PR17 had recorded it as a quirk needing no action from 2026-08-12 to 2026-08-19. A WAL that will not truncate is a symptom to chase.

### ✅ The restore drill, run 2026-08-20 — PASSED

Run in the Railway Console on the live container. **"Replicating" and "restorable" are different claims**, and only the first had been checked since the fix.

```
litestream restore -config /etc/litestream.yml -o /tmp/restore-test.db /app/data/rr.db
```

Restored from generation `c62d7dc17a0fd0cb`, applying WAL indexes 19 → 47, finishing at `renaming database from temporary location`.

- Restored file: **161,644,544 bytes — byte-for-byte the same size as the live `rr.db`**
- `PRAGMA integrity_check` → **ok**
- Every table counted against live, in the same process:

| table | live | restored |
|---|--:|--:|
| `users` | 1 | 1 |
| `user_identities` | 4 | 4 |
| `user_item_state` | 2419 | 2419 |
| `media_items` | 2770 | 2770 |
| `user_episode_state` | 12342 | 12342 |
| `show_episodes` | 7055 | 7055 |
| `media_links` | 5224 | 5224 |

**ALL TABLES MATCH.** Scratch file removed afterwards; `/app/data/rr.db` unchanged at 161,644,544 bytes with its original mtime, confirming the live database was never touched. Prod stayed up on the same boot throughout.

**The rule this cost two days to learn: a restore drill proves the backup you had THAT DAY, not the one you have now.** It passed on 2026-08-12, migration 16 broke replication on 08-17, and nobody noticed until 08-19. **Re-run it after ANY schema change.**

## AN — the anonymous surface, and the end of platform colour-coding (2026-08-18)

Commit `f5bad29`, live on prod the same day. Nils got logged out of his own browser, used Fandex as
a visitor, and reported six things in one message. They turned out to be **one root cause wearing
six costumes: every gate answered by DISAPPEARING** — a redirect, an empty dropdown, a missing
button, inert text — **instead of asking to sign in.** Nothing crashed, nothing 500'd, `tsc`, lint,
788 tests and `next build` were green throughout, because a silent gate is indistinguishable from a
working feature right up until someone without a session looks at it.

| | Symptom | Root cause | Fix |
|---|---|---|---|
| AN1 | `/calendar` bounced anon home | its own `router.replace("/")`, though the **Popular** scope is provider-fed and holds no user data | page is public; `/api/calendar/popular` → `withOptionalUser`; Wishlist/Library become locked chips that open the sign-in dialog |
| AN2 | `/wishlist` bounced anon home | same, in `MyStuffView.init()` — and `AppNav` renders that slot to anon visitors as a plain link, so it read as a dead link | a real sign-in gate; no public half exists to show, so the whole view becomes the prompt |
| AN3 | nav search box totally inert | `/api/discover/facets` was `withUser` → 401 → the dropdown deliberately stays shut on a non-OK response, and Enter picks from options that never arrived | endpoint made public (it only ever read the catalog vocab `/discover` and the facet pages already serve anonymously); Enter also falls back to `/discover` via `seedPersistedState` |
| AN4 | ~2/3 of logged-out Home cards had no Rate/Wishlist bar | `linkable: false` (never-persisted first-sightings) made `PosterCard` drop the bar entirely | `linkable` passed DOWN to `ActionCells`; for anon the bar is a sign-in prompt, which needs no item identity. Measured 23/30 bare → 0/30 |
| AN5 | "Sign in to see your taste-match Score" did nothing | the anon `ScorePanel` was a static `div` | `onActivate` + `activateLabel` — a whole-panel button with an explicit accessible name, so SM29's name-concatenation objection doesn't return |
| AN6 | platform colour-coding everywhere | pre-existing; the last holdout after facets (17 hues → 4) and StoreLink | one `<BrandGlyph>` replaces ~12 brand hexes across the login modal, the item page's dates / score chips / wishlist panel, and settings |

**Round two, same day, on the round-one build.** Nils: *"the logos inside the slabs are cool but so
small they are not readable"* and *"the hover on the logos still uses the color coding, this should
be the normal hover highlight behavior from other buttons"*, plus *"the rate, save and 'why' buttons
dont have any hover behavior (no highlight, no cursor swap)"*. Four more:

- **No brand hue in ANY state, hover included.** `brandHoverColor()` / `src/lib/brandColor.ts`
  lived about an hour and was deleted — with nothing painting a brand hex, the `#000000`-for-Steam
  trap it guarded is moot.
- **`StoreLink` drops the chip entirely, mark at 22px.** The 2026-08-14 note already said "just
  render the page's logo"; that pass put the logo *inside* the pill and shrank it to 15px to fit,
  which is fine for a pictorial mark and illegible for a simple-icons **wordmark** (IGDB is letters
  in a box, Wikipedia a glyphy W).
- **Every `<button>` in the app was missing `cursor: pointer`** — Tailwind v4's preflight leaves it
  at the browser default (v3's preflight is where the pointer came from). The report named three
  buttons; the bug was ~48 per page. One `@layer base` rule in `globals.css`.
- **The quick-action bars had no hover, and `hover:bg-*` would NOT have fixed it** — their fill came
  from an inline `style={{ background }}`, which beats every stylesheet rule short of `!important`.
  Values moved into custom properties (`QUICK_BTN_CLASS` + `quickBtnVars`, `ActionCells.tsx`), now
  shared with `PersonalSection`'s Rate it / Save pair — which had a drifted copy of the same style
  objects, and that is exactly how it ended up with neither hover nor disabled handling.

**Verified anonymously on fandex.org after the deploy** (`uptime` 46s, a real restart): calendar
renders 14 releases with locked personal chips, `/wishlist` shows its gate, the search dropdown
returns matches, 30/30 Home cards carry the bar, 0/72 buttons lack the pointer, 0 platform-coloured
elements on the item page. `/api/calendar` `/api/library` `/api/detail` `/api/insights` all still
401 — the two routes opened up are the only ones that changed.

Rules that outlived the batch → `AGENTS.md`, [[anon-gates-must-ask-not-bounce]],
[[platform-brand-marks-not-colours]], [[hover-and-cursor-traps]]. The one that cost the most time
was a **measurement** trap, not a code one: a Browser pane that isn't displayed stops compositing,
so transitions never advance and `getComputedStyle` returns the START value of every transitioned
property while `matches(':hover')` says `true` — a correct hover measured as dead through
`!important` and a literal `red`. Inject `* { transition: none !important }` before measuring.

---

## MB16 episode UI — vertical Up next + the Progress tab (2026-08-16)

Nils, after MB14 started working: *"don't use the insight highlight panel as a foundation for the
up next items, use the calendar list view items instead"* — poster in, wishlist button out, checkbox
in, full width, vertical scroller not a horizontal carousel, about 2.5 items tall, "See all" to a new
library tab that isn't capped at 10 and loads more on scroll.

**`<EpisodeRow>`** is `<ListCard>`'s anatomy with three deliberate departures:

- the media is the show's **poster** (portrait, 56px) rather than ListCard's landscape backdrop — an
  episode row is about the show, and the poster is what makes one recognisable in a dense list;
- the trailing action is a **checkbox**, not `<ActionCells>` — wishlisting a show you are already
  midway through is meaningless;
- the row is **not** a `<Link>` wrapper. Nesting the checkbox button inside an anchor is invalid HTML
  that browsers resolve unpredictably (a tap can fire both), so the TITLE is the link, which also
  keeps the 44px tap target free of navigation.

Home's scroller derives its height from `EPISODE_ROW_H`/`EPISODE_ROW_GAP` rather than a magic number,
so "roughly 2.5 items" survives a change to the row. Measured at 375px: **206px tall, 76px rows,
335px wide, 2.45 rows visible, scrollable.** The tick moved into `useEpisodeTick`, shared by both
surfaces — the confirm-hold-exit choreography is the feature and two copies would have drifted.

**⚠️ The Progress tab does not load the library payload, and that is what makes it usable.**
`/api/library` is **8.9 MB across 1,922 items** on this account, and `MyStuffContent` then runs
merge/filter/sort memos over all of it. Following "See all" originally meant paying all of that
before a single episode row appeared — measured in the browser pane: **blank for 30 s+ with the
renderer unresponsive.** The item fetch is now driven by an effect that skips the progress tab and
fires when a tab that needs it becomes active. General rule worth keeping: **a tab that shares a
route does not have to share that route's data load** — check what a new tab inherits before
assuming it is free.

**Two pre-existing bugs, both fixed here:**

1. `loadItems()` had no `try/finally`. A rejected fetch or a body that failed to parse left `loading`
   true forever, and the page sat on "Loading…" with no error and no way out. A multi-megabyte
   response is exactly the kind that fails halfway.
2. The mount effect referenced `init()` before its declaration — flagged by the react-hooks rules as
   a stale-binding hazard, and an error under this repo's config.

**Paging.** ⚠️ **Superseded 2026-08-28** — see the next section; the fetch is no longer paged, the
render is. What follows describes the original. `buildUpNextPage` shares `buildUpNext`'s work
(`limit: Infinity`, then slice) so the filter and the sort can never differ between Home and the full
list. Only the FIRST page pays for the bounded catalog heal — making every scroll tick fire provider
calls is the shape of the 2026-08-02 latency incident. A **"Load more" button sits alongside the
IntersectionObserver**: the observer needs a compositor and never fires in some embedded/headless
contexts, and a keyboard user shouldn't have to simulate a scroll to reach the rest of the list.

**Verified at 375×812 on a clean build:** rail renders 10 rows with poster + checkbox and a working
"See all"; the tab opens to 20 of "81 episodes up next", pages 20 → 40 → 81, then retires the button
and prints "That's everything". 768 tests, 5 of them new for paging (tiling with no gaps or repeats,
past-the-end, agreement with Home's first 10).

**A debugging note that cost most of the session.** The dev server's HMR WebSocket was failing, so
the browser kept running stale client chunks while `tsc` reported the new source clean. That produced
a string of impossible-looking results — React logging `ready: true` while the DOM held the skeleton,
a `ReferenceError` for a variable that plainly existed. **When the browser and the typechecker
disagree about what the code says, suspect the bundle before the code:** check for HMR socket errors
and restart the dev server with `.next` cleared rather than theorising about React internals.

## The Progress tab's toolbar reaches the list (2026-08-28)

Nils: *"the advanced filters and search bar dont work on the progress page."* They didn't. MB16 gave
that tab its own render branch and passed `<ProgressTabPanel />` **no props at all**, so the search
box, the three type chips, the sort menu and the Filters sheet all rendered above a list none of them
touched. Four visible controls doing nothing, and the code said so in as many words: *"the filters
simply don't apply here, which is why none of them are consulted."*

**Nils's call, asked before building:** make them work, applied to the SHOW behind the episode
("must include steampunk" keeps steampunk shows, "available on Netflix" keeps Netflix ones), add the
list's own order as a named sort, and **keep the type chips for consistency** even though every row
is a show.

**Why the fetch stopped being paged, which is the load-bearing decision.** Every filter in this app
runs client-side, and **a filter over one page of a paged list is a lie** — search would have found
only what you had already scrolled past. Paging was also never the cheap option: `buildUpNext`
re-derives the whole list on every call and slices, so serving page 4 cost exactly what serving all
of it costs, paid once per scroll. Measured on the real account: **84 entries, 40 ms to build, 31 ms
to enrich, 115 KB on the wire** against `/api/library`'s 8.9 MB for the tabs beside it. So
`buildUpNextPage` is gone, `/api/progress?full=1` returns the lot, and the tab pages its **render**.
MB16's rule that this tab must not load the library payload is untouched and was re-verified: opening
it fires `/api/progress?full=1` and nothing else.

**Where each piece lives, and why it is split that way:**

- `lib/upNextFacts.ts` (server) attaches the show's facts — `facetIds`, `releaseDate`, `platforms`,
  `streamingProviders`, `communityRatings`, `fandexScore`, `libraryStatus`, `rating`,
  `platformSources`, `addedAt`. Nothing is carried "in case"; every field is read by a control.
- `lib/progressFilter.ts` (leaf, client-safe) holds the predicates, and they are the SAME ones the
  other two tabs use: `typeIsVisible`, `passesYearMembership`, `matchesPlatforms`, `sortItems`. A
  filter that means one thing on Library and another on Progress is [[shared-view-two-routes]] with
  the halves swapped.
- The list, the filtering and the sorting moved **into `MyStuffView`**, beside the other two tabs'
  pipeline, because the toolbar has to count and describe the set it is filtering: "episodes · 84",
  the sheet's "Show 84 episodes", and platform chips that count the set they will act on. The panel
  kept the rows, the tick and the render paging, which is all its branch should ever have been.

**`facetIds`, not raw blobs — and it is the stronger half.** `matchesFacets` derives ids from
`sources[].data`, which `/api/library` ships as `{}` (the 2026-07-30 payload fix, 30.7 MB of provider
blobs off the wire), so on Library and Wishlist it can only ever see TAG facets. Ids computed
server-side carry all four kinds. `matchesFacetIds` is the shared half both now call. ⚠️ **That means
the older two tabs have a real bug this work only exposed** — see the open item in TASKS.md.

> **Superseded 2026-08-28, same day.** That bug is fixed: both list routes ship `facetIds`, and
> `matchesFacets` is deleted, so `matchesFacetIds` is now the only matcher anywhere. The paragraph
> above stands as the record of how the bug was found, not as current behaviour.
> → "The facet pills that matched nothing", at the end of this file.

**Sort.** `PROGRESS_SORTS` = `["upNext", "Up next"]` + `LIBRARY_SORTS`, in its own persisted key
(`rr_progress_sort`, default `upNext`) so the two sort sets can never hand each other a key the
receiving list has no meaning for. ⚠️ **"Up next" re-sorts rather than returning the array
untouched**: `sortItems` returns a NEW array, so by the time someone switches back the list in hand
is in whatever order the last sort left it. Pinned by a test.

**One trap worth naming.** The load effect is guarded by a **ref**, not by the loading/loaded flags.
Gating on those re-fires the moment a failed request clears `progressLoading` while `progressLoaded`
stays false — a tight retry loop against a failing endpoint, which is what the panel's old
`setHasMore(false)` existed to prevent. A failure surfaces "Try again" instead.

**Verified on a production build, signed in** (`/wishlist?tab=progress`, 84 entries): search 84 → 2
on "one piece"; the Netflix chip promised **34** and returned exactly **34**; Netflix + the
"Animation" tag → **11**, badge "Filters (2 active)"; the cast pill "Rebecca Ferguson · Cast · 6" →
**Silo**, the exact filter kind that returns 0 on the Library tab; the Games chip → 0 with "No
episodes match the current filters"; a nonsense search → "No shows in progress match …" with a Clear
search action; "Load more" 20 → 40. Sorting to Release date reordered the list and back to "Up next"
restored it exactly. Regressions clear: Library 1,943 titles / 300 cards / its own "Recently added"
sort, Wishlist 96, Home's rail still 10, every request 200. 1,251 tests, 21 of them new. **Not
exercised: ticking an episode**, because it writes to the real account and pushes to Trakt;
`useEpisodeTick` is untouched and the removal callback is the same array filter it always was.

## Phase 0 — Warm-up (orient in the codebase, low-risk wins)

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| T1 | ✅ | A | Remove elements from Insights page ("Median", highest and lowest rating) | Low | Later | ~40k | Removed Median stat + Highest/Lowest blocks (OverviewCards); dropped dead median()/highest/lowest from insights.ts payload + types. tsc clean |
| T2 | ✅ | A | Change "Volume vs quality" to just "most watched", split by actor, director, film studio, game studio | Med | Later | ~50k | Section renamed "Most watched"; 4 columns (Actors=cast, Directors, Film studios=studio, Game studios=developer), ranked by count. Dropped "Highest rated" column |
| T3 | ✅ | A | Add clickable bars to bar graphs — show item list contributing to a bar (Rating Distribution, Taste by era) | Med | Soon | ~110k | Histogram + DecadeChart bars clickable → single-row horizontal **carousel** of PosterCards below (not a wrapping grid). Added rated `items` to payload + `InsightItem` client type. Click again/Clear to dismiss |
| T4 | ✅ | A | Collapse tag ratings to show 3 tags by default, click to expand | Med | Later | ~45k | FacetSection gained `collapsible`/`defaultVisible`; **Tag, People AND Studio** groups show 3 + "Show N more"/"Show less" |
| T14 | ✅ | D | Add filter to library to hide already-rated items | Med | Soon | ~50k | "Hide rated" toggle in SubBar filter row (new `filters` slot); filters `rating != null`. Empty-state broadened for filter-only empties |
| T15 | ✅ | D | Add "jump to next item" button to calendar view | Low | Later | ~60k | Computes months-with-releases; "Next release →" in header + empty-month state with prev/next jump buttons. Skips empty stretches |

## Phase 1 — Foundational audits (non-destructive → `improvements` doc, reviewed together before executing) — ✅ done, see [IMPROVEMENTS.md](IMPROVEMENTS.md)

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| T16 | ✅ | E | **Data structure** review — scalable? modular? consistent? → improvements doc | High | Soon | ~120k | 7 findings (D1–D7) in [IMPROVEMENTS.md](IMPROVEMENTS.md). Headline: per-source user state is JSON-in-column not queryable rows (D1); no migration framework (D4) |
| T17 | ✅ | E | **Software architecture** review — scalable/modular/consistent; flag duplicate code to modularise & reuse → improvements doc | High | Soon | ~120k | 6 findings (A1–A6). Headline: merge.ts is a 1006-line field-switch monolith (A1); no tests around merge/matcher (A4) |

## Phase 1.5 — Foundation hardening — ✅ COMPLETE
From [IMPROVEMENTS.md](IMPROVEMENTS.md); done before feature work to de-risk Phases 2/4. Ordered: tests → quick footguns → migration runner → data-shape migrations → big merge refactor. Epic **G = Foundations/tech-debt**. All landed in the working tree (no commits); `tsc --noEmit` clean, 29 tests green, live DB migrated + verified with backups (`data/rr.db.bak-pre-d1d5-20260614`).

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| A4 | ✅ | G | Add vitest + fixtures for `findMatchingItem` and `mergeForCanonical` | 🔴 High | Next | ~130k | Done: vitest + `vitest.config.ts` (in-memory DB isolation), `npm test`. 16 tests (merge priorities/normalize/extractYear + matcher cross-id false-merge protection, fallback, type-split). Surfaced **D8** (hyphen normalization quirk). All green, tsc clean |
| D3 | ✅ | G | Extract `normalizeName` to a dep-free module; import in `db.ts` + `merge.ts` | 🟡 Med | Next | ~40k | Done: new `src/lib/normalize.ts` (single source); `merge.ts` re-exports it; `db.ts` imports it. **D8 folded in** (hyphen→space, apostrophes dropped) + version-guarded full `norm_title` re-backfill (`user_version`). Applied to real DB (2497 rows, `.bak-pre-d8` taken). 16 tests green, tsc clean |
| A2 | ✅ | G | Make `initDb()` implicit inside `getDb()`; drop the 24 manual calls | 🟡 Med | Next | ~70k | Done: schema setup moved to private `ensureSchema(db)` run from `getDb()` (guarded by `_initialized`, takes db handle to avoid recursion). Removed all 24 `initDb()` calls + imports across API routes + `oauthConnect.ts`. `initDb()` kept as a deprecated thin alias (`getDb()`) for scripts/tests. tsc clean |
| D4 | ✅ | G | Add a `PRAGMA user_version` migration runner | 🟡 Med | Soon | ~90k | Done: `src/lib/migrations.ts` — ordered `MIGRATIONS` + `runMigrations(db)` (each in a txn, bumps user_version). Pure-SQL bodies so the SAME list runs in-app (via `getDb()`) AND standalone (`scripts/migrate.mjs`, imports the `.ts` under Node 26 type-stripping). user_version 1 = norm baseline (stays inline in db.ts); migrations are ≥2 |
| D1 | ✅ | G | Normalize per-source user state → `user_item_state` table; `rating` column becomes a derived cache | 🔴 High | Soon | ~280k | Done (migration v3): `user_item_state(user,item,source,relation,…)` is the truth; `user_library`/`user_watchlist` are caches rebuilt from it on every write (`rebuildCaches` in matcher.ts). Library route's bespoke write routed through `recordLibraryRating` → **fixes the un-propagated "clear a rating" bug**. Backfilled live DB (2139 library + 104 wishlist rows, 0 rating drift). Verified |
| D2 | ✅ | G | Unify `user_watchlist`/`user_library` (one table or shared helpers) | 🟡 Med | Soon | ~160k | Done with D1: the 4 copy-paste twins (`upsert/remove` × watchlist/library) now delegate to one `setSourceState`/`clearSourceState` + `rebuildCaches` over `user_item_state`. Signatures unchanged → callers untouched |
| D5 | ✅ | G | Add indexed `media_external_ids` table; populate via `extractCrossIds`; matcher reads it | 🟡 Med | Soon | ~150k | Done (migration v2): `media_external_ids(media_item_id, source, external_id)` indexed by (source, external_id). `remergeItem` rebuilds it from links; `findMatchingItem` does an indexed cross-id lookup instead of parse-all-candidates. Backfilled live DB (4000 rows) via pure-SQL `json_extract`. Cross-title id-merge now works |
| A1 | ✅ | G | Invert `merge.ts`: each source contributes `normalize() → partial`; merge becomes a priority-merge. **Staged**, one field-group at a time | 🔴 High | Soon | ~400k+ | Done: new `src/lib/sources/normalize.ts` — one `normalizeX(raw,type) → SourceNormalized` per source in a registry; `merge.ts` is now pure priority/union policy over the partials (no more `switch(source)`). New source = one normalizer, zero merge edits. Guarded by a 7-snapshot **characterization test** (full mergeLinks/explainMerge/mergeForCanonical over rich movie/game/show fixtures) → output byte-identical. **Note:** follow-up A5 can co-locate each normalizer with its adapter |

> **DB-migration note (D1/D2/D5):** these rewrite rows in the live `data/rr.db`. Land D4 first, build each migration against a copy with a verify script, take a timestamped `.bak` before applying, and expand-then-contract (add+backfill+switch reads → verify → drop old). Never add-and-drop in one step.

## Phase 2 — Search & Discovery redesign — ✅ COMPLETE & APPROVED (2026-06-14)
All tasks reviewed and approved by the user. In the working tree (no commits); `tsc` clean, 29 tests green, all routes return 200. Spec blocks below retained for reference.

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| T5 | ✅ | B | Rename current "For you" page → "Search"; add the same search bar that the "timeline" page has | Med | Next | ~100k | Merged Timeline+For You into one `/discover` (browse default → catalog search on query/filter via `find()` + sort). Completed via T23 |
| T6 | ✅ | B | Add "must include" & "must exclude" filters to the search bar | High | Next | ~120k | Facet include/exclude now in the always-visible unified filter section (SubBar), client-side on wishlist/library via `facetFilter.ts`. Completed via T23 |
| T23 | ✅ | B | **Make the shared bar own the FULL search/filter UI, consistently across Discover / Wishlist / Library** | High | Next | ~150k | `SubBar` is now the single unified bar: type + source chips, must-include/exclude facets (inline, no popover), hide-rated (shared `hideRated` prop), sort, search input — all always visible. `SearchBar` reduced to the text input. Discover: dead "Filters" button removed (ranges/membership always-visible via `FilterPanel`); type/source chips now trigger search (`hasActiveFilters`); **fetch-more on a text query** merges live TMDB/RAWG/Letterboxd matches ("More from the databases", deduped) via the existing `/api/discover?q=`. Sync stays in the shared `actions` slot. tsc clean, 29 tests, routes 200. **Review (2026-06-14) found follow-ups → T24 (consistency + filter pruning) and T8 (sort redesign).** See spec block below ↓ |
| T7 | ✅ | B | Make all tags and people labels clickable everywhere → enter the facet details page | High | Next | ~100k | New shared `FacetLink` component (`src/components/FacetLink.tsx`) computes the normalized facet key (person/company/tag) → `/insights/facet`. Wired on **Item Detail** (director/creator, developer, publisher, full cast, tags, keywords). Insights facets were already clickable. |
| T8 | ✅ | B | **Sort redesign + sort-driven result layout** | Med | Soon | ~180k | New 5-sort set in `types.ts` `SORTS` (release new/old, **user rating**, **platform rating** = avg across DBs via new `averageCommunity` in ratings.ts, best match). `find()` SortKey replaced; sort **always available** on all 3 pages. `GroupedView` gained `groupBy` ("month"/"rating"/"none") + `descending` + `ratingOf` → rating dividers + side nav for rating sorts, flat for best-match; **calendar view only for date sorts**. Wishlist/Library sort client-side (`src/lib/sortItems.ts`). |
| T24 | ✅ | B | **Search-bar consistency & filter pruning** | High | Next | ~90k | Sort dropdown + facets + hide-rated all in `SubBar`, always-visible, consistent across Discover/Wishlist/Library. Removed **source / Community / Runtime** filters (FilterPanel → Year + membership). Type chips trigger search; search starts on any filter. |
| T9 | ✅ | B | Remove "More like…", "I like…" etc. search options — rely on search bar + filters + sorting | Med | Soon | ~50k | Done as part of the T5 merge — taste-refine pills (seeds + like/dislike) gone; taste is now the "Best match" sort. `TasteMatchView.tsx` deleted. Fetch-more was rehomed as the search "More from the databases" merge (text query + must-include facet → external pull via `/api/discover?q=` and `/api/discover/facet-fetch`). |
| T10 | ✅ | B | New "For you" page: endless Tinder-style feed. Card view, swipe left=ignore / right=wishlist. Hide ignored, already-in-library, or wishlisted items | Low | Later | ~250k | New `/foryou` page (card stack, pointer-drag + buttons + ←/→ keys, batch prefetch). Ignore persistence via a new `ignored` relation in `user_item_state` (`ignoreItem`/`unignoreItem` + `/api/discover/ignore`); feed = `find()` with `excludeIgnored` + membership exclude library/wishlist + match sort. Added to NavBar. |

### T23 spec — unified search/filter bar (from T5/T6 review, 2026-06-14)
**Problem:** the shared `SearchBar` only owns the text input + must-include/exclude facets, so each page still wires the rest of search/filter itself → inconsistency. Pull **all** search controls into the shared component (or a shared filter section it renders) so Discover / Wishlist / Library behave identically.

**Discrepancies to fold into the shared component:**
- **Library:** the "Hide rated" toggle is page-local → move into the shared filter section.
- **Wishlist + Library:** the "Sync" button and the **source filters** are page-local → make them part of the shared bar (Sync as a standard action slot; source chips as a standard filter).
- **Discover:** the "Filters" button currently **does nothing** (dead — `showFilters`/`FilterPanel` ranges aren't reachable/meaningful in the always-visible model) → remove the disclosure button; surface its controls inline.

**Layout requirements:**
- **One filter UI section** containing ALL of: media type, source, facet include/exclude, hide-rated (and the ranges/membership where they apply).
- **Do NOT collapse filters behind a button** — no popover/disclosure (the current facet-include popover and the Discover "Filters" button both violate this). Filters are always visible.
- Keep it consistent across the three pages (a page opts controls in/out, e.g. Discover has no "hide rated"; Wishlist/Library have no ranges — but the ones they share look/behave identically).

**Behavior decisions (confirmed by user 2026-06-14):**
- **Type/source chips ARE normal search filters** — they should trigger search-results mode like q/facets (drop the "type/source only refine browse" rule from the T5 first pass).
- **Fetch more on search:** when a search query is active, also **pull matching titles from the external DBs (TMDB/RAWG)** into the local catalog so search isn't limited to already-ingested items (rewire the "Fetch more" logic still living in the orphaned `TasteMatchView.tsx`, e.g. as an automatic top-up or a "search the web / fetch more" affordance).

**Touch points:** `src/components/SearchBar.tsx`, `src/components/SubBar.tsx` (may merge the two or have SubBar fully delegate), `src/app/discover/page.tsx`, `src/app/dashboard/page.tsx` (wishlist), `src/app/library/page.tsx`, `src/components/discovery/FilterPanel.tsx`, `src/lib/facetFilter.ts`, `src/app/api/discover/find` + `src/lib/discovery.ts` (fetch-more on q), `src/lib/recommendIngest.ts` (catalog growth). After this, delete the orphaned `TasteMatchView.tsx` once its fetch-more logic is rehomed.

### T24 spec — search-bar consistency & filter pruning (from T23 review, 2026-06-14)
The unified bar landed (T23) but is still inconsistent between pages, and carries filters the user doesn't want:
- **Sort dropdown is Discover-only and only after a query** → make the **sort control available on all three pages (Discover / Wishlist / Library) and always visible** (not gated on a query). Wishlist/Library currently have no sort at all → add it (client-side sort of the loaded list; see T8 for the algorithms).
- **"Additional" filters (e.g. year) must be part of the always-visible filter section** above (next to facet/type), consistent across pages — not a separate/implicit area.
- **Remove these filters entirely:** **source** filter (tmdb/trakt/… chips — reverses the earlier "include source" decision), **Community** range, **Runtime** range. (Keep **Year** range + **membership** library/wishlist.) → `FilterPanel` shrinks to Year + membership; drop source chips from `SubBar` usages; drop `sources`/`communityMin/Max`/`runtimeMin/Max` from the find request builder (`apiFilters`).
- **Search starts as soon as ANY filter is applied** (already true for facets/ranges; ensure type — and the remaining filters — all trigger it; keep that behavior).
- Keep "no collapse / always visible" from T23.

**Touch points:** `src/components/SubBar.tsx`, `src/app/discover/page.tsx`, `src/app/dashboard/page.tsx`, `src/app/library/page.tsx`, `src/components/discovery/FilterPanel.tsx`, `src/components/discovery/types.ts` (drop unused range fields), `src/lib/discovery.ts` (`passesFilters` — drop community/runtime/source if unused elsewhere). NOTE: wishlist/library sort is client-side over already-loaded `EnrichedItem`s; Discover sort goes through `find()`.

### T8 spec — sort options + sort-driven result layout (revised from BUGS.md 2026-06-14)
**Exactly these 5 sort options** (replace the current match/community/releaseNew/releaseOld/title/recentlyAdded set):
1. **Release date — newest first**
2. **Release date — oldest first**
3. **Rating (user rating)** — the user's own 0–10 score (`user_library`/`user_item_state`); unrated items sort last.
4. **Rating (platform rating)** — an **AVERAGE across databases** (imdb, tmdb, metacritic, …) normalized to one scale. NEW: today `representativeCommunity` picks ONE source; this needs a new avg-of-all-community-scores helper + a new `SortKey`. (OMDB imdb/RT unconfigured per memory → uses whatever DBs are present.)
5. **Best Match** — rank by how well each item matches the user's preferences. The taste profile already exists (`buildProfile`/`scoreCandidate` in `discovery.ts` = current "match" sort) → reuse it; only a "user preference" analysis if that proves insufficient.

**Sort always available** (pairs with T24), on all pages.

**Result list regroups by the active sort** (currently `GroupedView` always groups by month + a month side-scrollbar):
- **Release date (newest/oldest):** current timeline grouping (month dividers + month scrollbar); newest = reversed order.
- **Rating (user or platform):** replace month dividers with **rating dividers** and the month side-scrollbar with a **rating scrollbar**.
- **Best Match:** plain list, no dividers, normal scrollbar, best match on top.
- **Remove "calendar" as a view option for any non-date sort** — calendar only makes sense for date sorts; for rating/best-match keep just **list + card**.

**Touch points:** `src/lib/discovery.ts` (`SortKey` + new platform-avg & user-rating sorts + remove dropped sorts), `src/lib/ratings.ts` (avg-across-DBs helper), `src/components/discovery/types.ts` (SortKey mirror), `src/components/GroupedView.tsx` (group-by-sort: month vs rating vs none), `src/components/CalendarView.tsx` (gate to date sorts), `src/app/discover/page.tsx` + wishlist/library (sort state, available views per sort). Pairs tightly with **T24** and **T11/T12** (Phase 3 card/list rework).

## Phase 3 — UX layer — ✅ COMPLETE (pending the user's visual review)
All tasks done; tsc clean, 30 tests, 0 eslint errors. Cards/back-nav/detail (T11–T13) were user-approved; the rest (A3/A5/A6/A7/T25/T26/T27/D6/D7/D9) are in the working tree awaiting the user's browser review.

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| T18 | ✅ | E | **UI/UX** review of the whole project → improvements doc | High | Later | ~150k | Done: 13 findings (U1–U13) + a **live visual pass** (U14/U15 + confirmations) in [IMPROVEMENTS.md](IMPROVEMENTS.md) Part III, with a suggested Phase-3 order. Visual pass confirmed: unified bar consistent across pages (T24 ✓), detail page better than expected (T13 = co-locate ratings + people photos), dev/pub appear on live detail (D9 = stored data only). Mobile breakpoint not visually validated. Surfaced T25/T26/T27; expanded T11/T13 |
| T11 | ✅ | C | Improve card & list view components: keep type tag + icon (with color coding), remove source color-coding. Add wishlist icon (bookmark) to corner when wishlisted; library icon when in library | High | Next | ~120k | *Pending review. **Redesigned per user mockup (2026-06-14):** unified **3-cell action toolbar** (`ActionCells.tsx`) — Rate · Watched · Wishlist — always visible (replaces hover quick-actions + badge overlays), score-colored ★ rate cell with a 10-star picker (inline-left on rows, popover-below on cards), emerald watched cell, amber wishlist cell. **Type-colored border** (top strip on cards, left border on rows) + type icon+label in footer/meta. Source dots removed (kept in Settings). Game art letterboxed over blurred fill (`/foryou` too); broken-image → TypeIcon placeholder. New backend: `toggleWatched` (`useQuickActions`) + `clearLibrary` (matcher) + library `DELETE`. Verified live on Library (card+list) + Discover + For You; star picker confirmed. tsc clean, 29 tests. **Cleanup:** `QuickActions.tsx` (RateBar/WishlistButton) now unused; `ItemBadges` only used by calendar. **Deferred:** U14→T12, U12 contrast, U4 mobile→T26 |
| T12 | ✅ | C | Cache previous pages correctly — back-nav currently loses filters, scroll position, calendar location | Med | Soon | ~130k | *Pending review. New `usePersistedState`/`useScrollRestore` (`src/lib/usePersistedState.ts`, sessionStorage). Filters/search/sort persist across back-nav on Discover/Library/Wishlist; scroll restored on Library/Wishlist (Discover keeps its today-anchor). tsc clean, 29 tests. **Review fix (2026-06-15):** filters were lost on back-nav in dev — `usePersistedState` flipped a `hydrated` **ref** synchronously so the save effect clobbered storage with the stale `initial` before the restored value committed, and React's dev double-invoke read the empty value back. Made `hydrated` **state** (save effect now skips the first commit) + stopped gating `useScrollRestore`'s scroll listener behind its one-time ref (was dropped on effect re-invoke). Re-verified live: back-nav now keeps filter + scroll. **Still open:** calendar month-location persistence + **U14** (month side-nav doesn't scale to multi-decade lists → group by year/decade) |
| T13 | ✅ | C | Make details page more in line with other sites for readability/UX: card view w/ profile pictures for people, co-locate user rating + source rating, reuse Insights tag color-coding; improve further at discretion | Med | Soon | ~180k | *Pending review, verified live: **cast cards with TMDB profile photos** (`cast.profileUrl` added through normalize→merge→EnrichedItem; merge snapshot updated); **your rating co-located** with crowd scores at the top ("You ★N" badge in the Scores row); **tags color-coded by category** (`categorizeTag`+`CATEGORY_COLORS`, like Insights); keywords kept neutral. tsc clean, 29 tests. **A3 (split the 790-line file + drop duplicated PLATFORM_CONFIG) still ⬜** — internal refactor, lower risk to do separately |
| A3 | ✅ | G | Split `item/page.tsx` (790L) into sections; remove the duplicated `PLATFORM_CONFIG` in favour of the registry | 🟡 Med | Later | ~150k | Done: `item/page.tsx` 810→**391 lines** (now just state/effects/handlers + composition). Extracted `src/components/item/`: `format.ts` (fmt*/ratingsTooltip), `primitives.tsx` (ScoreBadge/Fact/RatingsBreakdown), `MediaGallery`, `RatingsSection`, `FactsSection`, `WishlistPanel`, `LowerSections`. Faithful JSX extraction (no behavior change). **`PLATFORM_CONFIG` already gone** — eliminated during the A1/A2 registry work; page uses `catalogForType` + `SOURCE_COLORS/LABELS`. tsc clean, 29 tests. (Pre-existing A7 lint untouched: 1 `no-unescaped-entities` apostrophe in the not-found block.) |
| A5 | ✅ | G | Move residual per-source switches (colors/labels/url-params) onto `catalog.ts` entries | 🟢 Low | Later | ~60k | Done: `SourceMeta` gained `urlParam` (+ optional `shortLabel`); `constants.ts` `SOURCE_COLORS`/`SOURCE_LABELS` now **derive** the 5 connectable platforms from `CATALOG` (display-only rating sources imdb/rt/metacritic/igdb kept as explicit extras); `itemUrl.ts` `SOURCE_PARAM` + new exported `SOURCE_PARAMS` derive from `CATALOG.urlParam` (replaces the hardcoded `["rawgId",…]` lists in item + item/debug). Byte-identical values (only key order differs). tsc clean, 0 eslint errors. |
| A6 | ✅ | G | `withUser(handler)` wrapper for uniform auth/error handling across API routes | 🟢 Low | Later | ~70k | Done: new `src/lib/withUser.ts` — `export const POST = withUser(async (req, session) => …)`; runs `requireSession` once (→401), wraps the handler (throw → logged 500), passes through dynamic route-ctx args. Converted **all 15 session-gated routes** (insights ×2, discover find/ignore/facets/fetch-more/facet-fetch, sync, disconnect, calendar, detail, detail/refresh, library ×3, search, watchlist ×2) — dropped the copy-pasted try/Unauthorized-401/500 boilerplate. (OAuth/`getSession` routes untouched.) tsc clean, 30 tests, 0 eslint errors. |
| D6 | ✅ | G | Fix `libraryAnalysis` cache signature so offsetting rating edits invalidate it | 🟢 Low | Later | ~30k | Done: added a rowid-weighted `SUM(rating*rowid)` term to `librarySignature` so swapping two items' ratings changes the signature |
| D7 | ✅ | G | Add child-FK indexes (`idx_library_media`, `idx_watchlist_media`) | 🟢 Low | Later | ~25k | Done: migration v4 in `migrations.ts` (`idx_library_media`, `idx_watchlist_media`) |
| D9 | ✅ | G | Persist game **developer/publisher** (+ other detail-only fields) at sync time so Insights/facets have data | 🟡 Med | Soon | ~120k | Done via a **detail-backfill** approach. New `src/lib/enrichGameDetail.ts` (`enrichStoredGameDetail`): for each game link from a detail-capable source (rawg/steam — igdb needs Twitch creds, unset), if the stored raw_data lacks dev/pub, refetch its own **detail endpoint** (RAWG `/games/{id}`, Steam `GetItems include_basic_info` → both carry dev/pub) and persist via `linkSourceToItem`→remerge. **Durability keystone:** `matcher.ts` `upsertMediaItem`/`linkSourceToItem` now **merge-preserve** raw_data (`{…existing, …new}`) so a later *list*-payload sync (Steam owned-games/RAWG played-list) no longer clobbers the fetched detail — locked by a new test (30 total). One-off script `scripts/backfill-game-detail.ts` (idempotent, rate-limited, `--dry-run`/`--limit`); dry-run found **741 game items** missing dev/pub (494 rawg + 479 steam links). Backed up live DB (`data/rr.db.bak-pre-d9-20260616`) + ran the full backfill: **967 links enriched, 0 errors**; game studio-data coverage **3% → 93.3% (962/1031 items)**. tsc clean, 30 tests, 0 eslint errors. **Deliberate non-goal:** no in-sync auto-enrich (would make first sync fetch all 700+) — re-running the idempotent backfill picks up new games cheaply. |
| A7 | ✅ | G | Fix the **~27 `react-hooks` lint errors** (refs-in-render, set-state-in-effect, purity, static-components) — real render-correctness bugs | 🟡 Med | Soon | ~80k | Done: **31 react-hooks errors → 0**; **all eslint errors → 0** (also fixed 7 `no-unescaped-entities` + 1 `prefer-const`). Real bugs fixed properly: refs-in-render (Tooltip now takes `anchorRef` read in its effect, not callers' render → fixes PosterCard/ListCard/CalendarView), `static-components` (insights/facet `Row`→module scope `CompareRow`), discover use-before-decl (moved `loadDefault` up) + sentinel-ref false-positive (extracted module-scope `SentinelBar`), settings notice → lazy `useState` init. The `set-state-in-effect` flags on **idiomatic** patterns (sessionStorage/localStorage hydration, prop-sync, data-fetch-on-mount, load guards, layout-measure) are documented with justified `eslint-disable-next-line` (not bugs). 318 warnings remain (deliberate `no-explicit-any` + exhaustive-deps/img/unused) — out of scope. tsc clean, 29 tests. **Not visually verified** (user reviews in browser) |
| T25 | ✅ | C | **Accessibility pass** (from T18 U6): `aria-label`s on icon-only controls (view toggles, sort, clear ×, foryou ✕/♥, facet popover), a global `focus-visible` ring, sensible tab order | 🟡 Med | Soon | ~80k | Done: global `:focus-visible` ring in `globals.css` (keyboard-only, doesn't affect mouse). `aria-label`s + toggle semantics on all icon-only controls: SubBar view toggles (`aria-pressed`, `role=group`) + sort `select` + facet-remove ×; SearchBar input + clear ×; ActionCells rate (`aria-haspopup`/`aria-expanded`) · watched · wishlist (`aria-pressed`) + 10-star picker; MediaGallery carousel arrows + thumbnails; CalendarView + SearchModal close ×; For You ✕/♥. Decorative glyphs marked `aria-hidden`. tsc clean, 29 tests, 0 eslint errors. **Known follow-up:** PosterCard/ListCard are clickable `<div>`s → not keyboard-focusable (can't Tab-to-open a card; the in-card action buttons ARE reachable). Fixing needs role/anchor rework that nests awkwardly with the action buttons — better done in **T27** (shared primitives). **Not visually verified** |
| T26 | ✅ | C | **Responsive / mobile pass** (from T18 U4): NavBar collapses to a menu < md; SubBar's advanced rows collapse behind a "Filters" toggle on mobile (stay always-visible on desktop per T24); check `/foryou` card + chip-row overflow | 🟡 Med | Soon | ~110k | Done: **NavBar** shows the link row on md+, a **hamburger → dropdown menu** (`aria-expanded`, closes on nav) below md. **SubBar** advanced rows (facets + year/membership) wrapped in a `hidden md:block` container that a mobile-only **"Filters" toggle** (`md:hidden`, `aria-expanded`) opens; always-visible on md+ per T24. Search row now `flex-wrap` (wraps on narrow, one line on desktop); `/foryou` meta-chip row `flex-wrap`. tsc clean, 29 tests, 0 eslint errors. **Not visually verified** — worth checking at 375px width |
| T27 | ✅ | C | **Shared UI primitives + consistent states** (from T18 U5/U13): `<Button>`/`<Chip>` to kill style drift, shared `<EmptyState>` + skeletons, lightweight global toast for rate/wishlist errors | 🟢 Low | Later | ~90k | Done: new `src/components/ui/` primitives — **`Button`** (+ `buttonClasses` for link-as-button) · **`Chip`** (faithful extraction of SubBar's color-coded pill → All/type/source/hide-rated now share it) · **`EmptyState`** (adopted on Discover/Library/Wishlist no-results) · **`Spinner`** (replaces ad-hoc "Loading…"/`animate-pulse` on calendar + /foryou + discover) · **`Toast`** provider+`useToast` (mounted via `AppProviders` in root layout; wired into `useQuickActions` so the previously-swallowed rate/wishlist/watched failures now surface) · **`ConfirmDialog`** provider+`useConfirm` (promise-based, **replaces native `confirm()`** in settings disconnect, **U11**). **Card keyboard-access fix deferred from T25:** PosterCard/ListCard now `role=button`+`tabIndex=0`+Enter/Space (guarded to the card itself so nested action buttons keep their own keys). Settings Sync/Disconnect → `Button`. tsc clean, 29 tests, 0 eslint errors. **Not visually verified.** Follow-ups: SubBar color chips adopted; /foryou swipe errors still fire-and-forget (could toast). |

## Phase 3.5 — Personalized discover browse (default upcoming feed)

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| T28 | ✅ | B | **Personalized default discover feed** — replace the global-popularity browse with a taste-ranked upcoming feed (reuse the facet engine) | High | Now | ~220k | *Pending browser review. Built B2. **New:** `discoverFeed.ts` (wide multi-page upcoming fetchers → `FeedCandidate` w/ genre names + original_language + crowd-vote data), `tmdbGenres.ts` (movie/TV id→name maps for list-payload pre-scoring), `liveDiscover.ts` (the engine). **discovery.ts** exposes `buildProfile`/`scoreFacets`/`getCatalogIdf`/`ROLE_WEIGHT`. **libraryAnalysis.ts** `getMembershipSignal` = library+wishlist facet counts (rated or not) + original-language histogram (wishlist ×2), cached. **Engine:** blended profile (rated signal + membership priors: lib 0.6 / wish 0.9, K=3, role-weighted) → wide pull (5 pages/type) → cheap genre+language pre-score → hydrate top 24 movies/shows via 1 TMDB `fetchById` each (games scored from list genres/tags only — RAWG detail = 4 sub-reqs, not worth it) → full `scoreFacets` → keep 18/type, date-sorted. Community floor drops items with ≥50 votes & <5/10. 45-min per-user+region feed cache. **Route:** default `GET /api/discover` → `personalizedFeed` (cold-start/signed-out → old global-popularity fallback); section load-more → cheap `filterSectionPage` (no hydration, drops floor-fails + negative-taste). Language is a soft tiebreaker only (user declined it as a hard filter). tsc clean, 30 tests, 0 eslint errors. **Not browser-verified.** Follow-up: `invalidatePersonalizedFeed` exported but unwired — feed refreshes only on the 45-min TTL, so new wishlist/ratings reflect with a delay. See spec block ↓ |

### T28 spec — personalized default discover feed (2026-06-17)
**Problem:** `GET /api/discover` with no query (the default browse) hits TMDB/RAWG **live, sorted by pure global popularity** (`popularity.desc` / `-added`) and only pulls page 1 per source, then date-sorts those ~20. Zero personalization → the visible set is whatever's globally trending (e.g. a flood of Korean dramas). Meanwhile the sophisticated IDF-weighted facet ranker (`find()`/`scoreCandidate` in `discovery.ts`) only ranks the **local DB catalog**, never the live upcoming feed. The two engines are disconnected; the default view uses the dumb one.

**Chosen approach (B2 — confirmed by user 2026-06-17):** fetch a wider live candidate pool, then **re-rank it with the existing facet engine**, hydrating the top candidates to get full facets. Signals to drive it (user-selected): **library + wishlist content** (not just rated items) and a **community rating floor**. Language/region NOT a hard filter (user declined) — allowed only as a soft input to the cheap pre-score.

**Design:**
1. **Blended preference profile** (extend `buildProfile`/`libraryAnalysis`): today `analyzeLibraryFacets` skips unrated items, so membership alone contributes nothing. Add library + wishlist items as a **soft positive prior** (weaker than a real rating; wishlist weighted slightly above owned-library for a forward-looking feed). Doubles as the cold-start fix (wishlist-but-no-ratings users get a real profile).
2. **Widen the live candidate pool** (`discover/route.ts`): fetch 3–5 pages per source by popularity in parallel (not just page 1). Apply the **community floor** at the API layer (TMDB `vote_count.gte` + `vote_average` floor; RAWG threshold).
3. **Two-stage rank (B2 core):** cheap pre-score every candidate on what the list endpoint returns (`genre_ids` → tag facets via a TMDB genre-id map; `original_language` as a soft input) → take top ~40 → **hydrate** those via the detail path → `extractFacets` → run the **same `scoreCandidate`** from `discovery.ts` (reasons for free). Present **date-sorted** (release radar — chronological order stays), but the candidate *set* is taste-selected, not popularity-selected.
4. **Caching:** short-lived (~30–60 min) cache of the hydrated upcoming pool keyed by region + week so infinite scroll / revisits don't re-pay detail fetches.

**Open wrinkle:** TMDB list endpoints return numeric `genre_ids`, not names → need a small static TMDB genre-id→name map for the pre-score.

**Touch points:** `src/lib/libraryAnalysis.ts` (membership priors), `src/lib/discovery.ts` (profile build + expose a reusable scorer for live items), `src/app/api/discover/route.ts` (wide fetch + floor + two-stage rank + cache), TMDB genre map (new small module), `src/app/api/detail/route.ts` (hydration path reuse).

## Phase 4 — Data feature — ✅ COMPLETE (pending the user's visual review)

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| T22 | ✅ | F | Country setting on profile page — drives which release dates are pulled from DBs and updates streaming availability correctly | Med | Later | ~160k | Done. **Storage:** `users.country` (migration v5, applied live; `.bak-pre-v5-20260616`); `getUserCountry` (stored ?? US) + `getStoredCountry` (raw, null=unset). **Settings:** Region section with a curated `COUNTRIES` picker; on first visit the client `detectCountry()` (navigator.language → timezone → US) auto-detects + persists via `POST /api/settings`. **Region-aware merge (T22 core):** `normalize.ts` now exposes full `streamingByRegion` + `releaseDatesByRegion` (movies) maps from the data already in `raw_data`; `mergeLinks(links, type, region)` picks the user's country's streaming (best-effort fallback) + release date (strict country match, else primary). `mergeForCanonical` stays primary (canonical row unaffected). Threaded through detail/calendar/library routes; discovery/insights stay country-agnostic (global caches). **Discover timeline:** TMDB movie pull uses `&region=` + `release_date.gte/lte`. Verified live: a movie returns per-country dates (US/DE/GB/JP) + region streaming. tsc clean, 30 tests, 0 eslint errors. **Not visually verified.** |

## Phase 5 — Go-live (only once features + architecture are stable)

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| T19 | ✅ | E | **Productionization readiness** review → improvements doc. Two sub-sections: **(a) Android app / Play Store**, **(b) public website** | High | Later | ~150k | *Pending review (merged, was T19+T20). Done as **[IMPROVEMENTS.md](IMPROVEMENTS.md) Part IV** — 16 findings (P1–P16), website-first per user choice (2026-06-18) + an Android PWA/TWA section. Headline: the app is **single-node/single-disk/always-on-Node only** — `better-sqlite3` + local `data/rr.db` rules out serverless & multi-instance (README's "Deploy on Vercel" is wrong); **P1** (pick hosting model) gates most others. 🔴: P1 (SQLite single-node), P2 (in-memory caches assume 1 process, some unbounded), P3 (JWT_SECRET hardcoded fallback → forgeable sessions), P4 (no Dockerfile/standalone/runbook), P5 (no backup/restore). 🟡: P6 (sync runs long in-request → timeouts), P7 (no rate limiting → third-party quota/cost abuse), P8 (no fetch timeout/retry), P9 (console-only, no health/error tracking), P10 (no config validation), P11 (native `<img>`), P12 (no SEO), P14 (no PWA manifest/SW), P15 (asset links). Forward-flagged to T21: P3, P7, plaintext OAuth tokens at rest, RAWG bcrypt path. Recommended order + T21 cross-refs in the doc. |
| T21 | ✅ | E | **Security analysis** assuming public launch as Android app or website | High | Later | ~150k | *Pending review. Done as **[IMPROVEMENTS.md](IMPROVEMENTS.md) Part V** — 13 findings (S1–S13). **Fundamentals sound**: parameterized SQL (no SQLi), no `dangerouslySetInnerHTML`/`eval` (minimal XSS), Steam OpenID properly verified, `/me` leaks no tokens, cookie `httpOnly`+`lax`+`secure`. 🔴: S1 (account-linking trusts unsigned `state.userId` / Steam `?link=` — not session-bound, no nonce), S2 (OAuth tokens plaintext at rest), S3 (no rate limiting — RAWG password brute-force + key-proxy abuse, = P7). 🟡: S4 (JWT unrevocable, 30d), S5 (RAWG stores pointless+crackable bcrypt of password), S6 (no security headers/CSP), S7 (watchlist DELETE missing ownership check), S8 (no boundary schema validation), S9 (rawg error leak). 🟢: S10 (npm audit 2 moderate via Next/postcss — don't downgrade), S11 (JWT readable), S12 (unvalidated posterUrl reflected), S13 (IGDB string-interpolated query). **P3 already fixed.** Findings entered below as S1–S13. |

## Phase 6 — Go-live execution (apply the review findings)

Execution of the go-live review findings: **T19** productionization ([IMPROVEMENTS.md](IMPROVEMENTS.md) Part IV, `P#`) + **T21** security ([Part V](IMPROVEMENTS.md), `S#`). Both reviews are ✅ done; execute together as one prioritized pass (mirrors Phase 1 audits → Phase 1.5 execution). Epic **G = Foundations/tech-debt**.

> **✅ P1 DECISION LOCKED (2026-06-18): Option A — single-instance + SQLite, hosted on [Railway](https://railway.app) (PaaS, push-to-deploy + persistent volume).** Postgres (Option B) shelved — only revisit if real multi-instance traffic ever arrives. This keeps the in-memory caches valid (P2 = just add eviction) and makes P4/P5 Railway-specific (see runbook). **P3 already applied.** Hosting split: the old shared-hosting package stays for **domain + DNS (+ email if used)**; Railway runs the app only (it's not a registrar and hosts no email).

### ▶ Launch runbook — Railway (the concrete steps to go live)

Ordered checklist; each step maps to the P#/S# findings in the tables below. **Stages 1–3 = a working private site; Stages 4–5 = required before sharing it publicly.**

> **✅ UNBLOCKED (2026-07-12): app back online.** Both blockers cleared: (1) the 512 MB **OOM crash-loop** → fixed by upgrading Railway **Trial → Hobby** (~8 GB); (2) a **stale-commit build failure** → Railway kept rebuilding the old `5caf4bc` (pre-lazy-JWT commit) via manual *Redeploy* (Redeploy rebuilds that row's commit, not `main`'s tip; its AI Diagnosis panel pattern-matched the old bug and is misleading) → fixed by deploying the current `cce0183`. Current `main` builds clean under Turbopack with no `JWT_SECRET`. **Longer-term:** the OOM root cause is now addressed in code — **P6** (time-budgeted, resumable sync; done 2026-07-12) + **P2** (bounded caches; done). The RAM upgrade remains as headroom, no longer the only thing keeping the box alive.

**Prereqs:** [x] repo pushed to GitHub (`Mlysign/fandex` — renamed from `releaseradar` 2026-07-15; GitHub redirects the old URL, Railway source re-linked) · [x] Railway account.

**Stage 1 — Code prep (in repo)** → P4/P10/P3 ✅ done
- [x] `start` = `next start` (binds Railway's `$PORT`).
- [x] `output: "standalone"` + multi-stage **Dockerfile**. → **P4**
- [x] Boot-time **config validation** + P3 JWT fail-fast. → **P10/P3**

**Stage 2 — Railway service** ✅ done
- [x] Project created → deploys from the GitHub repo.
- [x] **Volume** mounted at `/app/data`.
- [x] Env vars set (`DB_PATH=/app/data/rr.db`, `JWT_SECRET`, `TMDB_API_KEY`, `RAWG_API_KEY`, `STEAM_API_KEY`, `TWITCH_*`, `TRAKT_*`, `NEXT_PUBLIC_BASE_URL`, …).
- [ ] *(optional)* EU region — currently **US West**.
- [x] Deployed; build compiles `better-sqlite3`, migrations run, app boots `✓ Ready`.

**Stage 3 — Domain + OAuth (Fandex → fandex.org)** ✅ DONE 2026-07-15
> **DOMAIN BOUGHT 2026-07-13** on **domainssaubillig.de**. domainssaubillig's own DNS panel can't CNAME the apex + locks subdomains behind the Webhosting-Paket, so DNS was **moved to Cloudflare** (free; user already had CF for R2). See [[rebrand-fandex]].
- [x] **Connected `fandex.org` (+ `www`) to Railway** — added both as Custom Domains (hit the 2-domain plan limit); at domainssaubillig → Nameserver tab set NS to Cloudflare (`bristol`/`luke`); in Cloudflare DNS: apex+www CNAME → the Railway targets + the two `_railway-verify` TXTs, all **DNS-only / grey-cloud** so Railway issues its own TLS. HTTPS live, `/api/health` = ok.
- [x] `NEXT_PUBLIC_BASE_URL=https://fandex.org` was already set; **fixed `TRAKT_REDIRECT_URI`** (was a broken partial `fandex.org` → now `https://fandex.org/api/auth/trakt/callback`) → redeployed.
- [x] **Trakt** redirect URI registered (Trakt's dev page **moved** to app.trakt.tv → Einstellungen → Apps → API-Anwendungen; old `trakt.tv/oauth/applications` 404s). **Steam + TMDB need nothing** — their callbacks derive from `NEXT_PUBLIC_BASE_URL` at runtime (no allowlist). Corrects the old "re-register at all three" note.
- [x] **Verified:** `https://fandex.org` loads with Fandex branding + valid cert; **Trakt login round-trip confirmed** by user.

**Stage 4 — Data + backups** → P5
- [x] Data loaded via **Sync** from connected providers. (Local `rr.db` migration not needed — synced fresh.) ✅ **Backfilled 2026-07-15 after the Trakt 100-cap fix: movies 100→899, shows 100→273 (auto-sync on dashboard load); Miyazaki Insights 3→11 rated, Spirited Away now logged. DB 84→249 MB.**
- [x] **Litestream** replicating `/app/data/rr.db` → the Railway bucket, **restore drill done 2026-07-13** (see P5). [ ] decommission the old Cloudflare R2 bucket (minor).
- [x] **Email:** `hello@fandex.org` → user's Gmail via **Cloudflare Email Routing** (2026-07-15); deleted the dead `*.fandex.org` + old `mail.fandex.org` MX.

**Stage 5 — Before going public (hardening)** ✅ effectively done — see the P#/S# rows for detail
- [x] `/api/health` + structured logging → **P9** ✅ (endpoint live & verified on fandex.org — re-verified 2026-07-17: `200 {"status":"ok","db":"up"}`). ✅ Railway dashboard Healthcheck Path confirmed = `/api/health` by user (2026-07-17). **Fully closed.**
- [x] 🔴 security: **S1/S3/S4/S5/S7–S13** ✅ · **S2** ✅ **effectively closed (confirmed 2026-07-17)**: encrypt path is universal (`oauthConnect.ts` encrypts every (re)connect) + `decryptSecret` is plaintext-tolerant → zero functional risk. Prod `TOKEN_ENCRYPTION_KEY` is **provably set** (`key()` throws in prod if unset → a successful Trakt login couldn't happen; the recent Trakt login on fandex.org therefore both proves the key AND re-wrote the only sensitive token — Trakt's refresh — encrypted; tmdb/rawg/steam hold API keys/IDs, not OAuth secrets). `scripts/encrypt-tokens.ts` remains as an idempotent dry-run/backfill for any pre-S2 straggler (needs the prod DB → run vs a pulled copy; not worth it given the above).
- [x] **Security headers (S6)** ✅ **enforced 2026-07-15-verified**: enforcing `Content-Security-Policy` live on fandex.org (`default-src 'self'; script-src 'self' 'unsafe-inline'; …`), Report-Only removed, HSTS present. (Old "main gap" note was stale.)

**Known follow-up bugs:**
- ~~Entrypoint `cannot restore, output path already exists` on restart~~ — **FIXED (cce0183):** restore now runs only when the volume has no local DB.
- ~~**Trakt sync capped every library at 100 items**~~ — **FIXED 2026-07-15 (commit `ecd2715`).** Trakt paginates `/sync/watched|ratings|watchlist` at 100/page; the old code fetched only page 1, so users with >100 watched/rated titles lost everything past 100 (movies AND shows both stuck at exactly 100) → Insights facet breakdowns (director/genre/studio) massively undercounted. New `traktGetAllPages()` follows `X-Pagination-Page-Count`. ✅ **Re-sync done 2026-07-15 — backfilled to 899 movies / 273 shows; verified Miyazaki 3→11 rated + Spirited Away logged.** See [[trakt-sync-completeness]].
- ~~**TMDB enrichment 429 swallow (sync hardening)**~~ — **FIXED 2026-07-15 (commit `6c3b905`).** (1) `http.ts` now honors 429 `Retry-After` (bounded ≤10s) and retries for idempotent GET/HEAD → the sync self-paces instead of dropping every rate-limited item's TMDB link; a too-long Retry-After still gives up (best-effort, one item fails not the whole sync). (2) `metadata/tmdb searchByTitle` resolves the id then fetches **full detail** (search results carry no credits) → name-matched Trakt items still get director/cast. (3) trakt+letterboxd `enrich` now `log.warn("enrich_failed", …)` instead of a silent `catch {}` → rate-limit/outage gaps are visible in the Railway logs. 4 new http tests → 114; tsc/eslint(0)/build green. (Verified 0 enrichment gap on the live 899-movie library, so this is defensive headroom for a larger library / public influx.)

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| P1 | 🔵 | G | **Hosting-model decision + deploy** — ✅ **decided: Option A (single-instance + SQLite) on Railway** (2026-06-18); deploy = the runbook above | 🔴 High | Now | ~120k | Decision done; execution tracked via the runbook + P4/P5. Postgres (B) shelved. |
| P2 | ✅ | G | In-memory module caches assume one long-lived process — add **bounded eviction/TTL** (single-instance) or move to **Redis/shared** (if P1b); some are unbounded (`_personIdCache`, `_tmdbCompanyCache`, `_keywordCache`) | 🔴 High | Soon | ~90k | **Done 2026-07-12:** new dep-free `src/lib/boundedCache.ts` — `BoundedCache<K,V>` (LRU size cap + optional TTL, Map-like API incl. null-sentinel `has()/get()`). Swapped all 8 growing module caches: `_profileCache`/`_cache`(libraryAnalysis) capped 500 (per-user, sig-invalidated); `_personIdCache`/`_rawgEntityCache`/`_tmdbCompanyCache`/`_keywordCache` capped 5000, `_personCache` 2000 (id lookups, no TTL); `_facetCache` LRU 3000 (replaces the crude `size>3000→clear()` dump); `_feedCache` 500 + 45-min TTL moved into the cache. 6 new tests (LRU eviction, cap, null-sentinel, TTL) → **36 total**. tsc clean, 0 eslint errors. Companion to P6. |
| P3 | ✅ | G | **`JWT_SECRET` fail-fast** — throw at boot in production when unset instead of the hardcoded `"change-this-in-production-rr2"` fallback (forgeable sessions) | 🔴 High | Now | ~20k | Done 2026-06-18: `session.ts` `loadSecret()` throws in prod when `JWT_SECRET` unset; dev/test keep a clearly-named insecure fallback so `npm run dev`/tests work. tsc clean, 30 tests. Independent of P1. Also a T21 item. |
| P4 | 🔵 | G | Deployment artifact — **Railway service** (Nixpacks auto-detect, or a multi-stage Dockerfile + `output: "standalone"`) + **mounted volume** at `/app/data` (`DB_PATH`) + env vars + replace boilerplate README | 🔴 High | Soon | ~90k | **Done 2026-06-18:** `next.config.ts` `output: "standalone"` + `outputFileTracingIncludes` for the `better-sqlite3` `.node` binary; multi-stage **`Dockerfile`** (bookworm-slim, build toolchain in builder, non-root runner, `VOLUME /app/data`, `DB_PATH` env, `node server.js`); **`.dockerignore`**. Verified: `npm run build` clean, `.next/standalone/server.js` + the traced `better_sqlite3.node` both present, 30 tests. **README** rewritten. **DEPLOYED LIVE on Railway 2026-06-18** — app boots clean (`✓ Ready`, env vars set, volume mounted at `/app/data`). Build-fix trail: removed Docker `VOLUME` (Railway-rejected), run as root for the mounted volume, lazy `JWT_SECRET` (eager check broke `next build`), `ca-certificates` in runner (Litestream TLS), OAuth redirects use `NEXT_PUBLIC_BASE_URL` not `req.url` (proxy resolves to `0.0.0.0:8080`). **Login confirmed working (Trakt).** **⛔ Now BLOCKED:** app OOM crash-loops on Railway's **512 MB Trial** (`signal: killed`) — needs Hobby upgrade (see blocker callout above + P6). Custom domain optional. |
| P5 | ✅ | G | **Backup / restore** — **Litestream** replicating `/app/data/rr.db` → S3-compatible bucket + tested restore | 🔴 High | Soon | ~70k | **✅ RESTORE DRILL DONE 2026-07-13:** user confirmed the Railway bucket holds recent Litestream objects (replication live — the earlier "empty bucket during OOM" concern is resolved) + ran a full restore-to-scratch via Docker (`litestream/litestream:0.3.13`, `restore -o restore-test.db`) verified by new `scripts/verify-restore.mjs` (PRAGMA integrity_check = ok, sane row counts). Backups proven restorable end-to-end without touching the live volume. **Remaining (minor):** decommission the old Cloudflare R2 bucket. **DR caveat stands:** same-platform (Railway) backup won't survive a *total* Railway loss — covers volume corruption / bad deploys / wipes. Earlier setup notes: | Litestream set up via opt-in `docker-entrypoint.sh` + `litestream.yml` + `.gitattributes` LF guard. **Switched target Cloudflare R2 → the Railway bucket** (2026-06-18, cce0183) to keep one platform — uses the `AWS_*` creds the bucket injects; entrypoint keys on `AWS_S3_BUCKET_NAME` and restores only when the volume has no DB (fixed the restart restore error). First confirmed replicating to R2 (59 MB WAL); Railway bucket shows **empty** so far because the app is OOM-crash-looping (hasn't sustained a replication). **DR caveat:** same-platform backup won't survive a total Railway loss (covers volume corruption / bad deploys / wipes). **Remaining:** confirm replication to the Railway bucket after the RAM upgrade; one-time restore drill; decommission the old R2 bucket + Cloudflare. |
| P6 | ✅ | G | Move provider **sync to a background job/queue** (or server-side time budget + streamed progress) — in-request sync of ~1,700 items OOM'd the 512 MB container | 🔴 High | Soon | ~150k | **RISK REALIZED 2026-06-18:** the full Trakt+Steam+TMDB sync (~1,700 items in one request) + the 1,700-item feed/insights spiked memory past Railway's 512 MB → `signal: killed`. **Done 2026-07-12 (time-budget path):** `runSync`/`orchestrateSync`/`providerQueue` in `src/lib/sync` process whole providers only until a wall-clock budget (`SYNC_BUDGET_MS`, default 25s) is spent, then return `{done,remaining}`; `/api/sync` accepts `{provider}` or a `{providers:[…]}` resume subset; new client driver `src/lib/syncClient.ts` `syncToCompletion()` re-invokes until `done` (guard-capped), wired into dashboard/library/settings. No single request does the whole job → per-request latency bounded + memory reclaimed between calls. Pairs with **P2** (bounded caches, done). 14 tests (budget/resume/queue + client loop) → 82; tsc/eslint(0)/build green. **Follow-up:** granularity is per-provider (one very large provider still syncs in a single window); mid-provider chunking + true streamed progress (NDJSON/SSE) if a single provider ever dominates. Not live-verified (needs a real multi-provider sync under memory watch). |
| P7 | ✅ | G | **Rate limiting / abuse protection** — per-IP/per-user throttle (middleware or platform WAF); gated routes proxy third-party APIs with your keys → quota/cost exposure | 🟡 Med | Soon | ~80k | **Done 2026-07-12 (= S3).** In-process fixed-window limiter `src/lib/rateLimit.ts` (reuses `BoundedCache`, single-instance per P1). `withUser` enforces 300/min/user across all authed routes (key-proxy abuse cap); `/api/auth/rawg` enforces 5/min/IP (brute-force). 4 tests. |
| P8 | ✅ | G | Third-party fetch **timeouts + bounded retries + per-source failure isolation** (`AbortSignal.timeout`); a hung upstream currently blocks the request/sync | 🟡 Med | Soon | ~70k | **Done 2026-07-12:** new `src/lib/http.ts` `httpFetch` — drop-in `fetch` superset adding a 20s `AbortSignal.timeout` + bounded backoff retries for idempotent GET/HEAD only (never POST; not 429). 5 tests. Converted **every** server-side third-party fetch: adapters `trakt`/`tmdb`/`rawg`/`steam`/`igdb`/`omdb`/`letterboxd`, discovery fetchers `tagDiscover`/`discoverFeed`/`facetDetail`, and the `search`/`discover` API routes (~60 sites). Client→own-API fetches deliberately left as plain `fetch` (same-origin, no retry on writes). Per-source isolation already existed (each adapter/sync step try/catches). tsc/55 tests/eslint/build green. Not live-verified (only manifests under a slow/failing upstream). |
| P9 | ✅ | G | **Observability** — `/api/health` liveness/readiness endpoint + error tracker (Sentry) + structured request logging (esp. the `withUser` 500 path) | 🟡 Med | Soon | ~60k | **Sentry declined by user 2026-07-13** (no new third-party account) — structured JSON logs (`level`/event fields) are searchable in Railway's own log viewer, which covers alerting-lite for a solo project; Sentry can be bolted onto `log.error`/the withUser funnel later if wanted. Health + full structured logging done (see below), so P9 is ✅ for launch. | **Health endpoint done 2026-07-12:** new `src/app/api/health/route.ts` — unauthenticated GET, cheap `SELECT 1` DB probe, `200 {status:"ok"}` when ready / `503 {status:"degraded"}` when the DB probe fails; leaks nothing sensitive. Wire it as the Railway healthcheck path in the dashboard. **Structured logging done 2026-07-13:** new `src/lib/logger.ts` — dependency-free `log.{info,warn,error}(msg, fields)` emitting one JSON line per event (level/time/msg + fields) to stdout/stderr for Railway log parsing, plus `errorFields(e)` to normalize thrown values. Wired into `withUser`: the 500 funnel logs `api_error` (method/path/userId/error/stack); validation 400s log `api_bad_request` at warn. 3 tests → 104. **Full log migration done 2026-07-13:** every server-side `console.*` now goes through the structured logger (withUser funnel + watchlist/library write-backs + sync + auth/oauth/tmdb/steam/rawg errors + persist/refresh/discover) as JSON events with typed fields; only `config.ts`'s boot env-var warnings stay human-readable on purpose. **Still open:** Sentry/error tracker (needs a DSN from the user) → keeps P9 🔵. |
| P10 | ✅ | G | **Config validation at boot** — single validated config module that throws listing every missing required env var (folds in P3) | 🟡 Med | Soon | ~40k | **Done 2026-06-18:** `src/lib/config.ts` `validateEnv()` (required: JWT_SECRET/TMDB/RAWG/NEXT_PUBLIC_BASE_URL → throw in prod, listing all missing at once; provider keys → warn). Run once at boot via new `src/instrumentation.ts` `register()` (Node runtime only). session.ts P3 check kept as defense-in-depth. Build + 30 tests clean. |
| P11 | ✅ | G | Adopt **`next/image`** for posters (remotePatterns already set) — optimization/lazy/bandwidth; native `<img>` today (also **U7**) | 🟡 Med | Later | ~60k | **Done 2026-07-13 (pending browser review):** converted **11 of 12** `<img>` → `next/image`. Two patterns: `fill`+`sizes` for the boxed cover images (PosterCard, ListCard, CalendarView cell bg, Tooltip [wrapped in a `relative h-32` box], SearchModal, FacetAutocomplete, MediaGallery thumb, LowerSections cast — added `relative` to sized boxes lacking it); explicit `width`/`height` for the fixed-size inline ones (CalendarView 32×24 poster, LowerSections 20×20 streaming logo, insights/facet 112×160 person photo). onError→placeholder fallbacks preserved (graceful-degrade if the optimizer ever fails). **Left the MediaGallery HERO as a documented `<img>`** (eslint-disabled): remote gallery art has no known intrinsic size + it sizes to natural aspect capped at 460px — pinning a next/image aspect would shift layout, and it's one image, not a bandwidth hotspot. **Config:** added `images.igdb.com` to `next.config.ts` remotePatterns — it was in S12's sanitizer allowlist but MISSING here, so an IGDB poster would've made next/image *throw* at render (now aligned; hosts = tmdb/rawg/igdb/steamstatic). **Prod:** verified `sharp` is traced into `.next/standalone` (image optimizer works on the linux Docker build). tsc/0-eslint-errors/101 tests/build green. eslint no-img-element warnings 326→314. **Not visually verified** — poster/thumbnail layouts across Discover/Library/Wishlist/Calendar/Detail need your Chrome pass; watch for any crop/aspect shifts. |
| P12 | ✅ | G | **SEO primitives** — `robots.txt`, sitemap, `metadata`/Open Graph, canonical URLs (website) | 🟡 Med | Later | ~40k | **Done 2026-07-13:** new `src/lib/baseUrl.ts` (`BASE_URL` from `NEXT_PUBLIC_BASE_URL`, localhost fallback, trailing-slash-trimmed) + `src/app/robots.ts` (allow `/`, disallow `/api/` + all authed app routes since they're client-rendered shells to a crawler; sitemap+host) + `src/app/sitemap.ts` (just `/` — only public indexable page; per-item SSR pages are a P13 follow-up) + `src/app/opengraph-image.tsx` (dynamic 1200×630 `next/og` card, auto-wired into OG+Twitter; renders a valid 69KB PNG at build). Root `layout.tsx` metadata enriched: `metadataBase`, title default+template (`%s · ReleaseRadar`), description, keywords, openGraph, twitter `summary_large_image`, robots index/follow. Both `/robots.txt` + `/sitemap.xml` prerender static; verified generated content. tsc/eslint(0)/build green. **Not visually reviewed** (OG image design). Canonical: skipped a global one (would wrongly canonicalize authed pages to `/`; landing self-canonicals) — proper per-page canonicals need P13 SSR. |
| P13 | ✅ | G | **SSR + clean route URLs** for shareable/crawlable detail pages (`/item/[id]` vs client-built query params); all pages are `"use client"` + fetch-on-mount | 🟢 Low | Later | ~150k | **Done 2026-07-16 (`6aea1c1`)** — shipped **soft-launched** (see P13b). Public SSR page at **`/{type}/{uuid}/{slug}`** (`src/app/[type]/[id]/[slug]/page.tsx`): UUID = sole identity, slug cosmetic → a wrong/stale slug **308**s to canonical, so shared links never rot. Security boundary = `src/lib/detail/publicDetail.ts`: `PublicItem` = `{id,type}` + exactly `mergeLinks`' return, and mergeLinks can't read `user_library`/`user_watchlist` → rating/review/libraryStatus/platformSources **cannot** leak (compiler-enforced, not discipline). Verified vs a real rated item: 0 occurrences of the owner's rating in 28KB HTML. Does **no live provider calls** (unlike `/api/detail`) — crawlers walking ~2,500 pages would blow TMDB/IGDB rate limits; stored-only = a few SQLite reads. `robots.ts` allows `/movie/ /show/ /game/`; `/item` stays disallowed (authed view, same titles → duplicate content). **Gotcha 1:** `sitemap.ts` is a Route Handler Next **caches by default** (built `○ Static`) — it reads SQLite and Railway doesn't mount the volume during `next build`, so it would've shipped a sitemap of only `/` forever → now `force-dynamic`. **Gotcha 2:** root-level `[type]` makes ANY 3-segment path look like a page to `@next/next/no-html-link-for-pages` → 4 NEW lint errors in untouched files (OAuth `<a>` in `page.tsx`/`settings`); `npm run lint` gates CI which gates Railway deploys, so this would've blocked the next deploy. No real conflict (static `/api` wins — `/api/auth/trakt` still 307s); rule disabled at those 4 sites. **Not done:** no personal overlay for a logged-in viewer (rating/wishlist still only on `/item`); nothing internally links to these URLs (sitemap is the only discovery path). |
| P13b | ⬜ | G | **Turn on indexing** for the public item pages — flip `PUBLIC_ITEMS_INDEXABLE` → `true` | 🟡 Med | When ready | ~5k | **One-line change**, `src/lib/publicUrl.ts`. P13 shipped **soft-launched on purpose**: pages are publicly readable and unfurl correctly when shared (OG tags work — unfurlers ignore `robots`), but every page sends **`noindex`** and `sitemap.xml` lists **only `/`**. Reason: the catalog is derived from the owner's library, so indexing + enumerating it publishes *what they watch/play* (titles, never ratings). Flipping the flag drops the noindex AND puts all ~2,500 items in the sitemap — nothing else to change. **Do NOT "fix" this by disallowing `/movie/` etc. in robots.txt:** a crawler must be able to FETCH a page to SEE its noindex; a Disallow hides the tag and can leave URL-only entries indexed via external links. Decide first: index the whole library, or a curated subset (e.g. rated-only). |
| P14 | ✅ | G | **PWA manifest + service worker** (icons 192/512, `display: standalone`, HTTPS) — prerequisite for the Android TWA wrapper | 🟡 Med | Later | ~90k | **Done 2026-07-13:** `src/app/manifest.ts` (name/short_name/description/`start_url`/`display: standalone`/bg+theme `#0a0a0a`/icons) → served at `/manifest.webmanifest` + auto `<link rel=manifest>`. **Placeholder icons** generated by `scripts/gen-icons.mjs` (sharp rasterizes one SVG — a radar mark in the brand gradient — to `public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `src/app/apple-icon.png`); re-run after swapping in real art. Minimal `public/sw.js` (skipWaiting/claim + pass-through fetch handler, no caching → no stale content; satisfies installability) registered by `ServiceWorkerRegister` (client, **prod-only**) mounted in layout. `themeColor` moved to the `viewport` export (Next convention). HTTPS via Railway. tsc/0-eslint/108 tests/build green; manifest body verified. **Not visually reviewed** (placeholder logo — swap for real brand art anytime). Unblocks P15/P16. |
| P15 | 🔵 | G | **Digital Asset Links** (`/.well-known/assetlinks.json`) + stable HTTPS origin for the Play Store TWA | 🟡 Med | Later | ~25k | **Serving infra done 2026-07-13:** `src/app/.well-known/assetlinks.json/route.ts` — env-driven GET (Next registers the dot-dir route fine) that emits the `delegate_permission/common.handle_all_urls` entry from `TWA_PACKAGE_NAME` + `TWA_CERT_FINGERPRINT` (both added to `config.ts` as optional), or an empty `[]` until set. **BLOCKED on the user:** build/sign the TWA (Bubblewrap/PWABuilder) → gives the package name + signing-cert SHA-256 → set the two env vars on Railway → verify at `/.well-known/assetlinks.json`. Stays 🔵 until the real values are live. |
| P16 | ⬜ | G | Verify **OAuth + cookie flow inside the TWA** — re-register prod redirect URIs per provider; test webview behavior + deep-link return / `sameSite` | 🟢 Low | Later | ~60k | Android. |
| P17 | ✅ | G | **Public facet pages** (provider-sourced, session-aware) — the reframed "P13b" | 🔴 High | Now | ~400k+ | **DONE.** Built 2026-07-17 (all 5 slices; `tsc` clean, 195 tests pass, 0 lint errors, `next build` green), deployed via `aecba6e`, live on fandex.org. **Live provider verification done 2026-07-18** (Claude drove `/person/christopher-nolan`, `/tag/sci-fi`, `/studio/pixar` on the production site — real TMDB/RAWG data, correct sorting, zero app console errors). **UX/taste pass deferred to H1 on purpose (user's call, 2026-07-18)** — not a blocker; closed as done. Files: `facetUrl.ts`(+test), `detail/publicFacetDetail.ts`(+test), `api/facet` (public paging), `api/facet/mine` (authed overlay), `components/facet/PublicFacetView.tsx`, `components/facet/facetSsr.tsx`, `app/{person,tag,studio}/[slug]/page.tsx`; `buildFacetHref` rewired, `/insights/facet`→308, robots updated. **v1 limits:** bounded (not infinite) pool pagination; name-collision→most-popular; thin-persist write amplification. Static-prefix routes cleared the P13 `[type]` lint trap (0 new errors). **Original plan below.** User's P13b concern was really that internal nav points at authed pages. **Audit:** item pages (`buildItemHref`→`/{type}/{uuid}/{slug}`, session-aware `ItemView`) + `/discover` (anon-tolerant API, readable URL) are **already public + linked** ✅. **Facet pages are the only gap.** Replaces authed query-param `/insights/facet?…` with public root-level **`/person/{slug}` · `/tag/{slug}` · `/studio/{slug}`** (slug↔key lossless: keys have no hyphens → spaces↔hyphens; no uuid/redirect table). **LOCKED design decisions:** (1) combined roles, role badged per work (TMDB combined_credits); (2) **provider-sourced lists** (TMDB/RAWG), NOT `itemsWithFacet` — so id resolution moves to provider name-search (TMDB person/company search exists; **RAWG dev/pub search = new**); (3) `/studio` folds studio+dev+publisher; (4) tags **paginated+sorted** (not "all" — a genre = thousands); (5) linking = **persist-at-fetch (H2b thin-write, browsed=1)** so provider titles get uuids; (6) **indexing stays OFF** (`PUBLIC_ITEMS_INDEXABLE`, that's P13b, deferred). Architecture mirrors item page: public SSR shell (`PublicFacetPayload` = compile-enforced leak boundary) + personal-overlay client island (your-avg/delta/library badges when logged in). Full plan → memory `p17-public-facet-pages.md`. **Slices:** 1 `facetUrl.ts`+tests · 2 `buildPublicFacetDetail` · 3 routes+`PublicFacetView`+island · 4 rewire `buildFacetHref`/308-redirect `/insights/facet`/robots · 5 tests+tsc. |

**Note on P13b:** the indexing flip stays a standalone follow-up. **Decision locked 2026-07-18: index the whole library** (not a curated/rated-only subset) — see TASKS.md for the still-open one-line execution step.

**Security findings (T21, [IMPROVEMENTS.md](IMPROVEMENTS.md) Part V).** Recommended order: S2+S5 → S1 → S3 → S6+S4 → S7+S8 → polish.

| ID | Status | Epic | Task | Pri | Urg | Est. | Notes |
|----|:--:|:--:|------|:--:|:--:|:--:|------|
| S1 | ✅ | G | **Bind account-linking to the session** — drop trust in unsigned `state.userId` (Trakt/TMDB/Letterboxd) + Steam `?link=`; derive link target from the session, add a random `state` **nonce** in an httpOnly cookie verified on callback | 🔴 High | Soon | ~120k | **Done 2026-07-12:** new `src/lib/oauthState.ts` (`createOAuthNonce`/`setOAuthStateCookie`/`verifyOAuthState` constant-time/`clearOAuthState`; single-use httpOnly `rr2_oauth_state` cookie, sameSite=lax, 10-min TTL). **Link target now derived from `getSession()`, never client state** in `handleOAuthCallback` (trakt/letterboxd) + steam & tmdb callbacks. **CSRF nonce** round-tripped via `state` (trakt/letterboxd/steam) or bound to the single-use `request_token` (tmdb, which has no `state` param); every callback verifies + clears the cookie on all exits. Removed the forgeable `state.userId` blob and Steam `?link=<userId>`. 8 tests → 68; tsc/eslint(0 err)/build green. Not live-verified (needs a real provider round-trip). |
| S2 | 🔵 | G | **Encrypt OAuth tokens at rest** — app-level AEAD (key from env/KMS, ≠ `JWT_SECRET`); `access_token`/`refresh_token` currently plaintext in `user_identities` | 🔴 High | Soon | ~110k | **Code done 2026-07-12 (NOT pushed — needs env var first):** new `src/lib/crypto.ts` (AES-256-GCM, key = SHA-256 of `TOKEN_ENCRYPTION_KEY`, `enc:1:` prefix; `decryptSecret` passes legacy plaintext through so rollout is non-breaking). Encrypt at every write (`oauthConnect` INSERT+UPDATE, `rawg`/`tmdb` callbacks, `trakt`/`letterboxd` refresh UPDATEs), decrypt at every read (`trakt`/`tmdb`/`rawg`/`letterboxd` `context()` + `search` route). `TOKEN_ENCRYPTION_KEY` added to `config.ts` required-in-prod. One-off `scripts/encrypt-tokens.ts` (idempotent, `--dry-run`) to re-encrypt existing plaintext rows. 5 tests → 60; tsc/eslint/build green. **ROLLOUT (must order): (1) user sets `TOKEN_ENCRYPTION_KEY` on Railway (≠ JWT_SECRET) BEFORE deploy or it crash-loops; (2) push → deploy; (3) encrypt live rows via reconnect or the script over the live DB.** |
| S3 | ✅ | G | **Rate limiting** — per-IP + per-account; strictest on `/api/auth/rawg` (password brute-force); also caps key-proxy abuse | 🔴 High | Soon | ~80k | **Done 2026-07-12 (= P7, one implementation).** `src/lib/rateLimit.ts` fixed-window in-process limiter (`rateLimit`/`enforceRateLimit`/`clientIp`, X-Forwarded-For behind Railway's proxy). Per-account 300/min via `withUser`; per-IP 5/min on `/api/auth/rawg`. tsc/50 tests/build green. **Not live-verified** (would show as 429s under a flood). |
| S4 | ✅ | G | **Session revocation** — shorter JWT expiry + refresh, or a server-side session/token-version store; today logout/disconnect don't invalidate a 30d token | 🟡 Med | Soon | ~90k | **Done 2026-07-12 (token-version store):** migration 6 adds `users.session_epoch`; every JWT is stamped with the epoch at sign time and `getSession()` rejects a token whose stamp is behind the user's current epoch. **logout** now bumps the epoch (revokes the 30d cookie server-side + all other devices) then clears the cookie; **disconnect** bumps too (kills any session minted from the removed identity) and re-issues the acting device's cookie against a still-connected identity so it isn't logged out. Legacy tokens carry no epoch → read as 0 → valid until the first bump (non-breaking). 5 tests (accept/reject-after-bump/re-issue/multi-bump/legacy) → 87; tsc/eslint(0)/build green. Kept the 30d expiry (now revocable) rather than adding a refresh-token flow. |
| S5 | ✅ | G | **Stop storing the RAWG password hash** — `bcrypt(password)` in `metadata` is unused + offline-crackable; keep only the token (encrypted per S2); fix the misleading "encrypted" UI copy | 🟡 Med | Soon | ~30k | **Done 2026-07-12:** confirmed `passwordHash` was written but never read anywhere → removed the `bcrypt.hash` + `bcryptjs` import; `metadata` is now just `{ slug }`. Password is used once for `rawgLogin()` and never persisted. Corrected the two false "password is encrypted before storage" copy lines (landing `page.tsx` + `settings/page.tsx`) to "used only to sign in… never stored — only the session token is kept." (`bcryptjs` is now an unused dep — optional `npm uninstall` later.) |
| S6 | ✅ | G | **Security headers** — CSP (allow poster CDN hosts), HSTS, X-Content-Type-Options, X-Frame-Options/`frame-ancestors`, Referrer-Policy via `next.config` `headers()`/middleware | 🟡 Med | Soon | ~50k | **ENFORCED 2026-07-13:** after validating the Report-Only policy on the live app (user confirmed no `[Report Only]` violations across landing/discover/detail-with-trailer/library/insights — the only console noise was the Grammarly extension + dead-Steam-CDN image 404s, both unrelated), `CSP_RESOURCE_POLICY` is now the **enforcing** `Content-Security-Policy` in production; dev keeps only `frame-ancestors 'none'` (the full policy blocks Next HMR/eval). Kept `report-uri /api/csp-report` in the enforced policy so anything a future change adds that gets blocked is logged, not silently broken. Rollout history below. **Report-Only CSP added 2026-07-13:** the full resource-restricting policy (`CSP_RESOURCE_POLICY` in `next.config.ts`) now ships as **`Content-Security-Policy-Report-Only`** (production-only) alongside the still-enforced `frame-ancestors 'none'`. Report-Only blocks nothing → zero blank-screen risk; it logs violations to the browser console. Directives: `default-src 'self'`; `script-src`/`style-src 'self' 'unsafe-inline'` (Next inline bootstrap + inline `style=`/next-font); `img-src` = self+data+blob+all poster CDNs (tmdb/rawg/igdb/steamstatic — the detail hero `<img>` loads raw); `connect-src 'self'`; `frame-src youtube` (trailer); `base-uri`/`form-action 'self'`; `object-src 'none'`. Verified header emission via `headers()` eval; build green. **Violation sink added 2026-07-13:** the Report-Only policy carries `report-uri /api/csp-report` → new public, IP-rate-limited `app/api/csp-report/route.ts` logs each violation via the P9 structured logger (`log.warn(`"csp_violation"`, …)`), so the rollout can be validated **from the Railway logs**, not just the browser console. Report parsing is a tested pure fn (`src/lib/cspReport.ts`, handles both report-uri + report-to shapes, truncates untrusted strings). **TO FINISH (flip to enforce): after a deploy, exercise the app (Discover/Detail-with-trailer/Insights/Library) and check the logs for `csp_violation` entries; if none, move `CSP_RESOURCE_POLICY` to the enforcing `Content-Security-Policy` header (replace the frame-ancestors-only value) and delete the Report-Only one + its report-uri.** Stays 🔵 until enforced. **Earlier partial 2026-07-12:** `next.config.ts` `headers()` ships the non-breaking set on `/:path*` — `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security` (2y+includeSubDomains), `Permissions-Policy` (camera/mic/geo/browsing-topics off; autoplay/encrypted-media LEFT ON for the YouTube trailer embed), and a CSP carrying only `frame-ancestors 'none'` (clickjacking, restricts no resource loads). Build passes. **Deferred (needs live browser verify):** the resource-restricting CSP (`script-src`/`style-src`/`img-src` w/ the poster CDN hosts + youtube `frame-src`) — a wrong value blank-screens the app; do it in a hands-on session, pairs with **P11** (`next/image`). → keeps S6 🔵. |
| S7 | ✅ | G | **Ownership check on `watchlist` DELETE** + systematic authz pass (every route scopes by `session.userId` before write-back) | 🟡 Med | Soon | ~50k | **Done 2026-07-12:** `watchlist` DELETE now validates `mediaItemId` (string, 400 if missing) and confirms it's on THIS user's `user_watchlist` (`SELECT 1 … WHERE user_id=? AND media_item_id=?`) BEFORE the platform write-back loop — not-owned → idempotent `{ok:true}` no-op, so a caller can't drive removals (with their own tokens) for items they never added. Local DB removal was already user-scoped. **Authz sweep done 2026-07-13:** audited every API route. Found the **same gap on `library` DELETE** (platform `removeFromLibrary` loop ran before any ownership check) → added the matching `user_library` ownership guard. Confirmed all other platform writes are self-scoped (`watchlist`/`library` POST are own-actions) and all user-data reads scope by `session.userId` (calendar `uw.user_id=?`, detail `user_library/user_watchlist … user_id=?`, insights via `buildInsights(session.userId)`, library/watchlist/settings); gated catalog/browse routes (discover/facets/search) return non-user-specific data. No other gaps. |
| S8 | ✅ | G | **Boundary schema validation** (zod) on every API route body → 400 on malformed input instead of 500/type-confusion | 🟡 Med | Later | ~80k | **Done 2026-07-13:** added `zod` dep + `src/lib/validate.ts` (`parseJsonBody(req, schema, {allowEmpty?})` → `BadRequestError`; `allowEmpty` preserves the old `req.json().catch(()=>({}))` tolerance for DELETE/refine bodies) + `src/lib/schemas.ts` (shared enums `zMediaType`/`zSource`/`zFacetRole`/`zSortKey`/`zIds` + per-route body schemas). `withUser` maps `BadRequestError`→400 (was 500), so any wrapped route just `throw`s via the parser; non-withUser `auth/rawg` catches it inline. Wired into **all 9 JSON-body routes**: watchlist POST/DELETE, library POST/DELETE, sync, settings, disconnect, auth/rawg, discover find/fetch-more/facet-fetch. Schemas mirror the old hand-typed bodies (lenient where routes were lenient; tightened rating 0–10 + enums). Unknown keys stripped. GET query-param routes left as-is (strings, already coerced — no type-confusion surface). 14 tests → **74 total**. tsc/eslint(0 err)/build green. |
| S9 | ✅ | G | **Generic error on `/api/auth/rawg`** — stop returning upstream `e.message` to the client; log server-side | 🟢 Low | Later | ~20k | **Done 2026-07-12:** the RAWG login catch now `console.error`s the upstream error and returns a fixed `"Invalid RAWG credentials"` 401 (was `e.message || …`). |
| S10 | ✅ | G | **Dependency hygiene** — `npm audit` in CI + Dependabot/Renovate; adopt a clean Next patch for the postcss advisory (do NOT downgrade Next) | 🟢 Low | Later | ~30k | **Done 2026-07-13:** new `.github/workflows/ci.yml` (Node 22, matches Dockerfile) — `verify` job (tsc/lint/test/build; build gets dummy env to satisfy P10 config validation) + `audit` job (`npm audit --audit-level=high` → passes today since the known advisories are moderate; a new HIGH+ blocks merge). `.github/dependabot.yml` — weekly npm (minor/patch grouped) + github-actions updates. **postcss advisory (GHSA-qx2v-qp2m-jg93):** no clean Next patch exists yet — every Next version through 16.3.0-canary bundles the vulnerable postcss; npm's only "fix" is downgrading to next@9.3.3 (refused). It's moderate + **build-time only** (postcss CSS-stringify XSS, not a runtime surface). Documented as accepted in ci.yml; Dependabot will open the PR when Next ships a fix. Verified locally: audit-high exit 0, audit-moderate exit 1. Did NOT run `npm audit fix` (would downgrade Next). |
| S11 | ✅ | G | **Keep JWT payload minimal** — it's signed-not-encrypted (readable); never add email/tokens/PII | 🟢 Low | Later | ~10k | **Done 2026-07-12:** verified the `SessionUser` JWT payload is already minimal (userId/identityId/provider/displayName — no email/tokens/PII). Added a guardrail comment on the `SessionUser` type (`src/types/index.ts`) documenting that the JWT is signed-not-encrypted so nothing sensitive may be added. |
| S12 | ✅ | G | **Validate `posterUrl`** on `watchlist` POST — require `https://` on an allowed CDN host before storing/reflecting | 🟢 Low | Later | ~20k | **Done 2026-07-12:** new `src/lib/posterUrl.ts` `sanitizePosterUrl()` — accepts only `https:` on the trusted media-CDN hosts (`image.tmdb.org`/`media.rawg.io`/`images.igdb.com`/`*.steamstatic.com`, matching next.config `remotePatterns` + IGDB), else `null`. Applied in `watchlist` POST before persist/reflect. 4 tests (protocol/host/lookalike/junk). Pairs with S6 CSP `img-src`. |
| S13 | ✅ | G | **Harden the IGDB query builder** — stricter sanitization than the current `"`/`\` strip in `searchIgdbGames` | 🟢 Low | Later | ~25k | **Done 2026-07-12:** exported `sanitizeApicalypseSearch()` — strips quote/backslash breakout + clause chars (`;{}()*[]`) + control chars, collapses whitespace, caps 100, bails on empty (skips a malformed query); plus a `safeInt()` runtime backstop on every interpolated numeric (`id`/`gte`/`lte`/`limit`/`offset`). 6 tests. Non-`better-sqlite3` (Apicalypse) interpolation. |

---


---

## Budget / decisions / changelog (historical)

## Rough budget by phase (remaining ⬜ work)
- **Phase 1.5:** ✅ done (was ~1.32M)
- **Phase 2:** ✅ done (was ~700k+)
- **Phase 3:** ✅ done (was ~895k)
- **Phase 4:** ✅ done (was ~160k)
- **Phase 5:** ✅ done — T19 + T21 reviews complete (IMPROVEMENTS.md Parts IV + V)
- **Phase 6 (go-live execution): ✅ launch-blockers all done** — P1–P12, P14, **S1–S13** all ✅ (S6 CSP **enforced + verified live 2026-07-15**; P11 next/image, P12 SEO, S10 dep-hygiene all ✅). App is **live at fandex.org**, secure, and data-complete (899 movies / 273 shows, 0 missing enrichment). **Remaining = optional / needs user / housekeeping:** S2 pre-encryption token-row backfill (likely moot post-reconnect); **P15/P16 Android TWA** (needs a TWA build from the user → package name + cert → 2 env vars); **P13** SSR detail pages (🟢 later); the new **TMDB-429 enrichment hardening** follow-up (defensive, 0 gap seen); decommission old R2 bucket; rename GitHub repo. No 🔴 work left.
- **Total remaining:** ~1.7M tokens (Phase 6 execution; reviews done, P1 decided)

## Open decisions
1. **Sequencing:** ✅ resolved — phased, audits-early. Foundation refactors live in Phase 1.5.
2. **T19 + T20 merge:** ✅ merged → T19.
3. **DB migrations (D1/D2/D5):** ✅ approved — D4 first → build against a DB copy + verify script → timestamped `.bak` → expand-then-contract (add+backfill+switch reads → verify → drop old).
4. **Phase 1.5 vs Phase 2 order:** ✅ approved — do Phase 1.5 before Phase 2.

## Changelog
- _2026-07-15_ — ✅ **Stage 3 go-live complete + a data-loss sync bug found & fixed.** (1) **fandex.org fully wired to Railway** — DNS moved to **Cloudflare** (domainssaubillig couldn't CNAME the apex / locked subdomains behind its webhosting pkg): apex+www CNAME→Railway + `_railway-verify` TXTs, DNS-only. Fixed `TRAKT_REDIRECT_URI` (was a broken partial value) + registered the fandex.org redirect at **Trakt** (dev page moved to app.trakt.tv→Settings→Apps→API-Anwendungen); **Steam/TMDB need nothing** (callbacks derive from `NEXT_PUBLIC_BASE_URL`). HTTPS + Trakt login verified. (2) **Cloudflare Email Routing** — `hello@fandex.org` → user Gmail; removed dead `*.fandex.org`+MX. (3) 🐛→✅ **Trakt sync 100-item cap fixed** (commit `ecd2715`): Trakt paginates `/sync/watched|ratings|watchlist` at 100/page; old code fetched page 1 only → every library capped at exactly 100 movies/100 shows, silently dropping the rest and gutting Insights facet counts. New `traktGetAllPages()` follows `X-Pagination-Page-Count`; 3 tests → 111; tsc clean. ✅ **Re-sync done — backfilled to 899 movies / 273 shows; Miyazaki 3→11 rated.** (4) 🐛→✅ **TMDB enrichment 429-swallow hardened** (commit `6c3b905`): honor 429 Retry-After + retry, search-fallback fetches full detail, enrich failures logged; 4 tests → 114. See [[trakt-sync-completeness]], [[rebrand-fandex]].
- _2026-07-12_ — ✅ **S4 (session revocation) done — server-side token-version store.** Migration 6 adds `users.session_epoch`; `session.ts` stamps every JWT with the epoch at sign time (`se` claim) and `getSession()` rejects any token whose stamp is behind the user's current epoch. `bumpSessionEpoch()` (one indexed UPDATE) revokes every outstanding token instantly. Wired: **logout** bumps + clears cookie (a captured 30d cookie can no longer outlive logout, and other devices are signed out); **disconnect** bumps (kills sessions minted from the removed identity) then re-issues the acting device's cookie against a still-connected identity so it stays logged in. Legacy tokens (no `se` → read as 0) stay valid until the first bump → non-breaking rollout. Kept the 30d expiry, now revocable, instead of a heavier refresh-token flow. 5 tests → 87; tsc/eslint(0)/build green.
- _2026-07-12_ — ✅ **P6 (sync OOM root cause) done — time-budget + resume path.** Refactored `src/lib/sync`: `providerQueue` (registry-filtered, resume-list intersecting) + pure `orchestrateSync` (budget/resume, unit-tested with an injected clock) + `runSync`. Each `/api/sync` request now syncs **whole providers only until `SYNC_BUDGET_MS` (default 25s)** is spent, then returns `{done, remaining}`; the route accepts `{provider}` or a `{providers:[…]}` resume subset. New client driver `src/lib/syncClient.ts` `syncToCompletion()` loops the endpoint (guard-capped at 25) until `done`, wired into dashboard (auto + manual), library, settings. No single request runs the whole ~1,700-item job → per-request latency bounded and memory reclaimed between calls; pairs with P2 (bounded caches). `syncProviders()` kept as a `budgetMs:Infinity` one-shot for non-HTTP callers. 14 new tests (5 orchestrate + 5 queue + 4 client-loop) → 82; tsc/eslint(0)/build green. Follow-up: per-provider granularity today (one giant provider still runs in one window); mid-provider chunking + NDJSON/SSE streaming if needed. Not live-verified.
- _2026-07-12_ — ✅ **S1 (bind account-linking to the session) done.** New `src/lib/oauthState.ts` — single-use httpOnly `rr2_oauth_state` cookie (sameSite=lax, 10-min TTL) + `createOAuthNonce`/`setOAuthStateCookie`/`verifyOAuthState` (constant-time)/`clearOAuthState`. Two fixes across **all** OAuth flows: (1) **link target now derived from `getSession()`**, never from client-supplied `state.userId` (trakt/letterboxd via `handleOAuthCallback`) or Steam `?link=<userId>` — both let an attacker force-link/​hijack an arbitrary account; (2) **CSRF nonce** round-tripped through the provider `state` (trakt/letterboxd/steam) or bound to the single-use `request_token` (tmdb, which has no `state` param), verified against the cookie and cleared on every callback exit. 8 tests → 68; tsc/eslint(0 err)/build green. Not live-verified (needs a real provider round-trip).
- _2026-07-12_ — 🔵 **S2 (encrypt OAuth tokens at rest) — code done, NOT pushed (awaiting env var).** New `src/lib/crypto.ts` (AES-256-GCM; key = SHA-256 of `TOKEN_ENCRYPTION_KEY`, distinct from JWT_SECRET; `enc:1:` prefix; **decrypt passes legacy plaintext through** → non-breaking rollout). Encrypt at all 6 write sites, decrypt at all read sites (adapter `context()` × trakt/tmdb/rawg/letterboxd + search route). Added `TOKEN_ENCRYPTION_KEY` to `config.ts` (required in prod → **crash-loops if unset**, so it MUST be set on Railway before deploy). One-off `scripts/encrypt-tokens.ts` (idempotent) to backfill existing plaintext rows. 5 tests → 60; tsc/eslint/build green. **Committed locally; will push only after the key is set on Railway.**
- _2026-07-12_ — ✅ **P8 fully done** (extended the core): also converted the discovery-read fetchers (igdb/omdb/tagDiscover/discoverFeed/facetDetail), the `search` + `discover` API routes, and letterboxd → **every server-side third-party fetch now goes through `httpFetch`** (~60 sites). Client→own-API `fetch` calls left as-is (same-origin). tsc/55 tests/build green.
- _2026-07-12_ — 🔵 **P8 (fetch timeouts/retries) core done.** New `src/lib/http.ts` `httpFetch` — a drop-in `fetch` superset that adds a 20s `AbortSignal.timeout` (a hung upstream can no longer block a request/sync forever) + bounded backoff retries, ONLY for idempotent GET/HEAD (never a POST write; never 429). 5 tests (success passthrough, retry-5xx, no-retry-POST, no-retry-429, retry-network-then-throw). Converted all 40 external calls in the sync + write-back adapters (`trakt` 12, `tmdb` 8, `rawg` 12, `steam` 8) via `await fetch(`→`await httpFetch(`. Verified no bare `fetch(` remains; tsc/55 tests/eslint/build all green. **Left for later (🔵):** the discovery-read fetchers (igdb/omdb/tagDiscover/discoverFeed/facetDetail) — they already fail-soft, so lower priority. Not live-verified (timeout/retry only manifests under a slow/failing upstream).
- _2026-07-12_ — ✅ **S3 / P7 (rate limiting) done** (one implementation covers both). New `src/lib/rateLimit.ts` — in-process fixed-window limiter reusing `BoundedCache` (single-instance per P1): `rateLimit(key, limit, windowMs)`, `enforceRateLimit` (→ 429 + `Retry-After`), `clientIp` (X-Forwarded-For first hop, for Railway's proxy). Wired: `withUser` caps **300/min per user** across all authed routes (blunts third-party key-proxy abuse); `/api/auth/rawg` caps **5/min per IP** (password brute-force). 4 new tests → 50 total; tsc clean, 0 eslint errors, build green. Limits are tunable constants. Not live-verified (only observable under a flood → 429s).
- _2026-07-12_ — 🐛 **Fix: two more removal bugs (found on live).** (A) **Un-rating** (click the same star → `rating: null` POST) cleared the score locally but never told the platforms → added a rating-ONLY `clearRating` adapter capability (TMDB delete rating; Trakt `/sync/ratings/remove` only, keeps watched — per Trakt convention that rating ≠ watched, confirmed with user), wired into the library POST `rating===null` branch. (B) **Checkmark toggle-off errored** ("Couldn't remove…", no request fired) — client-side `if (!mediaIdRef.current) throw "no id"` on discover/feed cards that never carried the local media_item UUID. Fixed both `toggleWatched`/`toggleWishlist` to send the item's identity (`ids`) on removal, and both DELETE routes (`library` + `watchlist`) now resolve the media_item id from those ids via new `resolveMediaItemFromIds` (userState.ts) when the UUID is absent. tsc clean, 46 tests, build green. **Needs live verify.**
- _2026-07-12_ — 🐛 **Fix: removing a rating / library item didn't propagate to platforms (found on live).** Clearing a rating (the watched-toggle-off → `DELETE /api/library` → `clearLibrary`) only cleared LOCAL state — no platform write-back — so Trakt/TMDB kept the rating and the next sync re-pulled it. **Fix:** new `removeFromLibrary(ctx, sourceId, type)` adapter capability — TMDB `deleteTmdbRating`; Trakt new `removeTraktRating` (`/sync/ratings/remove`) + `removeTraktFromHistory` (`/sync/history/remove`) to also un-watch. The `DELETE /api/library` handler now resolves each connected writable provider's id (media_links cross-ids + the `media_external_ids` fallback) and calls `removeFromLibrary` before clearing locally. tsc clean, 46 tests, build green. **Needs live verify** (platform write-back). **Still open:** watchlist ADD → TMDB (awaiting live logs to see why the earlier `media_external_ids` fallback didn't resolve — suspect the Trakt summary fetch failing → minimal link with no tmdb cross-id).
- _2026-07-12_ — 🐛 **Fix: cross-provider watchlist/rating write-back silently skipped TMDB (found on live).** Adding a Trakt title showed "added to TMDB" but never hit TMDB. Root cause (confirmed via Railway logs — only `[watchlist] Added to trakt`, no tmdb line): the write-back resolves each provider's own id from the CLIENT payload's `ids` (watchlist) / `media_links` `crossIds` (library), which for a Trakt-only item lacks a tmdb id → `resolveSourceId` returns null → `if (!sourceId) continue` skips TMDB with no log/warning. Auth was fine (the earlier pull of TMDB items used the same creds). **Fix:** when `resolveSourceId` returns null, fall back to the cross-source id captured at merge time in `media_external_ids` (D5) for that `media_item_id` + source. Applied in BOTH `watchlist` POST and `library` POST (rating write-back had the identical gap). tsc clean, 46 tests, build green. NOT a regression from the P2/hardening push (that only sanitized `posterUrl`). **Follow-up noted:** `watchlist` POST still swallows genuine write-back errors silently (library POST already returns `warnings`) — surface per-source failures to the client later.
- _2026-07-12_ — 🔵 **S6 (security headers) partial.** `next.config.ts` `headers()` now sends the non-breaking hardening set on all paths (nosniff, `X-Frame-Options: DENY`, Referrer-Policy, HSTS 2y, Permissions-Policy with camera/mic/geo off but autoplay/encrypted-media kept for the YouTube embed, CSP `frame-ancestors 'none'`). Full production build passes. The resource-restricting CSP (script/style/img-src + youtube frame-src) is deferred — needs live browser verification (blank-screen risk), pairs with P11.
- _2026-07-12_ — ✅ **P9 (health) + five security items (S13/S12/S7/S9/S5) done** in one autonomous pass (all self-contained + unit-verifiable; the ones needing live services — P6 sync, S1 linking, S2 token crypto — deliberately deferred to a hands-on session). **P9:** `src/app/api/health/route.ts` (unauth GET, `SELECT 1` probe, 200/503) — wire as Railway healthcheck; Sentry/structured-logging still open (P9 🔵). **S13:** exported `sanitizeApicalypseSearch()` (strip breakout/clause/control chars, cap 100, bail-empty) + `safeInt()` on all IGDB numeric interpolations. **S12:** `src/lib/posterUrl.ts` `sanitizePosterUrl()` (https + CDN-host allowlist) applied on `watchlist` POST. **S7:** `watchlist` DELETE now confirms the item is on the caller's own watchlist before the token-using platform write-back loop. **S9:** RAWG login returns a generic 401 (logs upstream). **S5:** dropped the unused/crackable `bcrypt(password)` hash from `user_identities.metadata` + corrected the false "password encrypted" copy on landing + settings. New tests: +10 (igdb 6, posterUrl 4) → **46 total**; tsc clean, 0 eslint errors. `bcryptjs` now an unused dep (optional uninstall).
- _2026-07-12_ — ✅ **P2 (bounded caches) done.** New dep-free `src/lib/boundedCache.ts` (`BoundedCache<K,V>` — LRU size cap + optional TTL, Map-like API preserving the `has()/get()` null-sentinel the id caches rely on). Replaced all 8 unbounded/growing module `Map` caches across `discovery.ts` (`_profileCache` 500, `_personIdCache`/`_rawgEntityCache` 5000), `facetDetail.ts` (`_personCache` 2000, `_tmdbCompanyCache` 5000), `sources/tagDiscover.ts` (`_keywordCache` 5000), `libraryAnalysis.ts` (`_cache` 500), `liveDiscover.ts` (`_facetCache` LRU 3000 replacing the crude `size>3000→clear()`; `_feedCache` 500 + 45-min TTL folded into the cache). Directly de-risks the OOM class of failure (unbounded growth on the single long-lived process). 6 new tests → 36 total; tsc clean, 0 eslint errors. **Next: P6** (incremental/streamed sync — the OOM root cause the RAM upgrade only band-aided).
- _2026-07-12_ — **Deploy unblocked → app back online.** Resolved the two stacked outage causes: the 512 MB **OOM crash-loop** (upgraded Railway Trial → Hobby, ~8 GB) and a **stale-commit build failure** (Railway repeatedly rebuilt the old `5caf4bc` via manual *Redeploy*, which rebuilds that row's commit, not `main`'s tip — even though `main` was already at the fixed `cce0183`; its AI "Diagnosis" panel pattern-matched the old eager-`JWT_SECRET` bug and was misleading). Verified current `main` builds clean under both Webpack and Turbopack with no `JWT_SECRET`; `git ls-remote` confirmed GitHub `main` = `cce0183`. Fixed by deploying the current tip. **Resumed Phase 6** (see the P2 entry above). The deploy fix itself was deploy-side only (no app-code change); the outage's two stacked causes were RAM (Hobby upgrade) + a stale-commit Railway rebuild.
- _2026-06-18_ — **Login fixed; OOM blocker hit (awaiting RAM upgrade).** Fixed OAuth post-login redirects that used `req.url` → Railway's internal `0.0.0.0:8080` (now `NEXT_PUBLIC_BASE_URL`), across Trakt/Letterboxd (`oauthConnect`), Steam callback, and TMDB init+callback (commit c52ff91). **Trakt login then worked**, and a full **Sync pulled ~1,700 items** (Trakt 1171+67, Steam 475+25, TMDB 43+9), replicated to R2 (59 MB WAL). **But** the in-request sync + 1,700-item personalized feed/insights exceed Railway's **512 MB Trial** → `signal: killed` (OOM) **crash-loop (~every 5 min)**. **Blocked on upgrading Railway Trial → Hobby ($5/mo, ~8 GB)**; user doing it later. **Data is safe** (volume + R2). This realizes **P6** (in-request sync) — proper long-term fix is incremental/streamed sync + bounded caches (**P2**). Minor non-blocking bug noted: entrypoint `litestream restore` errors on restart when the DB already exists (harmless `|| true`; guard on file-absent later).
- _2026-06-18_ — **🚀 LIVE on Railway with backups.** App deployed and booting clean (`✓ Ready`); Litestream confirmed replicating `/app/data/rr.db` → Cloudflare R2 (`releaseradar-backups`) with no TLS error. Full build-fix trail across the session: drop Docker `VOLUME` (Railway-rejected) → run as root for the volume → lazy `JWT_SECRET` resolution (eager check broke `next build`'s page-data collection) → `ca-certificates` in the runner stage (Litestream Go binary's TLS to R2). **P4 done** (deployed); **P5 effectively done** (backups live; one-time restore drill still recommended). Remaining for a usable app: custom domain + register OAuth redirect URIs so login works.
- _2026-06-18_ — **First Railway deploy: build fix.** Railway's Metal builder rejects the Docker `VOLUME` instruction ("use Railway Volumes") — removed it from the Dockerfile (volume is attached in the Railway dashboard at `/app/data`). Also switched the runner to **root** since Railway mounts volumes owned by root (non-root couldn't write `rr.db`); non-root is a hardening follow-up. Repo pushed to `Mlysign/releaseradar` `main` (Railway auto-builds on push).
- _2026-06-18_ — **P4 (deploy artifact) + P10 (config validation) built & verified.** `next.config.ts` → `output: "standalone"` + `outputFileTracingIncludes` for the `better-sqlite3` native `.node` (confirmed traced into `.next/standalone`). New **`Dockerfile`** (multi-stage bookworm-slim: build toolchain + `npm ci` + build in builder; non-root runner serving `node server.js`; `VOLUME /app/data`, `DB_PATH=/app/data/rr.db`, honors `PORT`/`HOSTNAME`) + **`.dockerignore`**. New **`src/lib/config.ts`** `validateEnv()` (required vars throw in prod listing all missing; provider keys warn) run once at boot via **`src/instrumentation.ts`** `register()` (Node-runtime-guarded). `npm run build` clean, `.next/standalone/server.js` + `better_sqlite3.node` present, 30 tests green. Read the Next 16 standalone/instrumentation docs first per AGENTS.md. P4 → 🔵 (artifacts done; README + live Railway deploy remain), P10 → ✅.
- _2026-06-18_ — **P1 hosting decision LOCKED → Option A (single-instance + SQLite) on Railway.** Postgres shelved (revisit only on real multi-instance traffic). Reasoning: matches the code (zero DB rewrite), cheap (~$5/mo), SQLite ideal for this read-heavy workload, and serves both the website and the future Android TWA from one host. Old shared-hosting package can't run the app (PHP-only, no Node) — it's kept solely for **domain + DNS (+ email)**; Railway hosts the app and issues SSL. Added a **Railway launch runbook** to Phase 6 (Stages 1–5: code prep → service+volume → domain/OAuth → data+Litestream backups → pre-public hardening), each step mapped to P#/S#. P4/P5 notes made Railway-specific. P1 → 🔵 (decided; deploy pending).
- _2026-06-18_ — **Phase 5 COMPLETE: T21 (security analysis) review done → [IMPROVEMENTS.md](IMPROVEMENTS.md) Part V** (13 findings S1–S13). Verdict: fundamentals sound (parameterized SQL, no XSS sinks, Steam OpenID verified, no token leak in `/me`, hardened cookie). Real gaps: **S1** account-linking trusts unsigned `state.userId`/Steam `?link=` (not session-bound, no nonce), **S2** OAuth tokens plaintext at rest, **S3** no rate limiting (= P7), plus S4–S13. Applied **P3** (JWT-secret fail-fast: `session.ts` throws in prod when `JWT_SECRET` unset, dev/test keep a named insecure fallback; tsc clean, 30 tests). Entered S1–S13 into **Phase 6** alongside P1–P16; both reviews done, execution recommended as one prioritized pass (S2+S5 → S1 → S3 → …). **The whole tracker (Phases 0–5) is now review-complete; Phase 6 is the remaining execution work.**
- _2026-06-18_ — **Phase 5 started; T19 (productionization readiness) review done → [IMPROVEMENTS.md](IMPROVEMENTS.md) Part IV.** Target confirmed with user: **public website first, Android as a PWA/TWA** wrapper. 16 findings P1–P16 (website Section A + Android Section B). Core conclusion: the app only supports a **single-node, single-disk, always-on-Node** deployment — `better-sqlite3` + local `data/rr.db` + ~10 in-memory module caches rule out serverless/multi-instance; **P1 (hosting-model decision) gates P2/P4/P5/P6**. Security-adjacent items (P3 JWT default secret, P7 no rate limiting, plaintext OAuth tokens at rest, RAWG bcrypt path) forward-flagged to **T21**. Review-only — nothing applied. Also did three small UX asks earlier in the session (removed `/foryou` page + orphaned ignore route; hid Letterboxd via `HIDDEN_PROVIDERS` in catalog/registry incl. the detail-page wishlist list; card view → `object-cover` + `backdropUrl` fallback, dropped blurry letterbox; grid-view loading spinner; IGDB poster fallback to artwork/screenshot). tsc clean throughout.
- _2026-06-17_ — **T28 review fix #2 (the REAL root cause — verified live in the user's browser via Claude-in-Chrome).** The reported "doesn't jump to today / sort jumps to extremes / month nav too long" were NOT the personalized feed — `/api/discover` returns correct future-only items (June 2026→Nov 2027) and the browse anchors today fine. The trigger: applying the **"Hide in-library/wishlist" membership filter** (a natural discovery action) flipped Discover into the `find()` **whole-catalog** search, which — sorted "Release (oldest)" over the user's 600+ -item catalog incl. decades-old rated library titles — dumped them at **Jan 1927 (Metropolis)** with a 50-year month nav. Reproduced + fixed in `src/app/discover/page.tsx`: **type + membership filters now refine the live UPCOMING browse client-side** (`browseFiltered` applies `membership.library/wishlist` exclude/only against the items' `libraryStatus`/`onWatchlist`) instead of triggering catalog search. `needsCatalogSearch()` (replaces `hasActiveFilters`) flips to `find()` only for **facets / a narrowed year range / a text query / a non-date sort** — cases that genuinely need the historical catalog. Verified live: Hide-library now stays on June 2026 upcoming (12-month nav, not 50yr); "Release (newest)" anchors today (centered) instead of the Nov 2027 extreme; default anchors June 2026. tsc clean, 30 tests, 0 eslint errors. (Fix #1's `GroupedView` scroll-robustness + nav max-height still stand as hardening for the legitimate catalog-search cases.)
- _2026-06-17_ — **T28 review fix #1 (browse-timeline scroll robustness — partial; see fix #2 for the real cause).** The personalized feed spreads relevant items across the full ~18-month window (vs the old dense near-term popularity feed), which surfaced three `GroupedView` issues: (1) today-scroll stopped landing reliably, (2) date sorts "jumped to the extremes", (3) the month scrubber (`MonthNav`) overflowed off-screen. Fixes (client-only, `GroupedView.tsx`): today-scroll now re-applies an **instant** scroll on a self-rescheduling `setTimeout` loop (≈up to 1.4s, +0.5s drift-correction after first hit) instead of one 80ms `smooth` shot — survives the slower async load + lazy-poster layout-shift that was making it land at an extreme; **bails the moment the user scrolls** (wheel/touch/keydown). `MonthNav` got `max-h-[calc(100vh-12rem)] overflow-y-auto` (hidden scrollbar) + auto-scrolls to keep the active month button in view, so a long month list now fits/scrolls internally. tsc clean, 30 tests, 0 eslint errors. **Open/flagged to user:** newest-first still anchors "today" at the bottom of the future-only initial set (documented Phase-2 design); and the feed could be biased toward near-term to restore a denser timeline if preferred.
- _2026-06-17_ — **T28 follow-up — multi-source discovery (user asked "are we pulling from all DBs?").** Discovery was single-source per medium (games=RAWG, movies/shows=TMDB); the `MetadataProvider` interface only had `fetchById`/`searchByTitle` (no list/browse), so only TMDB `/discover` + RAWG `/games` were wired for browsing. Added: **IGDB** (`discoverIgdbUpcoming` sort by `hypes`; Twitch creds **are** configured — earlier memory was stale) as a 2nd **game** source in BOTH browse + search (`searchIgdbGames`), deduped vs RAWG by title+year; **Trakt anticipated** (`getTraktAnticipated{Movies,Shows}`) as a 2nd **movie/show** source in the browse feed, mapped to TMDB-id candidates (so they dedupe by id + get a poster/full facets via TMDB hydration — Trakt serves no images). Steam deliberately NOT added (no upcoming-list API — enrichment only). Trakt deliberately NOT added to text search (redundant with TMDB's catalog + no posters). `liveDiscover` now pulls both sources per medium in parallel, dedups, then ranks. tsc clean, 30 tests, 0 eslint errors. Not browser-verified.
- _2026-06-17_ — ✅* **T28 (personalized default discover feed), pending browser review.** Root cause of the "irrelevant flood (e.g. Korean dramas)": the default `GET /api/discover` browse hit TMDB/RAWG by pure global popularity (page-1 only) and date-sorted — zero personalization — while the IDF-weighted facet ranker (`discovery.ts`) only ranked the local catalog. Bridged them (B2, user-confirmed): wide upcoming pull → taste-rank with the SAME facet engine → return the most relevant set, client still date-sorts the timeline. New `discoverFeed.ts` / `tmdbGenres.ts` / `liveDiscover.ts`; `discovery.ts` exports `buildProfile`/`scoreFacets`/`getCatalogIdf`/`ROLE_WEIGHT`; `libraryAnalysis.ts` gains `getMembershipSignal` (library+wishlist facets, rated or not, + language histogram) → fixes the "membership contributes nothing" gap + cold-start. Signals (user-selected): library+wishlist content + crowd-vote floor; language kept as a soft tiebreaker only (declined as a hard filter). Movies/shows hydrate (1 TMDB req each) for full people/keyword facets; games scored from list genres/tags. Section load-more uses a cheap no-hydration filter so deep scroll doesn't revert to popularity. 45-min per-user feed cache. tsc clean, 30 tests, 0 eslint errors. **Not browser-verified** (standing instruction — user reviews in Chrome). Known follow-up: `invalidatePersonalizedFeed` unwired (feed reflects new ratings/wishlist only after the TTL).
- _2026-06-16_ — **T22 review fix (Angel's Egg → region-date cycle guard):** a 1985 film showed a 2026 date because the region override picked TMDB's per-region `release_dates`, which for older films are all **re-release/restoration** entries (DE = the 2026 4K restoration). Fix (after user feedback — they DO want the regional date for recent films "released in the US, coming to my country later"): a region date overrides the primary only when it's in the **same release cycle** — within **~3 years** of the primary. Genuine staggered international releases (months–~1yr later) are kept; decade-later restorations are excluded. Verified: Angel's Egg → 1985 (US/DE); recent films now show the DE date (e.g. *I'm Still Here* US 2024-10-09 → DE 2025-03-13). Deterministic (date-gap, no `today`). tsc clean, 30 tests.
- _2026-06-16_ — ✅ **Phase 4 / T22 (country setting) done.** `users.country` (migration v5, applied live + `.bak-pre-v5-20260616`); `userCountry.ts` (server get/set) + client-safe `countries.ts` (curated list, validation) + `detectCountry.ts` (browser auto-detect → US fallback). Settings page gained a Region picker (auto-detects + persists on first visit via `POST /api/settings`; `/api/auth/me` returns the raw stored country). **Core:** `normalize.ts` exposes per-region `streamingByRegion` + `releaseDatesByRegion`; `mergeLinks(links, type, region)` picks the user's country's streaming + release date (canonical `mergeForCanonical` stays region-agnostic); threaded into detail/calendar/library. Discover movie pull uses TMDB `&region=`. Verified region differences live. tsc clean, 30 tests, 0 eslint errors. Not visually verified. **Only Phase 5 (go-live: T19 productionization, T21 security) remains.**
- _2026-06-16_ — **D9 follow-up (Insights showed only a handful of studios after the backfill):** root cause was the `libraryAnalysis` in-memory facet cache — `librarySignature` keyed only on `user_library`, which the backfill never touches (it rewrites `media_links.raw_data`), so a running dev server kept serving the pre-enrich analysis. Fixed: the signature now also folds in the library links' `COUNT` + `MAX(last_synced)`, so any enrich/re-sync invalidates the cache. Verified the live data is correct (analysis yields 431 developers / 289 publishers incl. Bethesda Softworks publisher×36 / Bethesda Game Studios developer×15). Restart/refresh the dev server to see it. tsc clean, 30 tests.
- _2026-06-16_ — ✅ **Phase 3 COMPLETE** — finished the last three items in one session:
  - **A5** (per-source switches → catalog): `SourceMeta` gained `urlParam`/`shortLabel`; `SOURCE_COLORS`/`SOURCE_LABELS` derive the connectable platforms from `CATALOG` (rating-only sources kept as extras); `itemUrl.ts` exports `SOURCE_PARAMS` derived from `CATALOG.urlParam` (kills the hardcoded `["rawgId",…]` lists). Byte-identical output.
  - **A6** (`withUser` wrapper): `src/lib/withUser.ts`; converted all **15 session-gated API routes** to `export const VERB = withUser(async (req, session) => …)`, dropping the copy-pasted `requireSession`+try/401/500 boilerplate. OAuth/`getSession` routes untouched.
  - **D9** (game dev/publisher data): `enrichStoredGameDetail` refetches each game link's own detail endpoint (RAWG/Steam carry dev/pub) when the stored list-payload lacks it; `matcher` now **merge-preserves** raw_data so later list-payload syncs don't clobber the fetched detail (new test). One-off idempotent `scripts/backfill-game-detail.ts` (`--dry-run`/`--limit`) — dry-run found 741 game items missing dev/pub (494 rawg + 479 steam); backed up live DB (`.bak-pre-d9-20260616`) + ran the full backfill → **967 links enriched, 0 errors, studio-data coverage 3%→93.3%**. tsc clean, **30 tests**, 0 eslint errors.
- _2026-06-16_ — ✅ **T27 (shared UI primitives + states) done:** new `src/components/ui/` — `Button` (+`buttonClasses`), `Chip` (faithful color-coded extraction adopted by SubBar's All/type/source/hide-rated pills), `EmptyState` (Discover/Library/Wishlist no-results), `Spinner` (calendar + /foryou + discover loading), `Toast` (provider+`useToast`, mounted via `AppProviders` in root layout, wired into `useQuickActions` to surface swallowed rate/wishlist/watched failures), `ConfirmDialog` (promise-based `useConfirm`, replaces native `confirm()` in settings — **U11**). **Card keyboard access** (deferred from T25): PosterCard/ListCard are now `role=button`/`tabIndex=0` with Enter/Space activation guarded to the card itself (nested action buttons keep their own keys). Settings Sync/Disconnect → `Button`. tsc clean, 29 tests, 0 eslint errors. Not visually verified. **Phase 3 remaining: A5, A6, D9.**
- _2026-06-15_ — ✅ **T26 (mobile) done:** NavBar collapses to a hamburger dropdown below md; SubBar's facet + year/membership rows collapse behind a mobile-only "Filters" toggle (always-visible md+); search row + /foryou chip row now wrap. tsc clean, 29 tests. Not visually verified.
- _2026-06-15_ — ✅ **T25 (a11y) done:** global keyboard `:focus-visible` ring (`globals.css`) + `aria-label`s/toggle-semantics across every icon-only control — SubBar view toggles/sort/facet-×, SearchBar input+clear, ActionCells rate/watched/wishlist + star picker, MediaGallery arrows+thumbnails, Calendar/SearchModal close, For You ✕/♥; decorative glyphs `aria-hidden`. tsc clean, 29 tests, 0 eslint errors. Noted follow-up for **T27**: clickable card `<div>`s aren't keyboard-focusable (needs role/anchor rework that conflicts with the nested action buttons). Not visually verified.
- _2026-06-15_ — ✅ **A7 done:** cleared **all 31 react-hooks errors → 0** and the remaining 8 cosmetic eslint errors (7 `no-unescaped-entities`, 1 `prefer-const`) → **eslint errors 0**. Genuine bugs fixed properly: refs-in-render (`Tooltip` takes `anchorRef`, read in its own effect — fixes PosterCard/ListCard/CalendarView), `static-components` (insights/facet inline `Row` → module-scope `CompareRow`), discover use-before-declaration (`loadDefault` moved above its effect) + the sentinel-object ref false-positive (module-scope `SentinelBar`, also de-dupes top/bottom), `settings` notice now derived via lazy `useState` init. The `set-state-in-effect` flags that are correct idiomatic patterns (storage hydration, prop→state sync, data-fetch-on-mount, load guards, layout measurement) carry justified `eslint-disable-next-line` with one-line reasons. tsc clean, 29 tests; 318 deliberate warnings remain (`no-explicit-any` etc., out of scope). Not visually verified.
- _2026-06-15_ — ✅ **A3 done:** split `item/page.tsx` **810 → 391 lines**. Extracted 7 focused modules under `src/components/item/` — `format.ts`, `primitives.tsx` (ScoreBadge/Fact/RatingsBreakdown), `MediaGallery`, `RatingsSection`, `FactsSection`, `WishlistPanel`, `LowerSections`. Faithful JSX move (no behavior/markup change); read-only sections derive from `enriched`, interactive ones (gallery/ratings/wishlist) get explicit props + handlers. The duplicated `PLATFORM_CONFIG` was **already removed** in earlier registry work (A1/A2) — page uses `catalogForType`. tsc clean, 29 tests. **Not visually verified** (per standing instruction — user reviews in browser).
- _2026-06-15_ — ✅ **T11, T12, T13 APPROVED** by the user after two rounds of review fixes. Marked ✅ (was ✅*). Phase 3 cards/list + back-nav cache + detail redesign are done. Next: **A3** (split `item/page.tsx` + drop duplicated `PLATFORM_CONFIG`), then cross-cutting polish (T26 mobile · T25+A7 a11y/react-hooks · T27 primitives/states · A5/A6 · D9).
- _2026-06-15_ — **Phase 3 review fixes, round 2 (from user's live review):**
  - **List row height** — rows were changing height with the poster's aspect ratio (portrait movie posters tall, landscape game art short). `ListCard` now **absolutely-fills** the poster (`absolute inset-0 object-cover`) so the image can't drive the row height; rows are uniform, defined by the text/actions.
  - **Discover jump-to-today with a filter** — when a filter narrowed Discover to mostly-past catalog results, `findTodayOrNextDate` returned null (no today-or-future date) so it never scrolled. It now **falls back to the latest date** (the "present" edge) when everything is past, so the timeline still anchors near now.
  - **Library "release" sort** — the library route was **overwriting `releaseDate` with the watched/log date** (`reviewedAt`), so "Release (oldest/newest)" actually sorted by when you rated/logged. `releaseDate` is now the real release date (from merged links); the log date stays available as `reviewedAt`. (Removed the now-unused `unixToDate`.) tsc clean, 29 tests.
- _2026-06-15_ — **Phase 3 review fixes (from user's live review of T11/T12/T13):**
  - **T12** — back-nav now restores **scroll** even with a narrow facet active. Root cause: restore fired when the full list finished loading, before `includeFacets` hydrated; the facet then shrank the list and collapsed the position. `useScrollRestore` now re-applies the target across a ~1.2s window (bailing on real user scroll) so it survives the late facet-hydration re-render. (Type filters worked before only because the list stayed tall.)
  - **T11 cards/list** — card footer type chip removed (was breaking onto a second line at wide widths); **type icon moved into the color-coded bar** (top bar on cards, new left strip on rows). List **poster is now full-row-height, flush against the type-color strip**. Rate UX: **bigger stars**, picker **closes on outside-click** (pointerdown-outside) and on re-click, and the 3 action cells gained a **hover** effect (`hover:brightness-125`).
  - **T13 detail** — the **10-star user scale moved up into the same cluster as the platform/community scores** (description/facts no longer sit between them); **director/developer/publisher rendered as chips** (FacetLink + role prefix); **tags + keywords merged** (same thing) and **combined with modes & platforms into one section, grouped & color-coded by category** (`CATEGORIES`); **top source chips removed**. tsc clean, 29 tests; remaining lint in `item/page.tsx`/`ListCard` is pre-existing A7 (refs-in-render, set-state-in-effect, `Date.now` purity), not introduced here.
- _2026-06-15_ — **Phase 3 review (live):** drove the running app (authed) through **T11/T12/T13**. T11 (cards+list 3-cell toolbar, type-colored borders, score-colored ★, letterboxed game art, skeletons) and T13 (co-located YOU+crowd scores, cast cards w/ TMDB profile photos, category-colored tags) both confirmed good. **T12 had a real back-nav bug:** filters/scroll lost returning from an item → root-caused to a hydrate/save race in `usePersistedState` (ref-based `hydrated`) amplified by React dev Strict-Mode effect double-invoke; same flaw dropped `useScrollRestore`'s listener. **Fixed** (`hydrated`→state, listener no longer gated by the one-time ref) and re-verified live (filter + scroll now survive back-nav). tsc clean, 29 tests.
- _2026-06-14_ — ✅* **T12** (pending review): `usePersistedState`/`useScrollRestore` (sessionStorage) — filters/search/sort survive back-nav on Discover/Library/Wishlist; scroll restored on Library/Wishlist. Calendar-location + U14 month-nav scaling still open.
- _2026-06-14_ — ✅ **D6 + D7** (quick foundation): `librarySignature` now includes a rowid-weighted rating sum (offsetting edits invalidate the cache); migration v4 adds `idx_library_media` + `idx_watchlist_media`. ✅* **T13 detail redesign** (pending review): cast cards w/ TMDB profile photos, your-rating co-located with crowd scores, category-colored tags. Verified live. A3 (file split) still open.
- _2026-06-14_ — ✅* **T11 (cards/list), pending review — v2 per user mockup:** replaced the badge overlays + hover quick-actions with a persistent **3-cell toolbar** (`ActionCells`: Rate · Watched · Wishlist), score-colored ★ + 10-star picker (inline rows / popover cards), type-colored border (top cards / left rows), type icon+label in footer, game-art letterbox, broken-image placeholder. New backend: `toggleWatched` + `clearLibrary` + library `DELETE`. Verified live on Library/Discover/For You incl. star picker. tsc clean, 29 tests. (`QuickActions.tsx` now unused; `ItemBadges` calendar-only.) Earlier v1 (icon badges) superseded.
- _2026-06-14_ — **T18 visual pass:** drove the live app (Discover/Library/Wishlist/Insights/For You/detail, desktop) → added **U14** (month side-nav doesn't scale to multi-decade lists) + **U15** (game landscape art cropped into 2:3 cards & /foryou) and confirmations to IMPROVEMENTS.md Part III. Mobile breakpoint not visually validated.
- _2026-06-14_ — ✅ **T18 (Phase 3 start): UI/UX review** → 13 findings (U1–U13) in IMPROVEMENTS.md Part III. Headlines: quick actions are hover-only (unreachable on touch, U1), source dots are color-only/illegible (U2), type indicator inconsistent (U3), mobile nav + tall sticky bar (U4). Added **T25** (a11y), **T26** (responsive/mobile), **T27** (shared primitives + states); expanded T11/T13 scope. Suggested order: T11 → T13+A3 → T12 → cross-cutting polish. No code changed (review only). Open: optional live-screenshot pass before T11.
- _2026-06-14_ — ✅ **Phase 2 COMPLETE & APPROVED.** All tasks (T5, T6, T7, T8, T9, T10, T23, T24) reviewed and approved by the user after the search-bar fixes (merged DB results, date-sort timeline both directions, sticky shared filter bar). tsc clean, 29 tests, routes 200. Next up: **Phase 3 (UX layer)** — T18 review, then T11–T13 + the folded-in G items (A3/A5/A6/D6/D7) + A7 (react-hooks) + D9 (game studio data).
- _2026-06-13_ — Tracker created from sheet snapshot (22 tasks, 6 epics).
- _2026-06-13_ — Reordered into 6 execution phases. Merged T19+T20 → T19 (Productionization readiness, Android + Web sub-sections). Started T1.
- _2026-06-13_ — ✅ T1: removed Median / Highest / Lowest from Insights page + dead computation.
- _2026-06-13_ — ✅ **Phase 0 complete** (T2, T3, T4, T14, T15). `tsc --noEmit` clean; eslint clean on changed files (remaining warnings are pre-existing). No commits — all in working tree for review.
- _Tech-debt noted for Phase 3 (T18):_ pre-existing lint in `CalendarView`/`library` — `<img>` vs next/image, `ref.current`-in-render Tooltip pattern, unescaped quotes/apostrophes in JSX copy.
- _2026-06-13_ — ✅ **Phase 1 complete** (T16, T17). Wrote [IMPROVEMENTS.md](IMPROVEMENTS.md): 7 data findings (D1–D7) + 6 architecture findings (A1–A6), severity/effort-rated, with a recommended execution order. No code changed — diagnostic only.
- _2026-06-13_ — Pulled IMPROVEMENTS.md findings into the plan: new **Phase 1.5 (Foundation hardening)** = A4, D3, A2, D4, D1, D2, D5, A1 (ordered); UI/cleanup findings (A3, A5, A6, D6, D7) added to Phase 3. New epic **G**.
- _2026-06-13_ — Added **Est.** (rough token-cost) column to all task tables + a per-phase budget summary.
- _2026-06-13_ — ✅ **A4** (Phase 1.5): vitest harness + 16 tests for merge/matcher (in-memory DB isolation, real `data/rr.db` untouched). Found + logged **D8** (hyphen normalization quirk) in IMPROVEMENTS.md.
- _2026-06-13_ — ✅ **D3 + D8** (Phase 1.5): centralized `normalizeName` in `src/lib/normalize.ts` (re-exported by merge.ts, imported by db.ts); fixed hyphen→space rule; `user_version`-guarded re-backfill of all 2497 `norm_title` rows on the real DB (backup `data/rr.db.bak-pre-d8`). Tests + tsc green.
- _2026-06-14_ — ✅ **A2** (Phase 1.5): schema setup implicit in `getDb()` (`ensureSchema`); removed all 24 `initDb()` calls; alias kept for scripts/tests.
- _2026-06-14_ — ✅ **Phase 1.5 COMPLETE** (D4, D5, D1, D2, A1 in one session):
  - **D4** migration runner (`src/lib/migrations.ts`, `runMigrations`) — pure-SQL versioned migrations, runnable in-app and standalone (`scripts/migrate.mjs`).
  - **D5** `media_external_ids` (migration v2) — indexed cross-id matching; backfilled 4000 rows; matcher reads the table.
  - **D1+D2** `user_item_state` (migration v3) — normalized per-source truth unifying wishlist+library; cache tables rebuilt from it; backfilled 104 wishlist + 2139 library rows, 0 drift; fixed the clear-a-rating bug.
  - **A1** merge inversion — per-source normalizers (`src/lib/sources/normalize.ts`) + policy-only `merge.ts`; locked by a 7-snapshot characterization test (byte-identical output).
  - Live `data/rr.db` migrated to user_version 3 + verified; backup `data/rr.db.bak-pre-d1d5-20260614`. 29 tests green, tsc clean. No commits — working tree for review.
- _2026-06-14_ — Lint triage: `npm run lint` had 307 errors but 260 were `no-explicit-any` (deliberate API-JSON style) → downgraded that rule to **warn** in `eslint.config.mjs` so real issues surface (now 47 errors). Added **A7** (Phase 3) for the ~27 `react-hooks` correctness errors; cosmetic JSX/img/deps left to fold into T18.
- _2026-06-14_ — **Phase 2 start (T5/T6 first pass):** merged Timeline+For You into one `/discover` (browse default → catalog search on query/filter, with T8 sort); new shared `SearchBar` (text + must-include/exclude) rendered by `SubBar` across discover/wishlist/library; client-side facet filtering (`facetFilter.ts`); backend `find()` gained `q`; `FilterPanel` trimmed; T9 folded in (taste pills removed; `TasteMatchView` orphaned). tsc clean, 29 tests green, routes 200.
- _2026-06-14_ — **Fix (advanced filters placement):** Year + In-library/On-wishlist were rendered in the scroll area (above GroupedView) on Discover, so they scrolled away, and were absent on Library/Wishlist. Moved into the **sticky SubBar** via a new `advancedFilters` slot (FilterPanel restyled to a compact inline row), and rendered on **all three pages** consistently. Library/Wishlist filter by them client-side (`passesYearMembership` in facetFilter.ts — inLibrary via libraryStatus/rating, onWishlist via platformSources; both cross-relation fields are already returned by /api/library + /api/calendar).
- _2026-06-14_ — **Fix (date sort in search mode):** with a facet/query active, switching newest↔oldest stayed "oldest." `GroupedView.groupByMonth` ordered months by input-array order, which in search mode is already sorted → newest-first input + `descending` reverse = double-reversal back to oldest. Now months are always ordered chronologically, so `descending` is the single source of direction.
- _2026-06-14_ — **Fix (T8 date sorts):** both "Release (newest/oldest)" now drive the live infinite **timeline** (not a finite local page) — `searchActive` excludes date sorts so they browse. Auto-scrolls to today on select (GroupedView today-scroll runs for both directions, re-anchors when direction flips). newest-first = newer at top / scroll-up loads future, scroll-down loads past (+ reversed month scrollbar); oldest-first = the reverse. Sentinels + scroll-anchor map to past/future by direction (`topLoadRef`/`bottomLoadRef`, anchor on whichever load grows the top).
- _2026-06-14_ — **Fix (T24/T5 follow-up):** must-include facets now trigger an external DB fetch, not just local results. New `/api/discover/facet-fetch` reuses `buildFacetDetail` to pull a facet's full external set (e.g. a person's TMDB filmography). Local + DB results are now **merged into ONE list** (`sortDiscover` orders the combined set by the active sort — `score`/`communityAvg`/`communityScore` across both shapes; `webLoading` shows local first, then "Pulling more from the databases…"). Previously only a text query hit the DBs (RR returned ~6 local titles), and DB results were a separate section below. (Known gap: DB items aren't filtered by year/exclude-facet/membership — those apply to local results only.)
- _2026-06-14_ — ✅* **Phase 2 COMPLETE (pending review):** **T24** (unified always-visible filter bar; removed source/Community/Runtime; type chips trigger search) + **T8** (5-sort set incl. new platform-avg & user-rating sorts; sort always available; `GroupedView` regroups by sort — rating dividers/nav, flat best-match; calendar only for date sorts; client-side `sortItems` for wishlist/library) + **T7** (`FacetLink` makes tags/people/companies clickable → facet detail, wired on item page) + **T10** (`/foryou` swipe feed: drag/buttons/keys, `ignored` relation persistence + `/api/discover/ignore`, feed via `find()` excludeIgnored + membership-exclude). Deleted orphaned `TasteMatchView.tsx`. tsc clean, 29 tests, routes 200.
- _2026-06-14_ — **T23 review (from BUGS.md) → added T24 + rewrote T8.** Search bar still inconsistent (sort Discover-only/query-gated; filters not uniformly visible) and carries unwanted filters → **T24** (consistency, remove source/Community/Runtime, search-on-any-filter). Sort redesign → **T8**: fixed 5 options (release new/old, user rating, platform-avg rating [new], best match), sort always available, and the result list regroups by sort (rating dividers/scrollbar; calendar only for date sorts). Full specs under the Phase 2 table. No code yet.
- _2026-06-14_ — ✅* **T23 (+ closes T5/T6), pending review:** `SubBar` is now the single unified search/filter bar — type + source chips, must-include/exclude facets inline (no popover), shared `hideRated` prop (Library), sort, and text input, all always visible. `SearchBar` slimmed to the text input. Discover: removed the dead "Filters" button (ranges/membership always-visible), type/source chips now trigger search, and a text query also pulls fresh TMDB/RAWG/Letterboxd matches ("More from the databases", deduped) via `/api/discover?q=`. `TasteMatchView.tsx` still orphaned (tag-based "fetch more" not rehomed — left in place). tsc clean, 29 tests, routes 200.
- _2026-06-14_ — **T5/T6 review → reopened as 🔵; added T23.** User found the shared SearchBar doesn't own the full search UI (Library hide-rated, Wishlist/Library sync + source filters, Discover dead "Filters" button all still page-local). New **T23**: pull ALL filters (type, source, facet include/exclude, hide-rated) into one always-visible shared section — no collapse/popover. Confirmed decisions: type/source chips count as search filters; fetch-more from external DBs on a search query. Full spec under the Phase 2 table.
- _2026-06-14_ — Bug triage ([bugs.md](bugs.md)): "Warriors of the Wind merge" = not a bug (TMDB alt-title). Insights studios = fixed display half (publishers now shown in `InsightsView`) + logged the data-coverage root cause as **D9** (game sync persists list payloads lacking dev/pub; 97% of library games affected). 29 tests green, tsc clean.
- _2026-06-14_ — ✅ **A2** (Phase 1.5): schema setup now implicit in `getDb()` via private `ensureSchema(db)` (guarded by `_initialized`); removed all 24 `initDb()` calls + imports from API routes + `oauthConnect.ts`. `initDb()` kept as a deprecated alias for standalone scripts/tests. tsc clean, 16 tests green. Next: **D4** (migration runner).

---

## QA / navigation / smoketest findings — closed (2026-07-18)

These were logged during the P17 QA sweep, the back-button deep-dive, and the
first `/smoketest` run, and all fixed the same day. Moved here so the active
TASKS.md only lists what's still open.

### QA sweep — closed findings
| Q1 ✅ | 🟠 | UI | NavBar | **FIXED 2026-07-18** (session-aware NavBar: anon gets Discover + "Log in" → generic SignInDialog with returnTo; module-cached /api/auth/me probe). ~~**Nav is not session-aware.**~~ A LOGGED-OUT visitor on a public page (facet / item) sees the full authed nav — Wishlist / Library / Insights / Profile **+ "Log out"** — on both desktop AND mobile. Clicking any bounces to login. Pre-existing (shared with the already-shipped public item pages), but P17 makes it much more visible since facet pages are a public entry point. Fix: session-aware NavBar (public links + "Log in" for anon). |
| Q2 ✅ | 🟠 | UX | Landing | **FIXED 2026-07-18** ("or — Browse without an account →" link to /discover under the login options). ~~**No "browse without an account" path.**~~ Logged-out `/` offers only Trakt/Steam/RAWG login — nothing links to the now-public `/discover` or facet pages. Anonymous visitors who land on `/` can't reach the public catalog. Add a "Browse" / "Explore without signing in" entry. |
| Q4 ✅ | 🟡 | UI | Insights → Taste by Era | **FIXED 2026-07-18** (full 4-digit decade labels). ~~**Ambiguous decade labels.**~~ The x-axis shows two "90s" and two "20s" columns (1890s vs 1990s, 1920s vs 2020s) with no century — indistinguishable. Use 4-digit ('1990s') or century-qualified labels. |
| Q5 ✅ | 🟡 | UI | Settings | **FIXED 2026-07-18** (all-connected → "All available login methods are connected" message). ~~**"Add login method" section is empty**~~ — heading + description ("Connect another account…") render with no buttons beneath when all providers are already connected (+ Letterboxd hidden). Show an "all connected" message or hide the section. |
| Q6 ✅ | 🟡 | UX | Landing / Settings | **FIXED 2026-07-18 (user's call: add it).** "Continue with TMDB" added to AuthOptions (landing + sign-in dialog) — the TMDB callback already fully supported fresh login incl. the H2c return cookie; this was UI-only. **Needs a live TMDB login round-trip to verify** (can't OAuth locally). ~~Login offers Trakt/Steam/RAWG but **not TMDB**~~ |
| Q13 ✅ | 🔵 | UI | 404 | **FIXED 2026-07-18** (branded `app/not-found.tsx`: logo + "Browse the catalog" / "Go home"; covers unknown routes AND every notFound()). ~~Unmatched facets (and any 404) render Next's **default unbranded 404**.~~ |

### Navigation / back-button — closed findings
| N1 ✅ | 🟠 | UX | P17 facet | **FIXED 2026-07-18** (sort → `?sort=` via native replaceState — shareable + SSR reads it on Back; Load-more depth + items stashed in sessionStorage keyed per facet, restored only when the stash's sort matches the SSR'd one; scroll restored via useScrollRestore). Verified: rating+120 items+Portal 2+scroll all survive item→Back. ~~**Facet page loses sort + "Load more" state on Back.**~~ Set Sci-Fi to "Highest rated" + Load more (120 items, Portal 2 first) → open an item → Back ⇒ resets to "Most popular", 60 items, Interstellar. Sort/page are client-only useState, wiped on the re-mount. Discover, by contrast, DOES persist its state (N-note below), so this is an inconsistency in my own code. Fix: persist facet sort/page — reflect sort in a `?sort=` query param (also makes it shareable) and/or usePersistedState. |
| N2 🔶 | 🟠 | UX | Discover / Wishlist / Library | **FIXED for Wishlist + Library 2026-07-18** — two-part root cause: (1) GroupedView's today-scroll re-fired on every mount and beat the restore → new `autoScrollToToday` prop, off when `hasSavedScroll()`; (2) **the router's scroll-to-top on navigate-away fired one last scroll event that saved `0` over the real position** (why useScrollRestore never worked here) → pathname pin in the save listener (usePersistedState.ts). Verified: wishlist scroll 5000 survives item→Back. **Discover browse DONE TOO (2026-07-18, later same day):** browse depth (`pages`/`backPages`) mirrored to sessionStorage; `loadDefault` refetches that depth on mount (feed pages are server-cached + deterministic, capped at 10 pages/section) so the saved scroll lands on real content; today-scroll suppressed when a restore is pending. Verified: 55 items + scrollY 6000 + the exact clicked card restored on Back. **N2 fully closed.** ~~**Browse scroll position lost on Back.**~~ These pages auto-scroll to "today" on every (re)mount (Discover browse lands at scrollY ~9012 of ~14816). So scroll down to a future month → open an item → Back ⇒ you're dumped back at "today", not where you were. (Root of Q3.) Search-results mode is fine (starts at top). Fix: preserve/restore scroll on Back, or only auto-scroll-to-today on first mount, not on history restore. |

### Smoke test — 2026-07-18 (all 6 findings closed same day)
Scope: full local sweep per [smoketest.md](../../smoketest.md) — logged-in flows (wishlist write round-trip, calendar view, insights, settings, facet overlay), logout, full anonymous surface (landing, discover incl. search, item page + H2c dialog/intent/guard, facets + sort/Load more, gated-page bounce, 404s, robots/sitemap/health), API error-shape probes, mobile viewport. **Overall healthy: zero console errors anywhere, server logs clean (known Steam-CDN 404 noise only).** Known Q/N findings re-confirmed where crossed (Q1, Q2, Q5, Q7, Q9, N3) — not re-logged. ID = `SM#`. Severity: 🟠 fix soon · 🟡 minor · 🔵 nice-to-have.

| ID | Sev | Type | Area | Finding (with repro) |
|----|:--:|:--:|------|----------------------|
| SM1 ✅ | 🟡 | ui/data | Wishlist | **FIXED 2026-07-18** (`rr2:wishlist-toggled` window event from useQuickActions on success; wishlist page listens and drops the row — verified live, row vanishes instantly). ~~**Removed item's row stays until reload.**~~ On `/dashboard`, search an item → click its "On your wishlist — remove" quick action → `DELETE /api/watchlist` returns 200 and the removal persists (gone after reload), but the row keeps rendering as-is with no visual feedback. A user can't tell the remove worked. |
| SM2 ✅ | 🟡 | state | View toggle | **FIXED 2026-07-18 (user's call): view toggle is now PER-PAGE** (`useViewMode(key, …)` → `rr_view_wishlist` / `rr_view_library` / `rr_view_discover`; old global `rr_view_mode` abandoned) **while the media-type filter (Games/Movies/Shows) is now GLOBAL** (one shared `rr_type_filter` key across Wishlist/Library/Discover — Discover's copy inside `rr_discover_filters` is ignored). Verified: Calendar on Wishlist no longer flips Discover; Games toggled on Wishlist filters Discover. ~~View mode is one global key…~~ |
| SM3 ✅ | 🟡 | data | P17 facet sort | **FIXED 2026-07-18 (user's call: Bayesian damping).** `sortPool`'s rating sort now orders by `(v·R + m·C)/(v+m)` with m=50 and C = the pool's well-voted average (no small-pool fallback in the prior — that would let the outliers pull it). Displayed score stays the raw average. Verified: Nolan's Highest rated now leads Dark Knight/Interstellar/Inception; +2 unit tests. ~~**"Highest rated" has no vote-count damping**~~ |
| SM4 ✅ | 🟡 | ui | Item page (game) | **FIXED 2026-07-18** (normalize.ts maps Steam rating-system ids → display labels, `steam_germany`→USK; unknown systems title-cased; lossless guard re-run green — Silksong now "USK 6"). ~~**Raw age-rating enum shown to users**~~: Silksong renders "RATED — STEAM_GERMANY 6". Movies are fine ("FSK 12 · PG"). Map games' rating-body enums to display labels (USK/PEGI/ESRB etc.). |
| SM5 ✅ | 🔵 | ui | Settings | **FIXED 2026-07-18** (the JSX space after `{p.label}` was swallowed in the compiled output — now a template string). ~~Copy typo: "Read-only – **Steamdoesn't** support…"~~ |
| SM6 ✅ | 🔵 | perf | Anon API noise | **FIXED 2026-07-18.** New shared `src/lib/sessionProbe.ts` (cached /api/auth/me probe — 200 `{user:null}` for anon, so probing itself never 401s; `resetSessionProbe()` on login/logout incl. RAWG's in-place login in AuthOptions). Gated: PersonalSection's `/api/detail`, the facet `/api/facet/mine` overlay, Discover's `POST /api/discover/find` + `facet-fetch` (anon search goes straight to the public `GET /api/discover?q=`). NavBar now uses the same probe. Verified anon across item/facet/search: **zero 401s in the network log**. ~~Anonymous pages fire authed API calls that 401 silently~~ |

**Held up well (verified this run):** H2c anon machinery end-to-end locally — anon item page shows the REAL star/wishlist controls, star click opens the in-page sign-in dialog (no redirect), intent stored in localStorage (`fandex.pendingIntent` = `{path, action:{kind:"rate",value:8}}`), login links carry `returnTo`, and the **open-redirect guard verified at the HTTP layer** (`returnTo=//evil.com` and absolute URLs → NO `rr2_oauth_return` cookie; safe path → cookie set). **Wishlist write round-trip** (obscure RAWG-linked game): add → 200 → survives reload → consistent on item page + wishlist page → remove → 200 → gone after reload (net-zero, real RAWG write-back errored nothing). **Logout** works (epoch bump, clean landing redirect, APIs 401 after). **URL hygiene**: wrong slug → 308 canonical; bad/garbage uuid → 404; unknown person → 404; legacy `/insights/facet?kind=…&key=…` → 308 to the public page (`type=` instead of `kind=` falls back to `/insights` — intended). **Gated pages anon** → SSR 200 shell + graceful client bounce to `/`, no data leak, `/api/*` properly 401 without a cookie. **robots.txt** allow/disallow set correct; **sitemap** root-only (expected while noindex); `/api/health` ok. **Facets anon**: bio + sort re-query + Load more 60→120. **Calendar view** renders correctly (current month, releases on dates). **Wishlist empty-search state** ("No results — Clear search") works. Mobile facet page + menu behave (Q1/Q9 re-confirmed, nothing new).

_Side effects of the sweep (local dev): `users.session_epoch` bumped 2→3 by testing logout (old local session cookies invalid — OAuth re-login unaffected); preview-browser `rr_view_mode` left on "card"._

---

## H2 — Data-model hardening (done 2026-07-16/17, all 3 phases A/B/C)
**Goal:** media data is consistent, persistent, and accurately reflects the user's real data + recommendations.

**Audit (2026-07-16)** compared the *intended* data flow against the real schema. Intended: wishlist holds `media_item_id`s → a table maps them to platform ids → the server assembles enriched items from those ids; discover asks providers "what's popular" (platform ids) + the recommender "what does this user like" (`media_item_id`s, empty when logged out), **enriches anything not already enriched**, and the detail page builds from the `media_item_id`.

**🔑 ROOT CAUSE — one fact drives three gaps.** `media_links` stores the **full provider payload** in `raw_data`, not just the id: **~92KB avg per TMDB link, 149.6MB / 4,012 links = ~94% of the entire DB** (local 160MB; live ~249MB). So the server never "assembles from platform ids" — it merges cached blobs (`mergeLinks`) and never calls the platforms at read time. Breakdown: tmdb 1,472 links / 135.5MB · rawg 722 / 8.4MB · steam 576 / 4.4MB · trakt 1,242 / 1.4MB.

**Gaps vs the intended model** (8): ① discover never persists → discover items have **no `media_item_id`** (live `FeedCandidate`s with composite ids) — *this is what forced P13's source-id URL machinery*; ② `/discover` is **UI-gated only** (`discover/page.tsx`: `if (!d.user) router.push("/")`) while `/api/discover` **already supports anonymous** (`getSession()?.userId ?? null`, `annotate()` returns empty user-state, region → `DEFAULT_COUNTRY`) → ~1 line; ③ anonymous sees a sign-in **hook** instead of the real controls; ④ **no login modal / return-url / intent preservation** (`PersonalSection` links to `/` → OAuth lands on `/dashboard`, intent lost); ⑤ assembly-from-blobs (= root cause); ⑥ `media_external_ids` vs `media_links` — **NOT duplication, keep both** (`media_links` = sources we hold data from; `media_external_ids` = the **cross-id matching index**, incl. ids extracted from *inside* other providers' payloads, used by `matcher.ts` to prevent false merges — merging them re-breaks that) → resolution is a comment; ⑦ wishlist keyed **(item, platform)** not just item — `user_item_state` is the source of truth, `user_watchlist`/`user_library` are **derived caches** (`rebuildCaches()`) and *those already are* the one-row-per-item model; the `source` column is what lets a Steam prune remove only Steam's entry ([[trakt-sync-completeness]]) → **KEEP**; ⑧ oversized blobs (= root cause, as a task).

| ID | Status | Task | Est. | Notes |
|----|:--:|------|:--:|------|
| **H2a** | ✅ | **Blob projection** — store a normalized projection at WRITE time instead of the raw payload | ~250k | **DONE 2026-07-16** (`2c4f688` projector+guard, `c62127d` wiring+migration). **raw_data 149.6MB → 35.4MB (-76.3%)**; tmdb 135.5→22.3MB (-83.6%); DB file 160MB → **42.4MB** after VACUUM. `src/lib/sources/project.ts` (`projectRawData` + `PROJECTION_VERSION`), applied at matcher's 4 write sites; **migration 7** adds `media_links.projection_version` + backfills by projecting the STORED blob in place (**no network** — the fat rows already contain everything kept). `ensure{Tmdb,Game}Detail` now key on the version stamp instead of **field-sniffing** (which a projection makes permanently "stale" → would've stampeded TMDB with ~1,472 refetches). VACUUM runs once in `db.ts` after any migration, OUTSIDE the runner (VACUUM can't run in a transaction) — frees 29,116 pages; without it the file stays 159.5MB. Litestream re-replicates the file once. **Guard: `projection.lossless.test.ts`** asserts `normalize(original) === normalize(projected)` over the real catalog (skips w/o data/rr.db) — it caught 4 real losses reading the code did NOT: rawg `background_image_additional` (wrong images on 704/722), tmdb `videos` filtering (**different trailer** on 289 titles — the pick is an order-dependent `find` with an "any YouTube video" last resort), `last_episode_to_air` (null show runtime), `origin_country` (null country). **Accepted:** 2 titles differ on the LEGACY debug-only `streamingProviders` via pickRegion's arbitrary `map[Object.keys(m)[0]]` last resort (only fires when country+US+GB all lack providers; US+GB are curated so the real chain is intact). **Re-run the guard after ANY change to project.ts or normalize.ts.** Old est. ~250k. |
| **H2b** | ✅ | **Discover persists at enrich time** → every item has a uuid → **delete** the source-id URL machinery → ungate `/discover` | ~200k | **DONE + DEPLOYED 2026-07-17** (`693113c` persistence+pool, `9449ecd` deletion+ungate, `37803dc` the upgrade-path fix). **Verified on fandex.org**: anonymous `/api/discover` 80/80 uuids (browse), 38/38 (search), 20/20 (load-more), no `raw` leaked; item page 200 with **no redirect hop**, 85KB SSR, `noindex` intact, no personal-data leak. **A LATE BUG worth remembering — every automated check passed while the feature was broken on a real db:** `CREATE INDEX … ON media_items(browsed)` sat in db.ts's CREATE TABLE block, which runs BEFORE `runMigrations`; on a FRESH db the column exists (all 154 tests, typecheck, lint, build, and the real-DB dry-run green), on an EXISTING one it throws and **aborts ensureSchema before the migration that adds it** → the db never migrates → `/api/discover` returned **22/80 uuids**. Only loading the real app against the real db found it (`schemaUpgrade.test.ts` now pins it; `getDb()` no longer caches a connection whose ensureSchema threw). `/api/discover` writes a row for every item it returns — from the provider LIST payload it already holds (**no network**) — and hands the uuid back as the item's `id`; `src/lib/discoverPersist.ts`. Then **deleted** `parseItemId`, `anyItemHref`, `ID_SOURCES`, `resolvePublicDetail`'s live branch, `persistLive` (create-on-view) + `mayPersist`, and itemUrl's source-id collapse (**−202/+103**). `/discover` ungated (it was UI-gated only; the API always allowed anon). **Scope decision: persist for ANONYMOUS callers too** (incl. search) — that's what allowed the FULL deletion; the write is still bounded by *the providers' catalogs* (we only ever store a payload a provider returned to one of our own queries — a caller picks *which* real titles, never the ids), rate-limited, and ~1KB/row post-H2a. **4 traps, none visible from the plan:** ① **the projection stamp** — `upsertMediaItem` stamped `PROJECTION_VERSION` at every write site, so a list payload would read as a full detail blob and `ensureTmdbDetail` would skip the refetch **forever** (every browsed item's page permanently rendering from ~1KB of list data). Thin writes stamp **0** + are **insert-only** (never degrade a stored blob) → `SourceItem.thin`. ② **the payload's source** — `traktToCandidate` labels candidates `source:"tmdb"` while holding a **Trakt** payload → `RawPayload` carries the provider it came FROM, else wrong projector/normalizer + no cross-id. ③ **`ensure{Tmdb,Game}Detail` never wrote the refresh back** (in-memory only; `tmdbRefreshed` was just a debug flag) → every browsed item would refetch TMDB on **every view, forever**. Now heals once (`storeRefreshed`, guarded on a uuid `mediaItemId`). ④ **the pool** — the recorded trap (IDF over all of `media_items`) was the *small* half: `getCache().vectors` also feeds `find()`/Best-match, Insights and `searchTitles` → **browsed items would appear as if you'd added them**; and `catalogSignature()` counts ALL of `media_items` → **every browse invalidated the cache → full catalog rebuild (parsing every `raw_data`) on the request path**. **Membership is NOT the filter** — `recommendIngest` persists unowned titles *on purpose* ("a real pool to rank, not just the watchlist") → **migration 8** adds `media_items.browsed` (provenance; DEFAULT 0 backfills every existing row correctly, no data pass) and the pool is `browsed = 0 OR id IN user_item_state` — the **union makes promotion automatic**, no flag to flip. **Guards:** `discoverPersist.test.ts` (canonical fields, cross-ids, the stamp, no-degrade, Trakt routing, idempotence) + `discoveryPool.test.ts` (pool in/out, ingest stays, promotion, no-demote, **+ a rebuild tripwire verified to fail when the signature is unscoped**). **Side effect (good):** `media_items` stops mirroring *the user's library* → **substantially dilutes the P13b privacy concern**. |
| **H2c** | ✅ | **Visible controls + login-with-intent** | ~150k | **DONE + DEPLOYED 2026-07-17** (`6afe601`, live-verified on fandex.org). Anonymous now sees the REAL stars + "Mark as watched" + a "+ Add to wishlist" affordance; interacting opens an in-page `SignInDialog`. **Not a literal popup** (agreed): providers are OAuth *redirects* (Trakt round-trips via trakt.tv), popup OAuth is fragile and breaks in the planned **TWA (P14–P16)** → one full-page round-trip instead. **Two same-origin channels carry state across the redirect:** ① **return PATH** rides a short-lived httpOnly cookie mirroring the OAuth nonce (`oauthState.ts`: `setOAuthReturnCookie`/`readOAuthReturn`/`clearOAuthReturn`) — the 4 start routes stash `?returnTo`, the 3 fresh-login callbacks (`oauthConnect.ts` trakt/letterboxd + custom steam/tmdb) honor it **on fresh login only** (linking keeps `/settings?connected=`) and clear it on every exit; **`isSafeReturnPath` is the open-redirect guard** — same-origin absolute paths only (rejects `//host`, schemes, `/\`), unit-tested for every bypass. ② **pending INTENT** rides `localStorage` (`pendingIntent.ts`) — never sent to the server, **path-guarded** + **once-only**, drained by `PersonalSection` exactly once when it first resolves to a signed-in viewer (covers both redirect providers AND the in-place RAWG login). **Notes:** anon wishlist intent is provider-less (`{kind:"wishlist"}`); the drain resolves the concrete provider from real `platforms` data after login (avoids a server-registry import in the client bundle). `SignInDialog` + `page.tsx` share one extracted `components/auth/AuthOptions.tsx` so they can't drift. The drain defers via `queueMicrotask` (the write handlers setState synchronously → cascading-render lint rule; microtask is the real fix). **Guards:** `oauthState.test.ts` (+13 cases: guard bypasses + cookie lifecycle) + `pendingIntent.test.ts` (round-trip, path-guard discard, corrupt/unavailable storage). **Live-verified** non-destructively (forced `/api/detail`→401 + client remount, no logout): real controls render, star-click stashes `{path,action:{kind:"rate",value:8}}`, both OAuth links carry `?returnTo=<item path>`, wishlist stashes `{kind:"wishlist"}`, Esc closes. Real OAuth round-trip not completed (return-cookie + drain are unit-tested). |

**⚠️ ORDER IS LOAD-BEARING: A → B → C.** B multiplies row creation (every browsed popular item persists). At 92KB/item that compounds the bloat; post-projection it's negligible. B-before-A = writing thousands of fat blobs we then have to migrate. C is independent and can interleave, but lands best once clicking a discover item works logged-out (= B).

See [[data-model-gaps-and-plan]], [[trakt-sync-completeness]], [[db-migrations-and-testing]], [[discovery-insights-rebuild]], [[platform-integration-architecture]], [[public-item-pages-p13]].

## H1 — UI/UX overhaul (mobile-first polish) — DONE 2026-07-20 through 2026-07-27, all 6 sub-phases (H1.6a–f)
**Goal:** the mobile experience is smooth, intuitive, and looks slick + polished. **Working doc: [docs/ui-overhaul.md](../ui-overhaul.md)** — pipeline, target IA, component inventory, the full per-page requirements inventory, guardrails, and the open-decisions ledger all live there. Process: requirements pass (Claude Code) → visual direction (Claude Design, user-driven) → lock design system → apply + implement. **Key finding:** the board's target structure was an **IA restructure**, not a re-skin — new public Home at `/`, dedicated `/calendar` `/wishlist` `/profile` routes, 5-icon bottom nav replacing the top NavBar. Folded in the deferred **P17 facet UX pass** and **Q3**. Direction picked = **2a "Ticket · Calm"** (warm near-black `#100E0C`, DM Serif Display / Space Grotesk / Space Mono, one brass-gold `#C8A24B` accent).

- **H1.0** ✅ 2026-07-20 — Requirements pass: per-page inventory verified against source; 6 corrections applied to the design board; 4 flagged Modular-UI gaps dispositioned. Notables: `/dashboard` IS the wishlist page; `/settings` doubles as Profile; `SearchModal.tsx` was orphaned (never imported, later deleted in H1.6f).
- **H1.1** ✅ 2026-07-20 — Target IA + nav locked: full route adoption (`/` public Home, `/dashboard`→`/wishlist` 308, new `/calendar`, `/profile` hub with `/settings` as sub-page keeping its URL), adaptive nav (bottom bar mobile / top bar desktop, one component), Search slot = `/discover`, Discover default = **Popularity for everyone** (industry convention). H5.7 held that default back at `releaseDate` over an anon-emptiness concern; the 4th smoke sweep (2026-07-27) measured the concern as unfounded and it was actually flipped to `popularity` that day (task `S2`, in the small-tasks batch, see TASKS.md).
- **H1.2** ✅ 2026-07-20 — Design-input bundle ([docs/ui-overhaul-design-brief.md](../ui-overhaul-design-brief.md)): a precise structural reconstruction of the board's wireframe Home mockup (not exportable pixel art), handed to Claude Design for H1.3.
- **H1.3 + H1.4 + H1.5** ✅ 2026-07-23 — Design handoff bundle ([docs/design/fandex-handoff/](../design/fandex-handoff/), 16 files) closed all three: tokens (`01-tokens.css`/`02-tokens.json`), components (`03-components.md`, 15 components/every state), accessibility criteria (`06-accessibility.md`), and 10 mobile mockups (`04-pages/`). Icon library resolved to lucide-react. `05-DELTA.md` flagged 8 data assumptions the design couldn't verify against the live code.
- **H1.5b** ✅ 2026-07-23 — Handoff reconciled against live code, H1.6 broken into 6 sub-tasks. Of the delta doc's 8 assumptions, 4 held (per-item personalization, facet aggregates, 1–10 rating scale, additive score breakdown) and 4 didn't (fixed score band vs Q19's baseline-relative center; no Insights "hours" aggregate; no watch prices; no release-reminder system at all despite mockup copy promising it). Two more conflicts found: search returned titles only vs the design's typed groups, and the tri-state include/exclude filter model was new. Also found: `01-tokens.css` overrides Tailwind's built-in `neutral-*` palette, re-mapping the whole app warm at once — most of the restyle for free, but `neutral-500` became a 3.42:1 contrast fail needing an audit. 4 decisions raised for Nils (D-A wishlist nav slot · D-B score banding · D-C missing features · D-D desktop layouts).
- **H1.6 decisions D-A…D-D** ✅ 2026-07-23 (Nils) — **D-A:** the design wins on the nav (`/wishlist` keeps its route + the `/dashboard` 308, entered via a Library ⇄ Wishlist tab; nav is the designed five: Home·Search·Calendar·Library·You). **D-B:** keep the code's score model, adopt the design's badge shape/colours — the design's own fixed 80/65 bands were the one part of the handoff the code overrode (Q19's baseline-relative center is deliberate and test-pinned). ⚠️ **Correction, 2026-07-27 (SM12):** D-B's own text claimed the code "already" had baseline-relative thresholds — `fandexScoreColor` never did, it hardcoded `>=70`/`>=50` with no `center` parameter. The *decision* was right; the claim it was already implemented wasn't. Actually implemented 2026-07-27 as task `S11` (see TASKS.md): bands are now `center ± 8`. **D-C:** cut what doesn't exist — reminders dropped (empty-state copy rewritten), watch prices dropped (badges inert until P18), the Agenda row's `BellPlus` repurposed to add-to-wishlist. Insights "hours" assumed omitted (a number silently excluding every game is worse than no number). **D-D:** derive desktop in code from `03-components.md` (768px nav flip, 1200px container); mobile is the fidelity target.
- **H1.6a** ✅ 2026-07-23 (Sonnet) — Token foundation + fonts + icon library: `01-tokens.css`'s `@theme` block into `globals.css`, DM Serif Display/Space Grotesk/Space Mono via `next/font/google`, lucide-react confirmed ready. **Real bug found:** the design's named spacing scale (`xs/sm/md/lg/xl/2xl/3xl`) collided with Tailwind v4's own reserved namespace, silently collapsing every `max-w-sm`/`md`/`lg`/`2xl`/`3xl` app-wide (24rem → 8px) — caught by opening the login page in a browser, not by the type system. Fixed by moving the scale to a plain `--space-*` `:root` block outside `@theme` (a `@theme` namespace it doesn't recognize silently *drops* the variable rather than leaving it inert — a second gotcha).
- **H1.6b** ✅ 2026-07-23 (Sonnet) — Primitive kit: Button, Sheet (bottom-sheet mobile/centered-modal desktop, ONE component, focus trap + Escape + return-focus), Menu, TagChip, TriToggle, Skeleton, Avatar, new ErrorState. `ConfirmDialog` now runs through Sheet, picking up focus-trapping for free.
- **H1.6c** ✅ 2026-07-24 (Opus, main loop) — Adaptive nav + IA restructure + A2's Already-rated filter. The whole app runs on ONE adaptive `AppNav` (desktop top bar / mobile fixed bottom bar) moved into the root layout as a global shell, replacing the old per-page `NavBar` (deleted). IA moved with it: `/dashboard`→308→`/wishlist`, new `/calendar` + `/profile` hub, `/` became the public browse Home. A2 added a third `rated` tri-state (Any/Only/Hide) to the membership filter, threaded through ~10 files. Auth-adjacent, done in a full-effort session per AGENTS.md's routing rule, not delegated.
- **H1.6d** ✅ 2026-07-23/24 (Sonnet) — Content components: `PosterCard` (real type chip, a genuine a11y fix — was color-only), `ListCard`, `ActionCells`, `SubBar`, `FilterPanel`, new `Rail` component, `CalendarView`'s Agenda view + skip-to-previous-month, `FilterPanel`'s mobile bottom-sheet conversion (new `useMediaQuery` hook so the SAME stateful filter instance renders in exactly one of two responsive locations, never duplicated).
- **H1.6e** ✅ 2026-07-26 (Sonnet, one session, all 10 pages/surfaces) — Home (net-new: Popular/Upcoming/Recommended rails, stats strip, best-genre card), Calendar (type-chip filter + real error/empty states), Profile hub (stats + upcoming + recommended mini-rail), item detail + facet pages + Insights + Settings (all retokened off 100% pre-H1.6 styling — found & fixed a hardcoded `bg-[#0a0a0a]` mismatch and literal-Tailwind-color violations of H1.6b's "crowd rating is metadata, uncolored" rule along the way), Library/Wishlist (D-A tab switcher). A5: Discover search gained typed People/Tags/Titles groups (signed-in only, reusing `/api/discover/facets`'s existing catalog-vocab search). Full per-page changelog + every deviation-from-mockup call: [docs/ui-overhaul.md §10](../ui-overhaul.md).
- **H1.6f** ✅ 2026-07-27 (Opus, main loop) — Cross-cutting QA pass that found three real bugs no test suite would have caught, all browser-only: **(1)** contrast failures that were *unreadable*, not just dim — past-month dividers/weekday labels at 1.27:1, poster/cast placeholders at 1.48:1, and the 404 page (outside the IA route list) had never been retokened at all; **(2)** a reduced-motion hole the global CSS rule can't close — an explicit `behavior:"smooth"` in a `scrollIntoView`/`scrollBy` call overrides the CSS property, so all 4 JS-driven smooth scrolls silently escaped `prefers-reduced-motion`; **(3)** **SM8** — the Back button was trapped on every gated page because auth gates used `router.push` instead of `replace` (9 sites fixed, verified history-delta 2→1). Also per Nils's calls: 44px tap areas via invisible hit-area padding on SubBar (the "Clear search" button was a 16×16 target), and a new "Recently added" sort defaulting Library. Q3 fixed: Library no longer auto-scrolls to today (Wishlist still does, by design — it's forward-looking). Gate: typecheck, 0 lint errors, 314 tests, `next build` compiles.

**H1's own open items, carried into the 2026-07-27 small-tasks batch** (see TASKS.md's `S#` section for full detail): SM9 (tab-title inconsistency, → `S1`), `ActionCells`'s sub-44px tap targets (→ `S3`, done), and the Fandex Score's fixed-vs-baseline-relative band mismatch (→ `S11`, done). The **first fully logged-in smoke sweep** didn't happen until 2026-07-27 (the 5th sweep) — four consecutive sweeps had been anon-only. It found H1's surfaces held up, plus 6 new findings (SM10–SM16) unrelated to H1 itself (page titles, a data-pick bug, Fandex Score calibration) — see [[smoketest-setup]] and [[fandex-score-h5]] in memory, and TASKS.md's dated smoke-test sections.

## H5 — Fandex Score — DONE 2026-07-18 through 2026-07-27

**Goal:** a visible, deterministic, per-user **taste-match score (0–100)** on every item, click-to-expand into the WHY. Full design + rationale in **[docs/fandex-score.md](../fandex-score.md)** — read that first. Builds on the existing Taste Match engine (`discovery.ts`/`libraryAnalysis.ts`); the three real additions were a clean Bayesian per-facet average, a stable 0–100 normalization, and a DB-backed dev backend for weights + tag taxonomy. **Decisions locked (D1–D6):** fixed transform · IDF dropped from the visible score · weighted-mean + per-category cap · shrink toward user's own baseline · env user-ID admin gate · one shared taxonomy (scoring + Insights). **Hard exclusions (test-enforced):** no community/platform ratings, no item popularity/`browsed`, no release date.

- **H5.1** ✅ — **Config core:** migration 9 adds `scoring_config` (single-row JSON: role weights, `C`, `K`, per-category cap) + `tag_category` + `tag_category_override`, all brand-new tables so no column/index ordering risk (mirrors migration 2's pattern). Seeded verbatim from `discovery.ts`'s `ROLE_WEIGHT`/`K_SHRINK` and `tags.ts`'s `CATEGORIES` via a new leaf module (`scoringDefaults.ts`) — zero behavior change. Cache-busted loader in `scoringConfig.ts` (`getScoringConfig`/`getTagCategories`/`getTagCategoryOverrides`); H5.2 wires `buildProfile`/`scoreFacets`. Verified against both apply paths incl. a live-DB copy.
- **H5.2** ✅ — **Bayesian rescore:** `buildProfile()` now computes the textbook Bayesian average (shrink toward the user's own baseline, prior strength `C` from `scoring_config`) and reads tag-category weights from `tag_category`, dropping ignored categories (meta) entirely rather than zero-weighting them. Added a NEW `computeFandexScore()` in `discovery.ts` — the visible 0–100 number (weighted-mean aggregate, per-category cap, `50 + K·weightedDev`, no idf) — deliberately separate from the existing `scoreFacets()`, which is UNCHANGED and keeps driving Discover's idf-weighted "match" sort (D2: idf stays a sort signal, never the shown number). `Reason` gained optional `BA`/`n`. `docs/fandex-score.md` §4 exclusions hold structurally (`computeFandexScore` takes only `facets`+`profile`, no community/browsed/date fields to leak) — pinned by a regression test. `liveDiscover.ts`'s membership-prior feed scoring (a different signal) is untouched. 9 new tests in `fandexScore.test.ts`.
- **H5.3** ✅ — **Surfaces:** `MediaCardItem`/`EnrichedItem` carry `fandexScore`; new `FandexScoreBadge` (compact pill, color-coded around the 50-baseline) mounted on `PosterCard` (poster corner overlay) and `ListCard` (metadata row) — computed server-side in `/api/library`, `/api/calendar`, and `discovery.ts`'s `find()` (using the RAW profile, not the seed/pill-refined one — the badge is a stable taste-match number, not a session-scoped ranking artifact). Detail page gets a new `FandexScoreSection` (big number + click-to-expand breakdown, mounted in `PersonalSection`, never fetched for anon viewers) fed by `/api/detail`'s new `fandexReasons`/`fandexColdStart`. Added `MIN_RATED_FOR_FANDEX_SCORE` (3) cold-start threshold in `computeFandexScore` itself — deliberately NOT folded into `Profile.hasSignal`, which still gates Discover's "match" sort fallback and must keep its old (lower) bar. `docs/fandex-score.md` §8's nudge text lives in `FandexScoreSection`. The upcoming/browse feed (`/api/discover` GET, `liveDiscover.ts`) is intentionally NOT wired — out of scope, items there aren't in the user's catalog yet.
- **H5.4** ✅ — **Dev backend `/dev/scoring`** (env user-ID allowlist gate, `SCORING_ADMIN_USER_IDS`, fails closed — set locally, not yet set on Railway). Weights & Tuning tab: role weights + per-category weight/ignored + `C`/`K`/per-category cap, with a button-triggered live preview (scores your own top-rated library item against draft/unsaved values via a new `/api/dev/scoring/preview`, using `buildProfile`'s new optional `overrides` param — bypasses the profile cache entirely so a draft preview can't leak into a real read). Taxonomy tab: category CRUD (`tag_category`, cascade-deletes its overrides) + a frequency-sorted tag-triage view (`getTagVocab()`) for reassigning tags (`tag_category_override`). **D6 wired for real**: `buildProfile` now resolves `tag_category_override[key] ?? categorizeTag(key)` as the effective category for scoring — previously the tables existed but nothing read them. **Bug caught by the test suite before shipping**: the profile cache was keyed on library signature only, so a config/taxonomy save wouldn't have invalidated already-cached profiles — fixed by folding a new `scoringConfigSignature()` into `buildProfile`'s cache key. 10 new tests.
- **H5.5** ✅ 2026-07-27 (task `S11`) — **Calibrate.** The 5th smoke sweep was the first to measure the score against a real library (1,855 items — SM13), which surfaced two decisions, both locked AND implemented: `K` 10 → **25** (the largest value this library's real distribution supports with zero clamping at 0/100 — verified on live data after applying: 46.4–97.1, p10–p90 59–81.5) and the badge's bands re-anchored to **`center ± 8`** (was hardcoded `>=70`/`>=50` with no `center` input at all, despite D-B claiming otherwise — corrected D-B, only the *decision* survived, not the claim it was already implemented). Verified on real data: with center 67.1, all three bands fire (451 strong / 1,218 typical / 186 weak). 13 new tests incl. `FandexScoreBadge.test.ts` pinning the band math. **Still open, a separate future pass**: `C` (`priorStrength`) and the role/category weights were never tuned — worth a look now that the spread is legible enough to actually judge them by.
- **H5.7** ✅ 2026-07-19 — **Unified sort model + Fandex Score sort.** Replaced the list/grid views' 5 options (release new/old · your rating · platform rating · best match) with ONE shared set across Discover / Library / Wishlist AND the facet pages: **Release date · Popularity · Rating · Fandex Score**. "Rating" is now Bayesian-damped everywhere (shared `src/lib/ratingsSort.ts`), "Popularity" = summed community votes, "Fandex Score" = personal taste. Server sort in `discovery.ts`'s `find()`; client sort in `sortItems.ts` (Library/Wishlist) + `sortDiscover` (Discover). Facet pages: `/api/facet/mine` returns per-id `fandexScore`; a logged-in-only "Fandex Score" button client-re-sorts the loaded pool. `SortKey` redefined in both `discovery.ts` + `discovery/types.ts`; `zSortKey` + `normalizeSort()` map legacy stored values. **Discover default kept as `releaseDate`** at the time (a taste default left anon with an empty results view) — ⚠️ **superseded 2026-07-27 (task `S2`)**: flipped to `popularity` once the 4th smoke sweep re-measured the anon-emptiness risk as unfounded, honouring H1.1's locked "Popularity for everyone". 11 new tests.
- **H5.6** ✅ 2026-07-19 — **Tag bundling + `/dev/scoring` polish.** (a) Calibration knobs (C/K/per-category cap) now carry inline explanations on the Weights tab; the Preview lets you search your library and pin up to 3 items to compare side-by-side. (b) **Tag bundling** (migration 10 `tag_alias`, mirrors migration 9's brand-new-table pattern): a canonicalization layer — member spellings (`scifi`, `science fiction`) resolve to one canonical key (`sci fi`) at the two facet-aggregation chokepoints (`analyzeLibraryFacets`, `discovery.ts`'s `buildCache`), so Fandex Score, Insights, the facet page's personal average, and the catalog vocab all treat a bundle as ONE tag with a combined Bayesian average. New `src/lib/tagAlias.ts` accessor (chain-flattening on write). Taxonomy tab gains: click a tag → reveal sample items; tick ≥2 tags → bundle under a chosen canonical; a Tag-bundles list to unbundle/dissolve. Public `/tag/<member>` 308-redirects to the canonical. 10 new tests in `tagAlias.test.ts`; both migration apply paths verified against a live-DB copy.

Est. total was ~95k. Order: H5.1 → H5.2 → H5.3 (ship a visible score early) → H5.4 → H5.5.

## Mockup-vs-live structural rebuild — DONE 2026-07-27

H1.6 applied the design's *tokens* (colour, type, radius, spacing) but kept the app's *existing structure* almost everywhere — one "respect the shipped Q14 decision, restyle colours/tokens only" rule written early in H1.6d, over-applied to every subsequent mockup-vs-code conflict (~30 instances). Full root-cause + before/after tables in **[docs/mockup-gap-audit.md](../mockup-gap-audit.md)** — read that first; this is a summary. **The rule was inverted**: where the mockup and the shipped UI disagree, the mockup wins unless a data/platform constraint makes it impossible (those exceptions are named in the gap-audit doc, not assumed).

- **Round 1:** `ui/TypeFilter.tsx` (circular icon chips) + a `Menu`-based `SortMenu` dropdown replace `SubBar`'s and Calendar's/`PublicFacetView`'s old pill-button rows; `Sheet.tsx`'s focus-steal bug fixed (verified against the real delete-account dialog); Profile's "Recently added" added.
- **Round 2** (Nils: "looks nothing like the mockups" — the root-cause rule got inverted here, mockup wins on anatomy going forward): `PosterCard` rebuilt (poster flush to the card's top edge, score moved into the meta row as one serif number, action bar cut to Rate+Bookmark below title/meta); Home rebuilt (real stacked-card logo replacing the old off-palette monogram, guest panel, a media-type filter driving every rail); Discover's list/calendar views dropped (grid-only) and a sort bar added above the grid. Then by explicit decision: Profile merged (mockup header/stats/entries/sign-out + the existing carousels appended below); Library/Wishlist view toggles dropped; the Library⇄Wishlist tab switcher reordered to Wishlist-first + restyled to an underline tab, `AppNav`'s shared nav slot now defaults to `/wishlist`.
- **Round 3:** Calendar's month-nav row was a genuine responsive bug, not a style gap — 5 controls crammed into one `flex-wrap` row broke apart under ~600px width. Split into a clean primary row (mockup's literal 2-arrow-plus-label anatomy) + a secondary row for the jump-to-release/Today controls.
- **Round 4** (autonomous, safe items only, per Nils's explicit go-ahead): Library/Wishlist page-title rows; Insights' heading restyled to the mockup's eyebrow+serif; the whole app-icon/favicon/OG-image/manifest set regenerated from the new brand mark (all still carried the old indigo→violet colors — three separate files had the same stale-brand bug); desktop nav's "You" slot became a real avatar-button (search field deliberately left out — it duplicates the existing Search nav item and needs a product answer first, not a style fix).
- **8 items intentionally left open** — genuine judgment calls, not attempted unsupervised: `ListCard`'s trailing-action shape, item detail's personal block anatomy, whether to trim Insights' extra sections, the Library/Wishlist 4-way status-filter merge the mockup's own tab row implies, and the desktop search field's behavior. All logged with the specific question in `docs/mockup-gap-audit.md`.
- 329 tests, typecheck, `eslint` (0 errors) clean throughout; verified live in the browser at every step (both anon and Nils's real logged-in session).

## Mockup-gap closeout — DONE 2026-07-28 (A1/B5/B6/B7/C8)

The 8 items the mockup-vs-live rebuild left open (above) were pared to 5 real
judgment calls once round 4 fixed A.2/A.3/A.4 unsupervised. Nils decided all 5
on 2026-07-28; they were built the same session, per
[.claude/plans/2026-07-28-mockup-gap-closeout.md](../../.claude/plans/2026-07-28-mockup-gap-closeout.md).
Full before/after + files touched: **[docs/mockup-gap-audit.md](../mockup-gap-audit.md)**'s
"✅ Fixed 2026-07-28" section — read that for detail; this is a summary.

- **A1 — Calendar agenda rows, not `ListCard`.** `ListCard`'s list branch is
  unreachable dead code (every `GroupedView` caller hardcodes `view="card"`),
  so the mockup's one-trailing-action shape went to the only reachable
  list-shaped surface instead: `AgendaRow` now uses `ActionCells`' revived
  `layout="row"` (the same Rate+Bookmark pair as the card, fixed-width), in
  place of a lone `BellPlus` wishlist button borrowed from a reminders
  feature that doesn't exist.
- **B5 — desktop nav search**, `NavSearch.tsx`, debounced against the
  existing `/api/discover/facets` vocab, grouped People/Tags/Titles, full
  keyboard support. Found while building: that endpoint is `withUser`-gated
  (it's Taste Match's own autocomplete) — an anon query 401s, so the
  dropdown just stays closed rather than show a false "No matches".
- **B6 — item detail's personal block**, rebuilt to the mockup's Fandex
  Score panel + Rate it/Save pair. "Mark as watched" is gone app-wide (cards
  and rows had already dropped it); `/api/library` already infers
  watched/played from a rating, so the only real loss is "watched but
  deliberately unrated" without provider sync. Found while building: anon
  viewers never saw a score panel at all before this — the mockup's gated
  "Sign in to see your taste-match Score." state is now live too.
- **B7 — kept all five Insights sections**, restyled to the mockup's panel +
  accent-eyebrow anatomy (new shared `PanelHeader.tsx`) instead of trimming
  down to the mockup's 2; `StatBar` rows also picked up the mockup's
  label + count·avg-above-a-bar layout.
- **C8 — Library/Wishlist merged into one shared `MyStuffView`**, both
  routes fetching `/api/library` + `/api/calendar` and merging by item id
  (`src/lib/myStuffMerge.ts`, unit-tested). Four tabs — All/Wishlist/
  Unrated/Rated, not the mockup's "Playing" (this app stores no in-progress
  status). Found and fixed while browser-verifying: a `usePersistedState`
  inline-`normalize`-function footgun that silently reverted any sort
  change back to the stored value a beat after committing it.
- Verified logged in via `GET /api/dev/login` (see below) — the first time
  any of these surfaces could be checked without a real OAuth round-trip.
  Typecheck clean, `eslint` 0 errors, 346 tests (9 new), zero console errors
  across `/calendar`, an item page logged in AND out, `/insights`, the
  desktop nav search, and `/library` + `/wishlist` across all four tabs.

## Small-tasks batch — ALL DONE — 2026-07-27 (ID `S#`)

Compiled after H1 closed, as a queue of low-blast-radius work; none touched `migrations.ts`, `matcher.ts`'s write paths, sync/pull adapters, or auth/session code. **All eleven shipped in one commit, `34f87fe`.**

⚠️ **Bookkeeping note (corrected 2026-07-28):** TASKS.md and STATUS.md carried S2/S4/S9/S10 as *open* for a day after `34f87fe` had already shipped them — the commit implemented S1–S11 in full but only S1/S3/S5/S6/S7/S8/S11 were written up. Caught by reading the code rather than the tracker. If a task list and the code disagree, the code wins; check `git log` for the id before re-doing anything.

- **S1** ✅ — **Fix page titles properly.** Dropped `usePageTitle("Home")` from `src/app/page.tsx` so `/` keeps its server-rendered SEO title on both load and client-nav. **Root cause of SM10, confirmed with a `MutationObserver` on the live page**: on a hard load, `usePageTitle`'s effect DID fire first, then ~2ms later Next's own metadata sync re-asserted the nearest ancestor `metadata` (the root layout's `title.default`) — a client effect can't out-race a mechanism that runs after it on every navigation. **Fix: gave each page real server-side metadata instead of fighting the race.** Each of `library`/`wishlist`/`calendar`/`insights`/`profile`/`settings` split into a thin Server Component `page.tsx` (`export const metadata = { title: "…" }`) rendering a new client component (`{Page}Client.tsx`); `settings` kept its `Suspense` boundary. `src/lib/usePageTitle.ts` deleted (unused by every caller). Verified by hard-loading all seven pages. 323 tests (+9) + typecheck + lint (0 errors) clean.
- **S3** ✅ — **`ActionCells` 44px tap targets**, same `.tap-44`/`.tap-44-y` technique H1.6f used on `SubBar`, applied per-layout since the two layouts needed different treatment: card layout (`.tap-44-y`, height-only — width already ~52px, comfortably over 44); row layout (full `.tap-44`, needed the row's own gap widened `gap-1`→`gap-2` first to avoid a 4px overlap between adjacent 44px expansions); star-picker buttons (`.tap-44-y` only — 10 stars at 2px gap can't each claim 44px width without a redesign). Functional click-routing confirmed (clicked inside a cell's expanded-but-invisible padding, toggled the right button, not a neighbour). 329 tests, typecheck, lint (0 errors) clean.
- **S5** ✅ — **Settings' two bespoke modals onto the `Sheet` primitive.** ⚠️ Correction to original scoping: the two real bespoke `fixed inset-0` overlays were the **RAWG connect form** and the **delete-account confirm** (not the disconnect confirm, which already went through `Sheet`-backed `useConfirm()`). Both now render through `<Sheet>`, content untouched. Verified live: delete dialog opens as a centered desktop modal, Escape closes cleanly, zero console errors. **One pre-existing Sheet quirk found (not introduced here, not fixed)**: `Sheet.tsx`'s mount effect unconditionally calls `panel?.focus()`, winning the race against a child's `autoFocus` — a real if minor a11y paper cut for a future look. RAWG connect-form Sheet verified only structurally (triggering it risks disconnecting the identity authenticating the session). 329 tests + typecheck + lint clean.
- **S6** ✅ — **Audited `httpFetch` callers for missing try/catch — no bug found; the pattern is already sound.** Traced every call-site category: sync/pull (`syncProvider` wraps individually, doesn't prune on the caught path — the prune invariant holds), detail-page enrichment (4 separate try/catch blocks per provider), read/browse routes (`/api/discover`, `/api/home` wrap the whole handler), write-back (`/api/watchlist`/`/api/library` catch per-provider in one loop). Also confirmed: no `setInterval`/cron/background execution path exists in this app at all. **Two 2026-07-21 one-off log lines remain unexplained but unreproduced** — more likely a network blip than a code defect; revisit only if they recur.
- **S7** ✅ — **Pre-wrote PR17's verification run** (see PR17 in TASKS.md) so it's a literal one-shot checklist once Railway resumes, rather than a re-derivation — including one correction found while writing it: `/api/dev/dbsize` is admin-gated the same way `/dev/scoring` is, so a plain `curl` without the session cookie 404s.
- **S8** ✅ — **Archived the completed H1 block** (this section, and the "H1 — UI/UX overhaul" section above it) out of TASKS.md into this file, matching this file's own convention.
- **S11** ✅ — **= H5.5.** See the H5 section above.

*(The four below were written up 2026-07-28, having shipped in `34f87fe` with the rest.)*

- **S2** ✅ — **Discover's default sort flipped to Popularity.** `src/app/discover/page.tsx:155` — `usePersistedState<SortKey>("rr_discover_sort", "popularity", normalizeSort)`, honouring H1.1's locked "Popularity for everyone" over H5.7's `releaseDate` hold. H5.7 had kept `releaseDate` only because a taste-shaped default risked an empty view for anon; the 4th smoke sweep (2026-07-27) measured Popularity holding a full, genuinely re-ordered set for anon, which retired that blocker. The explanatory comment at `:148-154` was rewritten to record why, so the next reader doesn't re-open it. `releaseDate` remains the only sort that drives the timeline's prepend/height-delta scroll machinery.
- **S4** ✅ — **Deleted the dead `logout()` in Settings.** Unreferenced since H1.6c moved logout to `/profile`; `/profile`'s handler confirmed as the live one before removing.
- **S9** ✅ — **Fixed "Your top genre: steam" (SM11).** The pick filtered only on `f.kind === "tag"`, which spans the *whole* tag taxonomy (platform/theme/artstyle/meta), so a platform tag could win the slot. Extracted as a pure `pickBestGenre(facets, minCount)` in `src/lib/libraryAnalysis.ts:229` — deliberately pulled out of the route so the narrowing is unit-testable — now filtering `kind === "tag" && category === "genre" && count >= minCount`. Fixes Home and `/profile` together (same field). 6 tests in `libraryAnalysis.test.ts`, including the regression that a platform tag with a *higher* `ba` still can't win.
- **S10** ✅ — **Deduped Discover's People/Tags search group (SM14).** `searchFacets()` (`src/lib/discovery.ts:711`) returned one entry per `kind+role+key`, because the vocab keys person/company facets by `facetId` — a person who both directed *and* wrote is genuinely two entries, which matters for idf weighting. But `facetUrl.ts` drops role from the URL **on purpose** (`/person/<slug>` folds every role into one page), so the same person surfaced as duplicate pills pointing at an identical href. Search now merges by `kind+key`, summing `count`, and **re-sorts after merging** — a merged count can outrank entries that were never split. Repro was `nolan`: 6 pills → 4.

## QA / smoke-test / production-incident archive (2026-07-17 through 2026-07-27)

Everything in this section is closed. IDs: `Q#` (user/agent QA findings), `N#` (navigation/back-button), `SM#` (smoke-test sweeps), `PR#` (production incidents).

### QA sweep — open findings (from the 2026-07-17 browser poke, ID `Q#`)
Full click-through after P17 shipped found **no crashes, no console errors, no broken functionality** — everything below was polish. (Q1/Q2/Q4/Q5/Q6/Q13 were fixed the same day, archived earlier in this file.)

- **Q3** ✅ 2026-07-26 (H1.6f) — **Library no longer auto-scrolls to today** (`autoScrollToToday={false}`). Root cause: `GroupedView`'s auto-scroll targets "today or the next release date", correct for **Wishlist** (forward-looking, kept) but wrong for **Library** (an archive of what you've already watched/played) — there "today or later" is the far unreleased edge, dropping you into the TBA/unreleased pile. Library now opens at the top of its own sort. **Not changed: the default *sort* itself** — both pages still default to Release date; a "recently added" default would need a new shared `SortKey` and is a product call.
- **Q7** ✅ 2026-07-19 — Settings' duplicate watchlist count removed; lives only in the "Account" section.
- **Q8** ✅ 2026-07-19 — Wishlist/Library/Insights/Profile set a page-specific tab title client-side (`usePageTitle` hook, later superseded by S1's server-metadata fix).
- **Q9** ✅ 2026-07-19 — Mobile hamburger now has a full-viewport `bg-black/70` scrim so page content can't bleed through; tapping the scrim closes the menu.
- **Q10** ✅ 2026-07-19 — `personPool()` skips low-signal TMDB crew jobs (`Thanks`, `Special Thanks`, `Characters`) instead of surfacing them as role badges.
- **Q11** ✅ 2026-07-19 — Tag facet labels prefer the real first-seen catalog casing over the hyphen-losing `titleCase(key)` fallback (`/tag/sci-fi` → "Sci-Fi").
- **Q12** ✅ 2026-07-19 — `searchPersonId()` reports when a key matched >1 distinct TMDB person; `PublicFacetView.tsx` shows an amber disambiguation note.

### Navigation / back-button — open findings (2026-07-17 deep-dive, ID `N#`)
(N1/N2 fixed the same day, archived earlier.) What already worked well: the `/insights/facet` → `/person` 308 redirect back-navigates cleanly; multi-hop item→facet→item unwinds correctly; Discover's list + search/filter state persist across Back.

- **N3** ✅ 2026-07-19 — `PosterCard`/`ListCard` now render as real Next `<Link>` anchors, matching P17's facet grids — middle-click/⌘-click/new-tab now work app-wide. Nested `ActionCells` buttons already `stopPropagation()`. **Not touched:** `CalendarView`'s day-cell items stayed `onClick`-based.
- **N4** ✅ 2026-07-19 — Verified, no change needed: `FEED_TTL_MS` in `liveDiscover.ts` is 45 minutes, keyed by `userId:region` — a sane TTL for a browse feed.

### Smoke test — 2026-07-18 (2nd pass — anon-only, H5 regression)
Full anonymous-side sweep (landing, Discover, item detail, facet pages, gated-page redirects, 404s, API auth gates, mobile viewport) plus the first live check of H5 Fandex Score's anon gates. **No new bugs found.** The logged-in checklist was not run (minting a session cookie was blocked by the harness's safety classifier as credential-forging — see [[fandex-score-h5]]); user opted to log in themselves for a follow-up pass. One plan-only issue found+fixed: `smoketest.md` listed `/wishlist` as a route, but it's a membership filter inside `/library`, not a page.

Held up well: landing, Discover, item detail, facet page all render clean; H5 anon gate confirmed live (no score section/fetch for anon, `/dev/scoring` 404s anon); anon rating click opens sign-in dialog not a redirect; gated pages (`/library`, `/insights`, `/settings`, `/dashboard`) client-redirect gracefully; wrong-slug/legacy-facet URLs 308-redirect correctly; garbage-uuid/unknown-facet render the branded 404; `robots.txt`/`sitemap.xml`/`/api/health` all 200; API auth gates 401 before body parsing; mobile viewport (375px) renders cleanly.

### Smoke test — 2026-07-19 (3rd pass — live production, post-deploy verification)
Anon-only sweep against **https://fandex.org** right after deploying `de0a6bd` (P13b + Q7–Q12/N3/N4), to confirm the shipped fixes took effect in prod.

- **SM7** 🟠 Bug · `robots.txt` — live `robots.txt` output `Host`/`Sitemap` as `http://localhost:3000` instead of `https://fandex.org` — defeated P13b for automatic crawler discovery (the sitemap itself was correct). Root cause: `src/app/robots.ts` had no `export const dynamic = "force-dynamic"`, so Next prerendered it once at `next build` time on Railway, baking in whatever `NEXT_PUBLIC_BASE_URL` was available during the BUILD phase — now a load-bearing invariant in AGENTS.md ([[railway-build-vs-runtime-env]]). **Fixed same day.**

Held up well (verified live, not just dev): P13b (item pages indexable, sitemap full library); Q9 (scrim); Q11 (hyphen-preserving casing); Q12 (name-collision note); N3 (real `<a href>` cards, nested quick-actions don't navigate away); landing/Discover/facet/404/settings/`GET /api/library` all clean. New benign observation: real `<Link>` cards trigger Next's default viewport prefetch (`?_rsc=` bursts, some `ERR_ABORTED` when scrolled past) — expected behavior, not an error.

### User QA — 2026-07-19 (Nils's own logged-in pass, ID `Q#` continued)
First logged-in look since H5 shipped. **All 9 items (Q14–Q22) implemented same day** — typecheck + full suite (250 passing) clean; anon-testable surfaces browser-verified live.

- **Q14** ✅ — **Unified card grid.** `PosterCard`/`ListCard` (`cardItem.ts`) became the ONE card component for Discover/Library/Wishlist AND public facet pages (`PublicFacetView.tsx` dropped its bespoke `ItemCard` for `GroupedView`+`PosterCard`, gaining real dividers/scrubber for free). Color-only type accent, poster ratio 150%→140%, new `communityScore`/`roles`/`linkable` fields on `MediaCardItem`, new shared `CommunityScoreBadge`. Sort moved out of `SubBar`'s search row into its own pill-button row. Library/Wishlist gained a crowd-rating number for the first time. Non-linkable facet items (persistence failed) render as inert cards via a new `linkable` flag.
- **Q15** ✅ — **Fandex Score wired into the browse feed.** `liveDiscover.ts`'s `PersonalizedItem`/`decorateSection`/`filterSectionPage` attach `communityScore`/`communityVotes`/`fandexScore` to every browse-feed item (initial pull, load-more, anon/cold-start fallback alike).
- **Q16** ✅ — **Root cause: any non-releaseDate sort abandoned the wide live Browse feed for the tiny local-catalog search**, purely because of the sort choice — `needsCatalogSearch()` never included sort but `searchActive` also checked `!DATE_SORTS.includes(sort)`. Fixed by dropping that clause; Popularity/Rating/Fandex Score now re-sort the SAME browse set client-side instead of switching data sources.
- **Q17** ✅ — **Root cause: the "More from the databases" web supplement never applied the hide-library/hide-wishlist filter**, while local `find()` results correctly did. Fixed by threading `filters.membership` through to the route.
- **Q18** ✅ — `/tag/{tag}` now shows category badge, bundle members, personal Bayesian average, and a Bayesian-damped crowd average; admin-only inline editor (`TagAdminControls.tsx`) reuses `/dev/scoring`'s existing write endpoints.
- **Q19** ✅ — **Recenter + asymmetric gain, decided.** `computeFandexScore`'s center became `profile.baseline * 10` instead of a fixed 50; gain became `mappingConstantUp`/`Down` (K chosen by sign of `weightedDev`) replacing a single `mappingConstant`. Defaults kept symmetric (10/10, byte-identical to prior behavior) so the actual skew was a real H5.5 calibration decision against real data, not a guess. 2 new regression tests pin `center == baseline×10` + the additivity invariant.
- **Q20** ✅ — (a) Additive breakdown: `computeFandexScore` scales each reason's contribution to its literal share of `gain·weightedDev` (`center + Σ contributions == score` exactly, even under clamping). (b) Each reason renders via `FacetLink`. (c) The expanded breakdown became an absolutely-positioned floating panel (outside-click/Escape dismiss) instead of pushing page layout.
- **Q21** ✅ — Cast renders as a horizontal-scroll strip of `CastCard`s, reusing Insights' `ItemCardRow` pattern, replacing the old static photo-grid.
- **Q22** ✅ — (a) `FacetStat` gained `ba` (Bayesian shrinkage average, same formula as `computeFandexScore`'s `BA_f`) — Tag/People/Studio panels sort/bar-fill by `ba`, plain `avg` shown as a secondary hint. (b) Tag category panels driven by `getTagCategories()` (DB-backed) instead of the hardcoded `tags.ts` list. (c) Admin-only hover reveal (`TagCategoryHoverPanel`) for reassigning a tag's category.

Not yet manually verified at the time (required Nils's own login, later covered by the 5th smoke sweep): Library/Wishlist card rendering with real data; the Fandex Score breakdown overlay; `/tag`/Insights admin-only controls.

### User QA round 2 — 2026-07-19 (follow-up findings, ID `Q#` continued)
Second logged-in pass. All three open decisions (Q23/Q28/Q30) answered same day. **All 9 items (Q23–Q31) implemented same day** — typecheck + suite (255 passing) + lint (0 errors) clean.

- **Q23** ✅ — **Rank-normalized popularity** so games surface in facet Titles lists — `sortPool` ranks each provider's pool by its OWN vote-distribution percentile instead of comparing raw vote counts across providers, then interleaves.
- **Q24** ✅ — **Fandex Score now shows on facet-page items NOT in the library** — `/api/facet/mine` gained an `ids` param scoring items outside the catalog pool directly from their stored links.
- **Q25** ✅ — Fixed `/studio/focus` resolving to the wrong company (Focus Features vs Focus Entertainment) by recovering the real first-seen catalog label before searching providers.
- **Q26** ✅ — **Discover's Fandex-sort scroll fixed**: jumps to top on switching to a non-date sort; a DOM-anchor-based scroll-preservation pass keeps the viewport stable as new items load for score/popularity/rating sorts.
- **Q27** ✅ — **Fixed Discover tag search (e.g. "anime") returning nothing** — root cause was reusing `buildFacetDetail` (built for the detail page's catalog-merge-and-150-cap), which silently starved the membership filter on large local pools. New purpose-built `buildExternalCandidates()`; also added IGDB to the external tag pull.
- **Q28** ✅ — Replaced `/tag`'s "Your average (Bayesian)" stat with a plain-language Fandex impact pill (`gain × dev_f` — the tag's max per-item contribution).
- **Q29** ✅ — Capped-out facets (beyond the per-category cap) now shown grayed-out instead of silently dropped, flagged `capped: true`, additivity unaffected.
- **Q30** ✅ — **Main cast now weighs more than support cast** via a billing-order prominence multiplier applied on both sides (`facets.ts` tapers 1.0→0.4 floor by TMDB billing order; `libraryAnalysis.ts` accumulates prominence-weighted stats; `discovery.ts` scales `classWeight` accordingly).
- **Q31** ✅ — **Insights now respects admin tag-category reassignments** — `analyzeLibraryFacets` resolves `tagOverrides.get(f.key) ?? f.category` (previously only `buildProfile` did), cache key folds in `scoringConfigSignature()`.

### Production incident — 2026-07-20 (Railway cost/memory/lock spike, ID `PR#`)
Railway dashboard showed a wall of `discover_persist_item_failed — database is locked` errors, memory ramping 1→4.3 GB (peaking toward 8), cost $19.54/mo vs the ~$5–8 baseline (+4 GB egress spike). Root cause chain: P13b (2026-07-19) opened the whole ~2,500-URL library to crawlers, whose traffic hit fully-dynamic public pages that fan out to providers, transcode every poster through sharp, and **write to SQLite on GET** — colliding with Litestream inside `BEGIN DEFERRED` transactions, which fail with un-retryable `SQLITE_BUSY_SNAPSHOT`. All fixed same day; typecheck + 255 tests + lint + build clean.

- **PR1** ✅ — `transaction()` now runs `BEGIN IMMEDIATE`: write lock taken at BEGIN so contention waits on the (now-explicit) `busy_timeout=5000` instead of failing the snapshot upgrade. Also `synchronous=NORMAL`.
- **PR2** ✅ — `_memberCache` converted to `BoundedCache({max:500})` — the one plain `Map` missed in the BoundedCache migration; was leaking one entry per userId forever.
- **PR3** ✅ — Dockerfile sets `NODE_OPTIONS=--max-old-space-size=1536` — uncapped V8 sizes its heap off the big Railway box and GCs lazily, so billed RSS balloons.
- **PR4** ✅ — images config hardened: `minimumCacheTTL` 31d, webp-only, `qualities:[75]`, `deviceSizes` trimmed to ≤1080.
- **PR5** ✅ — OMDB responses cached (`BoundedCache max:5000, ttl:24h`, negative-caches "not found" but not transient failures) — was a live call on every movie/show detail read.
- **PR6** ✅ — `loadPublicDetail` result cached (`{max:1000, ttl:30min}`, keyed `id:region`; nulls uncached).
- **PR7** ✅ — facet pages: `buildPublicFacetDetail` payload cached (`{max:500, ttl:1h}`, key folds `scoringConfigSignature()`) + `persistDiscoverItems` gained a read-only fast-path.
- **PR8** ✅ — `robots.ts`: `Disallow: /*?sort=` + `Crawl-delay: 5` for Bingbot/YandexBot/Applebot.
- **PR9** — deliberate non-change: card-`<Link>` viewport prefetch is already skipped for dynamic routes without `loading.tsx`.

### Production incident — 2026-07-21 (memory ramp returns: the image optimizer, ID `PR#` continued)
Memory ramped again the day after the PR1–PR9 deploy — 7.52 GB RSS, Railway error log entirely `upstream image response timed out/failed`. The PR3 heap cap was working and irrelevant: ~6 GB of the RSS was **native** memory (sharp/libvips), which `--max-old-space-size` does not touch. **Root cause: `/_next/image` was decoding full-size RAWG originals in-process, dozens of times per page view** — RAWG posters are persisted at full pixel size (median 1920×1080 → 5.9 MB decoded, worst 4161×2607 → 31 MB), and `sizes="64px"` (no `vw` unit) made Next emit all 11 srcset widths, so a 64px thumbnail triggered 11 full-size decodes — 55 optimizer jobs for one page view, on a 0.4-vCPU container with no concurrency limit. (Correction to the first read: TMDB's concurrent 502s were genuinely upstream-side, not purely event-loop starvation — collateral, not cause. No RAWG line appeared in the error log at all despite RAWG being the actual load.)

- **PR10** ✅ — **Images bypass the optimizer entirely; the CDNs resize instead.** New `src/lib/imageLoader.ts` wired as `images.loader:"custom"`: rewrites each URL to that CDN's own size variant (TMDB `w`-buckets, RAWG `/media/resize/{w}/-/`, IGDB `t_` tokens, Steam/unknown passthrough) — browser fetches directly, no sharp, no optimizer disk cache, image bytes stop transiting Railway egress. 13 unit tests pin the mapping. **Accepted tradeoff (Nils's call):** movie/show posters go from ~26 KB WebP to ~65 KB JPEG — chosen because it removes the failure mode rather than shrinking it, and crawlers (dominant traffic) gain nothing from WebP. `MediaGallery.tsx`'s hero `<img>` (was shipping full-size RAWG originals, up to 4 MB) now routed through `cdnImageUrl(src, 1280)`.
- **PR11** ✅ — `MALLOC_ARENA_MAX=2` (Dockerfile) — glibc opens up to 8 malloc arenas per core sized off the host's core count, and freed native memory sits there instead of returning to the OS; this exactly matches the ramp shape.
- **PR12** ✅ — `/api/health` now reports `memoryMb` (`rss`/`heapTotal`/`heapUsed`/`external`/`arrayBuffers`) — Railway only graphs total RSS, which cost two incidents' worth of guessing. **Rule of thumb: if `rss` ramps while `heapUsed` stays flat, it is not a JS leak — stop reading cache code.**

Two log lines PR10–PR12 do not explain (2026-07-21, one occurrence each): a `fetch failed`/`ETIMEDOUT` and a bare `AbortSignal.timeout` TimeoutError. **Audited 2026-07-27 (task `S6`) — no missing try/catch found**, every route/orchestrator already catches and structured-logs; more likely a one-off network blip than a code defect.

### Catalog-pool blowup + memory ramp — 2026-07-22 (ID `PR#`, prune done — PR17 verification stays open in TASKS.md)
Railway's memory graph ramped 500 MB → 2.0 GB overnight with nobody using the app. **Not a leak**: `/api/health` showed Node flat at 354 MB RSS / 100 MB heap and Litestream at 58 MB, while `cgroup.fileMb` (kernel page cache) went 2 MB → 488 MB in 41 minutes — the container was caching pages of a **2.5 GB `rr.db`**. Reclaimable, would not OOM; a cost problem whose fix was shrinking the file.

**Root cause** (`/api/dev/dbsize`): `media_items` 675,787 rows / `media_links` 678,962 / `media_external_ids` 678,965 against 1 user, 1,912 `user_library`, 96 watchlist, 2,337 `user_item_state` — the pool was ~353× the real library. `freelistCount: 0`, so VACUUM alone would reclaim nothing (real rows, not holes). The bytes were `media_links.raw_data` (~3.5 KB/row); public facet pages persist every rendered title thin (`browsed=1`) at `FACET_PAGE_SIZE = 60`/page, unbounded by construction since they're public + crawled.

**Decisions locked (2026-07-22, user):** ① stop the growth by persisting only for logged-in users; ② prune + VACUUM the existing tail, accepting 404s on browsed item URLs; ③ PR13–PR15 safe for Sonnet, PR16 stayed in a full-effort Opus session per AGENTS.md's matcher/pool routing rule.

- **PR13** ✅ — **Sitemap excludes the browsed tail.** `listPublicItems` filters on `discovery.ts`'s exported `POOL_WHERE`. Sitemap went from every `media_items` row to 2,518 URLs (pool only) out of 3,848 total.
- **PR14** ✅ — **Facet-page thin write gated on a session.** `buildPublicFacetDetail` takes `persist?: boolean` (leak-boundary comment updated); `_facetPageCache`'s key now includes the persist flag (a test proves anon/logged-in builds cache separately, not just that the code looks right). Both callers pass `!!session`.
- **PR15** ✅ — **Same gate on `/api/discover`.** `persist()` closure checks `userId` before calling `persistDiscoverItems`; non-persisted items get `linkable: false` (also fixed a latent bug: a genuine persist failure previously fell through with no `linkable` flag, rendering falsely clickable).
- **PR16** ✅ — **546,754 rows pruned + VACUUM: `rr.db` 2,487 MB → 36.5 MB** (`media_items` 680,766 → 2,012; `media_links` 683,994 → ~4,000; volume free 2.1 GB → 4.18 GB). **User data untouched on every pass** (`user_library` 1912, `user_watchlist` 96, zero orphans). ⚠️ **IMMEDIATE AFTERMATH: the site went fully down** — Railway paused all deployments at $10.28/$10.00 compute usage (the prune's ~1h sustained CPU + ~12.8 GB WAL churn to S3 pushed it over; the "$9.55/$10.00 nearing limit" warning had been visible beforehand and was treated as an aside — **check Railway usage as an explicit precondition for any heavy prod op**, see [[prod-incidents]]). Data was never at risk; the outage was purely the billing pause. User decided to wait for the next billing cycle rather than raise the limit. Diagnostic corrections from the in-progress notes: there was no checkpoint stall (WAL doesn't shrink on an ordinary checkpoint, it's reused at its high-water mark); the "linear trend → cannot complete" projection was wrong (space is reclaimed continuously by Litestream's retention cycle); what actually paced the job was `SQLITE_BUSY` backpressure against Litestream's real capacity, not a free-space floor.

**Known accepted consequences:** public facet pages show fewer clickable titles for logged-out visitors/crawlers (the chosen trade for bounded growth); pruned browsed items lose their public URLs (real exposure likely near zero, the oversized sitemap was probably never accepted). If long-tail SEO reach turns out to matter later, the fix is a *bounded* curated pool, not re-enabling unbounded writes.

## Audit findings archive (D#/A#/U#/P#/S# — all resolved)

### ReleaseRadar — Improvements Document

Shared output of the Phase-1 audits (and later Phase-5 reviews). Each finding is a
proposal to **review and execute together in a future session** — nothing here has
been applied. Findings are id'd (`D#` data, `A#` architecture) like tasks so we can
pick them off individually.

**Severity:** 🔴 High (correctness/scaling risk) · 🟡 Medium (maintainability) · 🟢 Low (polish)
**Effort:** S (<½ day) · M (1–2 sessions) · L (multi-session)

Overall verdict: **the data *model* is a genuine strength** — identity-agnostic
`users` + `user_identities`, canonical `media_items` + per-source `media_links` + a
merge layer, and a now-complete `MediaSource`/`MetadataProvider` adapter split. The
issues below are mostly about *how state is stored within that model* and *a few
monoliths/duplications*, not the core shape.

---

## Part I — Data structure review (T16)

### D1 ✅ DONE (2026-06-14) — Per-source user state is JSON-in-a-column, not queryable rows
_Resolved with D2 in migration v3: `user_item_state(user,item,source,relation,status,rating,review,reviewed_at)` is the normalized truth; `user_library`/`user_watchlist` are caches rebuilt from it on every write. Per-source ratings are now SQL-queryable and the canonical rating can't drift; the library route's bespoke write goes through `recordLibraryRating`, fixing the un-propagated "clear a rating" case. Cache tables kept (expand-then-contract; dropping their JSON columns is a later step)._

Per-platform ratings/status/review live as a JSON blob in `user_library.metadata`
(`{ [source]: { rating, status, review, reviewedAt } }`), and `user_library.rating`
is a **denormalized average cache** that every read path recomputes
(`averageRating(parseRatings(metadata)) ?? row.rating` — see [ratings.ts](../../src/lib/ratings.ts), [libraryAnalysis.ts](../../src/lib/libraryAnalysis.ts:66)).
- **Why it matters:** the per-source ratings can't be queried/aggregated in SQL — every
  insight parses JSON in app code; the cache can drift from the blob; "clear a rating"
  is already a known un-propagated case.
- **Proposal:** add a normalized `user_item_state(user_id, media_item_id, source, status,
  rating, review, reviewed_at)` table (one row per source). The canonical `user_library`
  row becomes a thin cache/view derived from it. Aggregations (insights, "you vs crowd")
  move into SQL.
- **Trade-off:** more rows + a migration; for a personal-scale DB the win is consistency
  and queryability, not raw speed. Sequence this **before** T22 (country setting) and the
  Tinder feed (T10), which both want cleaner state queries.

### D2 ✅ DONE (2026-06-14) — `user_watchlist` and `user_library` are near-duplicate structures
_Resolved with D1: the four copy-paste twins now delegate to a single `setSourceState`/`clearSourceState` + `rebuildCaches` pair over `user_item_state`. Public signatures unchanged so callers (routes/ingest/sync/refresh) are untouched._

Both tables are `(id, user_id, media_item_id, platform_sources JSON, …, UNIQUE(user,media))`
and their helpers are copy-paste twins: `upsertWatchlistEntry`/`removeWatchlistSource`
vs `upsertLibraryEntry`/`removeLibrarySource` ([matcher.ts:181-302](../../src/lib/matcher.ts:181)).
- **Proposal:** either (a) unify into one `user_item(user_id, media_item_id, relation:
  'wishlist'|'library', …)` table, or (b) keep two tables but extract the shared
  `platform_sources` add/remove logic into one helper. (a) pairs naturally with D1.

### D3 🟡 S — Duplicated title-normalization with a hand-maintained invariant
`db.ts` backfills `norm_title` with an **inline** normalizer and a comment that it
"MUST stay in sync with `normalizeName()` in merge.ts" ([db.ts:157](../../src/lib/db.ts:157)).
Two copies of the same rule = a silent-duplicate-items bug waiting to happen if one drifts.
- **Proposal:** move `normalizeName` into a tiny dependency-free module (e.g.
  `src/lib/normalize.ts`) and import it in both `db.ts` and `merge.ts`. Removes the invariant.

### D4 ✅ DONE (2026-06-14) — No migration framework; schema changes are ad-hoc
_Resolved: `src/lib/migrations.ts` exports an ordered `MIGRATIONS` list + `runMigrations(db)` (each migration in its own transaction, bumps `user_version`). Pure-SQL bodies so the identical list runs both in-process (`getDb()`) and standalone against the live DB (`scripts/migrate.mjs`). user_version 1 stays the inline norm baseline; migrations start at 2._

`initDb()` does `CREATE TABLE IF NOT EXISTS` + a one-off `ALTER` + backfill inline
([db.ts:137-164](../../src/lib/db.ts:137)). This worked for one column but won't scale to an
evolving schema (and D1/D2 are real schema changes).
- **Proposal:** a minimal versioned runner keyed on `PRAGMA user_version` — an ordered
  list of migration steps applied once. ~30 lines; makes D1/D2/future changes safe and
  ordered.

### D5 ✅ DONE (2026-06-14) — Cross-ids are re-parsed from `raw_data` JSON on every match
_Resolved (migration v2): indexed `media_external_ids(media_item_id, source, external_id)`. `remergeItem` rebuilds an item's ids from its links; `findMatchingItem` does an indexed (namespace,id) lookup + indexed conflict check instead of parse-all-candidates — and now merges across title-spelling differences when a cross-id proves identity. Live backfill (4000 rows) via pure-SQL `json_extract`._

`findMatchingItem` loads every candidate link and `JSON.parse`s its `raw_data` to
recover cross-ids ([matcher.ts:107-116](../../src/lib/matcher.ts:107)). The match path is the
hot path during sync.
- **Proposal:** persist extracted ids in an indexed `media_external_ids(media_item_id,
  source, external_id)` table (written by `extractCrossIds` at link time). Matching
  becomes an indexed lookup instead of parse-all-candidates; also lets D1's queries join
  cleanly. Pairs with D4.

### D6 🟢 S — `libraryAnalysis` cache signature can miss edits
The analysis cache key is `COUNT, MAX(reviewed_at), SUM(rating)` ([libraryAnalysis.ts:159](../../src/lib/libraryAnalysis.ts:159)).
Two offsetting rating edits (e.g. 7→8 and 8→7) leave count/sum/max unchanged → stale cache.
- **Proposal:** include `MAX(rowid)`/a content hash, or bump an `updated_at` on every write.
  Low likelihood, easy fix.

### D8 ✅ DONE (with D3) — `normalizeName` strips hyphens without spacing (surfaced by A4 tests)
_Resolved 2026-06-13: normalize rule changed to hyphen→space (apostrophes dropped), centralized in
`src/lib/normalize.ts`, and all `norm_title` rows re-backfilled via a `user_version`-guarded migration.
Remaining edge case (out of scope): purely non-Latin titles (e.g. Cyrillic) still normalize to `""` and
rely on cross-id matching — unchanged from before._

`normalizeName` removes `[^a-z0-9 ]` entirely, so "Spider-Man" → `spiderman` while
"Spider Man" → `spider man` ([merge.ts:949](../../src/lib/merge.ts:949)). The two don't match, so the
same title formatted differently across sources can split into duplicate canonical items (cross-id
matching saves most real cases, but title+year fallback misses these).
- **Proposal:** replace hyphens/underscores/punctuation with a space before collapsing, so
  punctuation variants normalize equal. Cheap; pairs with D3 (centralizing the normalizer) and
  is guarded by the A4 tests. Re-backfill `norm_title` after changing it (one-off).

### D7 🟢 S — Missing child-FK indexes for cascade/reverse lookups
`user_library`/`user_watchlist` are indexed on `user_id` but not `media_item_id`; same for
the `ON DELETE CASCADE` from `media_items`. Negligible at personal scale, relevant if the
catalog grows. Add `idx_library_media`, `idx_watchlist_media`.

---

## Part II — Software architecture review (T17)

### A1 ✅ DONE (2026-06-14) — `merge.ts` (1006 lines) is a field-oriented switch monolith
_Resolved: per-source normalizers live in `src/lib/sources/normalize.ts` (one `normalizeX(raw,type) → SourceNormalized` per source, in a registry). `merge.ts` is now pure priority/union policy over those partials — no `switch(source)` anywhere. Adding a source = one normalizer + its entry in each field's priority list; zero edits to the merge body. Locked by a 7-snapshot characterization test (full `mergeLinks`/`explainMerge`/`mergeForCanonical` over rich movie/game/show fixtures) proving byte-identical output. Follow-up (A5): co-locate each normalizer with its adapter and fold the priority lists onto `catalog.ts`._

It's ~20 `extractX(source, data)` functions, each a `switch (source)` over all platforms
([merge.ts:37-207+](../../src/lib/merge.ts:37): extractTitle/Description/ReleaseDate/Poster/Images/
Tags/Platforms/Metacritic/Developer/…). Adding a source = editing *every* switch; the logic
for one platform is smeared across 20 places.
- **Why it matters:** this is the single biggest "not modular" item. The `MetadataProvider`
  registry already normalizes per-id fetches, but `merge.ts` still re-extracts from `raw_data`
  independently, so per-source knowledge lives in two places.
- **Proposal:** invert the axis — each source contributes a `normalize(raw) → Partial<Canonical>`
  (co-located with its adapter/metadata provider); `merge.ts` shrinks to a priority-merge over
  those normalized partials. New source = one normalizer, zero edits to merge. Do this as a
  staged extraction (one field-group at a time), not a big-bang rewrite.

### A2 ✅ DONE (2026-06-14) — `initDb()` is manually called in 24 files
_Resolved: schema setup runs implicitly in `getDb()` (private `ensureSchema`); all 24 manual `initDb()` calls + imports removed. `initDb()` kept as a deprecated alias for standalone scripts/tests._

Every route re-invokes `initDb()` ([24 call sites](../../src/app/api)); a new route that forgets
it fails at runtime.
- **Proposal:** make initialization implicit — run schema setup once inside `getDb()` (guarded
  by the existing `_initialized` flag) so callers can't forget. Removes 24 redundant calls.

### A3 🟡 M — `item/page.tsx` (790 lines) is a monolithic client component
Largest component in the app; per the platform memo it also **duplicates `PLATFORM_CONFIG`**
that otherwise lives in `watchlistStatus.ts`.
- **Proposal:** split into sections (hero / ratings / facts / credits / sources panels) and
  delete the duplicated config in favour of the registry capability layer. Natural fit for the
  Phase-3 UI/UX review (T18) and the detail-page redesign (T13).

### A4 🟡 M — No automated tests around the riskiest logic (merge/matcher)
The trickiest, highest-blast-radius code (canonical merge, cross-id matching) is covered only
by manual `scripts/*.ts` probes (`test-matcher.ts`, `verify-merge.ts`). The matcher has already
had a false-merge bug.
- **Proposal:** add a lightweight test runner (vitest) with fixtures for `findMatchingItem`
  (distinct same-title works stay separate; same-id merges) and `mergeForCanonical` priority.
  This is the safety net that makes A1 and D1 refactors safe to do.

### A5 🟢 S — Residual per-source string-literal switches outside the adapter layer
The account-driving code is now registry-driven (good), but `switch (source)` still appears in
`merge.ts`, `constants.ts`, `itemUrl.ts`, etc. A1 removes the bulk; the remainder (colors/labels/
url-params) can move onto the `catalog.ts` entries so a source's presentation is declared once.

### A6 🟢 S — Inconsistent error handling across API routes
Routes vary in how they validate auth/inputs and shape errors. Worth a one-pass convention (a
small `withUser(handler)` wrapper that resolves the session + returns 401 uniformly) — also
trims boilerplate. Revisit alongside A2.

---

## Recommended execution order
Foundations first (they de-risk everything else), then the big refactor:

1. **A4** (tests) — safety net before touching merge/matcher.
2. **D3 + A2** (S) — quick, removes two footguns.
3. **D4** (migration runner) — prerequisite for D1/D2/D5.
4. **D1 + D2** (normalized user state) — unblocks T22 / T10 and fixes the rating-cache drift.
5. **D5** (external-ids table) — speeds matching, cleans joins.
6. **A1** (merge.ts inversion) — staged, guarded by A4.
7. **A3 / A5 / A6 / D6 / D7** — fold into Phase-3 UI work and general cleanup.

> Open question for review: D1/D2 imply a real schema migration on `data/rr.db`. Want to do
> these against a DB copy first (as was done for the matcher fix), and keep a `.bak`?

---

## Part III — UI/UX review (T18)

Whole-project UX pass after the Phase-2 search/discovery rebuild. Code/behavior-based
(reading components + known runtime behavior); **not yet validated against live screenshots** —
a visual pass on the running app would add contrast/spacing/overflow findings this misses.
Findings id'd `U#`. Each notes which existing task it feeds (T11 cards · T12 nav-cache · T13
detail · A3 detail-split · A7 react-hooks) or is **NEW**.

**Severity:** 🔴 High (usability/accessibility blocker) · 🟡 Medium · 🟢 Low (polish)

### U1 🔴 — Quick actions (rate / wishlist) are hover-only → invisible on touch/mobile
PosterCard + ListCard reveal the rate bar + wishlist button only on `group-hover`
([PosterCard.tsx:77](../../src/components/PosterCard.tsx:77), [ListCard.tsx:70](../../src/components/ListCard.tsx:70)).
Touch devices have no hover, so on mobile/tablet you **cannot rate or wishlist from a card at all** —
the app's core action is unreachable without opening the detail page. Same for the hover tooltip.
- **Proposal:** show a compact always-visible affordance on touch (or a tap-to-reveal action row);
  detect coarse pointer. Feeds **T11**.

### U2 🔴 — Color-only encoding without text alternative (source dots; partial elsewhere)
Wishlist providers render as bare colored dots (`SourceDots`, [ItemBadges.tsx:26](../../src/components/ItemBadges.tsx:26))
with no label/icon — meaningless to anyone who doesn't memorize the palette, and invisible to
color-blind users. (Rating and type at least carry text.) T11 already wants source color-coding
**removed** from cards; replace with explicit **wishlist (bookmark) + library (owned/watched) icons**
in the corner so state is legible without color. Feeds **T11**.

### U3 🟡 — Type indicator is inconsistent across views
Card shows type only as a 0.5px bottom color **stripe** (no label/icon on the card face;
[PosterCard.tsx:67](../../src/components/PosterCard.tsx:67)); list row shows a `TypeBadge` text chip;
calendar uses a 1.5px dot. T11 calls for a **type tag + icon** (game/movie/show) with color coding
**consistently** everywhere. No type icons exist yet (only color). Feeds **T11**.

### U4 🔴 — Mobile navigation + tall sticky bar
NavBar is a single flex row of 6 links + Log out ([NavBar.tsx](../../src/components/NavBar.tsx)) with no
hamburger/overflow → wraps or clips on phones. And the now-unified `SubBar` stacks up to **4 rows**
(type/source chips · facets · year+membership · search+sort+view) — always visible — which on a
small screen eats most of the viewport before any results show.
- **Proposal:** responsive NavBar (collapse to a menu < md); on mobile, collapse SubBar's advanced
  rows behind a "Filters" toggle (keep always-visible on desktop per the T24 decision). NEW (mobile);
  pairs with T11/T12.

### U5 🟡 — Inconsistent loading / empty / error states
Loading is a skeleton on some pages (`ListSkeleton`/`CardSkeleton`) but plain "Loading…" /
`animate-pulse` text on calendar and `/foryou`; empty states are bespoke per page; quick-action
errors from `useQuickActions` aren't surfaced (no toast) while settings has its own inline notice.
- **Proposal:** shared `<EmptyState>` + consistent skeletons + a lightweight global toast for
  rate/wishlist failures. NEW; pairs with T11.

### U6 🟡 — Accessibility: icon-only controls lack labels; weak focus-visible
View toggles (`≡ ⊞ ▦`), sort `select`, clear `×`, the `/foryou` `✕`/`♥`, and the facet popover
toggle are icon/symbol-only; some have `title` but no `aria-label`, and most buttons have no visible
focus ring (only inputs set `focus:border`). Keyboard + screen-reader users are under-served.
- **Proposal:** add `aria-label`s, a global `focus-visible` ring, and ensure tab order. NEW;
  overlaps **A7** (react-hooks errors are in the same components).

### U7 🟡 — Images: native `<img>`, silent failure, no lazy/responsive
All posters use native `<img>` with `onError → display:none` (broken images just vanish, leaving a
blank tile) instead of a placeholder, and aren't `next/image` (no lazy-load/responsive sizing).
Posters are the heaviest content on every grid. (Also the standing `@next/next/no-img-element`
lint warnings.) NEW; pairs with T11/T13.

### U8 🔴 — Detail page density & scattered ratings (T13)
`item/page.tsx` (~790 lines) shows people as plain text rows (now `FacetLink`s, T7), **no profile
pictures**, and the user's rating, per-platform ratings, and crowd scores are in **separate**
sections rather than co-located. Hard to scan vs. TMDB/Letterboxd/IGDB. This is exactly **T13**
(card-view people w/ photos, co-locate user+source rating, reuse Insights tag color-coding) and
**A3** (split the monolith + drop the duplicated `PLATFORM_CONFIG`).

### U9 🟡 — Back-navigation loses state (T12)
Returning from the detail page to Wishlist/Library/Discover loses filters, sort, scroll position,
and the calendar's month (only Taste Match had a sessionStorage cache, now removed). This is **T12**;
it's more visible now that filters/sort/search carry more state. Confirms T12's priority.

### U10 🟢 — Source color-coding still used meaningfully in Settings
Settings uses `SOURCE_COLORS` as provider identity (connect buttons, avatars) — that's legitimate
and should **stay**. So "remove source color-coding" (T11) should be scoped to **item cards/rows**,
not a global purge. Note for T11 scope.

### U11 🟢 — Native `confirm()` for disconnect; no undo
Disconnect uses a blocking native `confirm()` ([settings/page.tsx:61](../../src/app/settings/page.tsx:61)) —
jarring vs. the app's styled modals (the RAWG connect modal shows the house style). Use an in-app
confirm dialog. NEW (polish).

### U12 🟢 — Low-contrast secondary text
Heavy use of `text-neutral-600`/`-700` on `neutral-950` (e.g. "TBA", day-of-week, dividers) is below
WCAG AA in places. Audit secondary-text contrast. NEW (polish); fold into T11/T13 styling.

### U13 🟢 — No shared Button/Chip primitives → style drift
Button/chip styling (`text-xs px-3 py-1.5 bg-neutral-800 …`) is copy-pasted across ~every page, so
variants already differ subtly. A tiny `<Button>`/`<Chip>` set would lock consistency and shrink the
JSX. NEW; pairs with **A5/A6** cleanup.

### Visual pass (live screenshots, 2026-06-14)
Drove the running app (logged in as a real user) across Discover / Library / Wishlist / Insights /
For You / Item-detail at desktop width. Two NEW findings + confirmations below.
(**Mobile not validated** — the browser resize didn't reflow the captured viewport below the `lg`
breakpoint, so U4's mobile claims remain code-based; worth a real device/devtools check.)

- **U14 🟡 NEW — the month side-nav doesn't scale to long-range lists.** On Library (releases span
  1991→2027) the right-hand month scrubber becomes a tall, cramped single column of ~every month
  (`Nov 91, Jan 94, Jan 95, Feb 96, …` ↓ dozens). It's designed for the ~18-month browse timeline,
  not a multi-decade library. **Proposal:** group the nav by **year (or decade)** when the span is
  large; only go month-granular within a short window. ([GroupedView.tsx](../../src/components/GroupedView.tsx) `MonthNav`). Feeds T11/T12.
- **U15 🟡 NEW — game cover art (landscape) is forced into the 2:3 portrait card → ugly crops.**
  Movies/shows have true portrait posters, but games use **landscape** Steam/RAWG header art; the
  poster card (and the `/foryou` swipe card) `object-cover` it into a tall frame, slicing the title
  (e.g. "Garry's Mod" → "rry's m"; Worms/Pokémon boxes mis-cropped). **Proposal:** detect art aspect
  (or per-type) and either letterbox games on a blurred bg or use a landscape tile for games. Feeds
  **T11** (+ /foryou).
- **Confirmations:** U2/U3 — cards show a ★rating badge + OWNED/PLAYED status text but **no type
  icon** and no distinct wishlist/library corner icon (status is text-only; source dots only when
  wishlisted). U8 — on the detail page the crowd scores sit by the title while **"Rate & Log" (your
  score) is far down a separate section** (not co-located). The unified filter bar **is** consistent
  across Discover/Library/Wishlist (T24 ✓), and Library/Wishlist now show proper skeletons.
- **Refinements:** the detail page is in **better shape than U8 implied** — it already has score
  badges, facts grid, screenshot strip, trailer; T13's real wins are (a) co-locate your rating with
  crowd scores and (b) people-with-photos for movies/shows. Also confirmed dev/publisher **do**
  appear on the live detail page (so **D9** is strictly about *stored* data for Insights/facets, not
  the detail view). Insights and For You look strong as-is.

### Suggested Phase-3 execution order (from this review)
1. **T11** (cards/list: type tag+icon, drop source color from cards, wishlist/library icons, touch
   actions [U1–U3], image placeholders [U7]) — highest visible payoff.
2. **T13 + A3** (detail redesign + split monolith [U8]) — the other big surface.
3. **T12** (back-nav state cache [U9]).
4. Cross-cutting polish: **U4** (mobile nav/bar), **U5** (states/toasts), **U6 + A7**
   (a11y + react-hooks), **U13/A5/A6** (shared primitives), **U11/U12** (confirm dialog, contrast).

> Open question for review: want me to do a **live visual pass** (drive the running dev server +
> screenshots of each page, desktop + mobile widths) to validate/extend these before executing T11?

---

## Part IV — Productionization readiness review (T19)

Target (confirmed 2026-06-18): **public website first, Android as a PWA/TWA wrapper** of that
same site. Findings are id'd `P#`; nothing here is applied. Same severity/effort legend as above.

**Overall verdict:** the app is a **single-node, single-disk, always-on-Node** application today,
and that's the *only* shape the current code supports. It's a clean fit for one small VPS/container
with a persistent volume — but it is **not** serverless- or multi-instance-ready, and the README's
"Deploy on Vercel" is actively misleading (`better-sqlite3` + a local file won't run there). The
single biggest decision (P1) is *which hosting model you commit to*, because most other findings
branch on it. Nothing here is a code-quality problem — the app runs — it's the gap between "runs on
my machine" and "survives a public, multi-user internet."

### Section A — Website launch

#### P1 🔴 L — SQLite local-file DB is single-node only; pick the hosting model first
`better-sqlite3` is a **synchronous native module** writing to `data/rr.db` on local disk (WAL).
Consequences: (1) **no serverless / edge** (Vercel/Netlify functions can't keep a file handle or a
warm process — rules out the README's suggestion); (2) **no horizontal scaling** — one writer lock,
one disk, so you cannot run two instances against the same data; (3) a **persistent volume** is
mandatory (the file must survive restarts/redeploys). For the expected scale (you + a handful of
users) this is *fine* on one always-on host. Two paths:
- **(a) Commit to single-instance hosting** (Fly.io / Railway / a VPS) with a mounted volume +
  backups (P5). Lowest effort, matches the code as-is. **Recommended for launch.**
- **(b) Migrate to Postgres** for real multi-instance scale. Large: rewrites `db.ts`, every
  `query/get/run` call site, the migration runner, and the in-memory caches (P2). Only worth it if
  you expect real traffic. **Decide P1 before P2/P4/P5/P6** — they all depend on the answer.

#### P2 🔴 M — In-memory module caches assume one long-lived process
~10 module-level `new Map()` caches: per-user **feed cache** (`liveDiscover.ts`, 45-min TTL), taste
**profiles** (`discovery.ts`), TMDB **person/company id** lookups (`discovery.ts`, `facetDetail.ts`),
facet/keyword caches (`tagDiscover.ts`). On one instance these are a *feature*. Problems for prod:
(1) **multi-instance → inconsistent per node** (P1b); (2) **serverless → cold every invocation**, so
the feed re-pays all its TMDB/RAWG detail fetches each time → latency + blows third-party rate
limits; (3) several are **unbounded with no eviction** (`_personIdCache`, `_tmdbCompanyCache`,
`_keywordCache` grow forever) → slow memory creep on a long-lived process. If you stay single-instance
(P1a), just add **bounded eviction/TTL**. If you scale (P1b), move them to **Redis** or drop them.

#### P3 🔴 M — `JWT_SECRET` silently falls back to a hardcoded, source-controlled default
`session.ts`: `process.env.JWT_SECRET || "change-this-in-production-rr2"`. If the env var is missing
in production, **every session is signed with a public secret** → anyone can forge a JWT for any
`userId` and impersonate any account. Must **fail-fast at boot** when unset in production rather than
degrade silently. (Cross-listed to T21 security.)

#### P4 🔴 M — No deployment artifact or documented process model
No Dockerfile, no `output: "standalone"` in `next.config.ts`, no Procfile/CI, and the README is
untouched create-next-app boilerplate. `npm start` (`next start`) needs a **persistent Node process**;
nothing documents the host, how the `data/` volume is mounted, how env is injected, or how the native
`better-sqlite3` binary is rebuilt for the runtime image. Need: a multi-stage **Dockerfile**
(`output: "standalone"`, rebuild better-sqlite3 for the target), a documented host (ties to P1), env
injection, and a real README/runbook replacing the boilerplate.

#### P5 🔴 M — No backup / restore story
All user data is one `data/rr.db` file. The only snapshots are manual `.bak-*` files from migrations
(good discipline — Phase 1.5) but there's **no automated backup, no off-host copy, no tested restore**.
Lost disk = total data loss. Need scheduled backups (e.g. **litestream** streaming to object storage,
or cron `sqlite3 .backup`) + a documented, *tested* restore procedure. Hard dependency on P1's volume.

#### P6 🟡 M — Synchronous in-request sync can exceed platform timeouts
`POST /api/sync` `await`s `syncProviders` (pulls **every** connected provider's full wishlist +
library, ingests + merges) inside the request, and the dashboard auto-fires it when sync is stale.
For large accounts (the D9 backfill saw **700+ game items**) this is many sequential external calls →
the request can blow past proxy/PaaS timeouts (typically 30–60s; serverless far less). Need a
**background job/queue** (or at least a server-side time budget + streamed progress) before public use.

#### P7 🟡 M — No rate limiting / abuse protection
No middleware, no per-IP/per-user throttle. Data routes are `withUser`-gated, but: account creation is
open (any OAuth connect), and the gated routes **proxy third-party APIs with *your* keys**
(`/api/discover?q=`, `/api/search`, `/api/detail/*` all hit TMDB/RAWG/Trakt/IGDB). An abusive client
can **exhaust your third-party quotas and run up cost**. Add rate limiting (middleware or a platform
WAF/edge limit) before exposing it publicly. (Cross-listed to T21.)

#### P8 🟡 M — Third-party fetches have no timeout / retry / circuit-breaker
Adapters call `fetch()` directly — no `AbortSignal.timeout`, no retry/backoff. A slow or hung upstream
blocks the request indefinitely (and via P6, the whole sync). One flaky provider degrades everything.
The discover *feed* tolerates an empty source, but **detail and sync are not isolated** against a
stalled provider. Add per-fetch timeouts + bounded retries + per-source failure isolation.

#### P9 🟡 S — Observability is `console.log` only; no health check, no error tracking
~20 `console.log/error` statements, nothing structured, no Sentry/aggregation, and **no `/api/health`**
(liveness/readiness probe for the host or uptime monitor). A production 500 (the `withUser` catch)
just vanishes into stdout. Add: a health endpoint, an error tracker, and structured request logging.

#### P10 🟡 S — Config read ad-hoc, no boot-time validation
`process.env.X!` / `|| fallback` scattered across modules (`TMDB_API_KEY!`, `RAWG_API_KEY!`, …). A
missing key fails deep inside a request rather than at startup. `.env.example` is solid, but add a
**single validated config module** that throws at boot listing every missing required var (and folds
in P3's fail-fast).

#### P11 🟡 S — Posters are native `<img>` from third-party CDNs (also U7)
`next.config` declares `images.remotePatterns` but **no code uses `next/image`** — every poster is a
raw `<img>` hotlinked to tmdb/rawg/steam CDNs. No optimization/resizing/bandwidth control; a CDN
policy change or outage = broken images app-wide; and it complicates the PWA offline story (P14).
Functional today, so lower priority — but relevant to cost, perf, and the Android wrapper.

#### P12 🟡 S — No SEO / discoverability primitives (website-specific)
No `robots.txt`, no sitemap, no `metadata`/Open Graph (pages are `"use client"` with minimal server
metadata), no canonical URLs. A public website wanting organic traffic / shareable links needs these.

#### P13 🟢 M — Client-only pages + query-param item URLs hurt shareability & first paint
Every page is `"use client"` and fetches on mount; `/item` identity is built into **query params**
client-side. For a public site: no SSR for shareable/crawlable links, weaker SEO, and a loading
spinner on every cold visit. Consider server components + clean route params (`/item/[id]`) for at
least the detail page.

### Section B — Android (PWA / TWA) — depends on the website being live

#### P14 🟡 M — No PWA manifest or service worker → can't wrap as a TWA yet
The standard "website → Play Store" path is a **Trusted Web Activity**, which requires an installable
PWA: a valid web manifest (name, icons 192/512, `theme_color`, `display: standalone`, `start_url`) and
a service worker over HTTPS. **None exist.** This is the entry ticket for the Android target and
confirms the **website-first** sequencing — it's built on top of a live site (P1–P13).

#### P15 🟡 S — Digital Asset Links + stable HTTPS origin required for TWA
Play Store TWA needs `/.well-known/assetlinks.json` binding the Android signing key to the web origin,
plus the site on a fixed HTTPS domain. Trivial to add once the **production domain + signing key**
exist — but a hard dependency on P4's finalized host decision.

#### P16 🟢 M — Verify the OAuth + cookie flow inside the wrapped app
Auth is OAuth redirects + an httpOnly `sameSite=lax` cookie. In a TWA (Chrome Custom Tab) the cookie
usually carries, but: redirect URIs in `.env.example` are hardcoded to `localhost` and must be
re-registered per provider for the production origin; some providers misbehave in webviews; and the
deep-link return / `sameSite` may need attention. Test each provider end-to-end inside a TWA before
shipping.

### Forward-flags to T21 (security)
Surfaced during this review, deferred to the security pass: **P3** (JWT default secret), **P7**
(rate limiting / quota abuse), plus **OAuth `access_token`/`refresh_token` stored apparently
plaintext** in `user_identities`, and the **RAWG password** path (`bcrypt`-hashed at
`api/auth/rawg` — one-way, so worth confirming how RAWG is actually authenticated downstream).

### Recommended execution order (T19)
1. **P1** — decide the hosting model (single-instance vs Postgres). Everything below branches on it.
2. **P3** — JWT fail-fast (tiny, security-critical, do immediately regardless of P1).
3. **P4 + P5** — Dockerfile/`standalone` + documented host + automated backups & tested restore.
4. **P10 + P9** — config validation at boot; health endpoint + error tracking.
5. **P6 + P7 + P8** — background sync, rate limiting, fetch timeouts (operability/cost/abuse).
6. **P2** — cache eviction (single-instance) or shared cache (if P1b).
7. **P11 + P12 + P13** — image strategy, SEO, SSR/clean URLs (website polish).
8. **P14 → P16** — PWA manifest/SW → asset links → TWA auth verification (Android, last).

> This is a review doc — nothing applied. Next Phase-5 task is **T21 (security analysis)**; this
> review's forward-flags feed into it. Suggest reviewing Part IV together before executing any P#.

---

## Part V — Security analysis (T21)

Threat model: **public launch** as a website + Android (PWA/TWA) wrapper, multi-user, internet-exposed,
attacker can hit any endpoint and craft any request. Findings id'd `S#`. Nothing here is applied
(except **P3**, the JWT-secret fail-fast, which was fixed during execution on 2026-06-18). Same
severity/effort legend.

**Overall verdict:** the **fundamentals are sound** — every SQL query is parameterized
(`better-sqlite3`, no string-built SQL → no SQL injection found); no `dangerouslySetInnerHTML`/`eval`
and React auto-escaping keep the XSS surface minimal; Steam OpenID is **properly verified** (a
`check_authentication` round-trip to Steam, not the naive "trust the claimed id" variant);
`/api/auth/me` does **not** leak tokens to the client; the session cookie is `httpOnly` + `sameSite=lax`
+ `secure`-in-prod (lax gives reasonable CSRF protection for the JSON POST routes). The real risks are
**credential handling at rest** (S2/S5), **account-linking not bound to the session** (S1), and the
**missing public-internet hardening** (rate limiting S3, security headers S6, session revocation S4)
that a single-user local app never needed.

### 🔴 High

#### S1 — OAuth/OpenID account-linking is not bound to the session (CSRF / forced linking)
The link target is taken from **attacker-controllable, unauthenticated input**, not the server session:
- Trakt/TMDB/Letterboxd: `state` is base64 **JSON `{userId, ts}`** — *unsigned*, no integrity, and the
  callback (`oauthConnect.ts`) trusts `state.userId` as the account to link the resolved identity to.
  `ts` is never checked (no expiry/replay protection).
- Steam: the callback reads `?link=<userId>` straight from the query string.

There is **no random state nonce tied to a cookie/session**, so the OAuth round-trip can't detect a
forged or replayed callback. Consequences: login-CSRF / **forced account linking** — an identity can be
attached to a `userId` the initiator doesn't own, and the connect flow can be CSRF-triggered against a
logged-in victim. (Mitigating factor: `userId`s are random UUIDs, not enumerable — but the design
should never trust a client-supplied userId for an authz decision.) **Fix:** derive the link target
**only from the server session**, and protect the round-trip with a random `state` nonce stored in a
short-lived httpOnly cookie and verified on callback (drop `userId`/`link` from the URL entirely).

#### S2 — OAuth access/refresh tokens stored plaintext at rest
`user_identities.access_token` / `refresh_token` are written and read in the clear (`oauthConnect.ts`,
`rawg/route.ts`). Combined with the single-file SQLite DB and **no backup encryption** (Part IV P5), any
read of `data/rr.db` (host compromise, leaked backup, stray copy) hands an attacker **full read+write
access to every user's connected Trakt/TMDB/RAWG account**. **Fix:** encrypt tokens at rest with an
app-level AEAD (key from env/KMS, separate from `JWT_SECRET`); decrypt only in memory at use. At minimum,
lock down DB-file perms + encrypt backups.

#### S3 — No rate limiting on auth + API-key-proxying endpoints (= P7)
No throttle anywhere. `/api/auth/rawg` takes **email + password** → unthrottled **credential brute-force /
stuffing**. The `withUser` data routes proxy TMDB/RAWG/Trakt/IGDB with **your** keys
(`/api/discover?q=`, `/api/search`, `/api/detail/*`) → an authenticated abuser can exhaust your
third-party quotas and run up cost. **Fix:** per-IP + per-account rate limits (middleware / platform
WAF), strictest on the password endpoint. Shared with Part IV P7.

### 🟡 Medium

#### S4 — JWT sessions are stateless and unrevocable
30-day expiry; `logout` only clears the cookie; `disconnect` doesn't invalidate sessions. A **stolen
token stays valid for 30 days** with no server-side kill switch. **Fix:** shorter access-token lifetime
+ refresh, or a server-side session/revocation store (a `sessions` table, or a per-user token-version
claim checked on each request).

#### S5 — RAWG stores a bcrypt hash of the user's password — pointless and harmful
`rawg/route.ts` stores `bcrypt(password)` in `metadata`, but it's **never used** — auth uses the `token`
returned by `rawgLogin` (which is itself stored as `access_token`). So the hash is dead weight *and* an
**offline-crackable hash of the user's RAWG password** (commonly reused elsewhere) sitting in the DB.
The UI's "Your password is encrypted before storage" is misleading (the *real* credential, the token, is
plaintext — see S2). **Fix:** **don't store the password or its hash at all**; keep only the token
(encrypted per S2).

#### S6 — No security headers
No middleware / `headers()` config → missing **CSP, HSTS, X-Content-Type-Options,
X-Frame-Options/`frame-ancestors`, Referrer-Policy**. Public-website clickjacking, MIME-sniffing, and
transport-downgrade gaps. **Fix:** set them via `next.config` `headers()` or middleware; CSP must allow
the poster CDN hosts (ties to Part IV P11's `next/image` work).

#### S7 — Missing ownership check on `watchlist` DELETE (authz invariant)
`DELETE /api/watchlist` accepts an arbitrary `mediaItemId` and issues platform-removal calls
(`media_links` for that id) **without verifying the item is on the caller's watchlist** — the local
delete is correctly scoped to `session.userId`, but the provider-side write-back loop runs first on a
caller-supplied id. Impact is bounded to the caller's own linked accounts/tokens, so it's not a
cross-user breach, but it's a missing authz invariant + lets a user act on arbitrary media-item ids.
**Fix:** assert the `mediaItemId` belongs to `session.userId` before any action, and do a quick
**systematic authz pass** confirming every read/write route scopes by `session.userId` (spot-checks so
far — me/library/disconnect/watchlist-local — all do).

#### S8 — No schema validation at the API boundary
Routes use `await req.json()` with ad-hoc presence checks; malformed/wrong-type input becomes a 500 or
type-confusion deep in a handler. **Fix:** validate each route body with a schema (e.g. zod) at the
boundary; reject with 400 + a generic message.

#### S9 — Error-message leakage on `/api/auth/rawg`
Returns the upstream `e.message` (`rawgLogin` failure) verbatim to the client — can expose internal /
third-party detail. (The shared `withUser` path is already generic — this route predates it.) **Fix:**
generic client message, log detail server-side.

### 🟢 Low

#### S10 — Dependency posture
`npm audit` (prod deps): **2 moderate** — PostCSS "XSS via unescaped `</style>` in stringify output",
pulled in transitively by Next's bundled toolchain. Build-time, low runtime risk for this app; the
suggested fix is a **Next downgrade — do NOT apply**. **Fix:** add `npm audit` to CI + Dependabot/Renovate
and adopt a clean Next patch when available.

#### S11 — JWT payload is signed, not encrypted
The session token is readable (base64) by anyone holding it and includes `displayName`. Not currently
sensitive, but **keep the payload minimal** — never add emails/tokens/PII to it.

#### S12 — Stored `posterUrl` is unvalidated and reflected as `<img src>`
`watchlist` POST accepts a client `posterUrl`, stores it, and it's later rendered as an image source.
Browsers don't execute `javascript:` in `img src` and the server never fetches it (no SSRF), so impact
is low — but **validate it's an `https://` URL on an allowed CDN host** (pairs with the S6 CSP `img-src`).

#### S13 — IGDB query built by string interpolation (light escaping)
`searchIgdbGames` builds an Apicalypse query with `search "${title.replace(/["\\]/g," ")}"`; numeric
args are `Math.floor`'d. Low risk, but prefer stricter input sanitization / a query builder for the
non-parameterized IGDB API.

### Confirmed-good (don't re-litigate)
Parameterized SQL throughout (no SQLi); no `dangerouslySetInnerHTML`/`eval` (minimal XSS surface);
Steam OpenID verified via `check_authentication`; `/api/auth/me` returns no tokens; session cookie is
`httpOnly`+`sameSite=lax`+`secure`-in-prod; `disconnect` is `session.userId`-scoped and blocks removing
the last login; **P3 JWT-secret fail-fast fixed 2026-06-18**.

### Recommended execution order (T21)
1. **S2 + S5** — encrypt tokens at rest; stop storing the RAWG password hash. (Credentials first.)
2. **S1** — bind account-linking to the session + add a state nonce. (Auth integrity.)
3. **S3** — rate limiting, strictest on the password endpoint. (= Part IV P7.)
4. **S6 + S4** — security headers; session revocation/short expiry.
5. **S7 + S8** — ownership check + boundary schema validation.
6. **S9 / S10 / S11 / S12 / S13** — polish + dependency hygiene.

> Review doc — nothing applied beyond P3. Suggest reviewing Parts IV + V together, then executing the
> combined go-live work (Phase 6 in [TASKS.md](../../TASKS.md)) in the recommended order.

## Bug tracker archive (both entries resolved)

### ReleaseRadar — Bug Tracker

This file is the **bug collection** — Claude reads/writes here.

---

## Data Bugs
- ~~Merging wrong movies between databases~~ (Warriors of the Wind, item `17aa124c…`, tmdbId 81) — **NOT A BUG (investigated 2026-06-14).** The item has a single, correct TMDB link (id 81). TMDB itself returns `title: "Warriors of the Wind"` with `original_title: 風の谷のナウシカ` (Nausicaä) and `imdb_id: tt0087544` (Nausicaä) — i.e. one film, with TMDB serving an alternate English title for the configured language. No two movies were merged. → If the localized title is undesirable, that's a TMDB `language`/region concern tied to **T22** (country setting), not the matcher.
- ~~Studio ratings in Insights missing a lot of data (Bethesda Softworks / Fallout 4)~~ — **investigated 2026-06-14; split in two:**
  - **(A) display — FIXED:** Insights "Game studios" column filtered to `role==="developer"` only, so publishers (Bethesda Softworks publishes Fallout 4; dev is Bethesda Game Studios) never showed. [InsightsView.tsx](../../src/components/insights/InsightsView.tsx) `gameStudios` now includes both `developer` + `publisher` (matches the section subtitle).
  - **(B) data coverage — root cause, → TASKS.md (D9):** only **3% of library games (24/713)** carry any developer/publisher in stored `raw_data`, vs 99% of movies/shows. Game sync persists *list* payloads (Steam owned-games = `appid/name/playtime`; RAWG list lacks `developers/publishers` — those are detail-endpoint-only). Needs the sync/enrich pipeline to fetch+persist game detail (or a backfill). Tracked as **D9**.

## Search Bar Bugs & improvements
> **Triaged 2026-06-14 → TASKS.md.** Consistency + filter pruning + "search on any filter" → **T24**; the sort-options redesign + sort-driven result layout (rating dividers/scrollbar, calendar only for date sorts) → **T8** (rewritten). Both have full spec blocks under the Phase 2 table. No code changed yet.

- Search bar component remains inconsistent:
  - when entering a search query in the discovery version it shows
    - the sort dropdown - sort dropdown not available in wishlist/ library
    - additional filters (in library, year, etc) → these should be always visibile as part of the filter options above (facet filters, type, source)
- some filters can be removed: source filter (tmdb, trakt etc), "Community", Runtime
- the sort options should be adjusted. it should only contain these sort options: 
  - Release date (newest first), 
  - Release date (oldest first)
  - Rating (user rating), 
  - Rating (platform rating): calculates an average score based on data bases (imdb, tmdb, metacritic, etc), 
  - Best Match: validates items in the current list based on how well they match the users preferences (might require a "user preference" analysis if not already existing)
- the sort option should be always available not just after entering a query
- the items results should adjust based on the sort algorithim:
  - release date (newest first): current timeline approach (but reversed)
  - release date (oldest first): current timeline approach
  - rating: replace month scroll bar on the side with a rating scroll bar, replace month dividers with rating dividers (remove calendar view as view option - keep just list and card view)
  - best match: normal scroll bar. best match at the top of the list (remove calendar view as view option - keep just list and card view)
- The search should already start as soon as a filter was applied (remove calendar view as view option - keep just list and card view)


---

## Open decisions
1.

## Changelog
- _2026-06-14_ — Triaged the 2 logged bugs. Bug 1 (Warriors of the Wind) = not a bug (TMDB alt-title; relates to T22). Bug 2 (studios) = display half fixed in InsightsView (publishers now shown); data-coverage half tracked as **D9** in TASKS.md.

---

## Smoke test — 2026-07-28 (ID `SM#`, continues SM1–SM17) — ✅ ALL 15 CLOSED same day

Scope: 6th sweep, first one run **entirely logged in from the start** (the in-app Browser pane already held a live `rr2_session` — no mint, no OAuth). Local dev on `dc91279`, desktop + 375px mobile, anon side covered via cookie-less `curl` (SSR/status/API only). Focus: the five surfaces shipped 2026-07-28 (A1/B5/B6/B7/C8), which no sweep had touched. Zero console errors and zero server errors for the whole sweep. Severity: 🟠 fix soon · 🟡 minor · 🔵 nice-to-have.

| ID | Sev | Type | Area | Finding (with repro) |
|----|:--:|:--:|------|----------------------|
| SM18 | 🟠 | data | /profile "Coming up" | Lists 1954–1972 releases as upcoming (Seven Samurai, Dr. Strangelove, PlayTime, The Godfather, Deliverance). Root cause: `GET /api/calendar` returns all 96 wishlist items sorted by release date ascending with no future filter; `/calendar`'s List view filters client-side, `/profile` just took the first 5. |
| SM19 | 🟠 | perf | Library / My Stuff | `/library` rendered the entire list in one shot — 2,014 cards, 44,517 DOM nodes, no pagination/virtualization. Search input blocked the main thread: 237ms first keystroke, 1,426ms clearing back to empty. |
| SM20 | 🟠 | ux/data | Discover result count | The `TITLES · N` label contradicted the grid (local-catalog count vs local+external grid) — e.g. "TITLES · 1" with 17+ cards rendered for "inception". |
| SM21 | 🟠 | nav/state | Library ⇄ Wishlist tabs (C8) | The four status tabs were pure client state — no URL/`title`/`h1`/count change, no history entry, lost on reload; Back left the page entirely. `/wishlist` (a real route) got all of this right. |
| SM22 | 🟡 | data/ux | Facet page you-vs-crowd | The you-vs-crowd delta sentence contradicted the two displayed averages shown next to it (computed over a different subset with no on-screen disclosure). |
| SM23 | 🟡 | ui | Card score badge, facet pages | Same badge slot carried two different metrics on two different scales (Fandex Score `/100` vs provider rating `/10`) with no label, disagreeing with Discover's consistent `/100`. |
| SM24 | 🟡 | a11y | NavSearch (B5) | Suggestions were `<li role="option">` with no `href`, no `aria-activedescendant`, Arrow keys and Enter did nothing — mouse-only. |
| SM25 | 🟡 | ui | /calendar month view at 375px | 7 columns in 375px gave 42px-wide day cells, titles clipped to fragments. |
| SM26 | 🟡 | ui | Page titles | `/settings` sent "Profile · Fandex" while its `<h1>` read "Settings"; `/discover` had no title of its own. |
| SM27 | 🟡 | ui/copy | /insights (B7) | Two stale-copy mismatches: "(½-point buckets)" over a 10-integer-bar chart, and an Overview subtitle referencing "the tick on each bar" over tiles with no bars/ticks. |
| SM28 | 🟡 | ui | /calendar agenda rows (A1) | At 375px the Rate + Bookmark bar took ~145px of the row, truncating most titles to ~12 characters. |
| SM29 | 🔵 | a11y | Library tabs + item score panel | Tabs weren't wired to their `tablist`/`tabpanel`; the item-page score panel was one giant `<button>` with an unreadable accessible name. |
| SM30 | 🔵 | ui | /settings vs /insights | Settings still used plain headings while B7 gave Insights the eyebrow/panel anatomy. |
| SM31 | 🔵 | ux | Item page rating display | A rated item's rating rendered twice, stacked, in two different formats. |
| SM32 | 🔵 | ux | Calendar star picker | The inline 10-star picker didn't close on Escape (the item page's "Why?" popover did). |

**Held up well:** A1/B5/B6/B7/C8 all genuinely shipped and functional; zero console/server errors across the sweep; Fandex Score + Insights math reconciled exactly; anon gating held (401s, branded 404s, no stats strip on anon Home); H4.6/H4.7 verified logged-in for the first time (export 200, correct filename/size, zero credential leaks).

**Coverage gap:** the anon side was checked only via cookie-less `curl` (SSR HTML, status codes, API shapes) — no anon browser/JS pass, since logging out to get one is forbidden (bumps `session_epoch`, kills Nils's own session).

**Closeout — 2026-07-28, all 15 findings resolved** per [.claude/plans/2026-07-28-smoketest-sm18-sm32-closeout.md](../../.claude/plans/2026-07-28-smoketest-sm18-sm32-closeout.md):

- SM18 ✅ `/profile`'s "Coming up" now filters through a shared `upcomingFrom()` helper (also used by the calendar agenda view).
- SM19 ✅ `/library` renders incrementally (first 300, `IntersectionObserver` sentinel); search reads a 200ms-debounced value.
- SM20 ✅ Discover's result count is hidden while a search is active.
- SM21 ✅ **Reverses C8's "switching tabs is never navigation" call** — the tab now lives in `?tab=`.
- SM22 ✅ The you-vs-crowd sentence now names its basis.
- SM23 ✅ `/api/facet/mine`'s ids-fallback now heals thin/stale links before scoring, matching `/api/detail`.
- SM24 ✅ NavSearch suggestions are real `next/link` links; keyboard nav was already wired in the B5 commit.
- SM25 **Won't-fix** — Month stays the calendar default at every width; L4 already improved mobile cells 40.7×128 → 50.8×80.
- SM26 ✅ `/settings` title corrected; `/discover` split into a server `page.tsx` + client component for its own metadata.
- SM27 ✅ Histogram bucket step is adaptive; the stray "tick on each bar" clause removed.
- SM28 ✅ `line-clamp-2` on the title (re-measured against L4's new 50.8×80 cells first).
- SM29 ✅ `LibraryWishlistTabs` tabs are now direct children of the real `tablist`, paired with a `tabpanel`; the item-page score panel's button is now just "Why?".
- SM30 ✅ `/settings` restyled to B7's `PanelHeader` eyebrow/panel anatomy.
- SM31 ✅ Duplicate "★ 8 / 10" removed from the item page's meta line.
- SM32 ✅ The calendar star picker now closes on Escape and returns focus to its trigger.

362 → 385 tests (23 new, all passing, 1 pre-existing skip), typecheck clean, lint 0 errors. Verified in-browser logged in via `/api/dev/login`.
- _2026-06-14_ — Triaged the Search Bar section → **T24** (consistency + remove source/Community/Runtime filters + search-on-filter) and **T8** (5-option sort set + new platform-avg & user-rating sorts + sort-driven result layout). Specs in TASKS.md.

---

## Calendar sources + global layout order — 2026-07-28 (ID `L#`) — ✅ ALL DONE

Nils's feedback, built same session per [.claude/plans/2026-07-28-calendar-sources-and-layout-order.md](../../.claude/plans/2026-07-28-calendar-sources-and-layout-order.md). Two clusters:

- **L1** ✅ — **Calendar shows three sources, not one.** It was wishlist-only (`/api/calendar` reads `user_watchlist` and nothing else), so library items and anything you hadn't already found were invisible. Now Wishlist / Library / **Popular** behind a `ScopeFilter` chip row (`src/components/ui/ScopeFilter.tsx`), all three on by default, persisted as `rr_calendar_scopes`. Wishlist+Library reuse `mergeMyStuff` client-side (no server change); Popular is new — `GET /api/calendar/popular?month=YYYY-MM`, fetched lazily per visible month.
- **L2** ✅ — **Month-scoped provider fetches + cross-source popularity ranking.** `dateWindow()` could only express "18 months forward/back", so `monthWindow()` + an optional `window` override were added to all four page fetchers (`discoverFeed.ts`), and `fetchIgdbGamePage`'s blanket `direction === "past"` bail became a per-window ranking choice (`hypes` ahead of release, `total_rating_count` after). Ranking lives in `src/lib/popularMonth.ts`: provider popularity metrics aren't comparable (TMDB ~15, RAWG ~300, IGDB ~5), so each candidate scores against the **median of its own source+type bucket** and the top 15 survive. **The type mix is deliberately uneven** — July 2026 came back 7 movies / 8 games / 0 shows, May 2026 10 games / 4 movies / 1 show. 16 unit tests in `popularMonth.test.ts`.
- **L3** ✅ — Calendar cosmetics: current-month `bg-accent-subtle` tint removed (today's ring + day pill were doing the real work); both pairs of "← Previous release / Next release →" jump buttons removed; **Today** promoted to a `tap-44` pill now that it has the row to itself.
- **L4** ✅ — **Calendar mobile density.** No responsive breakpoint existed anywhere in `CalendarView.tsx`. Day cells went **40.7×128 → 50.8×80** at 375px (`px-1 md:px-6` page padding, `gap-0.5 md:gap-1.5`, `h-20 md:h-32`, `p-1 md:p-2`); `VISIBLE` is 2 on mobile / 3 on desktop; the 220px overflow popover — which overhung a now-50px cell — opens as a `Sheet` below 768px.
- **L5** ✅ — **One page-header order everywhere: type filters → tabs → search → content.** `SubBar` was rendering search *first* and is now the shared header for Home, Discover, Library/Wishlist and Calendar (new `tabs` slot; search only renders when `onSearchChange` is passed). Headlines removed from all list pages — "Coming up", "Library"/"Wishlist" + count row, Home's mobile logo/wordmark row — each replaced by an `sr-only` `<h1>` so the pages keep a document outline.
- **L6** ✅ — **Advanced filters collapse on desktop too.** They were permanently inline on md+ and a Sheet on mobile; now one `Sheet` instance at every width (`Sheet` already renders as a centred modal on desktop). This retires the `useMediaQuery` split and, with it, the remount-on-breakpoint-cross that discarded an in-progress facet query. A **count badge** on the trigger (`countActiveAdvanced`) is what keeps a collapsed panel honest.
- **L7** ✅ — Type filter now persists on Home and Calendar too (both were plain `useState`), so `rr_type_filter` is genuinely shared across all five surfaces.
- **L8** ✅ — Found in passing: `/api/home`'s local `persist()` never took `userId`, so an **anonymous** Home view minted `media_items` rows — exactly the PR15 rule its own comment claimed to follow, and the crawler-blowup failure mode. Fixed by extracting the persist/annotate pair (triplicated by this work) into `src/lib/annotateDiscover.ts`, where the gate lives once.

**Known, accepted:** Library/Wishlist's sticky header is **207px at 375px (25% of the viewport)** — the tallest case, since tabs must sit between chips and search. Trimming it would mean reversing either H1.6c (mobile sticky-top) or H1.6f (row spacing, an a11y tap-overlap fix); the fallback if it grates is `static md:sticky md:top-14`. Agenda mode only shows Popular for months already fetched (current + next are prefetched). Anon Home on mobile is code-verified only — the brand row's "Sign in" is redundant with the bottom nav's "You" slot and the Guest panel's "Create account", but logging out to check is forbidden.

---

## Scoring follow-ups + type-import tech debt — 2026-07-30 (ID `F#`) — ✅ ALL DONE

Built per [.claude/plans/2026-07-30-scoring-followups-and-type-imports.md](../../.claude/plans/2026-07-30-scoring-followups-and-type-imports.md). Closes two of the four open questions above plus one systemic tech-debt item; the two parked scoring questions stay parked on purpose.

- **F1** ✅ — **Item-page tag chips group by the live admin category, not the code heuristic.** `LowerSections` called `categorizeTag()` directly, so a tag reassigned in the admin table kept its OLD heading while the inline picker on that same chip showed the new one. Second, worse half found while fixing it: the group loop iterated the *static* `CATEGORIES` const (9 entries) against a live `tag_category` table of 10, emitting no group at all for an unknown id — a tag overridden into an admin-made category **vanished from the page** rather than grouping wrong. Grouping now lives in `groupTagsByCategory()` (`tags.ts`): override first, live table for display order, static entries appended so the admin table can only ever add a category, anything unresolvable bucketed to `other`. `LowerSections` is a client component, so the server page resolves the taxonomy and threads it down as props — viewer-independent, so the SSR guarantee is untouched. 9 tests.
- **F2** ✅ — **`/api/detail` scores the persisted links, closing the freshness gap.** The cause was never really freshness: by scoring time the route's `links` array was a *different set* from the catalog — `ensureTmdbDetail`/`ensureGameDetail` mutate entries in place and `enrichMissingSources` **pushes title-matched sources that are never written to the DB**. `linksForScoring()` re-reads `media_links` for a stored item (keeping the healed data, dropping the in-memory-only sources); a live item with no uuid is unchanged. Also added the missing `invalidateDiscoveryCache()` after a heal — the heal writes `media_links` while the cache signature watches `media_items`, so catalog surfaces kept serving pre-heal scores. Measured before/after: **Hope 68.2 → 65.9 (the logged 2.3, gone), David 65.0 → 64.4**; 12/12 Home items now agree with their detail page to **0.00**. 4 tests.
- **F3** ✅ — **`@typescript-eslint/consistent-type-imports` is now an ERROR, repo swept.** It guards a real load-time crash, not style: Node's native type-stripping (what `scripts/alias-hooks.mjs` relies on) only erases *syntactically* type-only constructs, so a plain `import { Foo }` of an interface throws `SyntaxError: does not provide an export named 'Foo'` in any standalone script — while tsc, vitest and Next all elide it silently. 200 violations across 142 files. **Trap worth knowing: `eslint --fix` mangled three `{/* eslint-disable-next-line */}` JSX comments in `AuthOptions.tsx` down to a bare `{ }`**, silently destroying the directives while looking inert — caught by diffing for non-import changes, and reverted. Proof the failure mode is gone: `scripts/calibrate-fandex.mjs` now loads end to end (its suggested recalibration was **not** applied — out of scope).
- **F4** ✅ **not-a-bug** — **Discover's scroll restoration is not broken.** T14 reported Back landing at `scrollY` 56 against a saved 600. It does not reproduce: 4/4 runs (600/2000/4000px, plus one through the real `BackButton`) landed on target, delta 0px. **56 is what the page reads *before* the restore fires** — Back returns at t≈105ms with the list unrendered, the document reaches full height at t≈1474ms once `loadDefault()` has re-fetched the saved browse depth, and the restore lands at t≈1594ms. `useScrollRestore` is gated on `!loading && items.length > 0` and cannot fire earlier by construction. No code changed, so `/library` and the facet pages carry no regression risk. **Left behind, smaller and different:** for ~1.5s after Back the viewer sits at 56 and then jumps — a data-loading wart (Discover re-fetches its whole browse depth on mount), not a scroll one; fixing it means caching the browse payload. **Closed 2026-07-30** — `src/lib/discoverBrowseCache.ts` mirrors the merged `items` array into `sessionStorage` alongside the existing depth stash; a warm Back now paints from cache immediately and revalidates silently in the background (reusing the existing Q26 anchor-capture so a genuinely different revalidation result can't fight `useScrollRestore`). Measured against the real dev server, two trials: cards painted at t=275–307ms, saved scroll offset landed by t=400–414ms — down from the ~1.5s baseline above. `/library` and a facet page re-verified unaffected (neither shares this code).

---

## Home rails · rotating stats · facet palette · detail rebuild · unrate · perf — 2026-07-30 (ID `R#`) — ✅ ALL DONE

Nils's six-cluster feedback, built same session per [.claude/plans/2026-07-30-home-rails-palette-detail-unrate-perf.md](../../.claude/plans/2026-07-30-home-rails-palette-detail-unrate-perf.md). Four of the six turned out to be different problems than they looked like from outside.

- **R1** ✅ — **Home's "Popular" was never popular.** All three rails came from ONE page-1 pull of the providers' 18-month *future* window; "Popular" then re-sorted that by community vote **average**, making it "best-rated *unreleased* titles" — which is why it could never match TMDB Trending or Trakt Trending (both released-title, watch-activity lists) and why a fixed prefix of a fixed sort looked identical every day. Now `trending` comes from the real endpoints: `fetchTmdbTrending` (`/trending/{movie,tv}/week`, 2 pages), `fetchTraktTrending` (`/movies|shows/trending`, with `watchers` as its reach metric — `anticipated` genuinely has none), `fetchRawgTrendingGames` (60-day trailing `-added`, since games have no trending endpoint anywhere). Rail renamed **"Popular right now"**, which is the mockup's own headline. Verified live: 15/15 items released, 0 duplicates.
- **R2** ✅ — **Upcoming now literally runs the calendar's algorithm**, not a lookalike. `candidatesForMonth` + its 6h cache moved out of the calendar route into `src/lib/popularMonthFeed.ts`; Home pulls **three** months through it (late in a month, one month has nothing future left), filters via the shared `upcomingFrom()` (SM18), and re-ranks with the same median-of-own-bucket normaliser. `rankPopularMonth` → **`rankCrossSourcePopularity`** (the maths was never month-specific). The month pool is ranked to depth 40, not 15, so Home has room to rotate — ranked-to-15 left it 13 candidates for a 15-slot rail, i.e. no rotation at all.
- **R3** ✅ — **Real rotation, not randomness.** New `src/lib/dailyRotation.ts`: FNV-1a seed + mulberry32 + rank-weighted draw, so a rail is **stable within a day** (or it reshuffles under you on Back and can't be cached) and **different tomorrow**. Top 3 stay as a spine so strong matches can't vanish on an unlucky draw. `personalizedFeed` already ranked ~54 items and the old code just took the top 15 — rotating the same cached list costs zero provider calls. 15 unit tests.
- **R4** ✅ — **Rotating stats strip.** Three counters combined into ONE segmented panel (the mockup's `.stat3`, new `ui/StatStrip.tsx`) + **two daily-rotating highlight panels** from seven generators in `src/lib/homeHighlights.ts`: top tag per category · highest-rated/most-watched person per role · most-watched tag · your best `<tag>` title · and two *recommendations* ("Because you like Steampunk → Hugo") that score unowned catalog items with `computeFandexScore`. Zero new queries and zero provider calls — everything reads caches already in memory; the one exception is a ~100-row wishlist read. `topItemByFacet` was added to `LibraryFacetAnalysis` inside the existing per-item loop. Gated at `MIN_RATED_FOR_FANDEX_SCORE`, so a thin library gets nothing rather than a fabricated "your favourite director".
  - **Found while testing:** the first version drew ONE random category and gave up if it had no qualifying tag — with 7 categories and a mostly-genre library, four of seven generators had a ~1-in-7 hit rate and the strip rendered empty. Now `pickViable()` resolves the options and picks among the ones that worked.
- **R5** ✅ — **17 facet hues → 4, all gold-family.** `ROLE_COLORS` (8: pink/purple/indigo/cyan/green/yellow/orange/blue) **deleted**; `CATEGORIES`' 9 per-category hexes no longer drive display. One mapping in `src/lib/facetPalette.ts`, by facet **CLASS** — person `#E0B15C` · genre `#C8A24B` · other-tag `#AC9A72` · company `#C08152` — because tag categories are runtime data (`/dev/scoring` can create one any time), so a per-category palette is always one admin action from having no entry. Chips build fills with `color-mix()` instead of the old `${hex}22` suffix, which is what had made the colours un-tokenizable. Migration 11 rewrites `tag_category.color` so an upgraded DB matches a fresh one; the per-category colour picker is gone from `/dev/scoring`. Contrast verified AA in both themes (dark 5.6–9.7:1). `SOURCE_COLORS` + the three media-type accents are untouched (different axis, marked "do not retint").
  - **The trap, found live:** `--color-facet-*` in `@theme` resolved to **empty string** at runtime — Tailwind v4 tree-shakes `@theme` variables no *utility class* references, and these are only ever read through inline `var()`. Moved to a plain `:root` block. **`--color-media-game/-movie/-show` have the same latent problem** and are why components read `TYPE_COLORS` instead.
- **R6** ✅ — **Item detail rebuilt to the mockup.** The mockup is **mobile-only** (five 360px frames, no desktop frame), so mobile follows it exactly — full-bleed 3:4 `DetailHero` with overlaid back/share and the title in the scrim → score panel → Rate/Save → ★ line → synopsis → circular cast rail (`.castav`, was a poster-shaped card) → key/value **fact rows** → where-to-watch **rows** — and desktop is *derived*: same section order, sticky 380px gallery, prose at 68ch. The jaggedness was three competing rhythms stacked; the `grid-cols-2 sm:grid-cols-3` facts grid was the main culprit and is gone. One `SectionHeading` everywhere.
  - **Found while testing:** the first cut used `lg:hidden` + `hidden lg:block` trees. **CSS visibility is not conditional rendering** — both mounted, so `PersonalSection` ran twice (2× `/api/detail`) and the trailer iframe loaded twice. One content tree now; **1,239 → 723 DOM nodes**.
  - Not built, as the mockup itself says out of scope: the More-like-this rail. Not rendered, deliberately: the mockup's "Stream · included" line — `normalize.ts` collapses TMDB's offer buckets, so which bucket a provider came from isn't in the projection, and inventing it would be worse than omitting it.
- **R7** ✅ — **Unrate was never wired, not broken.** The whole backend existed and was unreachable: `/api/library` POST already branched on `rating === null` → `clearRating`, `recordLibraryRating` already nulled the score while keeping `status`, `IntentAction` already allowed `{kind:"rate", value:null}`. Every caller just typed the callback `(n: number)`. Re-clicking your current star now clears it (`aria-label="Remove your rating"`). **The real gap:** TMDB and Trakt implement `clearRating`, **RAWG did not** — so a cleared *game* rating would have come straight back on the next pull, which reads `user_rating`. Added `deleteRawgReview()` (the rating lives in a review; RAWG has no "my review for game X" lookup, so it matches on the user's slug).
- **R8** ✅ — **Rating an item removes it from the wishlist.** A local-only delete would be undone by the next sync — providers own the wishlist — so the removal path (write-back loop + `clearWatchlist` + S7 ownership gate) was extracted to `src/lib/wishlistRemove.ts` and is now called by both `/api/watchlist` DELETE and `/api/library` POST. Never fatal: the rating is recorded first and succeeds regardless. Verified live end to end: wishlist → rate 6 → `wishlistRemoved: true`, off the wishlist, in the library as watched → cleanup clean.
- **R9** ✅ — **Perf audit + the safe wins** → [docs/performance-audit.md](../../docs/performance-audit.md), harness `scripts/perf-probe.mjs`. The headline was payload, not CPU: **`/api/library` was 38.9 MB**, of which **`sources[].data` — the full raw provider blob per link, per item — was 30.7 MB**, for a list view that renders 300 cards and reads none of it. List projection now drops it (identity pair kept for `buildItemHref`); same fix on `/api/calendar`. `/api/home` gained a 30 min public-rail cache (it's the one public route that calls providers).
  - **`/api/library` 38,868 → 7,556 KB (−81%)**, 942 → 578 ms · **`/api/calendar` 1,660 → 346 KB (−79%)**
  - **Measured and specified but NOT built** (deferred to a reviewed pass — they fail silently, not loudly): the discovery cache re-parses **39.0 MB of JSON across 4,133 link rows** on the request path, and is invalidated by *any* wishlist/library write because `catalogSignature()` counts a `POOL_WHERE` that includes `user_item_state`; the same blobs are parsed **3×** per signed-in request. Also open: local WAL is **48.4 MB against a 56 MB main file**, and prod's 2.5 GB is still unexplained. Full evidence + the aliasing hazard in the doc.
- **R10** ✅ — **Smoketest section F: the tag-taxonomy round trip** (`smoketest.md` steps 38–44). Two of the three most recent tag bugs were this exact path and nothing covered it. Ran end to end while writing it: create category → reassign `steampunk` → facet chip → **item page chip exists under the admin-created heading with the inline picker agreeing** (the vanish bug) → Insights panel with no restart → delete → back under *Setting*. Corrected one claim in the process: deleting a category **cascades its overrides away**, so `groupTagsByCategory`'s *Other* fallback is unreachable from the UI — documented as such rather than left as phantom untested coverage.

## Shared facet cache · More-like-this · TMDB attribution · SM33 · 8th sweep — 2026-07-31 (ID `T#`)

Backlog left after the R-batch above, per [.claude/plans/2026-07-31-perf-cache-compliance-and-sweep.md](../../.claude/plans/2026-07-31-perf-cache-compliance-and-sweep.md). **T5** — the safe half of the deferred discovery-cache perf fix: `src/lib/facetCache.ts` caches `{facets, merged}` per item (keyed on a plain freshness column, no parse to check), wired into `/api/library`, `/api/calendar`, `analyzeLibraryFacets` and `loadMembershipGroups` — all four independently re-parsed the same blobs before. Caches derived shapes only, never raw parses (memory-safety constraint, this container has OOM history); returns raw unaliased facets so no caller's scoring silently shifts. `/api/library` 578ms → ~500ms on top of R9's payload cut. **The pool-signature split stays deliberately deferred** (see `docs/performance-audit.md` §A — fails silently, reserved for a supervised pass). **T6** — the item-detail mockup's placeholder "More like this" rail, built: `src/lib/similarItems.ts` (pure, unit-tested IDF-weighted ranking) behind a public `/api/detail/similar` route and one client island mounted exactly once. **T3** — TMDB/JustWatch watch-provider attribution (pure markup, closes a live compliance gap; the clickable links wait for PR17 — they need a catalog re-projection). **T2** — SM33's undersized legal tap targets fixed (`.tap-44-y` + `LegalFooter`'s wrap-gap widened `gap-y-2`→`gap-y-8`). **T4** — `--color-media-*` relocated out of `@theme` (the same tree-shaking trap the facet tokens hit) into a plain `:root` block. **T1** — prod still down (Railway, unchanged). **T7** — 8th smoke sweep, zero findings; one transient double-fetch reading chased down to a Fast-Refresh forced reload, not a bug. 485 tests, typecheck clean, lint 0 errors, build clean.

## Smoke test — 2026-07-30 (ID `SM#`) — 7th sweep, log-only pass, T9

Scoped per T9's own instruction to the two new surfaces that batch shipped: `/legal/{en,de}/{privacy,terms,support,imprint}` (T1/T3–T6) and Discover's browse cache (T7) — not a full re-run of the checklist. Observe-don't-fix.

- **SM33** ✅ **Fixed 2026-07-31** — **`LocaleToggle` and `LegalFooter` links are undersized touch targets at 375px**, well under the app's own 44×44 `.tap-44` convention used everywhere else (`ActionCells`, `SubBar`). Measured via `getBoundingClientRect()`: `LocaleToggle`'s EN/DE links are **39×24px**, `LegalFooter`'s four links are **~45×16px**. Neither collided with a neighbour (checked pairwise). Both now use `.tap-44-y` (height-only). `LegalFooter` additionally needed `gap-y-2` → `gap-y-8`: two 16px-tall links in adjacent WRAPPED rows, each expanded to 44px, extend 14px beyond their own box — an 8px gap let neighbouring rows' expansions overlap. Verified at 375px (single row, no overlap) and at 220px (wraps to two rows, 48px apart, no overlap).

**Everything else checked, no findings:** all 8 legal-doc titles correct by hard load; all 4 docs reachable anon (200, no session gate — correct, public); imprint's `noindex` + sitemap exclusion re-confirmed; no horizontal overflow at 375px; zero console/server errors; Discover's search mode unaffected by the new browse cache. One transient false alarm (a bogus-cookie `curl` 404 once, three retries all 200 — a dev-server compile race) investigated and dismissed.

## Smoke test — 2026-07-31 (ID `SM#`) — 8th sweep, clean

The project's **8th** sweep (the 2026-07-30 entry above mislabeled itself "7th"; corrected once here). Scoped per T7's own instruction to what the 2026-07-30 `R#` batch and this session's `T1`–`T6` shipped — not a full A–E re-run. Logged in via `/api/dev/login`; never called `/api/auth/logout`. **Zero findings — every area held up.**

**Home's rails:** `/api/home` hit twice back-to-back — identical `trending`/`upcoming` titles both times (stable within a day, as designed), zero title overlap between the two rails, 15/15 `trending` items released (not upcoming), 100% of `upcoming` items future-dated. Stat strip renders as one segmented 3-cell panel. Both rotating highlight panels render with real eyebrow/value/detail text and working `href`s.

**Item detail (375px + 1280px) vs the mockup:** full-bleed hero with working back/share on mobile; hero correctly hidden on desktop, gallery correctly hidden on mobile; circular cast avatars (64×64); fact rows render as key→value pairs. "More like this" fires exactly one fetch and renders exactly one visible rail at each width — confirmed on both a rich item (Transformers: Age of Extinction, 7 results) and a correctly-sparse one (The Odyssey, 2 results → rail correctly renders nothing). JustWatch attribution renders only when `streamingProviders.length > 0`.

**Facet palette:** sampled rendered chip colours on an item page, a `/tag/` facet page, and `/insights` — exactly 4 distinct facet-class colours total, plus the pre-existing, deliberately-untouched 3 media-type dot colours on Insights' type tiles.

**Unrate + wishlist-on-rate**, full round trip on a fresh item: wishlist → rate 8 → wishlist cleared automatically (`wishlistRemoved: true`) → unrate → rating cleared, `libraryStatus` stayed `"watched"` → survived a simulated reload → cleanup restored the original state.

**Tag-taxonomy round trip (section F, steps 38–44),** run end to end on `cyberpunk` (reassigned from *Setting* into a fresh admin-created category): facet-page chip showed the new category; item-page chip (The Matrix) rendered under the new heading with the inline picker agreeing; `/insights` gained a panel with no server restart; deleting the category cascaded its override away on its own; `cyberpunk` fell back cleanly to *Setting*, no orphan Insights panel.

**SM33 regression check:** tap targets, fixed earlier that day, still measure a real 44px effective height with zero pairwise overlap at both 375px and 220px.

**One red herring, investigated and dismissed:** mid-sweep, an item-detail page briefly showed 2× `/api/detail` + 2× `/api/detail/similar` calls instead of 1×. Confirmed NOT a regression: (a) a JSX grep shows `<PersonalSection>`/`<SimilarRail>` each appear exactly once, unconditionally; (b) a clean fresh-navigate-then-measure and a resize-only-no-navigate both reproduced correctly as 1×/1×; (c) the server log's own `⚠ Fast Refresh had to perform a full reload due to a runtime error` line, timestamped in the same window, is the actual explanation — this session was actively editing source files while the same page sat open in the browser pane. Dev-only, edit-triggered, not reproducible on a clean load.

**Console/server logs across the whole sweep:** zero unexplained errors. The only two log lines were the Fast-Refresh reload above and one expected `api_bad_request` (a deliberate validation probe, correctly rejected by Zod).

## Tag admin + score rework — 2026-07-29 (ID `T#`)

Built per [.claude/plans/2026-07-29-tag-admin-and-score-rework.md](../../.claude/plans/2026-07-29-tag-admin-and-score-rework.md) — T1–T17 all done. New tag-admin table (replaces the Taxonomy panel) + an inline category picker on every tag chip app-wide; Fandex Score rebuilt as an unbounded raw sum over a top-N selection (5 tags-up/3 tags-down/3 people/2 companies, all tunable) instead of a divisor-damped mean, fixing both the narrow 40–80 range and the fact that a tag's "impact" used to depend on which item you looked at it from; a real `classWeight` bug in `/api/facet/mine` and a mean-vs-Bayesian-average mismatch in `facetDetail.ts` are both fixed so a tag's average now agrees everywhere it's shown; facet pages block on both library+catalog data before first paint instead of showing unscored cards; smart back buttons, a redesigned score-explainer tooltip, and a rate-quick-action clipping fix round it out.

**Follow-up, same day — one item had two scores.** Nils spotted Spirited Away reading **66** on a Home rail and **102** on its own detail page. Root cause was two facet sources feeding one scorer: the live-feed paths scored `listFacets()` (a provider list payload's *genres only*) while `/api/detail`, `/api/library` and the catalog path all score the persisted links (credits, keywords, studios). Harmless before the raw-sum change — the old weighted mean divided facet count back out — and a 35-point contradiction after it, running both ways (Avengers: Endgame read 68.4 live vs 60.9 persisted). Fixed in two commits: live paths now resolve each candidate to its catalog facets, falling back to a direct `media_links` read for the browsed-only rows `POOL_WHERE` keeps out of the discovery cache (about half a feed page, already enriched — no provider call needed); what genuinely needs a provider fetch is hydrated in the background via a new `POST /api/discover/scores`, with a pending pip on the card until it lands. Home now agrees with the detail page to 0.1 on every scoreable item, its pending count fell 24/45 → 4/45, and the visible range widened from a 63–68 baseline-hugging band to 50.7–103.1.

Two of the four open questions this batch left behind closed 2026-07-30 (`/api/detail`'s disagreement with catalog-backed surfaces; `LowerSections`' tag-chip group headings ignoring the live admin override, the T9 finding). The other two (`priorStrength`/class-weight re-tune; whether `capped` is the right long-term treatment) stay live in TASKS.md until enough real-score time has passed.

## H4 legal/compliance sub-tasks — done, full write-ups

**The H4 epic is fully closed as of 2026-08-03** — H4.0 and H4.2, the last two open items, are written up in the 2026-08-03 section at the end of this file. Every sub-task's full write-up lives here; TASKS.md keeps only a one-line pointer.

- **H4.1** ✅ 2026-07-30 — **Legal page infrastructure.** `/legal/{en,de}/{privacy,terms,support,imprint}` — distinct URLs per locale (not a client toggle), `alternates.languages` hreflang, `force-dynamic` (the `robots.ts`/SM7 trap applies here too — canonical URLs come from `BASE_URL`). Content is a typed structure (`LegalDocument`), no markdown/`dangerouslySetInnerHTML` given the enforced CSP. `LegalFooter` sits at the bottom of `/profile` only, per the locked decision — verified live that the two-click rule actually holds at the time (`AppNav`'s bottom-nav "You" slot reaches `/profile` from every page in one click for a LOGGED-IN visitor — H4.10, 2026-08-02, found this doesn't hold for anon; see that entry). The public-anon-reachability verify-item is satisfied by construction: these routes carry no session gate at all.
- **H4.3** ✅ 2026-07-30 — **Datenschutzerklärung / privacy policy (DE + EN).** Controller identity (name + email only, per the H4.0 gap — still open); full data inventory mapped to the live schema's six user-scoped tables; recipients/transfers section grounded in checking each provider adapter's actual `push*`/`pull*` functions (TMDB/Trakt/RAWG are genuinely bidirectional, Steam read-only, IGDB metadata-only — not assumed symmetric); **the Litestream backup-retention window is a confirmed number, not a placeholder**: v0.3.13 (pinned in the Dockerfile) with no `retention` key set defaults to **24h**, verified against the version-specific docs (not the current v0.5+ LTX-era ones, which use a different config schema and default entirely). Two `TODO(H4.3)` markers left deliberately rather than guessed — the exact transfer-basis mechanism per US provider, and the specific competent supervisory authority — both genuinely need facts outside this repo, still open pending H4.0.
- **H4.4** ✅ 2026-07-30 — **Cookie/consent assessment.** `docs/cookie-assessment.md` — a document, not a page, per H4.4's own scope. Exactly 3 cookies exist app-wide, each grep-verified: `rr2_session` (30d), `rr2_oauth_state` (10min, single-use CSRF nonce), `rr2_oauth_return` (10min, single-use, H2c's return path). The §25 TDDDG exemption holds today; the standing guard names **H3.4 specifically** as the next task most likely to trip it (some affiliate programs set click-attribution cookies) — H4.9 (2026-08-02) resolved that this is unlikely for standard affiliate-network link mechanics, but still needs a per-program confirmation before H3.4 ships.
- **H4.5** ✅ 2026-07-30 — **Terms of Service (DE + EN).** Free-service terms grounded in what exists today (connect-a-provider account, no Fandex password, honest hobby-project availability disclaimer). The monetization-ready sections (payment/subscription terms, Widerrufsrecht/§356(5) BGB, pricing-change clause) are explicit `TODO(H3)` placeholders, correctly scoped against the **locked v1 model** (donations + affiliate only, neither a direct sale) — they describe a possible Path B gated on H3.8, not a live feature.
- **H4.6** ✅ 2026-07-23 — **Self-serve account deletion (GDPR Art. 17).** `DELETE /api/account` (+ `GET` for the footprint the dialog shows) and a type-to-confirm dialog in Settings' new "Your data" section. **Deliberately does NOT rely on `ON DELETE CASCADE`**: `deleteAccount()` (`src/lib/account.ts`) deletes children explicitly, then the `users` row — the cascade is a silent no-op on a connection without `foreign_keys = ON`, and "left the ratings behind but reported success" is the one failure an erasure route can't have. Table list is **derived from the live schema** (`userScopedTables()` reads `sqlite_master` for a `user_id` column) so the next migration to add a user table is covered automatically instead of silently breaking erasure; a completeness re-check runs INSIDE the transaction, so a miss rolls back rather than committing a half-erased account. Shared catalog (`media_items`/`media_links`) is untouched by design. **Session hole found + fixed while doing this:** `currentEpoch()` returned `?? 0` for a missing user row, so a first-generation token (`se=0`) of a *deleted* account kept verifying — a deleted user stayed logged in. It now returns `null` and `getSession()` rejects. 15 tests in `account.test.ts` + 1 in `session.test.ts`.
- **H4.7** ✅ 2026-07-23 — **Data export (GDPR Art. 20).** `GET /api/account/export` → `fandex-export-YYYY-MM-DD.json` (`no-store`), built by `buildAccountExport()`: user, identities, library, watchlist, per-provider item state, sync log, each joined to its title for readability, plus a `readme` array so the file is legible without this codebase. **Leak boundary: explicit column lists, no `SELECT *` anywhere in that section**, so `access_token`/`refresh_token` can't drift in; `metadata` is additionally key-scrubbed (`/token|secret|password|session_id|credential/i`) against a future adapter stashing a secret there. Pinned by a test that scans the serialized output for planted secrets **and** by the real-DB rehearsal below.
- **H4.6/H4.7 verification** — `npm test` 307 passing (+21 new), typecheck + lint (0 errors) + build clean; anon gates checked live (`GET`/`DELETE /api/account`, `GET /api/account/export` all 401, auth before body parsing). **Rehearsed against a COPY of the real `data/rr.db`** via new `scripts/rehearse-account-deletion.mjs` (same pattern as `rehearse-prune.mjs`, never writes the source) — because every DB test starts fresh ([[db-migrations-and-testing]]): footprint 4,469 rows (1,900 library / 2,316 item-state / 103 watchlist / 146 sync-log / 4 identities), export 0.94 MB with **4 real stored credentials and 0 of them present in the output**, deletion removed all 4,469 with zero orphans and the 3,848-item / 5,406-link catalog untouched. Temp copy deleted afterwards. **Verified logged-in 2026-07-28** (6th smoke sweep): the "Your data" section renders and `GET /api/account/export` → 200, 1.38 MB, correct filename, zero credential leaks. The delete dialog's real counts and the actual end-to-end deletion are still unexercised — deliberately, since it's irreversible. ⚠️ **Do not run the real deletion on your own account** unless you mean it — there is no undo, and the rehearsal already proved the mechanics.
- **H4.8** ✅ 2026-07-30 — **Support/contact page.** `/legal/{en,de}/support`, built around the already-live `hello@fandex.org`. Sets an honest hobby-project response expectation and points to the already-self-serve export/delete in Settings so a question about either doesn't need an email at all.
- **H4.9** ✅ 2026-08-02 — **Monetization legal prep.** `docs/monetization-legal.md` — decision-ready one-pager scoped to the locked v1 model (donations + affiliate only), every claim sourced with a URL + access date. Labeling duty is `§6 DDG` + `§5a UWG` (successor to `§6 TMG`); the "directly apparent from context" exemption has no settled test in case law, so a per-link "Affiliate"/"Werbung" marker + a page-level notice is the recommended defensible-minimum pending H4.0's confirmation, applied identically to the gray-market shops. **The cookie question resolves cleanly:** standard affiliate tracking (confirmed for Amazon Associates specifically) sets its cookie on the MERCHANT's domain via a plain redirect, not on Fandex's — so as long as `buildStoreLink()` emits a direct outbound `<a href>` with no Fandex-hosted redirect, H4.4's `§25 TDDDG` exemption survives H3.4 untouched; still flagged **unverified — confirm per-program** (GMG/Humble/Fanatical/Eneba/Instant Gaming/Kinguin) against each program's own docs before shipping. Kleinunternehmerregelung thresholds (€25k prior year / €100k current year) confirmed current for 2026, plus one new fact: **the €100k cutoff is now immediate, not deferred to the following year** — not a live concern at current revenue, worth knowing if Path B ever triggers. §4 (payment-provider fees, §356(5) BGB Widerrufsrecht mechanics) is researched but marked explicitly not-needed-for-v1. Closes with a 9-step "before the first affiliate link" checklist.
- **H4.10** ✅ 2026-08-02 — **Compliance review pass.** `docs/compliance-review.md` — footer reachability checked route-by-route, 5 docs-vs-code cross-checks (all pass, zero corrections needed), statutory checklist against §5 DDG / GDPR / §25 TDDDG. **One real finding, logged not fixed:** `AppNav`'s "You" slot opens a sign-in dialog for anonymous visitors instead of linking to `/profile` (`src/components/AppNav.tsx:103`), and `/profile` itself `router.replace("/")`s an anon visitor before `LegalFooter` ever renders (`ProfilePageClient.tsx:66`) — so **no anonymous visitor can reach any `/legal/*` page through the app's UI at all**, contradicting H4.1's own written rationale that "H1's nav already guarantees" two-click reachability. Currently low-stakes (Impressum is still a noindexed placeholder), but becomes live-consequential the day H4.2 ships real content — needs a nav/UX decision (make anon "You" link to `/profile`, add an always-reachable footer path, or accept until H4.2), not a docs fix. **Second, smaller finding:** the ToS's "connect a provider account" language doesn't distinguish RAWG's password-transit flow (your RAWG password briefly passes through a Fandex-hosted form, not stored — `src/app/api/auth/rawg/route.ts:20-36`) from the other three providers' pure OAuth — not inaccurate, but a disclosure gap; whether to add a sentence is Nils's call. Also found + fixed in passing: an empty, untracked, shell-brace-expansion-debris directory tree at `src/app/api/auth/{trakt` (predates almost everything in the repo) — zero risk, removed.

---

## Smoke test — 2026-08-02 (ID `SM#`) — 9th sweep, full A–F re-run, zero findings


*(The 7th and 8th sweeps are both fully closed and archived → [docs/archive/history.md](../../docs/archive/history.md).)* Unlike those two (each scoped to one batch's new surface), this is a **full A–F checklist re-run** since this session shipped almost no user-facing change. Logged in via `/api/dev/login` (Ramses/RAWG identity, 1,921 library items, 1,637 rated); never called `/api/auth/logout`. **Zero functional findings — every section held up.**

**A (public/anon), all pass:** Home rails+guest panel render correctly (no stats strip, no Recommended rail for anon); Discover anon search for "Nolan" returns Titles only, zero People/Tags groups, zero `/api/discover/facets` calls (network-verified); item page real star+Save controls for anon, clicking a star opens the sign-in dialog not a redirect; wrong-slug URL canonicalizes; gated pages shell-200 anon, `/dashboard` 308s; 404s branded; `robots.txt`/`sitemap.xml` (2,538 `<url>`)/`/api/health` correct.

**B (API probes), all pass — one corrected assumption:** gated JSON-body routes 401 before parsing (`/api/discover/find`, `/api/settings`, `/api/watchlist`); malformed JSON on `POST /api/watchlist` → 400 with sane error shape; bad enum/missing fields → 400 with field-level Zod messages. **`POST /api/discover/find` returning 200 on malformed JSON looked like a bug at first** — `src/app/api/discover/find/route.ts:11` explicitly passes `{ allowEmpty: true }` to `parseJsonBody` (a documented S8 design choice: unparseable body → `{}` → "rank the whole catalog with no filters"). Re-tested against a route without `allowEmpty` to confirm the real 400 path still works — not a finding.

**C (logged-in), all pass:** `/library` renders 2,014 titles, "Recently added" pre-selected, capped at exactly 300 cards on first paint, Fandex Score spread wide (39–122 sampled, not clustered — H5's calibration holds). **C8 tab-switch regression re-check:** Wishlist tab sets `?tab=wishlist` while `pathname` stays `/library`, `<h1>` tracks the active tab, `history.length` grows by exactly +1, Back returns to All with the query dropped — the SM21/T10 fix (2026-07-28) still solid. `/insights`: type tiles (916+241+480=1,637) and the ratings histogram (4+71+63+115+139+315+281+385+99+165=1,637) both reconcile exactly, verified via each bar's `title` attribute rather than a screenshot read. `/settings` renders correctly, page title correct. `/calendar` renders August 2026 with today ringed gold. A5 typed search logged in: "Nolan" returns 4 real `/person/` links (confirmed by DOM query, not text match — the uppercase-CSS header gotcha correctly avoided). **Not re-exercised on purpose:** a live rating write (can't be cleanly undone, and already verified 2 days ago) and section F's tag-taxonomy round trip (also verified 2 days ago; re-running risks leaving live taxonomy dirty).

**D (cross-cutting):** zero console errors, zero unexplained server errors (only my own deliberate validation probes). Mobile spot-check on `/library`: no overflow, `.tap-44`/`.tap-44-y` correctly scoped, bottom nav correct.

**Two red herrings, dismissed:** (1) `/api/home` appeared to fire 3× on first cold load — traced to React 19 StrictMode's dev-only double-invoke, a clean re-navigate fires exactly one request, not the CSS-hidden-tree double-mount bug (that one's unconditional dev+prod). (2) The `/api/discover/find` 200-on-malformed-JSON above.

**One measurement worth recording, not a bug:** Discover's cold-cache paint took **58–60 seconds** independently for the browse grid, the games-section scroll-load, and the "Nolan" search (`GET /api/discover [200] in 58s` etc., from the server's own log) — ~~the already-documented, deliberately-deferred perf issue (`docs/performance-audit.md` §A, the catalog pool cache rebuilding 39 MB from scratch)~~, now pinned with concrete numbers. Once warm, subsequent loads were sub-second. **⚠️ Misattributed — corrected the same day (TASKS.md `G1`): it was RAWG being down (Cloudflare 522 × the retry ladder), not §A, which measures ~430 ms.**

---

## Provider latency isolation + 10th sweep + H4 closeout — 2026-08-02 (IDs `G#`, `SM34`–`SM37`) — ✅ ALL CLOSED

Archived from TASKS.md/STATUS.md 2026-08-02 during a doc-compression pass. Durable invariants from this batch live in AGENTS.md and [[provider-latency-isolation]] / [[anon-legal-reachability]]; this is the execution record.

### `G1` ✅ — a dead provider stalled every browse request for a minute, and we had no way to see it

RAWG was fully down (Cloudflare **522** after ~19.8 s — `https://rawg.io/` itself and an unauthenticated `api.rawg.io/api/games` equally, so not our key or quota) and `http.ts` retried each 5xx twice → ~60 s/call; `fetchPages` fires 5 RAWG pages under one `Promise.all` and `/api/home` reaches RAWG twice → a cold `/api/home` measured **2.2 minutes**. We had per-source *failure* isolation but no per-source *latency* isolation.

Fixed with a per-host **circuit breaker** + a total-time **budget** in `src/lib/http.ts` (8 s on browse via `BROWSE_BUDGET_MS`, deliberately unbounded on sync/pull), plus `bestEffort()` in `discoverFeed.ts`. **Cold `/api/home` 2.2 min → 8.4 s, warm 0.39 s**, with Home still rendering games throughout (IGDB covered the category — the multi-source design working). `/api/health` now reports `openProviderCircuits` so the next outage does not need a manual curl per provider.

**The breaker THROWS `ProviderUnavailableError` rather than returning a synthetic 503** — the convenient design (zero call-site changes) would have been read as `!res.ok` by the pull adapters and turned an outage into an empty library under the prune invariant. A test guards that specifically. Also closed a latent bug the 522s were hiding: a provider *timeout* would have 500'd `/api/discover` outright.

### `G2` ✅ closed — RAWG stays a required source (Nils's call: leave as-is)

The breaker made a dead RAWG cost ~8 s once rather than 60 s per request, and SM35/SM36 gave games a real second source on every surface — so the outage no longer costs enough to justify demoting a genuine catalog source that is also Nils's own account's login provider (a separate dependency from its catalog role).

### `G3` ✅ — the browse budget now reaches the adapter-mediated fetchers

Done via a browse-vs-sync distinction rather than a blanket change: `traktGetPublic` and `igdbQuery` take an **opt-in** budget passed only by their browse callers (the four Trakt anticipated/trending functions + `discoverIgdbUpcoming`), so enrichment — which shares those same helpers and would rather wait than lose an item's metadata — keeps the unbounded default. Hydration is bounded at its **call site** instead (`Promise.race`, 6 s in `liveDiscover.hydrateFacets`), because `fetchById` is shared with enrichment and hydration already has a defined fallback (the list-payload genres its `catch` always used). A test pins that a budget passed by one caller cannot leak into the next call through the same helper.

### 10th smoke sweep — `SM34`–`SM37`, run during the real RAWG outage

Run on the **production build** (`npm run start`, :3100) after SM34 made the dev server useless for these routes; logged in. The sweep's value was accidental: RAWG was genuinely down throughout, so the degraded-provider paths got exercised for real rather than simulated.

**✅ SM35/SM36/SM37 all fixed + verified the same day (`10b93b9`)** against the still-live outage: games load-more 0 → 40 items, anon browse 0 → 40 games, Home's trending 0 → 2 games with all three rails rendering under the Games filter, Sync button's effective hit area 59×44 with zero neighbour overlap. Fixing SM35 surfaced a **third** RAWG-only site the sweep had not reached — `/api/discover`'s cold-start branch, the **anonymous/public** path — so a logged-out visitor lost games while a signed-in one did not. The dual-source pull now lives once in `discoverFeed.ts` (`fetchGamePageAllSources` / `fetchTrendingGames` / `dedupeGames`); `src/lib/discoverFeedSources.test.ts` pins "a games pull survives one source being down" (confirmed non-vacuous: reverting the fix fails 4 of 7).

| ID | Sev | Type | Area | Finding |
|----|:--:|:--:|------|---------|
| SM35 | ✅ | data | Discover · games load-more | **Games "Load more" is RAWG-only → a dead control whenever RAWG is down.** `/api/discover?section=games&page=N` → `items: 0` (repeatable) while movies/shows return 20/19. In the UI: filter to Games, click "Load newer releases" → 11 s, **no new cards, no message, button stays enabled**, clickable forever. Cause: the section path calls `fetchGamePage` (RAWG) alone, whereas `personalizedFeed` pulls `fetchGamePage` **+ `fetchIgdbGamePage`** — which is why the *initial* browse still showed 18 IGDB games. Every other games surface degraded fine (calendar-popular 9 IGDB games; Home's Upcoming 10). |
| SM36 | ✅ | ux | Home · Popular rail | **With the Games type filter on, the whole "Popular right now" rail silently disappears.** Only 2 of 3 rails render. Cause: games trending is RAWG-only (`fetchRawgTrendingGames`, a 60-day `-added` window) and IGDB has no trending equivalent, so `/api/home`'s `trending` came back `{movie:6, show:9}`. Vanishing beats erroring, but a rail disappearing with no explanation is indistinguishable from a bug. |
| SM37 | ✅ | a11y | /library · Sync button | At 375px the **"Sync" button is 60×34px** — under the repo's own 44px convention, with no `.tap-44*` class. Same class as SM33. (The 1×1 "Skip to content" link is the standard visually-hidden skip-link pattern — correct, not a finding.) |
| SM34 | 🔵 | env | dev server only | **Not a product bug — a `next dev` (Turbopack) hydration failure.** On a **hard load** of `/library` or `/wishlist`, the `<main>` subtree never hydrates: `Object.keys(main).filter(k=>k.startsWith('__react'))` is `[]` while `body`/`nav` have fibers, `init()`'s effect never runs, the only request is AppNav's `/api/auth/me`, and the SSR'd "Loading…" spinner sits forever with **zero console errors**. Client-side navigation to the same route works. **Ruled out:** this session's `http.ts`/`discoverFeed.ts` changes (reverted to `7c442b8`, reproduces) and stale `.next` (reproduces after `rm -rf .next`). **Production build is fine** — 300 cards, both fetches, `main` hydrated. Deliberately not fixed; discriminator recorded in `smoketest.md`. |

**Held up well:** anon status codes + page titles for all 10 routes, `/dashboard` 308 → `/wishlist`, branded 404, `robots.txt` correct, sitemap 2,538 urls. Gated APIs all 401 (incl. `/api/calendar/popular` **before** validating its `month` param). Insights math reconciles exactly on four independent dimensions (1,635 four ways). **C8/SM21 tab regression fully passes.** `/library` first paint capped at **exactly 300** cards. Item detail: **exactly one `/api/detail`** (the second "detail" hit is `/api/detail/similar` — the 2026-07-30 double-mount fix holds) and one trailer iframe. **Fandex Score composes exactly**: center 67 + Σ13 real contributions 18.6 = 85.6 → 86 displayed, all 14 capped reasons at `contribution: 0`. Mobile 375px: no horizontal overflow, bottom nav 53px.

**The circuit breaker verified against a real outage, not a mock:** `/api/health` reported `openProviderCircuits: {"api.rawg.io": {...}}` throughout, the log showed `provider_circuit_opened` after 3 failures then correct exponential re-open backoff (30 s → 60 s → 120 s), and the compact one-line skip log held across hundreds of skips.

**Not covered, explicitly:** anon *client-side* behaviour (the SM8 Back test, sign-in dialog, anon "You" slot) — anon was cookie-less `curl` only this round. Also not re-run: section F's tag-taxonomy round trip and any live rating write.

### H4 closeout — the two H4.10 findings, both fixed 2026-08-02

- **Anon reachability of `/legal/*` — fixed.** Nils's call: put the links at the bottom of the **sign-in dialog**, exactly where the anonymous nav path terminates. New `LegalLinks.tsx` holds the one list + the SM33 tap-target handling; `LegalFooter` renders it too, so the two cannot drift. **Verified on a genuinely anonymous production build** (`127.0.0.1` is a separate cookie host from `localhost`, so no session — and Nils's own stayed untouched): nav "You" → dialog → "Imprint" → `/legal/en/imprint`, all four links at 44px effective height, single row, zero overlaps. Found and fixed a real bug while verifying: **`AppNav` never unmounts, so the dialog stayed open full-screen at z-index 110 over the page you had just navigated to** — it now closes at the point of navigation (an `onNavigate` prop, not a route-watching effect, since setState-in-effect is an eslint ERROR here).
- **ToS / RAWG password transit — fixed.** Nils's call: add a sentence in EN **and** DE. Wording checked against `src/app/api/auth/rawg/route.ts` first — the password is used once for the RAWG login call and never stored (the old bcrypt hash was removed in S5); only the returned token is kept, encrypted. The sentence also names the alternative: connect one of the other three providers if you would rather Fandex never handled it.

### Other items closed in the same batch

- **`capped` treatment ✅ closed as correct-as-is** (Nils's call). Verified during the 10th sweep that the greying **and** the divider ("NOT COUNTED FOR THIS TITLE — OUTSIDE THE TOP MATCHES THIS ITEM SELECTS") both render, and that `center + Σ(non-capped contributions)` reproduces the headline exactly. It reads as "safely explained" rather than "confusingly excluded", and it is the only thing answering "why is this tag not counted".
- **`data/` went 1,061 MB → 319 MB**, keeping the one pre-migration reference that exercises the widest upgrade span (uv 5 → 11).
- **Backloggd answered:** its ToS says *"You agree to access the Website through the interface we provide"* and there is still no official API — parked on a ToS finding rather than a taste call.
- **The local dev WAL's 48–57 MB** turned out to be a harmless dev-process-lifecycle artifact, fully reclaimed the instant a fresh connection opens (confirmed against a scratchpad copy). No code changed.
- **`next dev` build-dir isolation** (`81493db`) — two concurrent `next dev` processes were corrupting each other's build output.

---

## H3 monetization v1 (built dark) + H4.0/H4.2 closeout — 2026-08-03 — ✅ ALL CLOSED

**The day's shape:** H3's whole v1 was built behind a kill switch, then H4.0's advice came in mid-session ("a standard imprint, nothing special"), which unblocked H4.2 → which unblocked the donations half of H3 to actually go live. Affiliate links stay dark pending program signups, which are parked on Railway.

### H3.4 — affiliate layer (`src/lib/affiliate.ts`, 31 tests)

**Three departures from the scope TASKS.md had carried since 2026-07-18, each forced by something found while building:**

1. **A pure URL-rewriter would have earned nothing.** The scope was "a shared `buildStoreLink()` called from ~5 inline sites". Measured against the live `data/rr.db` first (400 RAWG game links): every store row rendered is Steam 291 · PSN 118 · **GOG 109** · Xbox 86 · Nintendo 76 · App Store 50 · Epic 47 · itch.io 34 · Google Play 34. Only **GOG** is affiliate-capable; Steam has none (TASKS.md already knew this) and the console/mobile storefronts don't either. Meanwhile *every* program H3.4 had chosen — Amazon, GMG, Humble, Fanatical, Eneba, Instant Gaming, Kinguin — appears **zero times** in the data. Hence a second half: `buildBuyLinks()` synthesizes per-title **search** links to the merchants we do have programs with. That's where any revenue comes from; the rewriter only covers the GOG-shaped case. A merchant with a real product row is deduped out of the search list (`decorateItemLinks()`), since a tagged product page beats a search page.
2. **Decoration happens at the two DETAIL boundaries** (`/api/detail/route.ts`, `lib/detail/publicDetail.ts`) — never in `normalize.ts` (would bake tags into stored projections, so changing one tag needs a `PROJECTION_VERSION` bump + full-catalog re-projection — *the exact op that took prod down 2026-07-22*) and never in `mergeLinks()` (hot for facetCache/discovery/libraryAnalysis, renders no links, snapshot-tested). A tag change now takes effect on the next request, free.
3. **Affiliate networks are `{url}` templates in env, not hardcoded builders.** Amazon (`?tag=`) and Humble (`?partner=`) are confirmed query-param programs and are implemented directly; the other five run through networks (Partnerize/Admitad/FlexOffers/MyLead) whose link format is only visible inside an account. **Two placeholders, because networks disagree on encoding:** `{url}` percent-encodes (Partnerize, Impact); `{urlRaw}` substitutes verbatim (**Adtraction — GOG's network — documents a raw url appended last**). Supporting only `{url}` would have made the first program signed up a coin flip between "works" and "silently sends every click to a url the network can't parse". A template with neither placeholder is refused rather than emitted.

**The kill switch is the legal gate as code.** `MONETIZATION_ENABLED` defaults off; with it off, `buildStoreLink` returns its input byte-identical, `buildBuyLinks` returns `[]`, and no commercial markup renders at all. Accepts `1`/`true` only — a typo fails **closed**. Verified in the browser in both states: with it off the item page is byte-identical; with it on, 8 sponsored links, `Ad` marker + `rel="sponsored"` on each, GOG's product row rewritten, **Steam untouched**, disclosure per section.

**Disclosure per `docs/monetization-legal.md` §1's defensible minimum, both halves shipped:** a per-link `Ad` marker (`aria-label="affiliate link"`, never a tooltip-only) *and* a section-level notice, on any block containing affiliate links. Gray-market shops additionally labeled "key reseller" and sorted after the authorized retailers. §5a UWG's "directly apparent from context" carve-out is deliberately not relied on.

**Cookie exemption intact by construction:** every link is a direct outbound `<a href>`; no Fandex-hosted `/out?url=` redirect, no click pixel — which also matches Amazon's own anti-redirect policy. §25 TDDDG unaffected; **still needs the real post-go-live cookie check** in the checklist.

### H3.3 — donations rail (live)

`SupportLink.tsx` is the one component; three surfaces stay in sync: the **footer** (a bordered heart pill *above* the legal row — as a fifth inline entry it read as another legal obligation and vanished), the **sign-in dialog** (so the anonymous path gets it), and the **`/profile` entry list** (last row, the only external one — real `<a target="_blank">` and an external-link glyph, since a chevron promises another page in this app). Live at `https://ko-fi.com/nilsmlynarek` via `NEXT_PUBLIC_SUPPORT_URL`; unset renders nothing anywhere. **Not behind `MONETIZATION_ENABLED`** — a donation link is not a commercial communication under §5 DDG, sets no cookie, needs no label. Plain link only, never Ko-fi's widget (third-party scripts/cookies would break the §25 TDDDG exemption; the CSP would block it anyway). Support-page copy deliberately promises **no tiers, no perks, no paywalled features** — a donation with consideration is a taxable supply *and* a much stronger "commercial use" reading against TMDB's non-commercial-only free tier. **No concrete cost figure** (Nils's call): a number goes stale every time the Railway bill moves.

**Naming churn worth recording:** "Support Fandex" → "Donate" → back to "Support Fandex". Inline in the legal row it collided with the existing "Support" link (the `/legal/*/support` page); once it became a visually distinct pill, the collision was resolved the other way — by renaming the **nav label** to "Contact"/"Kontakt" (the doc's own title is unchanged).

### H3.9 — `docs/monetization-go-live.md`

Ordered pre-flight. **Signup order matters and is now recorded with reasons: GOG first** (only merchant already product-linked; 6% net, 7-day cookie; apply via `affiliate@gog.com` or Adtraction), then Humble → Fanatical → GMG, **Amazon LAST** — applying starts a **180-day / 3-qualifying-sales-from-3-separate-checkouts clock that closes the account if missed**, and Amazon is the only movie/show coverage. Also: **every program reviews the applicant site**, so nothing can be applied for while fandex.org 404s — which is why signups are parked on Railway, not on H4.2.

### H4.0 ✅ + H4.2 ✅ — the Impressum

**H4.0 answered:** a standard imprint suffices, nothing special. **H4.2 written and filled**, DE + EN, zero placeholders: one address block headed with **both** §5 DDG and §18 Abs. 2 MStV (same person, same address — two sections printed it twice), email contact, §36 VSBG statement, content/links/copyright boilerplate. German is the operative version.

**Three deliberate departures from the old H4.2 plan:**
- **No EU ODR/OS-Plattform link.** Shut down **2025-07-20**, Reg. (EU) 524/2013 repealed by Reg. (EU) 2024/3228 — the duty to link it is gone. Any template older than mid-2025 still carries it. **Do not "restore" it.**
- **No VAT section** (Nils). §27a UStG only requires a USt-IdNr. *if one exists*. Bring it back if one is ever issued.
- **Email as the only contact channel**, no phone (Nils). §5 DDG names the email address explicitly; EuGH C-298/07 expects a second route but accepts any channel allowing prompt efficient communication, which `/legal/*/support` describes. Adding a phone number is the easy remedy if challenged.

**Address obfuscation — what it is and isn't.** Nils asked for the address to be unreadable to crawlers after being advised against image/JS rendering; implemented as `ProtectedText.tsx` (base64 in the payload, assembled client-side). **Verified by `curl`: "Konkordiastr", "Mlynarek", "40219", "Düsseldorf" are all absent from the server HTML in both locales**, and not greppable in the JS bundle. It stops naive regex harvesters and nothing else — **any headless-browser scraper defeats it in seconds**. What actually keeps it out of search is `noindex, nofollow, noarchive, nosnippet` (strengthened from bare `noindex`) plus the sitemap exclusion. Once mounted it is real selectable text in an `<address>` — no CSS reversal, no bidi override, no character splitting. **Residual, knowingly accepted: a JS-disabled visitor sees a fallback line pointing at hello@fandex.org instead of the address** — the one genuine §5 DDG exposure. A `<noscript>` fallback was considered and rejected: it would hand the plaintext straight back to the harvesters it's meant to stop.

### Legal-surface infrastructure changes (all four docs)

- **`LegalFooter` now renders on every legal page**, not just `/profile`. Landing on `/legal/en/privacy` from a search result or the sign-in dialog used to be a dead end — which matters more here than ordinary navigation, given the BGH two-click rule and this epic's own anon-reachability trap.
- **`LegalLinks` is locale-aware.** H4.1 hardcoded `/legal/en/…`, invisible while the footer only lived on `/profile`; putting it on the legal pages made it obvious — standing on `/legal/de/imprint`, every footer link threw you back to English. Still no locale *detection*: the caller passes the locale it already knows, everything else keeps defaulting to `en`.
- **Two new `LegalBlock` variants**, both because the enforced CSP rules out `dangerouslySetInnerHTML`: `{ protected }` (client-only text, above) and `{ rich }` (a paragraph mixing text and inline links — added for the Ko-fi link; reusable for privacy/terms).
- **New test guard:** placeholders must be filled in **both** locales or neither. German is the operative imprint, so a filled DE + unfilled EN looks right on the page a regulator reads while leaving `[PLACEHOLDER: street and house number]` live for everyone else.

### ⚠️ The bug that passed every automated check — `react/jsx-no-comment-textnodes` now an ERROR

Wrapping `LegalLinks`' `return ( … )` in a fragment silently moved a long `//` comment block from **JS position** (legal, invisible) into **JSX children position**, where `//` is not a comment — it is a text node. The entire SM33 tap-target note rendered as a visible paragraph in the site footer, on every page carrying it.

**`npx tsc --noEmit` clean · 540 tests passing · `npm run lint` 0 errors · `npm run build` clean.** It is valid JSX. Nils caught it by looking at the page and sending a screenshot.

Fixed, and `react/jsx-no-comment-textnodes` is now an **error** in `eslint.config.mjs` — verified by writing a probe file containing the exact bug and confirming eslint rejects it, then sweeping all of `src` (no other instances). **Second JSX-comment incident here**, after `eslint --fix` destroying three `{/* eslint-disable */}` directives in `AuthOptions.tsx` — both fail silently and only show up in rendered output. → [[jsx-comment-in-children-renders]]

### Measurement note — don't read computed colours mid-transition

Checking the Ko-fi link's contrast in light theme first measured `rgb(200,162,75)` on a light background = **2.14:1**, which looks like a serious a11y failure. It was `transition-colors` animating: the colour was read mid-transition. Measured across two separate calls, the settled value is the correct `#8A6A1E` light-theme accent.

**One real finding from that detour, logged not fixed (pre-existing, app-wide, Nils's call):** `--color-accent` in the `[data-theme="light"]` block measures **4.47:1** on `--color-surface` — marginally under WCAG AA's 4.5:1 for body text, while the token's own comment at `globals.css:166` claims "4.5:1+ as text on light". Affects every `text-accent` on a light background (`not-found.tsx`, Insights, `AppNav` active state), not just this link. `#856619` would clear it and is visually indistinguishable.

### Verification + env

Standing bar held throughout: **540 tests · `npx tsc --noEmit` clean · `npm run lint` 0 errors · `npm run build` clean**, `/legal/[locale]/[doc]` still `ƒ (Dynamic)`. Every browser check ran against the real dev server; two temporary `.env.local` files (fake affiliate creds, then a placeholder Ko-fi url) were used and deleted — neither ever entered the repo. **12 new env vars**, all optional and all `quiet: true` in `config.ts` (a new flag: unset is the *correct* production state for the monetization block, so warning about eleven of them on every boot would be noise pointing the wrong way).

### Archived STATUS.md session digests (2026-07-23 → 2026-08-02)

The nine long-form session narratives that used to head STATUS.md were removed in the same compression pass. Each corresponds to a `.claude/plans/` file and a batch section already archived above or earlier in this file:

- **2026-08-02** — eight open questions closed (this section).
- **2026-08-02** — provider latency isolation + project-hygiene + 10th sweep (this section).
- **2026-08-02** — H4 closeout, H3.8's Path B trigger, WAL investigation, clean 9th sweep (see the 9th-sweep section above).
- **2026-07-31** — shared facet cache, "More like this" rail, TMDB attribution, SM33, 8th sweep.
- **2026-07-30** — Home rails, rotating stats, 4-colour facet palette, item-detail rebuild, unrate, perf audit (`R1`–`R10`).
- **2026-07-30** — H4 legal pages, Discover's browse cache, smoke sweep.
- **2026-07-30** — scoring follow-ups + the type-import tech debt (`F#`).
- **2026-07-29** — tag admin + Fandex Score rework (`T#`), incl. the same-day Spirited Away two-score follow-up.
- **2026-07-28** — calendar sources + global layout order (`L#`), the SM18–SM32 closeout, and the mockup-gap closeout.

## P18 streaming links, boot-time prune, OMDB guard, cache-contraction prep — 2026-08-03 — ✅ ALL CLOSED

Plan: `.claude/plans/2026-08-03-p18-streaming-links-boot-prune-omdb-guard.md`. Executed unattended per `/project-continue-work` while prod stayed down (2026-07-22 outage, unrelated) — nothing here needed a live deployment.

### P18 — closed, and TASKS.md's stated blocker was wrong on both counts

`TASKS.md` had P18 deferred as needing "the JustWatch Content Partner API" plus "a `PROJECTION_VERSION` bump + full-catalog re-projection, the same class of heavy op that blew the Railway compute budget once already." Neither held up:

1. **TMDB already returns a per-region JustWatch `link`** in the same `watch/providers` payload the app already fetches — `project.ts` was discarding it at write time as "an ~87-char JustWatch URL per region that nothing reads." No partner API, no revenue-share deal (declined 2026-07-18 anyway) needed for a region-level "go watch this" link.
2. **A local re-projection genuinely could not have delivered this.** Migration 7's re-projection transforms the STORED blob in place — but the old projection had already stripped `link` before storage, so there was nothing left to recover from a re-projection. The only thing that could restore it was a real TMDB refetch.
3. **The lazy, network-backed self-heal path already existed and was already load-bearing** (`ensureTmdbDetail` / `storeRefreshed` in `enrich.ts`, since H2b): a link whose `projection_version` is behind the current constant refetches on its next detail read and heals permanently. Measured on the dev DB before this session: 36% of `media_links` sat below the current version with zero ill effect. So the "heavy op" framing was importing the wrong lesson from the 2026-07-22 outage — that incident was about writing an unbounded pool of THIN rows on every crawler hit, not about the cost of a version bump per se.

**What shipped:** `project.ts` keeps the region's `link` and records which bucket won (`offerType`) — `PROJECTION_VERSION` → 3. Migration 12 pre-stamps every **non-TMDB** row already at v2 straight to v3 with a single `UPDATE ... WHERE source != 'tmdb' AND projection_version = 2` — a plain integer-column update, no JSON touched, no network — so a bare constant bump wouldn't needlessly refetch IGDB/RAWG/Steam/Trakt (RAWG detail alone costs 4 sub-requests) for a version change that only altered TMDB's shape. TMDB rows heal lazily, one detail view at a time, exactly as H2b already relied on. `normalize.ts`/`merge.ts`/`EnrichedItem` carry the region's `link` + `offerType` through to the client; `LowerSections.tsx`'s "Where to watch" rows are now a direct outbound `<a href>` (no redirect, no pixel — same rule as H3.4's affiliate links) with the mockup's second line ("Stream · included" / "Rent" / "Buy") restored.

**A real bug surfaced and was fixed while wiring this up:** the first `normalize.ts` draft read a stored `region.offerType` field — but a genuine TMDB response never sends that field; only `project.ts`'s own projection synthesizes it. Reading it back that way made `normalize(original) !== normalize(projected)` for every title with any streaming availability (1,698 mismatches on the real catalog, caught by the existing H2a losslessness probe). Fixed by deriving `offerType` structurally in `normalize.ts` too — from which bucket (`flatrate`/`free`/`ads`/`rent`/`buy`) is populated, the same way `project.ts` does — rather than reading a field only the projected side ever writes.

**Verified live**, logged in via `/api/dev/login`: opened *Lock, Stock and Two Smoking Barrels* (a TMDB link at v2 with real DE availability) — first load refetched TMDB, healed the row to v3 (`projection_version` confirmed via direct DB read), and rendered a clickable row to `themoviedb.org/movie/.../watch?locale=DE` with "Stream · included". `/api/detail` latency dropped 1263ms → 558ms on reload (no second TMDB call). Opened *Grand Theft Auto V* (RAWG + IGDB links pre-stamped to v3 by migration 12) while RAWG's circuit breaker was genuinely open in this environment (unrelated timeout) — the game page returned in 88ms with zero RAWG-related log lines tied to that request, confirming the pre-stamp actually prevents a refetch rather than merely being untested.

### Boot-time prune of the browsed tail — default ON

PR13–PR16 stopped the browsed-discover-tail growth at the write side (2026-07-22) but nothing ever reclaimed it going forward between manual `/api/dev/prune` runs. `dbPrune.ts` gained `bootPrune()`, called from `instrumentation.ts`'s `register()` — fire-and-forget (its DB work is deferred one tick past the call via `setImmediate`, so `register()` still returns immediately and Next's boot sequence isn't blocked on a synchronous better-sqlite3 delete loop). Reuses the existing `runPrune()` — same batching, wall-clock budget, and user-row-touched alarm the dev endpoint uses — with conservative settings (`batchSize: 1000`, `budgetMs: 5000`, vs. `runPrune`'s own defaults of 5000/20000) so a routine boot is a blip. Skips under `NODE_ENV=test`/`VITEST`, skips (logged) when free space is under a 300 MB floor or undeterminable, and can be disabled with `PRUNE_ON_BOOT=0`. **Never calls `runVacuum()`** — that stays a deliberate, on-demand `/api/dev/prune` action (VACUUM rewrites the whole file and invalidates the Litestream replica generation).

**Recorded objection, and the real-world result.** The planner flagged that this ships an unattended delete path to a prod nobody could currently observe (deployments paused since 2026-07-22). Nils chose ON-by-default anyway. Verifying it against the real local `data/rr.db` (a routine `npm run dev` boot, not a deliberate prune run) deleted 2,009 legitimately-prunable rows — `user_library`/`user_watchlist` row counts were identical before and after, confirming the safety guard held, and `media_items` dropped from 4,540 to 2,531 exactly as expected. This is the feature working as designed, not an incident, but it's a real, unplanned mutation worth recording plainly rather than glossing over: a boot prune WILL fire the first time it runs against any DB carrying the same accumulated tail, dev or prod.

### `omdbConfigured()` — narrower fix than originally scoped

The originating finding described `omdb.ts` as doing "a bare `process.env.OMDB_API_KEY!` with no guard... making doomed calls rather than short-circuiting" — but `omdbGet()` already had `if (!API_KEY) return EMPTY`, so the unset-key case was already guarded at the point of the fetch. What was missing was the CALLER-side short-circuit `igdbConfigured()`/`traktConfigured()` already provide elsewhere, and an invalid-but-PRESENT key (the actual prod situation per `PLATFORMS.md`) still made a real doomed HTTP call each time — which no purely-local check can prevent without a network round-trip. Added `omdbConfigured(): boolean` mirroring the existing pattern exactly (module-level `const API_KEY`, same as `trakt.ts`'s `CLIENT_ID` — the codebase's real convention, not the lazy-read pattern originally assumed), and guarded `applyOmdbScores()` in `enrich.ts` with it so an unconfigured key skips the call entirely rather than relying on the internal check alone.

### Cache-contraction prep — reading only, tables untouched

Migration 3's "expand-then-contract" for `user_library`/`user_watchlist` never contracted; they're still caches rebuilt from `user_item_state` on every write (`matcher.ts`'s `rebuildCaches`). `DbSizeReport` (`dbSize.ts`) now carries `libRowsWithoutState`/`wishRowsWithoutState` in its cheap (non-`?deep=1`) tier — 0/0 on the dev DB, matching what `dbPrune.ts`'s prune predicate already assumes for one of its four safety clauses. Deliberately reading-only: dropping the tables stays gated on PR17 confirming the same 0/0 on prod, exactly as `dbPrune.ts:14-26` already argues.

### Verification

565 → (T4–T8 added tests along the way) 565 tests passing at commit time, `npx tsc --noEmit` clean, `npm run lint` 0 errors (394 pre-existing `no-explicit-any` warnings, unchanged), `npm run build` not yet re-run this session (dev-server verification only — see the go-live checklist before the next deploy). Migration 12 verified on BOTH apply paths: in-process (vitest) and standalone (`node scripts/migrate.mjs` against a real `VACUUM INTO` copy of `data/rr.db` in the scratchpad, never the live file) — version spread matched exactly: v0/v1 rows untouched, TMDB v2 rows untouched, RAWG/IGDB/Steam/Trakt v2 rows all advanced to v3.

---

## PR17 post-outage verification — 2026-08-12 (steps 1–3; steps 4–5 closed later the same day, see below)

Prod was reachable and stable for this whole session (`uptime` 24,921 s → 25,544 s and climbing monotonically, ~7 h at first contact). That is the first window long enough to settle the questions PR17 had been blocked on since 2026-07-22. The 2026-08-07 session caught a ~32-minute window and got partial readings; these supersede them.

### Step 1 — DB size and row counts (CLOSED, expected values met)

`GET /api/dev/dbsize`, read through Nils's logged-in admin browser (a cookie-less `curl` returns **401**, not the 404 TASKS.md claimed — corrected there).

| Metric | Expected (2026-07-27) | 2026-08-07 | **2026-08-12** |
|---|---|---|---|
| `fileMb` | ≈36.5 | 37.2 | **37.7 → 38.1** |
| `pageCount` | — | 9,512 | **9,741** |
| `freelistCount` | — | 3 | **1** |
| `media_items` | ≈2,012 | 2,141 | **2,267** |
| `media_links` | — | 4,098 | **4,225** |
| `media_external_ids` | — | 4,102 | **4,237** |
| `user_library` | 1,912 | 1,912 | **1,912** |
| `user_watchlist` | 96 | 96 | **96** |
| `user_item_state` | 2,337 | 2,337 | **2,337** |
| `libRowsWithoutState` | 0 | 0 | **0** |
| `wishRowsWithoutState` | 0 | 0 | **0** |

**The old ~2.5 GB inflation is settled, not resurfacing** — 38 MB against a 2,487 MB peak. The performance audit's §B, archived because it could not be measured while prod was down, is answered. `libRowsWithoutState`/`wishRowsWithoutState` at **0/0** means the precondition for ever dropping the `user_library`/`user_watchlist` cache tables is **met** on prod, not just on dev.

### The decisive leak test, re-run and re-confirmed

Row counts alone don't prove a write gate holds; **replaying the traffic that broke it does.** 15 anonymous Googlebot-UA requests across 12 tag pages, 2 person pages and 1 studio page — the exact shape that caused the 2026-07-22 blowup, ~60 titles per page, so ~900 thin rows if the gate were broken:

```
media_items         2267 -> 2267
media_links         4225 -> 4225
media_external_ids  4237 -> 4237
```

**Byte-identical. PR13–PR15's logged-in write gate holds in production.** (`fileMb` 37.7 → 38.1 and `pageCount` 9,741 → 9,742 over the same interval is SQLite file bookkeeping, not row growth — the row counts are what the test turns on.)

That also settles the +126 `media_items` since 2026-08-07: with the gate demonstrably holding under a replayed crawl, it is the owner's own synced/logged-in-browsed rows (`users` = 1, and a logged-in browse writes `browsed=1` by design), not crawler growth.

### Step 2 — the memory ramp is dead (CLOSED)

This is the step that needed hours of uptime; a fresh process cannot prove a plateau, which is why 2026-08-07's ~31-minute window left it PARTIAL. Sampled `/api/health` every 5 minutes across ~7 h of uptime, spanning a deliberate crawl load and 17 facet-payload builds:

| uptime | rss | cgroup `currentMb` | `anonMb` | **`fileMb`** |
|---|---|---|---|---|
| 24,921 | 282 | 389 | 294 | 74 |
| 24,944 | 460 | 569 | 466 | 74 |
| 25,088 | 328 | 446 | 348 | 75 |
| 25,244 | 332 | 450 | 354 | 76 |
| 25,544 | 313 | 378 | 281 | 76 |
| 25,844 | 324 | 379 | 292 | 76 |
| 26,145 | — | — | 292 | **57** |
| 26,445 | — | — | 292 | **25** |

**`fileMb` held flat at 74–76 MB and then FELL to 57 and 25 as the kernel
reclaimed** — a plateau followed by reclaim, not a climb toward 2,000. That is the
proof the 2026-07-22 ramp is dead at the root, and the reclaim half is the
stronger half: it directly demonstrates the memory is reclaimable page cache
rather than anything retained. Page cache is bounded by the file it caches, and
the file is now 38 MB instead of 2.5 GB. `anonMb` falls across the window
(466 → 292) as V8 GCs, against a `limitMb` of 7,629. The plateau, not any single
reading, is the evidence — and this is the first time a window was long enough to
see one.

### Step 3 — sitemap + render (CLOSED, matches 2026-08-07 exactly)

`sitemap.xml` → **2,019** `<url>` entries = 972 movie + 758 game + 282 show + 6 legal + 1 root. The 6 legal are `{en,de}×{privacy,terms,support}` with the **imprint correctly absent**, as the H4 guard requires. `robots.txt` serves real content (no `localhost:3000`), so the SM7 build-vs-runtime-env trap is still fixed. `/` returns 200 in 0.11 s.

### Steps 4–5 — STILL OWED (Railway shell only)

Not reachable in *this* pass (they need the Railway console): `litestream snapshots` and the stale Jul-17 `rr.db.tmp-*` sidecars. **Both ran later the same day — see "PR17 steps 4–5" below, which closes PR17 entirely.**

### WAL high-water: 340.8 MB, static (not a stall)

`walMb` read **340.8 in every sample**, across the crawl load and the facet builds, with `shadowWalMb` small and moving (2.6 → 3.8 MB, vs 129.4 MB on 2026-08-07 — Litestream is shipping and expiring normally). Per the 2026-07-22 correction, a SQLite WAL does not shrink on an ordinary checkpoint; it is reused in place at its high-water mark. **Static under write load means checkpoints ARE landing** — this is a reusable high-water file, not the checkpoint stall that was misdiagnosed once already. It is still ~340 MB of billed volume for a 38 MB DB; `POST /api/dev/prune {"action":"wal-truncate"}` is the safe reclaim (a `busy: 1` reply is expected and normal, not a failure). Not run this session — it is a prod write and needs Nils's admin session.

## The facet-page compute + provider-quota exposure (NEW, still open)

Found while verifying, and **distinct from the row leak PR13–PR16 closed** — that one was about writing unbounded thin ROWS; this is about COMPUTE and third-party quota on read. Re-measured cold on prod 2026-08-12, and it reproduces the 2026-08-07 numbers almost exactly:

| page | 2026-08-07 | **2026-08-12** | warm |
|---|---|---|---|
| `/tag/telepathy` | 59.2 s | **59.8 s** | 0.16 s |
| `/tag/action` | 14.5 s | **12.6 s** | 0.16 s |
| `/tag/sci-fi` | 12.8 s | **11.9 s** | 0.14 s |
| `/tag/comedy` | 6.4 s | **6.9 s** | — |
| `/tag/mystery` | 7.4 s | **5.2 s** | — |
| `/tag/romance` | 5.3 s | **5.1 s** | — |
| `/tag/thriller` | 4.9 s | **4.9 s** | — |

`openProviderCircuits` was `{}` throughout, so **that 59.8 s is genuine render cost, not a dead provider** — the distinction [[provider-latency-isolation]] exists to make. Cause: all three facet routes are `force-dynamic` (no route cache) and `buildPublicFacetDetail` fans out to providers per build (studio = up to 8 TMDB discover calls; tag = TMDB + RAWG + IGDB). `robots.txt` **allows** `/person/` `/tag/` `/studio/`, and the slug surface — every person credited across ~2,000 titles — vastly exceeds any affordable cache, so a crawl sweep runs at a near-100% miss rate. **This is a compute AND a third-party quota exposure: RAWG's free tier is 20k req/mo.** It is exactly the 2026-07-20 lesson ("any NEW public SSR surface will re-run its full cost per crawler hit") still live on the facet pages.

**Not proven to be the original cost driver** — it is live exposure found while verifying something else, and the row leak is separately confirmed fixed.

### Mitigation shipped: the facet payload cache, sized against measured bytes

`_facetPageCache` in `publicFacetDetail.ts`: **TTL 1 h → 24 h**, **`max` 500 → 3,000**. The TTL is the bigger share of the win and costs zero extra bytes; it is safe because `scoringConfigSignature()` is already folded into the cache key, so an admin tag/bundle edit still busts it immediately rather than waiting out the TTL.

`max` was sized against a **real measurement**, not a multiple — `BoundedCache` bounds entry COUNT, not bytes, which is why it was deliberately 500 where the tiny-value caches beside it are 5,000, and a blind 500→5,000 could have added several hundred MB and re-created the very ramp above. Measured `JSON.stringify(payload).length` over 17 real prod payloads via `GET /api/facet` (6 person, 6 tag, 5 studio): min 1,533 B, median ~14,151 B, **p95/max 19,385 B**. Tag and studio payloads cluster tightly at ~14 KB because `FACET_PAGE_SIZE` caps them at 60 items; person payloads run larger (bio + longer filmography). JSON length understates live heap, so budgeting against retained size at a conservative 2.5×: `150,000,000 / (19,385 × 2.5) = 3,094` → **3,000**, ≈145 MB against the Dockerfile's `--max-old-space-size=1536`. The arithmetic is in the code comment so it isn't re-derived. **T4 mitigates this; it does not eliminate it** — the slug surface is still far larger than 3,000 entries, and the key includes page + sort + persist, so one facet can occupy several entries.

Rejected alternatives, recorded so they aren't relitigated: making the facet routes non-`force-dynamic` (re-creates PR14's auth-state caching hazard), and `Disallow`ing the facet paths in `robots.txt` (throws away the P17 SEO surface the pages exist for).

## Non-ASCII person slugs hard-404 — fixed

`personKey()` and `slugify()` both did `.normalize("NFD"/"NFKD")` then stripped combining marks — which does **nothing** for characters that have no canonical decomposition. "ø" (U+00F8) is not "o" + anything and "ß" is not "s" + anything, so NFD left them untouched and the following `[^a-z0-9]` strip **deleted** them:

```
personKey("Lisa Tønne")  ->  "lisa t nne"   (slug /person/lisa-t-nne)
personKey("Łukasz Żal")  ->  "ukasz zal"    (leading letter gone entirely)
```

Because a facet has no database row — `facetUrl.ts` addresses it **by** its normalized key — this is not a cosmetic wart: the page looks the mangled name up against the provider and hard-404s. Verified against the live TMDB API: `lisa t nne` returns 0 results, `lisa tonne` returns 4, including "Lisa Tønne".

Fixed with a transliteration map in a new leaf module `src/lib/translit.ts`, applied **after** the combining-mark strip and **before** the `[^a-z0-9]` strip in `personKey()`, and after `.toLowerCase()` in `slugify()`. `companyKey()` is built on `personKey()` and inherits it. The map covers the scripts that actually appear in credits: Scandinavian (ø æ), Polish (ł), German (ß), Icelandic (þ ð), Vietnamese (đ), Turkish (ı), Maltese (ħ), Sami (ŋ ŧ), French (œ).

Placed in its own zero-import module rather than exported from `facets.ts`: both `facets.ts` (which pulls in `tags.ts`) and `publicUrl.ts` (a leaf imported widely, including by client components) need it, so it sits below both instead of coupling them in either direction.

**`tagKey()` is deliberately excluded, and this is the load-bearing part.** Tag keys are **persisted** — `tag_category_override.tag_key` (84 rows on prod) and `tag_alias.{alias_key,canonical_key}` are keyed by them — so transliterating them would silently orphan those rows. Person and company keys are runtime-only, which is exactly what makes them safe to change. A regression test asserts `tagKey` stays byte-identical, including that stroked letters survive verbatim.

**Proved safe before shipping** by reading `sqlite_master` on the real local `data/rr.db` read-only and checking every column of all 13 tables: the only key-shaped persisted columns are the three `tagKey`-derived ones above. No table stores a person or company key, and no TEXT/JSON column (`user_library.metadata`, `user_identities.metadata`, `media_links.raw_data`, `user_item_state`) carries a facet-key-shaped field. Nothing on disk depends on the old form.

### Verification

**576 tests passing** (565 + 11 new), `npx tsc --noEmit` clean, `npm run lint` **0 errors** (394 pre-existing `no-explicit-any` warnings, unchanged), `npm run build` clean — route table still shows `/legal/[locale]/[doc]`, `robots.txt`, `sitemap.xml` and all three facet routes as `ƒ (Dynamic)`, so the build-vs-runtime-env guard is intact.

### PR17 steps 4–5 — CLOSED 2026-08-12 by a real restore drill

Run through the Railway console. **The restore drill is the part that matters** — it had been "recommended" since June and never done, and it is the only thing that proves a backup is *recoverable* rather than merely *present*. Do it this way again.

```
litestream snapshots  -> s3  18d8221abccc198d  index 12051  10,900,846 B  2026-08-12T09:25:34Z
litestream generations -> lag 6m39s  start 2026-08-12T08:25:37Z  end 2026-08-12T15:55:49Z
litestream restore -o /tmp/restore-test.db  -> RESTORE_OK (snapshot 12051 + WAL 12051..12064)
PRAGMA integrity_check -> ok
```

Restored copy vs live, same container:

| table | restored | live |
|---|---|---|
| `user_library` | **1912** | **1912** |
| `user_watchlist` | **96** | **96** |
| `user_item_state` | **2337** | **2337** |
| `users` | **1** | **1** |
| `user_identities` | **4** | **4** |
| `media_items` `browsed=0` | **1994** | **1994** |
| `media_items` `browsed=1` | 740 | 18 |

Every user table and every *real* catalog row is byte-exact. The single divergence is disposable `browsed=1` thin rows, because the restore point (`maxUpdated` 15:54:57Z) predates that boot's prune (live `maxUpdated` 16:01:26Z) — a ~6.5 min gap matching the reported 6m39s lag exactly. **Backups are proven recoverable.**

**A stated expectation in TASKS.md was wrong and is corrected.** It said to expect a generation *newer* than `18d8221abccc198d`. The generation is **still `18d8221abccc198d`** — and that is the better outcome, not a failure. A *new* generation would mean the replication lineage BROKE and the pre-break history became unreachable; instead the VACUUM was absorbed inside the existing generation, so the lineage has been continuous since 2026-07-21. The `start` timestamp tracking the last boot rather than July is just the configured 24 h retention expiring old segments. **Generalize: for Litestream, generation CONTINUITY is the healthy signal; a new generation ID is the thing to investigate.**

Stale sidecars deleted: `rr.db.tmp-shm` (32 KB) and `rr.db.tmp-wal` (0 B), both Jul 17 17:26. Verified orphans first — their parent `rr.db.tmp` does not exist, and nothing held them open.

### `wal-truncate` cannot reclaim the high-water — a corrected belief

Attempted twice; both returned `busy: 1` with `walMbBefore` 340.8 → `walMbAfter` 340.8. A `wal-probe` (PASSIVE) run between them returned `busy: 0`, `logFrames` 241, `pendingFrames` 241, `pendingMb` 1.

So PASSIVE checkpointing works fine — it is **TRUNCATE specifically** that requires exclusive WAL access, and Litestream's persistent read lock denies it. That lock is exactly what makes the replica trustworthy, so this is designed behaviour, not a fault. But the previous framing of `wal-truncate` as "the safe reclaim" was **half right and misleading**: it is safe, and it reclaims nothing while Litestream is running. Don't keep retrying it, and don't reach for another `action` as a fallback.

The 340.8 MB file holds only ~9–241 frames — a high-water mark, not data. **No action needed:** volume is 4,614 MB with 4,086 MB free (12% used), `hasRoomToVacuum: true`, and Railway bills volumes on provisioned size.


---

# 2026-08-13 — advanced search's Fandex Score (SM43–SM48)

Grep: `SM44 heal budget`, `SM45 facet-fetch`, `SM46 provider AND`, `SM47 steam tags`, `SM48 cross-link`.

| ID | Sev | Area | Finding |
|----|:--:|------|---------|
| SM43 | ✅ **FIXED** (`f625440`) | advanced search | `/api/discover/find` returned `fandexScore: null` for a thin row **without** `fandexPending`, so `PosterCard` never registered with the heal hook and the badge vanished. Wired the flag. |
| SM44 | ✅ **FIXED** (`3c2d0ff`) | `/api/discover/scores` | **The heal loop had no latency budget.** MAX_IDS bounds call COUNT, not duration: with RAWG down (522 in 19.7 s × 3 attempts ≈ 60 s/call) a 24-game batch measured **66.3 s** on one half-open probe, ~3 min on a cold process. Now **4.1 s** for the same shape. Whole-request budget + a per-call cap (≤¼ of it) so one dead provider can't starve a healthy one behind it; a host that times out is written off for the rest of the request. An unhealed id returns **deferred**, not `null` — the client caches null as final, so answering null would have left those cards blank until a reload. → [[provider-latency-isolation]] |
| SM45 | ✅ **FIXED** (`3c283bb`) | `/api/discover/facet-fetch` | **This, not SM44, is what Nils actually saw.** The "More from the databases" half of advanced search — the half a TAG filter lands in — carried **no fandex fields at all**. Measured on prod for his exact query (`deckbuilding` + `tower defense`): 69 results, **0 scored, 0 pending**; 29 with an empty badge slot, 40 silently showing a *community* score in the Fandex slot. SM43 fixed the local `find()` path right beside it. `fandexForPage()` is now the one shared classifier. **Verified live post-deploy:** the `christopher nolan` director facet went 0 → **11 of 19 scored** (Oppenheimer, Tenet, Batman Begins). The tag query went 0 → **1 of 69** — which is the point of follow-up (1) below, not a failure of the fix. |

**⚠️ Read this before trusting SM44's diagnosis.** The T0→T3 timings **confirm the mechanism** (66.3 s → 4.1 s, measured) but **not that it caused the report**: re-run on prod after deploying, `find()` produces **zero** `fandexPending` items across every sort and filter tried, so the heal route wasn't being exercised by advanced search at all. SM44 is a real bug worth fixing on its own merits — it would have bitten the moment the pool went thin — but SM45 is the answer to the question Nils asked.

| SM46 | ✅ **FIXED** (`bcd553d`) | `facet-fetch` · `facetDetail.ts` · `PosterCard` | **Nils's spec for how search should work, implemented.** Three defects in the database half, all visible in one screenshot of a tag search: (a) candidates never entered the catalog — `ExtTitle` dropped the provider payload, so `persistDiscoverItems` refused them and they had no uuid to hang a score on; they now get the browse feed's thin write, and `tower defense`+`strategy` went **0 → 40/40 scored**; (b) tags were ORed while `find()` ANDed them, now ANDed **at the provider** (see below); (c) `PosterCard` fell back to the community `/10` whenever the Fandex Score was null, so a page of un-scoreable results looked like the feature had reverted — now blank once we've asked and come up empty, with the fallback kept only for viewers who were never getting one (anon per D-E, cold start). Plus `BROWSE_BUDGET_MS` on `tmdbJson`/`rawgJson`/the IGDB tag pull: **66.1 s → 6–9 s** with RAWG still down. |

**⚠️ AND must be pushed INTO the provider query — intersecting afterwards does not work, and the numbers are the argument.** Each tag pull is a ~40-row SAMPLE of a tag carrying thousands of titles, so intersecting two samples is empty almost by construction: `deckbuilding` returned 29, `tower defense` returned 40, the intersection **0**. Asking each provider for the conjunction samples FROM the intersection instead (TMDB comma lists in `with_genres`/`with_keywords`, IGDB `&`-joined clauses via the new `discoverIgdbByTags`, RAWG's params **plus a verify pass** against each payload's own `genres[]`/`tags[]`, because RAWG's comma semantics aren't dependable). Verified live: `strategy`+`indie` → Balatro, Factorio. **A source that cannot express the conjunction contributes nothing rather than a wider set** — a partial AND is indistinguishable from a correct one in the results.

| SM47 | ✅ **FIXED** (`1850061`) | `sources/steam.ts` · tag search | **Steam added as the games tag source, and it's the one that actually has the vocabulary.** `Tower Defense` **4,080** games · `Deckbuilding` **4,515** · **both 277** — where TMDB+RAWG+IGDB together return **zero** for that pair. Nils's original query now returns **40 games, 38 scored** (Overdungeon 90, ORX 90, Cartridge Defense 89) in 9.2 s. Uses `IStoreQueryService/Query/v1` with `tagids_must_match`, whose groups AND natively — the exact shape SM46's provider-side AND wants. **⚠️ `filters.tagids` is silently IGNORED: HTTP 200 + the entire 260,878-record catalog for every query, so three different tag combos came back byte-identical and all looked correct.** A test pins the right key. `sort: 2` is measured — of 0–5 it's the only ordering that surfaces real titles. Terms + the trap are written up in [PLATFORMS.md](PLATFORMS.md). |

**⚠️ Correction, recorded because it was asserted before it was checked:** Steam tags were **already** reaching the Fandex Score before SM47. `normalizeSteam` sets `out.tags = d.resolvedTags` and `mergeLinks`' `TAG_SOURCES` already lists `steam`, so they have always flowed through `extractFacets` — verified end-to-end on an item whose only source for the tag `Action` is its Steam blob. The earlier claim ("`facets.ts` only reads Steam's developers/publishers, so the tags never reach the scorer") came from reading the per-source block of `facets.ts` and not the merge path that supplies tags. **The gap was search alone** — those tags existed on the ~495 linked games and nowhere else.

| SM48 | ✅ **FIXED** (`8cb6dc9`, `d0340d5`) | `sources/crossLink.ts` · adapters · backfill | **Games now cross-link to every catalog on ingest, not just on wishlist adds.** Both game adapters opened their enrich hook with `if (kind !== "wishlist") return`, so nothing anyone *played* was ever cross-linked — 473 of 1,090 games had no Steam link, i.e. no Steam tags. They were also half-copies (RAWG's fetched Steam, Steam's fetched RAWG, neither touched IGDB). One shared `crossLinkGame` now runs for both kinds, safe on every item because an already-linked source is skipped before any network call, bounded by `crossLinkBudget` (30 searches/pass) and unable to throw (a throw inside ingest reads as a failed PULL → prune deletes the library). Backfill run locally: **Steam 617→858, IGDB 102→957**; games missing Steam 473→232 (the rest genuinely aren't on Steam), missing IGDB 988→133. **Local `deckbuilding` search 7 → 21 items; `deckbuilding`+`tower defense` 0 → 1 (Ratropolis).** RAWG's 349 deliberately not run — RAWG is down. |

**⚠️ Two traps this turned up, both fixed:**

1. **A sweep driven off "what's still missing" never terminates.** 232 games are genuinely not on Steam, so they stay missing however often they're searched — `remaining` would sit at 232 forever while every batch re-searched the same misses. `runCrossLinkBatch` resumes from a **stable id cursor** that advances past hits *and* misses. Pinned by a test that drives a full sweep with every provider returning null.
2. **The backfill over-reported, and only arithmetic caught it.** It claimed 249 Steam links while the table grew by **241** (IGDB: 875 vs 855). A `(source, source_id)` pair is unique catalog-wide, so when another row already claims that appid the link stays there and ours gains nothing — `linkSourceToItem` returns the item it *actually* attached to, and that return value was being ignored. Now compared, with a `cross_link_claimed_elsewhere` log. **~28 local games are in that state** (duplicate catalog rows competing for one store page); resolving those duplicates is a separate question.


## Smoke test 2026-08-12 11th run (archived 2026-08-14)

## Smoke test — 2026-08-12 (11th run) ✅ all five triaged and closed

Scope: anon (sandbox pane) + logged-in (Nils's Chrome, real prod session) against production, hours after ~3 weeks of unreleased work finally deployed. **RAWG was genuinely down throughout** (`api.rawg.io` 522 in 19.6 s, breaker open) — which made this the second-ever free test of the degraded games paths. Severity: 🟠 fix soon · 🟡 minor · 🔵 nice-to-have.

**All five triaged and closed the same session (2026-08-12).** Four fixed in code; **SM39 deliberately NOT changed** — see its row.

| ID | Sev | Type | Area | Finding (with repro) |
|----|:--:|:--:|------|----------------------|
| SM38 | ✅ **FIXED** | seo/ux | Home · Discover · facet pages | **The anonymous public surface has ZERO clickable items.** Home renders 30 posters, Discover 80 titles, `/person/christopher-nolan` 30 posters — each with **0** `a[href^="/movie/\|/game/\|/show/"]` and 0 `role="button"` cards. Logged in, the same components render 300 real links on `/library`. Item pages are healthy standalone (200, `index, follow`) and DO link **out** to 9 person + 8 tag pages — so the internal link graph is one-directional: **items → facets, facets ↛ items**. Effects: an anon visitor cannot open a single item from the two main browse pages, and a crawler entering any facet page dead-ends. AGENTS.md records the accepted PR13–15 trade-off as "*fewer* clickable titles"; on Home it is now zero, which is a different bargain than the one signed off. Repro (anon): load `/`, `document.querySelectorAll('a[href^="/movie/"],a[href^="/game/"],a[href^="/show/"]').length` → 0. **FIX:** the anon branches of `persistDiscoverBatch` and `buildPublicFacetDetail` returned an empty uuid map; they now call the existing read-only `lookupExistingUuids` (a plain SELECT, exported for this). A comment in `publicFacetDetail.ts` had rejected exactly this — "no lookup-only fallback… on purpose", to keep the branch a flat write-or-don't for verifiability — but that verifiability is cheaper to get from a test than from the entire public link graph. **Verified on a real catalog (prod build, genuinely anon via `127.0.0.1:3100`):** Discover 0 → **32** links, `/tag/action` **40**, `/studio/a24` **26**, `/person/christopher-nolan` **13**, Home **14**; items with no row correctly stay inert. **The gate still holds byte-identically** — a 10-request Googlebot crawl across every affected surface left `media_items`/`media_links`/`media_external_ids` at 2531/4147/4158 unchanged. New test pins both halves together. |
| SM39 | ✅ **FIXED 2026-08-14** | data/ux | Fandex Score badge | **The score rendered far outside 0–100 on prod** (min −362.3 · p10 −74 · median 93.4 · p90 301.1 · max 557.4; The Godfather **−59**). Root cause was prod's hand-tuned gain constants, not the formula → the SM39 section below. Clamping was and remains the wrong fix: `fandexScore.test.ts:239` pins the unbounded range, `:280` pins additivity past 100. |
| SM40 | ✅ **FIXED** | ui | 404 boundary | Every 404 (`/totally-unknown-path`, garbage item uuid, unknown person, unknown tag) correctly returns **HTTP 404 with the branded body**, but `<title>` is the ROOT title "Fandex — your index of every game, movie & show" instead of a not-found title. SM26 fixed titles across all real routes; the 404 boundary was missed. **FIX:** `not-found.tsx` now exports `metadata` with a bare `title: "Page not found"` (bare because the root layout's `template: "%s · Fandex"` appends the suffix — spelling it out yielded "Page not found · Fandex · Fandex") plus `robots: { index: false }`. Verified across all three 404 paths; real route titles unaffected. |
| SM41 | ✅ **FIXED** | ui | `/profile` | "Support Fandex" renders **twice** — once in the link grid ("Help cover the running costs") and again in the `LegalLinks` footer directly below. **FIX:** `LegalLinks`/`LegalFooter` gained `showSupport` (default **true**, so the sign-in dialog and legal pages are untouched) and `/profile` passes `false` — it keeps the grid row, which has a hint line the footer copy lacks. Verified the default still renders exactly one ko-fi link on `/legal/en/privacy` and `/legal/de/imprint`. |
| SM42 | ✅ **FIXED** | plan | Plan staleness (B block) | `/api/settings` GET → **405** (not the 401 the plan expects) and `POST /api/discover` → **405** (GET-only now). Not product bugs, but the plan's anon-401 probe for `/api/settings` therefore verifies nothing — checklist items 10–11 rewritten in `smoketest.md`: use `/api/library` + `/api/insights` as the anon-401 probes, and note that `POST /api/watchlist` returning **401** (not 400) on junk is correct — auth is checked before validation. |

**Held up well (verified live, anon + authed):** every route title correct on hard load — **SM26's `/settings` and `/discover` title bugs are fixed**; `/dashboard` → 308 → `/wishlist`; the imprint serves `noindex, nofollow, noarchive, nosnippet` and stays out of the 2,019-URL sitemap; `robots.txt` serves real content (SM7 still fixed). **SM8 back-button passes** — anon `/discover` → Calendar → `/` gives `history.length` **+1, not +2**, and Back returns to `/discover`. **SM19's render cap holds exactly at 300 cards / 6,539 DOM nodes** (was 2,014 / 44.5k). **13d passes fully** — the Wishlist tab sets `?tab=wishlist` while `location.pathname` stays `/library`, `h1` → "Wishlist", `document.title` deliberately unchanged, header count tracks the tab ("SAVED · 96", matching `user_watchlist`=96 in the DB). Library default sort is "Recently added" (13b). **Insights reconciles exactly** — type tiles 913+233+447 = **1593** = "Rated items", and the rating histogram sums to **1593** too. Mobile 375px: one visible nav (375×53), slots 75×52, **no horizontal overflow**. Console: only the known SM6 401 noise. **All three Ko-fi surfaces live** (support page, sign-in dialog, `/profile`) as direct outbound `<a href>`, no Fandex-hosted redirect.

**The RAWG-outage findings are the valuable half — all three 2026-08-02 single-source bugs are FIXED and now verified under a real outage** (the exact condition that exposed them): `/api/discover` browse returned 40 igdb + 40 tmdb; **`?section=games&page=2` (the load-more path, SM35) returned 40 igdb rather than `[]`**; **`/api/home` served 17 igdb games (SM36)**; and the breaker did its job — `/api/home` answered in **0.12 s** instead of the 60 s-per-call the pre-breaker code cost. Not covered: `/api/calendar/popular` is auth-gated (401 anon) and wasn't reachable in the anon pass.

**Verified NOT a bug:** `/library`'s "All · 2007" vs Insights' "1914 in library" — the All tab is the library ∪ wishlist union (1914 + 96 − 3 overlapping = 2007); the two figures measure different sets.

---


## Facet-page compute + provider-quota exposure — CLOSED 2026-08-13

Moved out of TASKS.md 2026-08-14. Distinct from the row leak PR13–PR16 closed —
that was unbounded thin ROW WRITES; this was COMPUTE and third-party quota on
READ.

Measured cold on prod (2026-08-12, reproducing 08-07 almost exactly):
`/tag/telepathy` **59.8 s**, `/tag/action` 12.6 s, `/tag/sci-fi` 11.9 s,
`/tag/comedy` 6.9 s, `/tag/mystery` 5.2 s, `/tag/romance` 5.1 s,
`/tag/thriller` 4.9 s; warm repeats 0.13–0.16 s.

Cause: all three facet routes are `force-dynamic` and `buildPublicFacetDetail`
fans out per build (studio = up to 8 TMDB discover calls; tag = TMDB + RAWG +
IGDB). `robots.txt` allows `/person/ /tag/ /studio/` and the slug surface (every
person across ~2,000 titles) vastly exceeds any affordable cache → near-100%
miss rate under a crawl sweep. **RAWG's free tier is 20k req/mo.**

**⚠️ THE HEADLINE NUMBER WAS WRONG.** A read-only probe
(`scripts/probe-facet-cost.ts`) measured a cold render per kind:
`tag/telepathy` **60,259 ms** (99% fan-out, 643 ms local),
`person/christopher nolan` **64 ms**, `company/a24` **159 ms**. Of tag's 250,746
ms of provider *work*, **234,409 ms (93%) was 12 calls to `api.rawg.io`
returning Cloudflare 522s at ~19.5 s each**, breaker open; TMDB's 9 calls
totalled 726 ms. So "facet pages render in 59.8 s" was a dead provider, not
inherent cost — the same error AGENTS.md records twice (perf §A; the 58 s
Discover load blamed on the pool cache for days). **Do not re-justify cache work
with the 60 s figure.**

The fix that survived measurement is a **persisted L2** (`facet_page_cache` in
SQLite, `src/lib/facetCacheStore.ts`), because the real exposure is third-party
quota — one tag build can spend 12 RAWG calls against a 20k req/mo free tier,
and a crawl over the long tail is what burns it. Verified on the real DB across
a **full server restart** (exactly what the in-memory cache cannot survive):
`/tag/western` **63.17 s → 0.092 s**, `/tag/history` 59.35 s → 0.017 s,
`/studio/pixar` 0.43 s → 0.013 s, with **zero provider calls** on the second
pass and the anon write gate byte-identical (2531/4147/4158).

**Superseded — the in-memory-only mitigation (2026-08-12):** `_facetPageCache`
TTL 1 h → 24 h (`scoringConfigSignature()` is in the key so admin edits still
bust it immediately) and `max` 500 → 3,000, sized against 17 measured prod
payloads (p95 19,385 B) at a 2.5× heap factor against a 150 MB budget ≈ 145 MB.
Rejected: dropping `force-dynamic` (re-creates PR14's auth-state caching hazard)
and `Disallow`ing the facets (throws away the P17 SEO surface).

**Reassess only if** a crawl sweep shows the 24 h TTL is too short, or if RAWG's
latency stops masking the true steady-state tag cost.

## Home progress module ("Up next"), 2026-08-16

Nils, same session as MB14: drop Home's three counters (library / wishlist /
rated) and put a carousel of "the episode I need to watch next" in that slot,
ordered after the rotating highlight panels, under a rail header like
"Recommended for you".

**One filter, one sort** (`src/lib/upNext.ts`). The filter is the only one there
is: the episode immediately before it is marked watched. Nothing is excluded for
being old.

The sort is the interesting half. **A watch and a release are dated events on one
timeline**, and an entry sits at its LATEST event —
`eventAt = max(preceding episode's watched_at, this episode's release date)` —
newest first, capped at 10. Nils's own example: you finish a Pluribus episode on
Jan 1, a new Andor episode drops Jan 2, you finish a One Piece episode on Jan 3 →
One Piece, Andor, Pluribus. Tick Pluribus on Jan 4 and it stamps a *new* event,
so it jumps to the front: Pluribus, One Piece, Andor.

**⚠️ The first cut of this shipped the same two dates as a 30-day recency FILTER,
and that was wrong.** Nils corrected it within the hour. The dates are right; the
mechanism wasn't. As a filter they silently *hid* a show rather than ranking it,
there is no honest cutoff to pick, and the cap is what bounds the rail anyway.
Worth remembering as a shape: when a rule reads "only show X if it's recent", ask
whether the requirement is actually "rank recent things higher".

Two behaviours that are deliberate, not gaps:

- **A show you have never ticked never appears.** S1E1 has no preceding episode
  to satisfy, so this is strictly *continue* watching, not *start* watching.
- **It fills the earliest GAP**, not the episode after the highest watched. With
  1, 2 and 5 seen, next up is 3.
- **An unaired episode never appears.** A future release date would otherwise
  sort straight to the front, and you can't tick something that isn't out.
- A `watched_at` of NULL (Trakt can omit `last_watched_at`) simply doesn't
  compete for the event date; the release wins by default, and an entry with
  neither date sorts last rather than being dropped.

**Catalog coverage is a three-state test, and the third state only matters
because release is a sort input.** `coverage()` returns `missing` when the stored
rows can't answer at all — including when the next season exists in the season
list but its episodes were never fetched, which is what makes the rollover work
(otherwise someone sitting on a season finale looks finished). It returns
`stale` when the rows *can* answer but the season LIST is older than the catalog
TTL: a show whose new season dropped since then would answer "covered" forever
and could never reach the front of the rail. `missing` heals before `stale`,
since only the former blocks an entry outright.

**Bounded heal, and this is the load-bearing bit.** MB14 fills `show_episodes`
lazily on a detail view — but the Trakt pull writes watch state for shows nobody
has ever opened here, so this path can be the first thing that needs a given
show's episode list. Healing all of them at once would put an unbounded provider
fan-out on the heaviest page in the app, which is exactly the 2026-08-02 latency
shape. So: **3 shows per request, most-recently-watched first, 4 s budget**, each
heal permanent for a week. A large Trakt history converges over a few Home loads.
For the same reason it is `/api/progress`, a **separate route and island** — not
folded into `/api/home`, where it would sit in front of the three public rails.

**Not a second writer.** The card's tick posts to `/api/episodes`, which already
owns the push-to-Trakt-then-write ordering; a second writer for the same state is
how the two would drift. After a successful tick the rail **refetches** rather
than splicing, because ticking may promote the same show's next episode into the
rail and only the server can decide that.

Card anatomy is `<HighlightPanel>`'s verbatim — accent mono eyebrow → serif
headline → mono detail — mapped to episode number (`S.02 E.04`) → show title →
episode title, so the module reads as part of the band it replaced rather than a
fourth panel style.

**The tick box is EMPTY at rest — no check, not even a hover hint.** The first
cut revealed the check on hover as an affordance, and Nils read the screenshots
as "the carousel is showing episodes I've already watched". He was right to:
every card here is unwatched by definition, so a check on a resting card can
only mean the wrong thing. Drawing one is worse than having no hint at all.

A tick therefore has exactly one meaning, and plays out in three beats:
**the check fills in** (accent, the same watched tick `<EpisodeTracker>` draws,
so the two surfaces agree) → **a 260 ms hold**, so a local-only write still shows
you the check you just made → **the card fades and shrinks out** over
`duration-slow` on `ease-accelerate`, the design system's exit curve. Then it is
spliced out LOCALLY before the refetch, not after: `/api/progress` may heal a
show's catalog from TMDB, so waiting for it would leave an invisible card
holding its column open. On a refused write the check is taken back and the card
stays — `/api/episodes` pushes to Trakt before writing, so a refusal means
nothing was recorded anywhere and the episode genuinely is still up next.

Two things measured rather than eyeballed, both worth knowing:
`getComputedStyle(card).transitionDuration` reads **0.32s** with the accelerate
cubic-bezier (AGENTS.md's third `@theme` trap: a wrong namespace prefix emits no
rule at all and the token still resolves, so the computed value on a real element
is the only proof) — and **Tailwind v4's `scale-*` sets the standalone `scale`
property, not `transform`**, so checking `transform` reads `none` and looks like
a broken animation when it is working.

`<Rail>` gained one prop (`colsClass`) so the wider text card could reuse the
same header, chevrons and scroll behaviour instead of a second scroller.

Also removed with the strip: `/api/home`'s `libraryTotal`/`wishlistTotal`/
`ratedTotal`, which dropped a COUNT query and that route's only direct
`getLibraryFacetAnalysis` call. `stats` stays — a non-null value is what tells
the page the viewer is signed in.

Verified in the browser pane against a seeded account reproducing Nils's example
plus a show untouched for two years: the order is One Piece → Andor → Pluribus →
Long Abandoned, and ticking Pluribus re-orders live to Pluribus → One Piece →
Andor with the card advancing to the next episode. The two-year-old show still
*appears*, ranked last — that is the recency-filter correction, visible. 733 tests.

### Follow-up the same day: the rail rendering nothing is FOUR different states

Shipped to prod, Nils synced Trakt, the rail stayed blank, and from a phone there
was no way to tell which of these it was:

1. nothing has ever written `user_episode_state` (the table is new and empty)
2. Trakt's library pull is **failing** — and `syncProvider` logs that to
   `sync_log` and returns normally, so the UI never showed it
3. watch state exists but the bounded heal hasn't fetched those episode lists yet
4. you are genuinely caught up

The original component returned `null` for all four ("nothing to continue is the
normal state for a new account"). That reads fine on a mature account and is
useless on the day a feature ships — it is indistinguishable from *not shipped*.

Fixed by making the app diagnose itself rather than by adding a console recipe:

- **`upNextStatus()`** returns the counts that separate the four — provider
  connected, episode rows, shows tracked, shows awaiting catalog, and the last
  `trakt-library` / `trakt-episodes` `sync_log` rows. Computed independently of
  `buildUpNext` so a thrown heal can't take the explanation down with the rail.
- **The episode reconcile now writes its own `sync_log` row** (`trakt-episodes`,
  `item_count` = attaches, shows/detaches in `status`). Without it, "the pull ran
  and carried no episodes" and "the pull never ran" are the same silent nothing.
- **The empty state is one line plus a Sync Trakt button**, ordered
  most-actionable first, and it never claims success it can't see: a failed
  library pull reports the failure and its message, not "no data yet".

All six states were rendered and read back in the browser pane before shipping.

**What the diagnostic then reported: "no watched episodes on Trakt."** The
library pull succeeded; the episode reconcile attached zero. The adapter code is
correct, so the variable is the RESPONSE SHAPE — and this environment cannot
reach a real Trakt account to look at one.

So the pull now **verifies the assumption at run time instead of betting on it a
second time.** `getTraktWatchedShows` reads the `extended=full` response and, if
NOT ONE entry carries a `seasons` array, fetches the plain list (documented to
carry them) and grafts the seasons on by trakt id. One extra paginated call only
when the assumption is actually wrong, none when it holds, and it still throws
like every other pull.

Alongside it, the `trakt-episodes` log row now records the SHAPE of what the
pull carried, not just what was written — `shows` / `withEpisodes` / `episodes`
/ `attached` / `detached` — because three unrelated failures all end in "0
episodes" and only these separate them:

| reading | meaning |
|---|---|
| `shows=0` | Trakt reported no WATCHED shows at all — they may be in the collection or watchlist instead, which is not a bug |
| `shows>0 withEpisodes=0` | shows came back carrying no seasons — the `extended=full` case the fallback now handles |
| `episodes>0 attached=0` | we already had all of it |

The empty state prints that line verbatim under the sentence. Showing a raw
counter string to a user is normally wrong; here the user IS the person
debugging it, from a phone, with no console.

**Then the second report: the ITEM PAGE showed no progress section either.** That
is the bigger clue, and it pointed at the same mistake made twice. The item
page's section reads `show_seasons` and TMDB — it does not touch watch history
at all, so every show should at least list its seasons. It rendered `null` when
the list came back empty, which hid *no TMDB link* / *open circuit* / *TMDB
returned nothing* behind a blank page **on every show at once**.

So `episodeCatalogDiagnostic()` now reports `tmdbLinked` / `seasonsStored` /
`episodesStored` / `tmdbCircuitOpen` / `lastError`, `/api/episodes` returns it
**only when the season list is empty**, and the section prints one line instead
of nothing. Verified live: a bogus key reads *"Couldn't load episodes from TMDB
— TMDB error: 403 /tv/83867"*; a show with no TMDB link reads *"No TMDB link for
this show yet."*

A test caught a real bug in that: the recorded error is module-level, so a show
that failed once and later succeeded kept reporting the stale failure for the
whole TTL — worse than saying nothing. A successful fill now clears it.

**Then Nils asked the right question: "you should fetch the user-tracked data
from Trakt and TMDB depending on what the user has connected — I only use
Trakt."** Half of that was already true and half exposed a real gap, and the
distinction is worth keeping:

| question | source |
|---|---|
| what have you WATCHED | **Trakt, only.** Nothing else declares `capabilities.episodes.read`, and TMDB has no watched concept at all |
| what episodes EXIST | shared metadata — **both** can answer, and it needs its own source |

The second row is the gap. `/sync/watched/shows` returns only the episodes you
HAVE seen; it can never say season 2 has twelve, so "3 of 12" and "what's next"
both need a full list. That list came only from TMDB — so a show with no TMDB
link rendered a blank section **on a show Trakt knows everything about**.

Fixed by making Trakt a catalog source too:
`/shows/:id/seasons?extended=full,episodes` returns every season with its
episodes in ONE public call (client-id, no user token — it is catalog metadata,
not anyone's history). TMDB stays preferred when linked, for stills, overviews
and per-season granularity; Trakt is the fallback and, for a Trakt-only show,
the only source. Verified live: the route now reaches `/shows/155/seasons` for a
show with no TMDB link, where before it asked nobody.

**Where it stands at end of session: shipped, and NOT working.** Every surface
renders and every path is tested, but prod measured
**`shows=280 withEpisodes=0 episodes=0 attached=0`** — `/sync/watched/shows`
returns 280 watched shows and not one carries an episode. The adapter reads
`seasons[].episodes[]`, which is the documented shape, so the RESPONSE is the
variable and no session here can reach a real Trakt account to see one.

`GET /api/dev/trakt-shape` (admin-gated, shape-only — counts and key names, no
titles/ids/token) runs `?extended=full` and the plain call side by side. The
comparison is the whole answer:

- `withExtended` empty + `plain` non-empty → **`extended=full` suppresses
  seasons.** One-line fix: the fallback already in `getTraktWatchedShows` tests
  `Array.isArray`, which an *empty* array passes, so it never fires — it should
  test for a non-empty one.
- **both** empty → the account has no per-episode history at that endpoint at
  all. That is a design question, not a bug; the next candidate source is
  `/sync/history?type=episodes`.

**The process lesson, which cost more than the bug.** Four deploys went to
inference — reasoning from Trakt's docs about a response no session here can
fetch — before one went to *looking*. When a hypothesis is about the shape of
data you cannot see, a shape probe is the FIRST move, not the fifth. It was
cheap to build and would have answered this two hours earlier.

**⚠️ THE PATTERN, TWICE IN ONE DAY.** Both surfaces of this feature rendered
`null` when they had nothing, and both times that turned an ordinary
diagnosable problem into "the feature doesn't work" with no way to tell why.
`return null` on an empty state is not a neutral default — it is a decision to
discard the only evidence anyone will get. If a component can be empty for more
than one reason, it must be able to say which, BEFORE it ships.

**The general lesson** — a module that renders `null` when empty needs to know
WHY it is empty before it ships, not after. The cost of getting that wrong is
paid entirely by the person who can't open a console.

## MB14 — per-episode show tracking + two-way Trakt sync, 2026-08-16

Shipped the one large item left in the mobile-testing batch. Seasons collapsed
with an `n/total` count, expand for the episode list, one tick to mark a whole
season; state syncs both ways with Trakt.

**Schema — migration 15.** `show_seasons` + `show_episodes` (catalog, shared) and
`user_episode_state` (personal). Three things about it are load-bearing:

- The owning column is literally named **`user_id`**, because `deleteAccount()`
  finds its targets by reading `sqlite_master` for that exact name. `owner_id`
  would have made GDPR erasure skip a user's entire watch history with the whole
  suite still green. The mirror rule holds for the two catalog tables — they must
  never gain a `user_id`, or erasure would start deleting shared metadata.
- **Absence means "not watched".** There is no `watched = 0` row, so the table
  stays proportional to what someone actually watched rather than to the catalog.
- **`sources` is a JSON array**, mirroring `user_library.platform_sources`. That
  is what makes the Trakt prune honest: it detaches only the rows Trakt is
  responsible for, and a purely local tick survives it. Only the last source
  removed deletes the row — the same shape as `removeLibrarySource`.

**⚠️ `dbPrune.ts`'s `PRUNABLE_WHERE` gained a fourth clause the same session, and
that was not optional.** Ticking episodes writes NONE of the three tables the
predicate named, so a show you tracked without ever rating or saving it stays
`browsed = 1` — and the boot prune is default-ON in prod. Without the clause the
next deploy would have cascaded that watch history away. The rule this restates:
**any new table referencing `media_items` belongs in that predicate.**

**Catalog fill is lazy, P18's precedent.** `ensureShowSeasons` (one `/tv/{id}`
call, on first view) and `ensureSeasonEpisodes` (one `/tv/{id}/season/{n}`, on
first expand), both cached for a week. Note *why* the season list isn't read from
the stored blob: `project.ts`'s keep-list drops `seasons`, so recovering it
locally would need a `PROJECTION_VERSION` bump plus a full-catalog re-projection
— the op that took prod down once. Two small calls are far cheaper. Both ensure*
functions **degrade rather than throw** on a TMDB outage (nothing on that path
drives a prune); the Trakt pull is the opposite case and keeps throwing.

**Pull costs no extra request.** `/sync/watched/shows` already nests
`seasons[].episodes[]` — the existing library pull was throwing that data away.
Carrying it on `PulledItem.episodes` means the prune invariant transfers for
free: if the pull throws, no episode data reaches the reconcile either.
`reconcileProviderEpisodes` runs inside `syncProvider`'s `try`, after the pull,
so an outage is a no-op rather than a wiped history — pinned by a test that
fails if it is ever moved out.

**The `undefined` / `[]` distinction is the whole safety argument.** A movie
carries no `episodes` key ("this pull says nothing"); a watched show carries `[]`
("this pull is authoritative and none are watched"). Conflating them is how an
empty pull would prune a history. `capabilities.episodes.read` is the declarative
gate — a provider that doesn't report episodes is never read as evidence.

**Push is one request per batch.** `/sync/history` takes a nested
shows → seasons → episodes body, so a 24-episode season is one call, not 24
against a rate-limited API where a mid-batch 429 leaves a half-written history.
Note the asymmetry with the existing movie/show helpers: a bare `{ ids }` at the
top level marks the ENTIRE show watched; the `seasons` array is what scopes it.

**`/api/episodes` pushes BEFORE it writes**, deliberately. Writing first would
leave a tick Trakt never accepted looking permanent until the next sync silently
pruned it. Pushing first means a refusal surfaces as a 502 the client rolls its
optimistic state back on, and nothing local is ever attributed to a provider that
didn't take it.

**Verified on both apply paths against a real pre-upgrade database** — a
`git worktree` at the previous commit built a prod-shaped file (1,200 catalog
rows, 200 library / 114 watchlist / 314 item_state, at `user_version` 14), then
`node scripts/migrate.mjs` upgraded a copy: `user_version` 15, `integrity_check`
ok, 0 `foreign_key_check` violations, all three user-row counts unchanged,
re-running a clean no-op. Green vitest proves nothing here — every DB test starts
fresh. Also driven end-to-end in the browser pane at 375×812 with a dev-login
session and a pre-seeded catalog (no TMDB key needed once the rows are fresh):
expand → lazy fetch, tick an episode, tick a whole season, survives a reload,
**exactly one** `<EpisodeTracker>` in the DOM. The doubled `/api/episodes` GET in
dev is React StrictMode — `/api/detail` and `/api/detail/similar` double too.

Quality bar at the end: **713 tests** · tsc clean · lint 0 errors · build clean ·
`npm audit` 0 vulnerabilities.


### The fix (2026-08-16, same day) — `/sync/watched/shows` never had episodes

Shipped attaching zero episodes on prod (`shows=280 withEpisodes=0 episodes=0`). Four deploys
inferred a cause; the fifth added `/api/dev/trakt-shape` and stopped inferring. Against the live
account it is unambiguous:

| call | entries | `seasons` |
|---|---|---|
| `?extended=full` | 280 | **absent 280**, nonEmpty 0 |
| plain, paginated | 280 | **absent 280**, nonEmpty 0 |
| plain, unpaginated | **100** of 280 | absent — and it capped silently, so the endpoint IS paginated |

`seasons` is **absent**, not empty — on every entry, in every variant. Trakt documents it as
returned by default (only `?extended=noseasons` suppresses it). It is not. So the run-time
fallback added on deploy four, which grafted seasons from the plain call, was reading a second
empty well.

**Why the quality bar never caught it.** The unit test asserting the graft worked *passed* — it
mocked the response shape the docs implied. tsc, lint, 750 tests and `next build` were green
through all four deploys. **A mocked test of an assumed provider shape proves only that you were
consistent with yourself.** The generalised rule is now in `AGENTS.md`: measure a provider's
response before building on it, and when an integration returns nothing, probe the payload before
theorising about the code.

**The replacement.** The same probe measured both candidates, and both work:

- **`/sync/history/episodes`** — BULK, so it drops into the existing sync architecture unchanged
  and keeps Home's "Up next" rail fed. An EVENT log: one entry per play, so `episodeHistoryByShow()`
  dedupes on (season, episode) keeping the latest `watched_at`, and still drops season 0. It rides in
  the same `Promise.all` as the rest of `pullLibrary` deliberately — it feeds a prune, so its failure
  must reach `syncProvider`'s catch before anything is deleted.
- **`/shows/{id}/progress/watched`** — per-show, kept documented for where one show's exact state
  matters. ⚠️ It lists EVERY aired episode, so **only `completed: true` counts**; reading presence
  would mark a whole show watched on sight, and the inverse mistake would delete real history.

**Verified on the very account that measured zero:**

```
before   shows=280 withEpisodes=0   episodes=0     attached=0
after    shows=280 withEpisodes=280 episodes=12318 attached=12318
```

Item page reads real per-season progress (13 Reasons Why 13/13 across four seasons); Home's rail
renders `Silo S3E6` and `SABIKUI BISCO S2E1`. The season catalog still heals lazily at 2–3 shows
per request, so the rail fills as the app is used rather than all at once.

The three tests that encoded the wrong shape were replaced with tests of the real one, plus
dedupe / malformed-entry / throw-on-partial coverage. 757 pass. → [[trakt-episode-endpoints]]

## MB — mobile testing batch, 2026-08-14 (Nils, 15 notes): the 13 shipped

Nils tested the app on his phone and sent 15 notes; 13 shipped the same day. Two
remained open (MB7, MB14) and stay in TASKS.md. Verification throughout was the
in-app browser pane at 375×812 with touch emulation — **a Claude session has no
access to the physical device**, so anything genuinely touch-only (long-press
feel, swipe inertia) still wants an eyeball on real hardware.

- **MB1** — nav slot "Library" → **"Wishlist"** + Bookmark glyph. It already
  hrefed `/wishlist`; only the label and the icon lied about the destination.
  `match()` still covers `/library` so the tab strip keeps the slot lit.
- **MB2** — **auto-hiding list header** (`lib/useHideOnScroll.ts`). `SubBar`
  retracts past 64px of scroll-down and returns on ANY upward flick. The two
  thresholds are deliberately asymmetric (4px up vs 8px down): an upward flick
  IS the request to see the controls again, and making it symmetric is what
  makes these headers feel stubborn. Verified `top: 0 → −159` and back on a 50px
  scroll up.
- **MB3** — settings connected-accounts overflow: the action group couldn't
  wrap, so Disconnect ran off the card at 375px. Verified right edge 282 vs card
  351, no document x-overflow.
- **MB4** — **the rate popover was clipped by the carousel.** `<Rail>`'s
  `overflow-x-auto` establishes a clipping box on BOTH axes, so no z-index could
  have saved an `absolute` popover. `StarPicker` now portals to `document.body`
  and positions off the trigger's viewport rect, flipping above near the bottom
  edge. **The outside-click handler had to learn about the portal** — the picker
  is no longer a descendant of `rootRef`, so the old `contains()` check would
  have closed it on every star tap.
- **MB5** — **card explainer on long-press, in a bottom sheet.** A touch tap
  synthesises `mouseenter`, which started PosterCard's 350ms hover-intent timer
  — so touching a quick-action button popped the tooltip as a side effect.
  Hover-intent is now gated on `(hover: hover)` (a width breakpoint gets a
  touchscreen laptop wrong in both directions); touch gets a 500ms press that
  opens the same content in `<Sheet>`. Details that matter: >10px of travel
  cancels the press (both axes — rails scroll horizontally); a `longPressed` ref
  swallows the click touch fires after pointerup, or the sheet opens and the
  card navigates away underneath it; `onContextMenu` is suppressed or the
  browser's own long-press menu races ours. Tooltip's content was split out as
  `<TooltipBody>` so the popover and the sheet cannot drift.
- **MB6** — **Insights facet rows had no tap feedback.** Two distinct misses: no
  PRESS state (all feedback was `hover:`, which a phone does not have) and no
  PENDING state (facet pages are `force-dynamic`). Fixed with `active:` +
  `touch-manipulation` + `ui/NavPendingBar` on Next 16's `useLinkStatus`.
  Verified across all 86 facet links; the bar lights ~120ms after the tap.
- **MB8** — **a calendar day's releases open in a carousel below the month**,
  replacing the "+N more" popover/sheet. Below rather than over is the point:
  the popover covered the following week and the sheet covered everything. The
  open day is tracked as `yyyy-MM-dd`, **not a Date** — two Dates for the same
  day are never `===`, so the `selected` check would silently never match.
- **MB9** — **the recommended rail barely rotated.** Three compounding causes,
  none a bug alone: `keepTop = 3` pinned most of a phone-visible rail,
  `pickWeighted` bias 4 was steeply front-loaded, and the seed moved once per
  UTC day. **THE LESSON: re-seeding does not produce turnover** — independent
  draws from a front-loaded ranking overlap heavily however good the RNG is.
  Turnover is now structural (`rotateRailFresh`): one weighted hand per 6-hour
  epoch, dealt round-robin (not in contiguous blocks — those would hand slot 0
  the best titles and slot 3 the dregs) into disjoint shares. Measured on the
  real feed: **47 distinct titles over 5 periods, was ~15.** A rejected design is
  recorded in the code because it looks obviously right: "exclude what the
  previous slot drew" needs unbounded recursion, and its own unit test caught the
  truncated version still repeating 3 of 15.
- **MB10** — **store links render as brand marks**, not `name →` chips. The old
  chips were tinted by the SOURCE the link was derived from, so an IGDB-sourced
  Steam link rendered in IGDB's purple. Marks come from `simple-icons` but are
  EXTRACTED AT BUILD TIME into `src/lib/brandMarks.ts`
  (`scripts/gen-brand-marks.mjs`) — the package holds 3,453 icons and we need 11.
  RAWG and "Official site" have no mark and keep a visible text label.
- **MB11** — **"More like this" tops up from the provider** when the local
  catalog is too thin. NOT the diagnosis it looked like: the route already
  returned Troy and Ulysses for The Odyssey, and `SimilarRail` hides a rail under
  three items. TMDB `/recommendations` then `/similar` (behavioural first — it is
  better where it has data and empty for exactly the obscure titles that needed
  fixing), IGDB `similar_games` for games, behind a persisted cache because this
  is a public surface. **Anon write gate verified: 4 Googlebot-UA requests
  including ones where the top-up fired changed
  `media_items`/`media_links`/`media_external_ids` by ZERO.**
- **MB12** — **"Where to watch" always renders for movies/shows**, saying either
  "not released yet" or "not available in your region" instead of the section
  silently vanishing. Games keep the gate; Links is their equivalent.
- **MB13** — **the mobile hero IS the gallery**: a native scroll-snap carousel
  with dots, replacing a lead-image hero plus a separate gallery further down.
  **The part worth keeping:** hiding the desktop gallery with `hidden lg:block`
  was NOT enough — at 375px, inside a `display:none` subtree, it still downloaded
  ALL 14 of its images, and `loading="lazy"` does not help (Chrome fetches lazy
  images in a display:none container). The reverse held too. Both trees are now
  gated on `useMediaQuery`, and **3 images load where 22 did**. AGENTS.md's "CSS
  visibility is not conditional rendering" in its image-bandwidth form rather
  than the double-mount form.
- **MB15** — **"Fandex says I own Gothic 1 Remake on Steam."** The data was right
  and the page was misleading: the badge said a bare "✓ Owned" naming no source,
  directly above "Your wishlists → Steam @Ramses · View on Steam →". Ownership
  came from **RAWG** (`user_item_state.source='rawg'`); Steam reports nothing for
  that item. Fixed by carrying `libraryStatusSources` — the library row's OWN
  sources, deliberately not the `platformSources` union, which folds in the
  watchlist and would answer "Steam" for an item Steam merely wishlists.

**Also found while measuring, spawned separately — ✅ FIXED the same day, see
"Motion tokens" below.**

**And a pre-existing bug the hero work surfaced:** the item page's desktop-only
text "Back" button had been rendering on MOBILE since 038fc9e (2026-07-29).
`buttonClasses()` hard-codes `inline-flex` and appends the caller's classes after
it, but **Tailwind resolves competing utilities by the order rules land in the
stylesheet, not by their order in the class attribute** — so `hidden
lg:inline-flex` lost. `buttonClasses` now drops its own display utility when the
caller brought an unprefixed one.

## Motion tokens — `duration-*` generated no CSS for three weeks ✅ 2026-08-14

Spun out of the MB batch above, where it was found while measuring something
else. `duration-base|fast|slow` were used ~28 times across 10 files and matched
**no utility at all**, so every one of them ran at Tailwind's built-in **150ms**
instead of the design's 80/120/200/320ms, from 2026-07-23 (H1.6a, when the
tokens were added) to 2026-08-14.

**Root cause — a wrong namespace prefix, not a missing namespace.** Tailwind v4's
`duration-*` utility resolves its named values from **`--transition-duration-*`**;
the tokens were declared `--duration-*`. Read it out of Tailwind rather than
inferring it from the utility name — several don't match:

```bash
grep -o '"duration",[^;]\{0,300\}' node_modules/tailwindcss/dist/lib.js
# → valueThemeKeys:["--transition-duration"]
```

**Fix: rename the four tokens.** All 28 short-name call sites then worked
untouched — no `@utility` shims and no rewrite to `duration-[var(--…)]`, both of
which were considered and are strictly more code. The three arbitrary-value
workarounds added earlier that day (`SubBar`, `ui/NavPendingBar`, `item/DetailHero`)
were reverted to the short names, and `ui/Sheet`'s hardcoded
`ease-[cubic-bezier(0,0,0,1)]` became `ease-decelerate`.

**Two corrections to the original report, both of which shrank the work:**

- **`--ease-*` was never broken** — that IS the v4 namespace (where the built-in
  `--ease-in`/`--ease-out`/`--ease-in-out` live). It emitted nothing only because
  no source file used it. The four "call sites" the grep found were the
  declarations themselves.
- **The `document.styleSheets` walk that found the bug gives a false negative.**
  It still reported zero matching rules against the *fully fixed* stylesheet:
  Chrome gives every `CSSStyleRule` an empty `.cssRules` (CSS nesting), so the
  natural recursion — `if (r.cssRules) { walk(r.cssRules); continue }` — skips
  every leaf rule. Test `selectorText` first; recurse only when
  `r.cssRules.length > 0`.

**Verified** by fetching the stylesheet and measuring live elements: `.duration-base`
→ 0.2s (186 nodes on `/`), `.duration-fast` → 0.12s (13 nodes on `/calendar`),
`.duration-slow` → 0.32s, `.ease-decelerate` → `cubic-bezier(0,0,0,1)`; all four
rules also present in the production stylesheet after `npm run build`.
Tailwind is scan-based, so a token with no call site has no rule, and a class
injected at runtime was never scanned and can't be tested that way.

**A tail that surprised the session:** prod's stylesheet came back with SIX rules,
not the four the local build produced — `duration-instant` and `ease-standard`
appeared even though nothing in `src/` uses them. Cause: `@import "tailwindcss"`
carries no `@source` scope, so the scanner walks the whole project (minus
gitignored paths) and extracts candidates from **markdown prose** — writing the
class names into `AGENTS.md` and this file generated the rules. ~200 bytes, and
the tokens are real, so it was left alone. But: don't read "the rule exists in
prod" as proof a component uses it, and expect documentation to move the CSS
output. Scoping the scanner with `@source "./src"` would stop it and is a
deliberate build change nobody has needed yet.

**Why nothing caught it:** `tsc` clean, `npm run lint` 0 errors, 677 tests green,
`next build` clean — an unrecognized utility class is not an error in any tool in
this stack. And `getComputedStyle(…).getPropertyValue('--duration-base')` returned
`.2s` throughout, so the *existing* AGENTS.md tree-shaking check reported "healthy".
Third `@theme` trap in `globals.css`, different mechanism from the other two →
AGENTS.md, [[tailwind-theme-tree-shaking]].


---

## Archived 2026-08-17 — sections closed out of TASKS.md

Moved verbatim from TASKS.md when they closed, per the doc-map convention. Grep, don't read.

## SM39 — the Fandex Score range ✅ root cause fixed 2026-08-14; one design call left

**Finding 1 — ✅ FIXED 2026-08-14. Prod's two gain constants were the whole of SM39.** `GET /api/dev/scoring` showed a **hand-tuned** config (`K_up 30 · K_down 20 · C 2 · director 4`), not a stale default. Feeding it back through the real library (`node scripts/probe-score-range.mjs data/rr.db --config <the GET response>`) reproduced SM39 almost exactly: **min −359 · p10 −71 · median 133 · p90 305 · max 556, 77.1% outside** vs SM39's −362.3 / −74 / 93.4 / 301.1 / 557.4. Fixed by fitting **only the gains** — 30/20 → **2.5/4**, every taste decision untouched → 0.9% outside. Note the fitted pair is `K_down > K_up`: the center sits at 66.8, so there are 33 points of room above against 66.8 below, and a symmetric pair cannot fit that. The save also stripped the vestigial `perCategoryCap` (zod `z.object` drops unknown keys).

**The trap that made local and prod diverge silently, worth knowing before touching any scoring default:** migration 9 seeds `scoring_config` with `INSERT OR IGNORE` (`migrations.ts:298`) and `getScoringConfig()` merges `{...DEFAULT, ...stored}` — **the stored blob wins**. A recalibrated default never reaches a database that already has a row. `tag_category` is seeded the same way. (The same merge is what lets a NEW knob ship with no migration — see the franchise section below.)

**Finding 2 — ✅ CLOSED 2026-08-17: the range is a TARGET, not a rule. Nothing to fix.** Nils's call, and the reasoning is worth keeping: *exceeding 100 is rare and makes an item stand out — it promotes the score rather than making it unbelievable.* So `ip` stays at 3, the gains stay, top-N stays, and `docs/fandex-score.md` §1 now says so in the design doc rather than implying a range the formula was deliberately un-clamped from. **Do not re-tune this, and do not re-file the overflow as a bug.** The measurements below are kept only so the options aren't re-derived.

**The measurement, for the record — re-measured against PROD's real config: 3.3% outside, not ~1%.** The old figure assumed `ip: 1.3`; prod runs **`ip: 3`**, which widened the tails a lot. `node scripts/probe-score-range.mjs data/rr.db --config <prod response>` on the real 1,922-item library:

| config | min | p10 | median | p90 | max | <0 | >100 | outside |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| **A · prod as it runs today** | −23 | 40 | 72 | 89 | 115 | 8 | 55 | **3.3%** |
| B · gains fitted (2 / 4.3) | −30 | 38 | 71 | 85 | 106 | 9 | 4 | 0.7% |
| C · C=5 + fitted gains | −42 | 37 | 71 | 85 | 106 | 10 | 10 | 1.1% |
| **E · top-N 3/2/2/1, gains unchanged** | **2** | 47 | 70 | 83 | **103** | **0** | 2 | **0.1%** |

**E is the standout and it is not the one the old note predicted.** It is the only row with *no negative scores at all* (min 2, max 103), and it needs no gain change — just tighter top-N. Its cost is the documented one: a thinner breakdown (fewer facets listed per item) and a narrower spread (p10–p90 of 36 points vs today's 49).

Three honest options, still your call: **(a) tighten top-N to 3/2/2/1** → 0.1% outside, no negatives; **(b) drop `ip` 3 → ~2**, which attacks the actual cause rather than the symptom (it alone moves 721 items by up to ±24); **(c) relabel** — `FandexScoreBadge` makes no 0–100 claim itself, printing a bare integer coloured against `center ± 10`, which reads correctly at any scale, and the 0–100 target lives only in `docs/fandex-score.md` §1.

⚠️ Both probes above ran against the LOCAL `data/rr.db` with prod's config imported. Local has more franchise attachments than prod did (584 vs 407 found by the Wikidata sweep), so the `ip` effect here is, if anything, slightly overstated — though the 70 suggestions applied to prod on 2026-08-17 have narrowed that gap.

---

## Franchise / IP as a scoring factor ✅ BUILT 2026-08-14 · needs a deploy + your weight call

A fourth facet kind (`ip`) fed by TMDB `belongs_to_collection` + IGDB `franchises`, both already in stored `raw_data`. Full design → [docs/fandex-score.md](docs/fandex-score.md) §3.6. Measured on the real library: **516 of 1,903 scored items move** (Metal Gear Solid +5.2, LOTR +5.0, The Last of Us +4.7, Transformers −8.0).

**No migration and no prod config edit needed** — `getScoringConfig()` merges `{...DEFAULT, ...stored}`, so prod's existing row picks up `roleWeights.ip: 1.3` and `topIps: 1` from the defaults the moment the code deploys. Verified against the real local row, which predates both.

**The editor shipped 2026-08-14** (`0a1ee54`) — `/dev/scoring` → Taxonomy → **Franchises**. Migration 13 adds `ip_alias` (bundling, mirrors `tag_alias`) and `item_ip_override` (attach/detach one item). Verified on both apply paths against a copy of the real DB. Design + the resolution-point reasoning → [docs/fandex-score.md](docs/fandex-score.md) §3.6.

**⚠️ The numbers this section used to quote were WRONG — prod was never read.** Live `GET /api/dev/scoring` on 2026-08-17 says **`ip: 3`** (not "the default 1.3") and **`director: 2`** (not 4), with `priorStrength: 2`, `K_up 2.5 / K_down 4`. The `ip` weight had already been tuned. This is the third time the "read `/api/dev/scoring` before theorising" rule has paid — the stored blob wins over any default, so a doc quoting defaults is quoting fiction.

**Done 2026-08-17 (on prod):**
1. ✅ **Bundled `metal gear solid` into `metal gear`.** Prod had 4 + 3 items, deduping to 5 — the two were double-attached. Canonical is `metal gear`: it is the series, Metal Gear Solid is a sub-series inside it.
   - **Two of the five members were wrong and were removed**: *PlayStation All-Stars Battle Royale* and *Super Smash Bros. Ultimate*, crossover fighters where Snake/Raiden guest-appear. Both were collecting the **full franchise deviation (+15.6 each at `ip: 3`)** — i.e. being credited with a Metal Gear rating for a cameo. Re-attach by hand if you disagree. Metal Gear is now Snake Eater, Delta, Ground Zeroes, Phantom Pain.
2. ✅ **Applied 70 of 71 title-match suggestions.** (Prod had **71**, not the 31 quoted here — that was the local count.) Overwhelmingly genuine: GTA III/V/San Andreas/Vice City → Grand Theft Auto, the five Back to the Future episodes, Half-Life 2's episodes, Elder Scrolls, System Shock, Sam & Max, The Last of Us Part I + Remastered. Stored `source: manual`, so a Wikidata re-sweep cannot undo them.
   - ⬜ **One deliberately skipped: the GAME `Journey` → `Journey Collection`.** That collection is a **1-item *movie*** collection — a name collision, not a franchise. Attach it only if you actually want the game folded into a film collection.
3. ✅ **`ip` is live at 3 and that is aggressive — measured.** `node scripts/probe-ip-impact.mjs data/rr.db --config <prod response>`: **721 of 1,904 items move**, swinging up to **±24 points** (Metal Gear Solid V +15.6 → 115; LOTR +15.0 → 108; Transformers: Age of Extinction −24.1 → −23). It is the main driver of finding 2 below. Lowering it to ~2 is the single biggest lever if you want the range back.
4. ⬜ **Optional gain re-fit** — see the measured table in the SM39 section; the honest options changed now that prod's real config is known.

**✅ Wikidata shipped 2026-08-14** (`313a830`) — **the shows gap is closed.** `POST /api/dev/scoring/wikidata` (admin, bounded + resumable, repeat until `remaining` is 0). On the local catalog: 2,295 items asked, **584 found, 605 attachments — 321 games, 165 movies, 98 shows.** Star Wars now spans 11 movies + 6 shows (The Mandalorian, Andor, Obi-Wan Kenobi…), plus links no TMDB collection has: Better Call Saul → Breaking Bad, Puss in Boots → Shrek.

- ⬜ **Run it against prod** — same shape as `/api/dev/crosslink`; prod's catalog is untouched. Repeat `POST {"maxItems":150}` until `remaining` is 0 (~15 calls).
- **Property per medium, both measured — don't "simplify" to one.** Films/shows: IMDb `P345` → **`P8345`** (P179 there also returns sub-series like "Star Wars original trilogy"). Games: Steam `P1733` → **`P179`** (P8345 is absent on games entirely).
- **Labels need `en,mul,en-gb`.** Plain `"en"` returns bare QIDs for the Half-Life/Portal/Fallout/Last of Us series — they carry `mul` labels. Anything still QID-shaped is dropped.
- **A wikidata write never overwrites a `manual` one** (`item_ip_override.source`, enforced in the upsert's WHERE) — otherwise a re-sweep would undo your corrections.
- **Measured dead ends, don't re-check:** TMDB keywords carry franchise names on 2 of 387 show payloads; TMDB has no collection concept for series.

---

## Drop the `user_library` / `user_watchlist` cache tables ✅ DONE 2026-08-17 (migration 16)

**They are now VIEWS over `user_item_state`, not tables.** Migration 3's expand-then-contract finally contracted. `rebuildCaches` is deleted; the drift that was audited on every boot for a year is no longer absent but *impossible*, because there is nothing separate left to drift.

**Why views rather than rewriting the ~18 read sites:** it puts the correctness of every rating, status and review in two SQL definitions instead of eighteen queries — and, decisively, it makes the swap *provable* by diffing view output against the real stored rows. It is also cheaply reversible: `user_item_state` still holds everything, so a wrong view is one `CREATE VIEW` from correct, never a restore.

**Verification that actually counts (both apply paths, real data):**
- `node scripts/verify-cache-views.mjs data/rr.db` — view output vs the real tables, column by column: **byte-exact on all 2,017 rows**, `added_at` included, at zero tolerance.
- `node scripts/rehearse-cache-view-migration.mjs data/rr.db` — runs the **standalone** `scripts/migrate.mjs` against a prod-shaped copy and diffs pre-migration table vs post-migration view. Clean, idempotent on a second run, every other table's row count unchanged.
- Live: `/api/library` 1,922 items with ratings intact (incl. averaged 6.5), `/api/calendar` 95, `/insights` renders 1,671 rated / 1,922 in library / 6.7 average.

**⚠️ Three things a future session must not relearn the hard way:**
1. **A code-only rollback does NOT work.** Old code calls `rebuildCaches`, which issues INSERT/UPDATE/DELETE against a view — SQLite refuses ("cannot modify … because it is a view") and every library write fails. Rolling back means recreating the tables from the views too; the two-statement recipe is in migration 16's comment.
2. **Never index these names again.** `CREATE TABLE IF NOT EXISTS` over a view is a silent no-op, but `CREATE INDEX IF NOT EXISTS` over one **throws**. `db.ts`'s schema block re-runs before migrations on *every* boot and used to carry exactly those two index statements — left in, this migration would have applied cleanly and then stopped the app from starting on the next restart. They moved into migration 3 (the only thing still needing real tables, for its backfill); `cacheViews.test.ts` guards it at the source level.
3. **The wishlist view orders its JSON by `source` and the library view by `rowid`, deliberately.** `rebuildCaches` never named an order, so SQLite picked one per query — the wishlist's `SELECT source` is covered by the UNIQUE index (alphabetical), the library's five-column select is not (rowid order). Both are baked into years of stored JSON. Measured, not inferred.

Also retired with it: `dbSize.ts`'s `libRowsWithoutState` / `wishRowsWithoutState`, which did their job (0/0 on prod is what unblocked this) and can now only ever read 0. `dbPrune.ts`'s `PRUNABLE_WHERE` drops its two view clauses — provably redundant now, since a view row cannot exist without the `user_item_state` row it derives from — and keeps the hedge as a *measurement* (`wouldHaveLost*`, which must stay 0).

---

## 2026-08-13 — advanced search's Fandex Score (SM43–SM48) ✅ CLOSED

Six fixes, all shipped and verified on prod: the heal loop's latency budget (SM44, 66.3 s → 4.1 s),
the database half of search having no score fields (SM45 — the actual cause of the report), that half
rebuilt to Nils's spec with provider-side AND (SM46), Steam added as the games tag source (SM47), and
games cross-linked to every catalog on ingest plus a backfill (SM48). Full write-ups + the five traps
they turned up → [archive](docs/archive/history.md), grep `SM44 heal budget`.

**Still open here — your call:**

0. **PROD IS NOT BACKFILLED.** The script drains a local DB; prod's catalog is on the Railway volume. `POST /api/dev/crosslink` (admin-gated, 25 items / 20 s per request, returns a cursor) is the way in — **not yet run**. Until it is, prod fills organically at 30 cross-links per sync pass (~16 syncs). RAWG's pass should wait for RAWG to come back.

1. **`deckbuilding` + `tower defense` returns 0 from TMDB/RAWG/IGDB** — genuinely, not as a bug: IGDB has no game carrying both terms and RAWG is down. **Steam now covers it (277 games), so the query works.** Still worth re-running once RAWG is back; if RAWG stays empty, suspect a slug mismatch (`rawgTagSlug("deckbuilding")` → `deckbuilding`, while RAWG's tag may be `deck-building`) — there is no alias layer between our tag keys and a provider's vocabulary.
2. ✅ **Games' thin rows are mostly RAWG-only — FIXED on prod 2026-08-17.** Your call was to fix the root cause by cross-linking IGDB rather than fall back to a depressed number, and that is what ran: **319 games visited, 263 linked (82%), IGDB coverage `needing` 357 → 61.** No script needed in the end — `POST /api/dev/crosslink {"source":"igdb","maxItems":25}` already supports IGDB and is cursor-driven, so `scripts/backfill-game-detail.ts` stays unused.
   - Prod's remaining game-link gaps: **rawg 168** (untouched — RAWG has been down all day, timeouts + open circuit), **steam 111**, **igdb 61**. The steam and igdb figures are *visited-and-unlinkable*, not pending work — those titles simply aren't in those catalogs.
   - ⚠️ The route ignores an unrecognised `dryRun` key, so `{"dryRun":true}` **still writes**. Found by passing it and watching `needing` drop by 5. Don't trust it as a preview.
   - Practical note for a future long sweep: each 25-item batch takes ~15–20 s against IGDB's rate limit, and a browser-console loop dies at the 45 s CDP timeout. Kick the loop off as a detached async function writing progress to `window`, then poll that — the whole 319-item drain ran in one go that way.
3. **Progressive reveal is built but only half-observed.** `DiscoverPageClient.runSearch` paints local `find()` results first and folds `webItems` in when they land ("Show local results immediately" is the existing comment), the empty state is gated on `!webLoading` so an intermediate never reads as "No results", and there's a "Pulling more from the databases…" affordance. The database half still arrives as ONE batch, not a trickle — with AND that is unavoidable for tags (the conjunction is one query), so "slowly fills" is now local-then-external, at 6–9 s rather than 66 s.
4. ✅ **The shimmer/blank-state eyeball happened 2026-08-17 — and it found a real bug, now fixed.** Discover's empty state was rendering **"No results for X" for ~300 ms before the search had even started**, on every fresh query.
   - **Root cause:** the search is debounced 300 ms, and `searchLoading` is only set *inside* `runSearch` — i.e. after the debounce fires. The empty state was gated on `!searchLoading && !webLoading`, and in that window **all three flags are false while `combined` is empty**. The existing guard covers the WEB phase, which is exactly why this survived: the hole is strictly *before* the search begins.
   - **Fix:** a `searchedQ` state stamped when results land; the empty state additionally requires `searchedQ === q.trim()`. Verified both directions in the browser — no premature "No results" inside the debounce window, and a genuinely empty query still shows "No results for …" correctly.
   - ⚠️ **Two measurement traps that nearly produced a wrong conclusion**, worth carrying: item links are `/movie|/show|/game/<id>/<slug>`, **not** `/item/...`, so a `a[href*="/item"]` selector silently counts 0 every time; and **the browser pane throttles timers to ~1/2s when it isn't displayed**, so a 30 ms sampling loop yields ~6 frames in 14 s. Fine-grained UI timing cannot be sampled that way — confirm the mechanism in the code instead.

**Also found — ✅ FIXED 2026-08-17.** Standalone `node` couldn't import `src/lib/http.ts`: `ProviderUnavailableError`'s constructor used TypeScript **parameter properties**, which Node's strip-only type removal rejects (`ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`), so any `scripts/*.mjs` reaching a provider path died on import. Same class as AGENTS.md's `import type` rule — **type-stripping erases, it never emits**, and a parameter property has to generate an assignment. Fields are now declared and assigned explicitly; verified by importing `http.ts` through `alias-hooks.mjs` and constructing the error with `host`/`retryInMs` intact.

---


---

## Archived 2026-08-17 (session close) — the mobile batch and the legal TODOs

Moved verbatim from TASKS.md on completion, per the doc-map convention. Grep, don't read.

## Legal pages: the two false `TODO(...)` strings are FIXED; `TODO(H4.3)` still renders

⚠️ **These are not code comments.** They sit inside `body:` arrays in `src/lib/legal/content/{de,en}/*.ts`, so anything written there **renders as visible prose on the live legal pages**. Worth remembering before adding another marker — STATUS.md's "the legal surface is CLOSED and filled" was overstating it.

✅ **Rewritten 2026-08-17 (Nils approved), both locales:**
1. **`privacy.ts`** claimed *"Fandex does not publish a postal address yet — pending legal advice on how to satisfy that without publishing a home address."* The approved Imprint publishes one, so the policy contradicted the imprint a click away. Now: *"The controller's full postal address is published in the Imprint, which forms part of this notice."*
2. **`terms.ts`** gated the paid-tier placeholders on *"a separate decision (H3.8) that hasn't been made."* H3.8 is approved. The sections stay correctly **inactive** (no paid tier exists) but no longer claim an undecided dependency — they now take effect only "if and when such an offering is actually launched and announced here."

✅ **`TODO(H4.3)` FIXED 2026-08-17 too** — no `TODO(...)` string renders on any legal page now. The transfer paragraph was replaced by a per-case breakdown rather than one blanket claim: metadata-only providers (IGDB always; TMDB/RAWG while unconnected) receive **no personal data at all**, so there is nothing to base a transfer on; connected accounts go to an account the user already holds, at their instruction, under Art. 49(1)(a); and the two actual processors — **Railway** (hosting) and **Cloudflare** (DNS + mailbox) — are **EU–US DPF self-certified with the EU SCCs as a documented fallback**, verified against their published DPAs and stamped "checked August 2026" since certifications can be withdrawn. The supervisory-authority sentence now states the Art. 77 right correctly (the user's OWN country's authority — it need not be German), which is both more useful and needs no address.

---

## MB — mobile testing batch, 2026-08-14 (Nils, 15 notes) 🟡 1 of 15 open

**14 of 15 shipped** (13 on 2026-08-14, MB14 on 2026-08-16 — fixed and verified the same day) — full write-ups → [archive](docs/archive/history.md), grep `MB — mobile testing batch`. Four findings there are worth reading before touching related code: **re-seeding does not produce turnover** (MB9), **`display:none` does not stop images downloading** (MB13), **Tailwind resolves competing utilities by stylesheet order, not class-attribute order** (the `buttonClasses` bug MB13 surfaced), and — spun out and **fixed the same day** — **a wrong `@theme` namespace prefix generates no rule at all**, which ran ~28 motion call sites at 150ms for three weeks with the whole quality bar green (grep `Motion tokens`).

**⚠️ Standing limitation: a Claude session has no access to Nils's phone.** Verification is the browser pane at 375×812 with touch emulation. That covers a lot — it caught the hidden-image downloads and proved the long-press gestures — but it provably cannot see MB7.

- **MB7** ✅ **FIXED 2026-08-17. Root cause was horizontal overflow on Insights — nothing was wrong with the nav.** The mobile batch is now **15 of 15**.

  **The chain, measured at 375×812.** Insights rendered ~470px of content in a 375px viewport, so Chrome applied **shrink-to-fit** (`visualViewport.scale` 0.80). Zooming out inflates the **layout** viewport to 812/0.8 ≈ **1017** while the **visual** viewport stays 812. The mobile bar is `fixed bottom-0`, so it pinned itself to 1017 — **~205px below the visible area**. One page's horizontal overflow was zooming the viewport out from under a fixed element.

  **⚠️ The earlier investigation had the number and misread it.** It recorded the nav's `top` as **965 in an 812-tall viewport** and concluded "unchanged across a 1500px scroll → fine". It was unchanged *and* off-screen the whole time: the check asked whether the value MOVED, never whether it was VISIBLE. **When measuring a fixed element, compare its `bottom` against `visualViewport.height` — not against its own earlier value.**

  **What unlocked it:** Nils confirming it reproduces in **normal mobile Chrome**, not only the installed PWA. That revived the dynamic-viewport theory the original note had ruled out *precisely because* it looked PWA-only — standalone mode has no URL bar, so the toolbar explanation seemed dead. Shrink-to-fit happens in both.

  **FIVE overflow sources, all one class of bug** — a flex/grid item defaults to `min-width: auto` and refuses to shrink below its own content:
  1. the decade histogram in `InsightsView` (14 columns needing ~28px each) → `min-w-0` + `overflow-x-auto`;
  2. the "You rate higher/lower" divergence cards (410px) → `min-w-0`;
  3. `FacetSection`'s filter row (`w-44` input + stepper + toggle ≈ 380px) → `flex-wrap`;
  4. **the "How you rate" histogram in `Histogram.tsx`** — 19 half-point buckets each held open by a count label ("310", "383") → `min-w-0`;
  5. **`StatBar`'s label** — it already had `truncate`, which **does nothing inside a flex row without `min-w-0`**: the span kept contributing the full width of names like "Sony Interactive Entertainment", growing its facet card past the viewport → `min-w-0` on the span, plus `min-w-0` on the card.

  **⚠️ The first fix shipped incomplete, and the method is the lesson.** 1–3 were fixed and verified at **one width (375)**, which measured clean — so it shipped. Nils's phone still showed the overflow, because 4 and 5 only bite at other widths and with his data. **Verify this class of bug across several viewport widths (320 / 360 / 412) and after scrolling the whole page, never at one size.**

  **Verified now at 320, 360 and 412:** `scrollWidth` == `clientWidth` (**overflow 0**), `visualViewport.scale` **1**, `innerHeight` == `visualViewport.height`, nav bottom edge flush with the viewport bottom — **offscreen by 0** at every width, top of page and scrolled to the end.

  <details><summary>Original framing, kept for context</summary>

  **What the task actually is (this was missing, and is why it got deferred).** You reported, from the installed PWA on your phone: *"the bottom nav scrolls away on Insights."* Every other page keeps its bottom nav pinned while you scroll; `/insights` doesn't. The nav is the app's primary navigation on mobile — Home / Search / Calendar / Wishlist / You — so on that one page you scroll down and lose the way out, and have to scroll back up to navigate. It is the **last open item of the 15-note mobile batch**; the other 14 are shipped.

  **Why it hasn't been solved from here.** Everything checkable without your phone has been checked and came back clean, so there is no theory left to test in a desktop browser — the remaining question is a measurement that can only be taken on the device.

  **What the device visit would answer, in one number.** Two completely different bugs produce the same complaint, and they have different fixes:
  - the nav element **itself moves** (its `getBoundingClientRect().top` climbs as you scroll) → `position: fixed` is resolving against something other than the viewport, and the fix is in the CSS/ancestor chain;
  - the nav **stays exactly where it is** while `visualViewport.height` / `offsetTop` change → the nav is fine and the *viewport* is resizing under it (PWA toolbar / safe-area behaviour), and the fix is a layout/viewport one.

  Guessing between those two is how you waste an afternoon changing the wrong thing — hence the probe below rather than a speculative patch.

  **Cost if skipped:** one page has degraded navigation in the installed app. Not data loss, not a prod outage. Closing the batch at 14/15 is a legitimate choice.

  </details>
  - **Ruled out by measurement at 375×812 with a session — don't re-check these:** the nav is `position: fixed` with `top` unchanged at 965 across a 1500px scroll; **no ancestor** carries a `transform`/`filter`/`perspective`/`contain`/`backdrop-filter`/`will-change` (the usual ways `fixed` silently becomes containing-block-relative — the whole chain to `<html>` was walked); **nothing covers it** (it's `z-40` and IS the topmost element at its own centre by `elementFromPoint`; the only higher-z element is the toast container at `z-100 bottom-4 right-4`, which doesn't overlap); and **`min-h-screen` is not insights-specific** — Home, Discover, Calendar, Profile and Settings all use it.
  - **Next step, on the device** (`chrome://inspect` against the installed PWA): does the nav's `getBoundingClientRect().top` actually move during the scroll, or does it stay put while something else changes? Those are different bugs with different fixes.
  - **⚠️ A Claude session cannot do this even with the phone plugged in** (established 2026-08-17): the browser tooling rewrites a `chrome://` URL to `https://chrome://`, and a Chrome extension cannot script `chrome://` pages regardless. It needs a human at `chrome://inspect`.
  - **Paste this into the remote console** once the PWA's inspector is open, then scroll — it answers the question above in one go rather than needing a second round-trip:
    ```js
    (() => {
      const nav = document.querySelector('nav.fixed, [class*="fixed"][class*="bottom"]')
              || [...document.querySelectorAll('nav')].at(-1);
      const s = [];
      const rec = () => s.push({ y: Math.round(scrollY), top: Math.round(nav.getBoundingClientRect().top),
        vh: innerHeight, vv: Math.round(visualViewport?.height ?? 0),
        off: Math.round(visualViewport?.offsetTop ?? 0), pos: getComputedStyle(nav).position });
      rec(); addEventListener('scroll', rec, { passive: true });
      visualViewport?.addEventListener('resize', rec);
      setTimeout(() => { console.table(s); window.__mb7 = s; }, 8000);
      return 'scroll for 8s — then read the table';
    })()
    ```
    **How to read it:** if `top` stays constant while `vh`/`vv` change, the nav is fine and the VIEWPORT is resizing (the PWA's own toolbar/safe-area) — a different bug from the nav moving. If `top` climbs with `y`, `position: fixed` is resolving against something other than the viewport after all, despite the ancestor chain having been walked clean.
  - **Do NOT speculatively add `viewportFit: "cover"`.** `layout.tsx`'s `viewport` export sets only `themeColor`, so `env(safe-area-inset-bottom)` — which `AppNav`'s mobile bar pads with — is always 0. That is self-consistent today (without `cover`, the app is already laid out inside the safe area) and changing it moves where the whole app paints.

- **MB14** ✅ **2026-08-16 — per-episode show tracking, working.** Root cause of the dead first release: `/sync/watched/shows` carries **no episode data in any variant** (measured — `seasons` absent on all 280 entries); the pull uses `/sync/history/episodes` now. → [[trakt-episode-endpoints]] · [archive](docs/archive/history.md), grep `MB14 — per-episode show tracking`.
- **MB16** ✅ **2026-08-16 — the episode UI, to Nils's spec.** "Up next" is now a full-width VERTICAL scroller of calendar-style list rows (show poster, checkbox where the wishlist toggle would be), about 2.5 rows tall, with "See all" → a new **Progress** tab in the library that isn't capped at 10 and pages as you scroll. `<EpisodeRow>` + `useEpisodeTick` are shared by both surfaces so the tick can't drift. → [archive](docs/archive/history.md), grep `MB16 episode UI`.
  - **The Progress tab deliberately does NOT load the library payload.** `/api/library` is **8.9 MB / 1,922 items** here, and `MyStuffContent` then runs merge/filter/sort memos over all of it; paying that before showing an episode left the tab blank for 30 s+ with the renderer unresponsive. The item fetch is now effect-driven and skipped for that tab.
  - **Two pre-existing bugs fixed on the way:** `loadItems()` had no `try/finally`, so a rejected fetch or a half-parsed body left `loading` true and the page stuck on "Loading…" with no error and no way out; and the mount effect referenced `init()` before its declaration (a stale-binding hazard the react-hooks rules flag as an error).
  - **A "Load more" button sits alongside the IntersectionObserver** — the observer needs a compositor and never fires in some embedded contexts, and a keyboard user shouldn't have to simulate a scroll.
  - **The tab set is now three: Wishlist · Progress · Library** (2026-08-16). "All" was a superset rather than a place, and Rated/Unrated were a rating filter wearing a tab's clothes. **Library is NOT the old All** — that folded in wishlist-only items. Retired values (`?tab=all|rated|unrated`) fall back to the route default, with a test pinning it so old links keep working.

- **Home progress module** ✅ **2026-08-16** — Home's three counters are gone; a carousel of the episode you'd watch next takes that slot, after the highlight panels. ONE filter (the preceding episode is watched) and ONE sort (a watch and a release are dated events on one timeline; latest first, capped at 10). `src/lib/upNext.ts` + `/api/progress` + `<ProgressRail>`. **Live and populated** now that MB14 feeds it real episodes. → [archive](docs/archive/history.md), grep `Home progress module`.
  - Two rules that outlived it, both now in `AGENTS.md`: **a 30-day recency FILTER was the first cut and was wrong** (a filter hides a show instead of ranking it — ask that of any "only show it if it's recent" rule), and **a module that renders `null` when empty must know why before it ships** (this one cost four deploys).

---


## library + wishlist dead under next dev (DEV ONLY) — archived 2026-08-19, decision unchanged

## 🟡 `/library` + `/wishlist` are dead under `next dev` — DEV ONLY ⬜ your call which fix

**Found 2026-08-17 while verifying migration 16. Production is NOT affected** — a `next start` build hydrates both pages and renders real items, so fandex.org was never broken. (An earlier note in this file said it was; that was wrong, generalised from the dev server before the prod build was tested.) It is also **not** caused by migration 16 — it reproduces on a clean HEAD checkout.

**What it costs:** neither page can be developed or verified against `next dev` at all. That is why it went unnoticed — the smoke sweeps run against prod.

**Symptom (dev):** both routes SSR their full toolbar and then sit on “Loading…” forever. React never hydrates the `<main>` subtree, no effect runs, `/api/library` is never requested, and **clicking a tab does nothing** — no URL change, no `aria-selected` move, zero fetches. That last one is the 5-second reproduction.

**Root cause, measured:** `MyStuffContent` calls `useSearchParams()` (the `?tab=` IS the state, per SM21). That postpones its Suspense boundary — the DOM carries React's **`$~`** postpone marker and the fiber is `dehydrated: true` — and the `next dev` client never resumes it. **Replacing that single call with a plain `URLSearchParams` makes the page hydrate, fetch and render immediately, and the `$~` marker disappears.** That is the whole of it.

**Ruled out by experiment — don't re-try these:**
- **`export const dynamic = "force-dynamic"` on both pages does NOT fix it.** So it is not the static prerender.
- **Moving the `Suspense` boundary out of the client module into the server `page.tsx` does NOT fix it.** So it is not boundary placement.
- Not the API (`/api/library` 1,922 items + `/api/calendar` 95 complete in 3.0 s when fired by hand *on that page*), not `init()` bailing (auth returns a user; last sync 14 h vs a 24 h `SYNC_STALE_MS`, so the auto-sync branch never runs), not a console error, not a failed chunk, not a server error.
- ⚠️ `performance.getEntriesByType('resource')` lists only **completed** requests — "never issued" and "in flight" look identical there. That cost an hour.

**Diagnostic worth keeping:** `Object.keys(document.querySelector('main')).some(k => k.startsWith('__reactFiber'))` — `false` on `<main>` while `true` on `body` means an unhydrated subtree, not a slow request.

**Workaround today:** verify those two pages against the prod build — `npm run build && npm start` (the `prod` launch config, :3100). Proven working there.

**✅ DECIDED 2026-08-17 (Nils): option 1 — leave it, re-test on the next Next.js bump.** Do NOT restructure `MyStuffView` for this; the other two options are recorded only so the reasoning isn't re-derived. Add a re-test of these two pages to the checklist whenever `next` is upgraded (a Dependabot `next` bump is exactly the moment to try it).

**The three options:**
1. **Leave it, use the prod build to verify.** ← chosen. Zero risk, keeps SM21's URL-as-state exactly. Costs dev ergonomics on two pages.
2. **Pass `searchParams` from the server `page.tsx` as a prop** (the other option Next's own docs give). Keeps SSR correct with no flash, drops `useSearchParams` entirely — but a tab switch then needs a server round-trip instead of being instant.
3. **Derive the tab from `window.location.search` + a `popstate` listener.** Keeps switching instant, but the initial render no longer knows the tab server-side, so a deep link to `?tab=progress` flashes the default first.

Worth re-testing on the next Next.js bump before spending effort — this looks like a dev/Turbopack bug in 16.3.0, not a mistake in the app.

---


## P15/P16 Android TWA — context archived 2026-08-19; the DECISION is still open in TASKS.md

### P15/P16 — the Android app. Read this before deciding; "Bubblewrap" needed context.

**This is Fandex, not a different project.** It traces back to a decision you locked on **2026-06-18**: *"public website first, Android as a PWA/TWA wrapper"* — i.e. Fandex ships to the Play Store as a **thin Android app that just displays fandex.org**, not as a separate codebase. Two months on, the name of the tool (Bubblewrap) carried none of that context. Fair.

**What a TWA is.** A *Trusted Web Activity* is an Android app whose entire content is your website, rendered by the user's Chrome. No second codebase, no rewrite, no separate release of features — you ship the website, the app shows it. The only reason it isn't just a browser shortcut is that a TWA can **hide the browser address bar**, so it looks like a native app. Hiding that bar is exactly what needs proving you own the domain — which is what P15 is.

**What's already built (by Claude, done):** `src/app/.well-known/assetlinks.json/route.ts` serves the Digital Asset Links file Google's verifier fetches. It's env-driven and currently returns an empty `[]`, which is valid JSON and simply means "no app claims this origin yet". **P14 (PWA manifest + service worker) is also done** — that's the prerequisite that makes the site installable at all.

**What only you can do, and why.** Generating the Android package requires creating a **signing key** and a **Play Console account** — a credential and an account tied to your identity, so Claude does not do it. The mechanical shape:
1. Run **Bubblewrap** (Google's CLI) or **PWABuilder** (a website that does the same thing without installing anything) against `https://fandex.org/manifest.webmanifest`. Output: a signed `.aab` plus two values — the **package name** (e.g. `org.fandex.twa`) and the signing cert's **SHA-256 fingerprint**.
2. Set those as `TWA_PACKAGE_NAME` and `TWA_CERT_FINGERPRINT` on Railway. The route above starts serving a real claim; verify at `/.well-known/assetlinks.json`.
3. Upload the `.aab` to the Play Console. (Google charges a **one-off $25** developer registration.)
4. **P16** then verifies the thing that most plausibly breaks: **OAuth inside the app's webview** — Trakt/TMDB/Steam redirect URIs re-registered for prod, deep-link return, and `sameSite` cookie behaviour on the round-trip. This is why P16 exists as separate work rather than "it just works".

**The honest cost/benefit.** Benefit: a Play Store listing and an installable icon without maintaining an Android app. Cost: a $25 account, a signing key you must never lose, and P16's OAuth verification — the webview is a genuinely different cookie environment from desktop Chrome, and sign-in breaking there is the realistic failure.

**Decide:** do it, or explicitly park P15/P16 so they stop reading as in-progress work. Either is fine — **the website is unaffected either way**, and nothing else depends on this.
- **P18** ✅ 2026-08-03 — **JustWatch clickable streaming links.** Its original blocker (a JustWatch Content Partner API + a full-catalog re-projection) turned out to be wrong on both counts: TMDB already returns a per-region `link` in the payload already fetched, and the existing lazy self-heal path (`ensureTmdbDetail`) delivers it one detail view at a time — no mass op needed. → [archive](docs/archive/history.md), grep `P18 streaming links`.

---

## Two "the decider and the measurement drifted apart" bugs, 2026-08-22 ✅ FIXED

Both came out of one report from Nils: a Steam game he had bought was still on
his Fandex wishlist, and the item's Score breakdown counted Souls-like (+1.3)
while greying out Dark Fantasy (+2.6) directly beneath it.

### 1. The Fandex Score's top-N selection ranked by a different quantity than the score

`computeFandexScore`'s five bucket sorts (tags positive/negative, people,
companies, ips) ranked by the RAW `dev`, the deviation of the user's average for
that facet from their baseline. A facet's contribution to the score, and the
number the breakdown panel prints beside it, is `dev · classWeight · gain`.

The two orderings agree only when every class weight is 1, and they never were:
`roleWeights` ships director 1.3 against cast 0.6, publisher 0.8, network 0.6,
and prod is hand-tuned further (`ip` 3, `director` 2). Tag category weights are
an admin knob in /dev/scoring's Weights panel. So a facet in a heavier category
could be worth more points and still lose its slot to a lighter one with a
bigger raw deviation. On Mortal Shell II that produced a panel where a greyed
"not counted" row was worth twice the counted row above it, with nothing on
screen able to explain the order.

It bit people and companies hardest, because their weights differ *by design*:
the role weights exist to say a director outranks a cameo, and the selection
ignored them entirely. Only the SCORE ever noticed the weights; the choice of
which facets to score did not.

Fixed by sorting every bucket on `dev * classWeight`, the same quantity
`contribution` is computed from and the same one the reasons list is already
sorted by. Side effect, and intended: `classWeight` in that struct is the
per-item value (`meta.classWeight × f.prominence`), so cast prominence now
counts in the selection too. A lead in THIS title out-ranks a bit part in it.

**This moves scores** anywhere a weight is not 1, generally widening the spread
(heavier facets now fill the slots). That is compatible with the 2026-08-17
locked decision on the Score's range: 0–100 is a target, and the overflow is
deliberate. It is NOT a re-tune and it does not change any top-N *size*.

### 2. A reason named the item's category, not the one it was weighted under

Same file, found while checking the above. `reasons[].category` read
`c.f.category`, the category `extractFacets` assigned from whatever the provider
said on THAT title. The weight came from `meta.classWeight`, derived from the
profile's effective category (post `tag_category_override`, computed from the
library analysis). Those disagree routinely. Measured on Mortal Shell II:
"Role-playing (RPG)" printed as OTHER while scoring as genre, and "Singleplayer"
printed as OTHER while scoring as modes. The chip COLOUR followed the wrong
field too, since `facetColorVar` reads `category`.

Fixed by carrying `meta.category` on `FandexContrib` and using it, falling back
to the item's own.

That exposed a third, older thing: `CATEGORY_LABELS` in `tags.ts` is a static
map of the nine built-in categories, but the taxonomy is editable and the live
DB already holds three it has never heard of (`modes`, `objects-elements`,
`people-characters`). Rendering the effective category would have printed
"Singleplayer" under a flat "Tag". `FandexScoreSection` now resolves against the
live category list threaded down from the page (ItemView → PersonalSection →
FandexScoreSection, viewer-independent so the SSR rule holds), exactly as
`homeHighlights`' `categoryLabel` does, and falls back to the id rather than
"Tag".

### 3. A single-provider sync refreshed the staleness clock for every provider

Steam last synced **2026-08-02**. Trakt synced on the 16th and the 18th. Nothing
else ran in between, and nobody noticed for three weeks.

`MyStuffView` decided whether to auto-sync by collapsing the whole sync log with
`Math.max(...syncLogs.map(l => l.last_sync))` and firing `syncToCompletion("all")`
only if that ONE timestamp was over 24 h old. On 2026-08-16 the Home progress
rail shipped with `syncToCompletion("trakt")`. From that day every Trakt-only run
refreshed the clock guarding Steam, RAWG and TMDB, so the all-provider sync never
fired again.

The per-provider breakdown was in the payload the whole time: `/api/auth/me`
returns `MAX(synced_at) ... GROUP BY provider`. Only the client threw it away.

Fixed with `staleProviders()` in `syncClient.ts` (per connected identity, prefix-
matching a provider's suffixed rows like `steam-library`), and
`syncToCompletion()` now accepts a provider LIST so only the overdue ones run.
An empty list is an explicit no-op, because `/api/sync`'s `providerQueue` falls
back to the whole registry on an empty `providers` and would have turned
"nothing is due" into a full sync on every visit.

**Verified end to end**, not just by test: Steam's live API had already dropped
appid 2584270 from the wishlist and listed it as owned with 14 minutes played;
one Steam sync pruned the stale `user_item_state` wishlist row and replaced it
with `library / played`. Against the real account's rows, the old check syncs
NOTHING while the new one returns `[rawg, trakt, tmdb]`.

**The general shape of all three:** the value that DECIDES and the value that is
DISPLAYED (or scored, or trusted) were computed from different inputs, and every
individual piece looked correct on its own. Tests, `tsc`, lint and `next build`
were green throughout, and the existing 912-test suite passed unchanged after the
fixes, which is why each one shipped with new tests that fail against the old
behaviour.

---

## Backups: broken 2026-08-17, fixed 2026-08-19, proven restorable 2026-08-20 and again 2026-08-23

_Archived from TASKS.md on 2026-08-23. Fully closed; the two live rules that came
out of it (re-run the drill after ANY schema change, and Litestream is still the
only copy because Railway volume backups are Pro-plan only) are carried forward
as a three-line pointer in TASKS.md. The memory-ramp measurement below was
superseded on 2026-08-23 by `GET /api/dev/dbsize?caches=1`, which measures cache
BYTES directly: `facetCache.derived` is 33 MB and the discovery pool is 5.2 MB.
The methodological lesson (take a time series, never a spot sample) is the part
worth keeping._

## ✅ Backups: broken 2026-08-17, fixed 2026-08-19, and PROVEN RESTORABLE 2026-08-20

**Closed.** Migration 16 put SQLite 3.44+ syntax in a view; Litestream v0.3.13 embeds ~3.40, so it replicated **nothing** for two days while every other check stayed green. Fixed in `9d63a68` (migration 18).

**The drill ran on 2026-08-20 and passed:** restored from generation `c62d7dc17a0fd0cb` into `/tmp`, `integrity_check: ok`, the file byte-for-byte the same size as live (161,644,544), and **all seven tables matching live exactly** — `users` 1, `user_identities` 4, `user_item_state` 2419, `media_items` 2770, `user_episode_state` 12342, `show_episodes` 7055, `media_links` 5224. Scratch file removed; `/app/data/rr.db` untouched. Full record → grep the archive for `restore drill`.

⚠️ **Railway volume backups remain Pro-plan only** (re-confirmed on the Backups tab, 2026-08-20), so **Litestream is still the only copy**. And **a drill proves the backup you had THAT DAY** — the 2026-08-12 drill was invalidated by a schema change five days later and nobody noticed for two more. **Re-run it after ANY schema change.**

### ✅ The drill RAN and PASSED, 2026-08-23

Nils ran it in the Railway Console (Claude prepared the command; the harness denies the Enter keypress, so this step always needs a human). Restored from the replica into `/tmp`, compared every table against live, removed the scratch file.

**`ALL TABLES MATCH`**, all eight, including the `franchise_members` rows written that same day: `media_items` 2023, `user_episode_state` 12343, `show_episodes` 7055, `media_links` 4478, **`franchise_members` 10841**, plus `users` / `user_identities` / `user_item_state`. So the backup covers today's franchise sweep, not just the pre-existing catalog.

⚠️ **It is due again after the NEXT schema change**, by the rule above. The one-paste command is in the archive; grep for `restore drill`. Note the catalog counts have fallen since the 2026-08-20 drill (`media_items` 2770 → 2023, `media_links` 5224 → 4478) — that is `PRUNE_ON_BOOT` doing its job on browsed-only rows, not data loss.

**The command itself** (for next time, one paste into Railway → service → Console): grep the archive for `restore drill`. Pass = `integrity ok`, the two file sizes equal, and live/restored equal on every table. ⚠️ It writes a second copy of the database into `/tmp`, so check free space first; `/app/data/rr.db` is never touched.

### ✅ The file already reclaimed itself — there is no VACUUM step, and there never was

**`rr.db` went 331.4 MB → 154.2 MB on the fix deploy, unprompted.** `src/lib/db.ts` VACUUMs whenever a migration actually applies (H2a), migration 18 applied, so it fired — **with Litestream attached, completing fine.** A `VACUUM_ON_BOOT` entrypoint flag was added and removed the same day: a third, worse copy, resting on a premise that drop disproves. The manual lever is `POST /api/dev/prune {"action":"vacuum","confirm":"VACUUM"}`, which checks free space first. **The WAL is still 340.8 MB** — that one does need the last connection to close with Litestream detached.

### ⚠️ The memory ramp: measured, and it is the JS HEAP. Both of my earlier answers were wrong.

`/api/health` sampled every 5 min for ~6.5 h. **Read `heapTotal`, not `heapUsed` at boot** — that is the mistake that produced two wrong diagnoses in a row.

| | 12:24 (boot) | 18:18 (6 h later) |
|--|--|--|
| node RSS | 95 MB | **420 MB** |
| **`heapTotal`** | **33 MB** | **289 MB** |
| `rss − heapTotal` (native) | 60 MB | 126 MB |
| litestream RSS | 33 MB | 25 MB (flat throughout) |
| `cgroupMb.fileMb` | 60 | oscillates 38–546, repeatedly reclaimed |

**The heap grew 256 MB; native grew 66 MB.** So it is a JS-side ramp, and the two answers I gave before it were sampled properly are both retracted:

1. **Not page cache.** `fileMb` is noise around a flat mean and gets reclaimed; it is not the trend. That was the 2026-07-22 answer being reached for out of habit.
2. **Not native memory either.** I said "`heapUsed` flat at 30 MB ⇒ native, stop reading cache code" (the 2026-07-21 rule). That was drawn from three or four spot checks that **all happened to land minutes after a container boot**, where the heap genuinely is 30 MB. The time series shows heap climbing the whole way. **A rule of thumb applied to unrepresentative samples is worse than no rule** — the samples were the problem, not the rule.

**What is actually growing:** the in-process L1 caches, filling under a crawl. The largest is `_facetPageCache` (`max: 3000`, whose own comment budgets **~145 MB retained**), beside ~10 more `BoundedCache`s. The ramp begins with a traffic burst at ~15:30 UTC.

**Not urgent, and do not "fix" it blind.** 289 MB against `--max-old-space-size=1536`; no OOM risk, and that heap is the cache doing its job. ⚠️ **NOT established: whether `fe12682` made it worse** — the burst began before that deploy, so the pre/post comparison is confounded. Settle it by comparing heap against **crawl volume**, not wall-clock. If a bound is ever wanted, the lever is `_facetPageCache`'s `max`, sized against measured retained bytes. → [[prod-incidents]]


---

## PL: the platform capability sweep, 2026-08-23 (all six shipped)

_Archived from TASKS.md the same session it completed, per the doc convention. Every item is done and live; TASKS.md keeps a one-line pointer. The reasoning that is still LOAD-BEARING was moved into AGENTS.md's invariants (the two-provider scope split) and into `docs/letterboxd-import.md` (the import), so this block is the record rather than the reference._

**Commits:** `21cfa92` (PL1) · `5fdc0c1` (PL3) · `9a08b68` (PL2) · `022f94e` (PL5) · `2f7c56a` + `fbea871` (PL4) · `bce4611` + `f0b84d7` (PL6).

**The three things worth remembering, if you read nothing else:**

1. **PL3 shipped NARROWER than its own title, and a test is why.** Cutting RAWG from the browse feed failed `discoverFeedSources.test.ts`, which pins the two-source games invariant the 2026-08-02 outage bought. Browse measures **0** RAWG calls; the cold facet page measured **4 of 4**. So the browse cut would have traded a real resilience property for nothing, and was reverted the same day.
2. **PL2's stated cause was wrong.** The Trakt adapter always threw on a rejected write. The silence was `/api/watchlist` answering `{ ok: true }` regardless, and then something larger found while fixing it: **nothing on the client rendered `warnings` at all**, so `/api/library` had been reporting refused writes into the void since H2.
3. **Two `PLATFORMS.md` capability cells were WRONG** and both were planned around before being checked: Steam has contributed company facets all along, and the Letterboxd export is free rather than Pro-only. A capability cell is a claim about code.

## PL: platform capability findings, turned into work (2026-08-23)

**Source:** the `PLATFORMS.md` re-read. **Nils decided every open question on 2026-08-23** and those answers are baked into the tasks below; the "decided against" list at the end is as load-bearing as the tasks.

✅ **PL1 through PL6 ALL SHIPPED on 2026-08-23**, tests 1006 green, lint clean, build clean. **Nothing in this section is open.** The done ones are one-line pointers below; their full reasoning is in the commit messages and in the [archive](docs/archive/history.md) (grep `PL1 / PL2 / PL3 / PL5`).

- **PL1. Remove OMDb entirely. ✅ 2026-08-23** (`21cfa92`). Gone, with `src/lib/noOmdb.test.ts` pinning it removed. Certification and `imdbId` survive via TMDB/Trakt; **awards had no second source and is gone from the item page**, and Metacritic is now games-only.
- **PL2. Trakt's free caps. ✅ 2026-08-23** (`9a08b68`). A rejected write is now a per-provider sync warning the user can read, deliberately **not** a throw — the pull is what must throw. → `src/lib/traktAccountLimit.test.ts`.
- **PL3. Drop RAWG's metadata role. ✅ 2026-08-23** (`5fdc0c1`). Dropped from the FACET paths (the 4 RAWG calls on a cold `/tag/` page) and **deliberately kept in browse**, where it is the only second *paginating* games source; RAWG stays a connector. → `src/lib/noRawgOnFacetPaths.test.ts`. ⚠️ **Re-measure when the quota window resets:** a cold `/tag/` page should now cost 10 provider calls, not 14.
- **PL5. Steam's API terms. ✅ 2026-08-23** (`022f94e`). **Commercial use is not prohibited**, 100k calls/day, no NC clause — the only games provider with no monetization cliff. Terms box → [PLATFORMS.md](PLATFORMS.md). ⚠️ **Two obligations came with it and are still open:** the data-residency sentence (needs the Railway region from Nils — item 5 on the Needs-Nils list above), and **the Valve name/logo requirement has not been audited page by page** — `<BrandGlyph source="steam">` likely satisfies it, but "likely" is not an audit. ⚠️ **The terms cover `api.steampowered.com` and NOT `IStoreQueryService`**, the undocumented store endpoint behind the tag search; that stays the larger separate risk.

- **PL4. The list import. ✅ BUILT 2026-08-23** (`1ea3619` engine + migration 20, `f875b70` the page). **Design and every verified fact → [docs/letterboxd-import.md](docs/letterboxd-import.md); read it before touching this.** The only item here that adds reach while LOWERING provider cost per user: free to the user, no OAuth, no ongoing quota. **Nils promoted Letterboxd above IMDb on 2026-08-23** because it is the userbase most worth reaching and the import is the whole switching cost. One importer, two parsers.
  - **Three verified facts that decide the build, all measured rather than read.** The Letterboxd export is **free** (their Pro page lists nine Pro and five Patron benefits; export is not one). The **username import is closed**: their terms forbid scrapers, require access "through the interface we provide", and bar exporting content that is not your own, and a username box has no proof of ownership anyway. And **Android is a silent dead end**: their app claims every `letterboxd.com` URL with no path filter and beats Chrome in the resolver, so the link opens their in-app webview where **Export Data downloads nothing at all** (verified on a Pixel 8).
  - ✅ **Import before signup: APPROVED** (Nils, 2026-08-23). Parse while logged out, show the matched films and a taste preview, then ask for the account. ⚠️ **Nothing may touch the DB until signup** (PR15's anon write gate), and the staging store is a table **written on a request path by anonymous strangers**, which is the shape that filled `facet_page_cache` to 222 MB: it needs a row or byte ceiling, an **interval** sweep in bounded batches rather than boot-only, and eviction by write time. It holds personal data before an account exists, so `deleteAccount()` will not cover it (no `user_id`) and the TTL is the only protection.
  - ✅ **Mobile: offer BOTH paths and let the person choose** (Nils, 2026-08-23). "Continue here" with the accurate Android warning, and "Continue on a computer". Pair the handoff with a `share_target` on `src/app/manifest.ts`, which has none today and which also carries into the TWA.
  - ⚠️ **Confirm the CSV filenames and column headers against a REAL export before writing the parser.** Every schema claim in the doc is from secondary sources; Letterboxd publishes none. Same rule `/api/dev/trakt-shape` exists to enforce.

- **PL6. Platform colour-coding, finished. ✅ DONE 2026-08-23** (`bce4611` + this session). The 2026-08-18 rule is "no brand hue in ANY state; identify a provider by its LOGO". Four leftovers, all now gone: the Steam trailer link's inline `#1b9af7` in `LowerSections.tsx`; the **dead source-filter branch in `SubBar.tsx`** (⚠️ the earlier note said three callers, there are **four** including `MyStuffView.tsx`, and none passed `availableSources`/`onToggleSource`, so the chips never rendered); an **unused `SOURCE_COLORS` import** in `ItemView.tsx`; and the **`--color-steam/-rawg/-trakt/-tmdb` CSS tokens**, which nothing read and whose own comment promised a sweep to make components reference them, the exact opposite of the decision that followed. **The only `SOURCE_COLORS` readers left are `/item/debug` and `Badges.tsx`'s `SourcePill`, which only that page calls**, the accepted internal exception. `TYPE_COLORS` (game/movie/show) is a **different axis and stays**. → [[platform-brand-marks-not-colours]]

**Decided AGAINST on 2026-08-23, and not to be re-raised without new information:**
- **GiantBomb for game credits.** It is the only free fix for games having no cast/crew (so the Score's people axis is movie/show only), but commercial use needs **written permission**, the same terms class that parked Hardcover and Backloggd. Not opened. MobyGames stays rejected at $4,999.99/mo.
- **Anime as a media type via MyAnimeList.** MAL is the viable connector, since AniList's is barred by its competing-service clause while its metadata half is unaffected. Not opened: a whole new media type, and ~9 enumeration points `tsc` will not flag.
- **Letterboxd stays built and dark.** No working key, but the 401/403 latch (2026-08-22) means it costs nothing now, and deleting working code to chase a key that may still arrive is the worse trade. `HIDDEN_PROVIDERS` already covers it.
- **Books stay parked** (Hardcover's terms, 2026-08-03). Open Library remains the best metadata whenever they revive.

---

## Smoke test 2026-08-26 12th run — SM49/SM50/SM51/SM52 fixed 2026-08-27

SM53 stayed open as a decision for Nils; it lives in TASKS.md's "Needs Nils" list, not here.

**SM49, SM50, SM51 and SM52 are ✅ DONE.** SM53 is the only one left and it is a decision for Nils,
not a fix (see below). What landed:

- **SM49 + SM51** — `capRender` and the search placeholder read `activeTab`, not `route`. Measured
  after, prod build, signed in: `/wishlist?tab=library` **300 cards / 6,519 nodes** (was 1,929 /
  40,748 / 120,583px), identical to `/library`; `/wishlist` still 95 / 2,222. The anon gate's copy
  and its `returnTo` were route-derived too and went with it.
  `src/components/myStuffRouteConditions.test.ts` now fails on any `route ===` in that component.
- **SM50 — root cause found, fixed, and the rows repaired.** `media_links` was
  `UNIQUE(source, source_id)`, but Trakt and TMDB number movies and shows in SEPARATE sequences, so
  trakt movie 386 (*Being John Malkovich*) and trakt show 386 (*SpongeBob SquarePants*) are two
  works with one key. `upsertMediaItem`'s first step looked up on that pair alone, so the second to
  sync took the first's row. **Migration 23** rebuilds the table as
  `UNIQUE(source, source_id, media_type)`; the matcher, both batch resolvers and the two detail
  resolvers all match on the type now. **A FOURTH pair the smoke test missed** turned up in the
  repair: tmdb 1402, *The Walking Dead* on *The Pursuit of Happyness* — zero episode rows and one
  tmdb id, so both of 13n-i's probes passed it.
  ⚠️ **The repair has NOT run on prod.** → "Needs Nils" item 6.
- **SM52** — `/insights`, `/profile` and `/settings` ask instead of bouncing, through one shared
  `components/auth/SignInGate.tsx`. `/profile` signed-out now also renders the legal footer, which
  closes the [[anon-legal-reachability]] gap on that route.
- **Found on the way:** `/settings` is a FOURTH page in the `next dev` unhydrated-subtree family
  (`mainFibers` 0, `bodyFibers` 2). Prod is correct. Same `useSearchParams` + Suspense shape as
  `/library` and `/wishlist`, and the same decision applies: leave it.

Bar re-run and green: **1,053 tests** (102 files, 1 skipped) · `tsc` clean · lint 0 errors ·
`npm audit` 0 · `npm run build` clean.

### The findings as recorded on the 26th

Scope: local, both auth states. Dev server for the authed sweep, **production build** (`:3100`) for
the anon half via `127.0.0.1` and to re-confirm SM49/SM51 off the dev build. Calendar 13j/13ja
exercised in full (Needs Nils item 5). Overall health is good: the calendar rework holds up on
every check it was written for, and the two 🟠s below are both the *shared-view-two-routes* trap,
not the new work. Severity: 🟠 fix soon · 🟡 minor · 🔵 nice-to-have.

| ID | Sev | Type | Area | Finding (with repro) |
|----|:--:|:--:|------|----------------------|
| SM49 | ✅ | perf | MyStuffView | **SM19's 300-card render cap never applies on the route the nav actually links to.** `capRender = route === "library" && …` (`MyStuffView.tsx:335`) gates on the ROUTE, but the Library **tab** is reachable at `/wishlist?tab=library` — and `AppNav` has no `/library` link at all, so that IS the signed-in path to your library. Measured on the prod build, same view, same data: `/library` = 300 cards / 6,519 nodes / 18,976px / 70 ms keystroke; `/wishlist?tab=library` = **1,929 cards / 40,748 nodes / 120,583px / 199 ms**. (Under `next dev` the keystroke is 1,544 ms, i.e. SM19's original number.) Repro: sign in → `/wishlist` → click the Library tab → `document.querySelectorAll('a[href^="/game/"],a[href^="/movie/"],a[href^="/show/"]').length`. |
| SM50 | ✅ | data | matcher / item page | **Three Trakt SHOWS are merged onto MOVIE catalog rows, and it is visible on a public item page.** `media_links` holds trakt show 386 *SpongeBob SquarePants* on the movie **Being John Malkovich**, trakt 1416 *House of Cards* on **Ratatouille**, trakt 113656 *Legion* on **The Raid 2**. Consequences, all verified: (a) `/movie/being-john-malkovich` renders **"Official site" → `https://spongebob.nick.com/`** and **"Trakt" → `trakt.tv/movies/spongebob-squarepants`**, plus SpongeBob's genres (Animation, Family) merged into the film's; (b) **249 `user_episode_state` rows sit on movies** (BJM 182 in 5 coherent seasons, Ratatouille 65, The Raid 2 two); (c) the real `spongebob-squarepants` and `house-of-cards` show rows have **0** episode progress. One row carries two different TMDB ids (`tmdb:387` the show + `tmdb:492` the movie). Blast radius is small — **3 of 2,734 items** — but it is on a crawlable page. The item-page type guard does hold: the movie shows no "Your progress" section. |
| SM51 | ✅ | ui | MyStuffView | Search placeholder is route-derived, not tab-derived: on `/wishlist?tab=library` the `<h1>` and header count correctly say **Library** while the box still reads **"Search your wishlist…"**. Same family as SM21 (which fixed the h1 and count) and the same root cause as SM49. |
| SM52 | ✅ | ux | anon gates | `/insights`, `/profile` and `/settings` still `router.replace("/")` for anon rather than asking on the page, which is the pattern AN2 replaced for `/library` and `/wishlist`. Mitigating: the destination is not silent (Home shows a "GUEST MODE · Sign in to unlock your Fandex Score" panel) and the redirect correctly uses `replace`, so Back is not trapped (SM8 re-verified: `/discover` → `/insights` → `/` → Back lands on `/discover`, `history.length` +1 not +2). Recorded because AGENTS.md states the bounce as fact while the invariant above it says a gate must ask; nothing tracks the gap as open. |
| SM53 | 🔵 | ui | Calendar filter bar | At 375×812 the sticky filter bar takes **175px, 22% of the viewport**, as two wrapped rows of seven 40px icon-only circles plus a 38px view-toggle row, leaving the grid 486px. On the one page whose entire design is now a fixed height budget, the chips are the largest single claim on it. Hit areas are fine (`.tap-44` gives each a 44×44 `::after`; nearest-neighbour clearance 4px horizontal / 16px vertical, no overlap) — this is about the budget, not the targets. |

**Held up well.** Calendar (the whole of 13j/13ja): one tap target per day proven by `elementFromPoint` over 30 points × 4 cell kinds (empty / single / 2-up / 3-up-with-"+1"), 0 misses; no cell navigates to an item; an empty day says "Nothing releasing on this day"; busy and empty rails are both exactly 395px; `scrollHeight - innerHeight === 0` and `scrollY === 0` in every state, at 375 and 1280, anon and authed, dev and prod; the month collapses to one week on open and back on close; swipe pages the month while a vertical drag, a 900 ms drag, and a sideways drag inside the rail all correctly do not. **13b (the 2026-08-26 `addedAt` fix): both halves.** Wishlist is strictly `addedAt`-descending over all 93 matched cards, Library over 500 — and 13b-i holds, an item in both collections carries two distinct dates (The Godfather, Slay the Spire II). ⚠️ Key the order check on the **slug**, not the title: 35 titles are duplicated in the catalog and title-keying invented three phantom violations. **Episode tracking now has real data locally** (12,343 watched rows, 280 shows) — 13n's "live but pulls nothing" no longer reproduces here: Friends renders 10 seasons at 24/24 etc. summing to the DB's 228, one tracker mount, season expand lazily fetches real episode titles, and Home's "Up next" rail lists 10 real next-episodes with every tick box empty at rest. Insights reconciles exactly (922 + 274 + 481 = 1,677 rated = the histogram's sum). Anon: Home/Discover/facet cards all carry sign-in controls (0 without), `/calendar` is public with dimmed chips that open the dialog, `/wishlist` + `/library` gate in place on their own paths, nav search works with real `<a href>` and a full keyboard path (Arrow keys move `aria-activedescendant`, Enter navigates), Discover search shows Titles only. Titles correct on hard load for all 10 routes; 404s branded; `/dashboard` 308 → `/wishlist`; `/calendar/1999-01` 404s; robots/sitemap dynamic. Provider degradation is genuinely covered — **RAWG's breaker is open right now** (quota, Needs Nils item 2) and games still arrive from IGDB on initial browse, games load-more, `/api/home` and `/api/calendar/popular`; the log shows one warn line per skip, no stack traces. Repeat calls return identical order and counts. No console errors anywhere.

**Not exercised:** any write (episode ticks and ratings push to Nils's real Trakt account), so 13m's Trakt round trip is still unverified. Anything frame-driven — see the new tooling section in [smoketest.md](smoketest.md).


---

## Two per-user preferences, shipped 2026-08-27 (platforms + media types)

### Settings → Your platforms ✅ 2026-08-27

Nils: *"if I only have netflix and prime, the 'available on' filter should only show those."*
Stored on `users.platforms` (migration 24); the filter narrows through `narrowToOwned`. On the live
library that is **185 chips down to 2**. The options are surveyed from the user's OWN catalog, not a
curated list, because a global list misses every regional service he actually subscribes to.
**The three traps it turned up, and the measurements, are in**
[docs/advanced-filters.md](docs/advanced-filters.md) §5 — read it before touching the survey SQL.

⚠️ **Still open:** the streaming half is empty on DISCOVER (that feed carries games platforms but
not watch providers). → [docs/advanced-filters.md](docs/advanced-filters.md) §3.

### Settings → What you track ✅ 2026-08-27

Nils: *"if users dont want to use fandex for games, we keep the games filter permanently disabled.
this will be especially relevant later when we add books, board games etc."*

Stored on `users.media_types` (migration 25), applied by seeding `availableTypes` on the type-chip
row, so **one change covers Home, Discover, Calendar, Library and Wishlist** — they already share
one `rr_type_filter` key. Verified on the prod build with Games off: the chip is gone on all four,
0 game links anywhere, Library 1,942 → 1,212; turning it back on restores 239 game links and 1,942.

⚠️ **Three places this must never be applied, and the reasons are load-bearing:**

- **The Fandex Score / taste profile.** Every facet weight is a deviation from your GLOBAL rating
  baseline, so dropping games from the profile moves the score of every movie and show you never
  touched. "What you want to see" and "what you like" are different questions.
- **`home_snapshot` / `calendar_snapshot`.** Both are viewer-independent by contract and feed the
  SSR'd `/` for SEO. Per-user variants mean 8× rebuilds per region.
- **Any sync pull.** `pruneWatchlist`/`pruneLibrary` read "absent from the pull" as "removed
  upstream", so filtering a type there would DELETE every row of it.

**Still open, in rough value order:**

1. **`/api/discover?q=` search still fetches disabled types.** This is the only surface with a real,
   unconditional provider-call saving (search results are uncached), and games are 2 of its 4 calls.
   The client sends `type` only when exactly one chip is active, so a 2-of-3 selection pays full
   price. Worth doing while RAWG's quota is a live problem.
2. **`/api/library` + `/api/calendar` already accept `?type=`** and push it into SQL. Defaulting that
   predicate from the setting would cut the payload (1,942 items today) rather than filtering it in
   the browser. Free, indexed, no provider calls.
3. **The Discover section fan-out** (`/api/discover` route, 4 calls, games = 2) could skip a disabled
   section. ⚠️ **Saves latency and payload, NOT quota**: `_pageCache` keys carry no userId, so as
   long as one other visitor or crawler wants games in the same 15-minute window the call happens
   anyway. Do not sell it as a quota fix.




---

# Catalog growth: serving Fandex from its own database (2026-08-27/28) — ARCHIVED, all five phases done

Proposed by Nils 2026-08-27, built out over two days, **complete 2026-08-28**. The
live operational half — the three env switches, what to watch in `/api/health`, and
the open IGDB licence question — stayed behind in
[docs/catalog-growth.md](../catalog-growth.md), which is now a short runbook.
Everything below is the WHY: what was measured, what the measurements reversed, and
the faults each phase turned up.

**Grep this for:** `fandexScoresFor`, `media_item_projection`, `unfoldEntry`,
`retention`, `backfill`, `housekeeping`, `OCTET_LENGTH`, `IGDB_ENABLED`, or any
number you are about to quote.

**The four findings that reversed a belief, in case you only read one paragraph:**

1. **Memory was never the wall; CPU was.** The plan opened by pricing the scoring pool
   and planning to intern its facet strings. Measured: the pool was **13.5 MB of the
   109.6 MB** a warm request retained, and interning every live facet array saved
   **0.4 MB**. The real hog was `facetCache.derived` holding every parsed provider
   blob — 76% of an entry — which its own header comment forbids in as many words.
2. **Phase 2 was blocked on phase 4, not phase 3**, and the build order said otherwise
   for two days. Serving browse from a database holding 153 in-window titles would
   have been a circular feed that looked like it worked.
3. **A cache key can cost more than the thing it guards.** `librarySignature` asked a
   VIEW for a COUNT and a MAX: 69 ms, three times a request, to produce a cache key.
4. **A comment explaining why something is impossible is a specification for what is
   missing.** `getCache()` had carried a paragraph for weeks saying a content change
   could not be patched because un-counting a vocab contribution needs raw pre-alias
   facets. Nothing about it was wrong; it just named an input nobody had kept.

# Catalog growth: serving Fandex from its own database

**Proposed by Nils 2026-08-27, measured and analysed the same day, execution started the same
evening.** Read this before starting any of it, and before touching `discovery.ts`'s pool.

## Progress

| phase | state |
|---|---|
| **0. Hoist the per-item cache checks out of scoring** | ✅ **DONE 2026-08-27.** 105 → 21 µs/item, **5.1×**, `find()` warm 384–610 ms → 185–206 ms. Verified 2,553 identical scores and 0 different over the real catalog, plus `scoringContext.test.ts`. |
| **1. Enrich what we already store** | ✅ **DONE 2026-08-27.** Discover reads stored availability (§8) and the fill job heals thin rows on a timer (§9). Left over: the same annotation on /api/home and the calendar. |
| **2. Serve anon Discover from the DB** | ✅ **DONE 2026-08-28.** §10 outage fallback, §14 anon search, §18 the browse switch: a (type, window) with enough rows serves from our own DB at **zero provider calls**. `CATALOG_BROWSE=1`, gated on breadth per type. |
| **3. Split the shelf from the scoring pool** | ✅ **DONE 2026-08-27/28.** Scores precomputed (§11), the last two catalog-scaling costs in `find()` removed (§11b), the pass moved OFF the request path (§12), and the memory question re-measured and answered differently than planned (§13). `find()` warm **384–610 → 32 ms**; a warm request's heap **109.6 → 39.9 MB**. The inverted index is NOT built and no longer urgent — see §13. |
| **4. Seeded backfill to 30–50k with tiered refresh** | ✅ **MACHINERY DONE 2026-08-28** (§15, §16, §18). Six lanes with a durable cursor, proven against real providers. `BACKFILL_ENABLED=1` to start. ⚠️ The DATA is weeks of paced calls by design. |
| **5. Housekeeping by bytes** | ✅ **DONE 2026-08-28** (§18). Drops `raw_data` blobs, never rows, above `HOUSEKEEPING_START_MB`. Never-evict list tested clause by clause. |

⚠️ **Re-run `BENCH_DB=<copy> node scripts/probe-score.mjs` after any change to the scoring path.**
Absolute µs vary with machine load (a run with two dev servers up reads ~2× a quiet one); the RATIO
between the two paths it prints is the stable number.

Every number below is measured on `data/rr.db` (2,792 items) or prod `/api/health` unless it says
PROJECTION. Two of them contradict what this project assumed, so re-measure rather than quote.

---

## 1. The idea, in one screen

Today Fandex asks the providers for most of what a visitor sees, while they wait. The change is to
keep our own copy of the catalog and treat the providers as something we sync from on a schedule.

**Three background jobs:**

- **Sync (daily).** Ask TMDB, IGDB and Steam what is new, popular and upcoming. Store those titles
  enriched, streaming availability included.
- **Refresh (continuous, tiered).** Re-check what we already hold, because availability and
  popularity go stale. Hot and upcoming often, old and quiet rarely.
- **Housekeeping (continuous).** Hold the DB under its size limit.

**Two tiers that are currently one thing, and should not be:**

- **The shelf.** Everything ingested. On disk. Serves pages. Disk is ~75× cheaper than RAM
  ([[railway-cost-shape]]), so breadth is cheap here.
- **The scoring pool.** One vector per item, resident in memory, scanned to produce a Fandex Score
  or a "More like this" row. Expensive in both memory and per-request CPU. §4 is entirely about
  keeping this from scaling with the shelf.

Anonymous visitors and crawlers are served from the DB. A text search hits the DB first and falls
through to the providers only when we have no good answer.

⚠️ **Most of this pattern already exists.** `home_snapshot` and `calendar_snapshot` are daily builds
served from SQLite, on an unref'd interval in `instrumentation.ts`, and the homepage already costs
zero provider calls. Their invariants (atomic replace, never clear-then-build, `PRUNABLE_WHERE`
membership, region in the key) apply unchanged to anything added here →
[[home-snapshot-and-crawlable-rails]]. The holdout is Discover browse.

---

## 2. What it buys

| | today | after |
|---|---|---|
| Cold `/tag/` page | 7–10 s, **14 provider calls** | DB read, 0 calls |
| ~5,000 cold facet views | exhausts RAWG's entire monthly quota (`scalability.md` §3.1) | irrelevant |
| A games provider outage | **zero games on Discover** (measured 2026-08-27: RAWG 401-latched, IGDB 9/9 network errors, `/api/discover` returned 20 movies + 20 shows) | slightly stale games |
| Streaming data for the "Available on" filter | 58% of past-window items, 20% of upcoming (`advanced-filters.md` §6c) | whatever we ingested |

The first row is the real prize. Provider cost here scales with **catalog breadth × crawler
appetite, not pageviews**, so moving anon traffic onto the DB attacks the only variable that matters.

---

## 3. Sizing

| measured | |
|---|---|
| Bytes per catalog item | **24.2 KB** (67.5 MB / 2,792 items) |
| Share that is `media_links.raw_data` | **70%** (47.6 MB; ~7 KB per link × 2.5 links/item) |
| Prod today | 106 MB DB, 14 MB WAL, RSS 331 MB, heap 185 MB, cgroup limit 7.6 GB |
| Ingest cost per title | ~2–4 provider calls |

- A **2 GB cap is ~85,000 titles**. At 100/day that is ~2.3 years away, so the cap is a tripwire,
  not a constraint anyone will feel.
- **100/day is too slow to be the point.** A useful anon Discover wants 30–50k titles (0.7–1.2 GB),
  which is a seeded backfill of roughly 60–120k provider calls paced over weeks. Fine for TMDB,
  IGDB and Steam. Impossible for RAWG (20k/month), whose metadata role is already dropped (PL3).

---

## 4. Keeping the Fandex Score off the memory bill

> ⚠️ **THE WHOLE OF §4'S MEMORY ANALYSIS WAS WRONG, MEASURED 2026-08-28 → §13.** It was built on
> `poolWeight()`'s `JSON.stringify` estimate of ONE structure, and both halves of that were off: the
> pool is **13.5 MB of the 109.6 MB** a warm request retained (not the biggest thing — that was
> `facetCache.derived` at 86 MB), and interning the facet strings, lever 1 below, saves **0.4 MB**
> rather than the 1,997 → 200 bytes per item projected here. Levers 1–3 are struck. Read §13 before
> touching any of it. The CPU findings further down (the 100 µs/item decomposition, the
> `scoringContext` hoist) were measured and stand.

**The problem, as it was understood on 2026-08-27.** `_cache.vectors` holds one `DiscoveryVector`
per pool item and every scored request scans it. It is bounded by nothing but catalog size, and
AGENTS.md forbids capping it because truncation silently changes every score. Measured that day:
2,553 items × **2,537 bytes = 6.5 MB**, straight-line at 85k items **216 MB serialised**. That
premise survived one day.

**Where the bytes are** (`poolWeight()` reports the split as of 2026-08-27; ⚠️ serialised, and §13
is why that does not size a fix):

| per pool item | bytes | share |
|---|---|---|
| `facets` | **1,997** | 79% |
| everything else (title, slug, posters, sources, scalars) | 540 | 21% |
| facet occurrences per item | 24.9 | ~80 bytes each |

Catalog-wide there are 19,799 distinct vocab terms against ~63,600 facet occurrences: **each facet
string is already stored once in the vocab and then copied into every item that carries it.** That
is the whole problem in one sentence, and it gets better with scale, not worse (reuse rises as the
catalog grows).

### The levers, cheapest and safest first

1. ~~**Intern the facet strings.**~~ ❌ **STRUCK 2026-08-28, measured.** Interning every live facet
   array — 130,737 occurrences down to 22,341 distinct objects, **5.85× reuse** — saved **0.4 MB**
   of 108. The projection below (1,997 → 150–200 bytes/item) was serialised arithmetic; retained
   heap does not work that way, because the strings are already shared and the objects are small
   next to what actually held the memory. → §13
2. ~~**Stop holding display data in the pool.**~~ ❌ **STRUCK.** The whole pool is 13.5 MB of 109.6;
   the display half of it is a rounding error, and removing it costs a SQLite lookup on every ranked
   page.
3. ~~**Go columnar.**~~ ❌ **STRUCK for memory.** Might still be worth it one day for scan locality;
   it is not a memory fix, and it was the expensive one.
4. **Invert the index, so a request stops scanning everything.** Postings lists (facet → item ids)
   instead of a full scan: union the profile's facets, score only the candidates that share one.
   ⚠️ Correctness hinge worth stating up front: an item sharing NO facet with the profile scores
   exactly the baseline, so it never needs visiting, only listing. Whether that holds depends on
   the non-facet terms in the score (community prior, recency); check `computeFandexScore` before
   assuming it. Same memory as 3, organised by facet instead of by item.
5. **Curate pool membership.** Only items above a quality bar, or acted on, or in a snapshot, join
   the pool. ⚠️ **This is the only lever that changes scores**, because IDF is computed over pool
   membership. It needs a deliberate decision, a stable rule (never a moving window), and a re-tune
   afterwards → [[fandex-score-h5]]. Treat it as the fallback, not the plan.
6. **Move the pool into SQLite.** Last resort. RAM becomes page cache and per-request CPU rises;
   ⚠️ `better-sqlite3` is synchronous and in-process, so a heavy query blocks the event loop for
   every other request.

### ⚠️ MEASURED 2026-08-27: memory is not the wall. CPU is, and it arrives sooner.

`scripts/probe-score.mjs`, dev machine, real DB. **Prod's container is slower, so read these as a
floor, not a ceiling.** Two runs, hence the ranges.

| | measured |
|---|---|
| Per item scored | **99–155 µs**, and strictly linear (checked at 1×, 4× and 20× the pool: 51,060 items scored in one pass) |
| Scoring the whole pool (2,553) | **243–392 ms** |
| `find()` warm, end to end | **384–610 ms**, so scoring is roughly two thirds of a Discover request already |

PROJECTION, straight-line because the measurement is straight-line:

| pool | scoring CPU per scored request |
|---|---|
| 2,553 (today) | 0.25–0.39 s |
| 10,000 | **~1–1.5 s** |
| 30,000 | 2.9–4.6 s |
| 50,000 | **4.8–7.7 s** |
| 85,000 | 8.1–13 s |

`better-sqlite3` is synchronous and in-process, so that time is not "a slow request", it is the
whole server blocked. **The plan in §7 is unshippable as written past roughly 10k items**, which the
memory levers above do nothing about.

### Why an item costs 100 µs, which is the good news

| component | µs/item | share |
|---|---|---|
| `applyIpFacets()` | **91–101** | ~60–67% |
| `getScoringConfig()` | 18–19 | 12–24% |
| the actual arithmetic, sorts and `reasons` | ~30 | ~20% |

`getScoringConfig()`, `getIpAliases()` and `getItemIpOverrides()` each cache their result and run a
cheap signature `SELECT` to check freshness. Each is fine. **`computeFandexScore` calls them once per
ITEM**, so scoring 50k items runs 100k+ signature queries, and ~79% of Fandex Score CPU is cache
validation rather than scoring. Both helpers already accept pre-loaded maps (`applyIpFacets`'s `pre`
parameter, which `buildEntries` uses and the scoring path does not), and `find()` already holds the
profile, so hoisting all three out of the loop is a contained change that cannot alter a score.
**PROJECTION: ~5× less CPU, so 50k items goes from ~5–8 s to ~1–1.6 s.** Still not a request-path
number, which is why it is necessary and not sufficient.

### The rest of the stack, in the order that actually matters

1. ✅ **DONE 2026-08-27. Hoist the three per-item cache checks** out of the scoring loop.
   `scoringContext()` is built once per pass and threaded through the eight loops that score more
   than a handful of items (`find`, library, calendar, facet/mine, discover/scores, detail/similar,
   relatedRails, liveDiscover). **Measured 105.2 → 20.6 µs per item (5.1×)**, `find()` warm from
   384–610 ms down to 185–206 ms, and the projection at 50k items from 4.8–7.7 s to ~1.1 s.
   Verified two ways: `scoringContext.test.ts` (five properties, including an ip alias and a
   per-item override) and the probe scoring the whole real catalog both ways — **2,553 identical,
   0 different**.
   ⚠️ What it trades away: a scoring config or alias edit landing MID-PASS is now seen by the next
   pass instead of the next item. No surface has ever relied on that, and the test pins it.
2. ✅ **DONE 2026-08-27/28. Precompute per-user scores, then move the pass off the request path.**
   §11 cached one `Float64Array` per (user, profile, pool); §12 stopped the FIRST request after a
   change from paying for it. Post-rating request 397 → 117 ms, and the catalog-scaling half of that
   is now a chunked background job.
3. **Inverted index (facet → item ids).** ⬜ **Not built, and no longer urgent.** Its two jobs were
   to make the recompute incremental and to bound a cold pass; §12's chunked background pass with a
   stale-serve took the pressure off both, since no request waits for either any more. Still the
   right answer if the background pass itself becomes too expensive to run per rating at 50k.
   ⚠️ Check `computeFandexScore`'s non-facet terms before assuming an unmatched item can be skipped
   rather than visited.
4. ~~**The memory levers 1–3 above.**~~ ❌ Struck 2026-08-28 → §13. What replaced them: the facet
   cache had been storing every parsed provider blob, and dropping those took a warm request from
   109.6 MB to 39.9 MB — 4× what all three levers together were projected to save, in a two-line
   change.

Every step here is output-preserving, which makes them testable the strongest way available: same
catalog, same profile, byte-identical scores before and after. `scripts/capture-find.mjs` exists so
that comparison stops being hand-rolled each time. Pool membership (§4 lever 5) remains the only
knob that changes what a score IS.

---

## 5. Housekeeping: evict bytes, not rows

**70% of the file is `media_links.raw_data`.** Dropping the blob and keeping the item row reclaims
almost all of the space while the URL, the stored slug, the FK graph and every user relation
survive. Deleting rows instead is what makes public pages start 404ing, and the archive already
records "pruned browsed items lose their public URLs" as an accepted loss from last time.

⚠️ The price of dropping a blob: a future `PROJECTION_VERSION` bump cannot re-derive that item
without refetching it → [[lazy-heal-vs-mass-reprojection]].

**Never evict** anything with a user relation (the boot prune already works this way), anything a
snapshot references, anything `franchise_members` / `ip_alias` points at, or anything that has been
in the sitemap recently. **Evict first**: thin `browsed = 1` rows at projection version 0, zero
detail views, released long ago with few votes, no poster and no overview.

⚠️ **Do it continuously in small batches, and never let a backlog build.** Precedent: PR16 pruned
546,754 rows for ~1 hour of sustained CPU and **12.8 GB of WAL churn to S3, which blew the Railway
spend cap and took the site down** (2026-07-22, → [[prod-incidents]]). That is ~24 KB of WAL per row
deleted. Steady state at 100 items/day is 2.4 MB/day, i.e. nothing. The danger is exclusively the
catch-up burst, and **checking Railway usage is an explicit precondition for any bulk operation.**

---

## 6. Open questions, before this is a plan anyone executes

1. ~~**Provider terms at this scale.**~~ **READ 2026-08-28 → §17.** Answer in one line: TMDB caps
   caching at six months (an AGE cap, which a refresh tier satisfies — now enforced, §17b), Steam
   states no limit, and **IGDB is the blocker** (24-hour cache under the Twitch DSA, contradicted by
   its own webhooks product). The non-commercial question is unchanged by scale and belongs to H3.
2. **Refresh budget.** The treadmill scales with catalog SIZE, not ingest rate: 85k items at one
   call a month each is 85k calls a month, and every refresh rewrites rows, which is WAL, which
   Litestream ships. Size the tiers deliberately.
3. **Restore drill at the new size.** It is already due at 106 MB. Re-run it at 1–2 GB before
   trusting the backup, and remember any schema SQL must parse on Litestream's SQLite (~3.40).
4. ~~**Scoring at 50k.**~~ Measured 2026-08-27, see §4: **4.8 to 7.7 s of blocking CPU per scored
   request**, which is the finding that reorders this whole plan. Re-run `scripts/probe-score.mjs`
   after phase 0 and after any change to `computeFandexScore`.

---

## 7. Build order

| phase | what | why now |
|---|---|---|
| 0 ✅ | Hoist the three per-item cache checks out of scoring (§4) | Done 2026-08-27, measured 5.1×. See Progress above |
| 1 | Enrich titles we already store, rather than adding rows | Nearly free, and it makes the "Available on" filter work |
| 2 | Serve anon Discover from the DB, extending the snapshot pattern | Kills the crawler cost and the outage-blank-page failure |
| 3 | Split the shelf from the scoring pool (§4 levers 1–3) | Load-bearing: everything after it is cheap, nothing before it is safe |
| 4 | Seeded backfill to 30–50k with tiered refresh | The breadth the anon surfaces actually need |
| 5 | Housekeeping by bytes, with the never-evict list | The size cap, which will not bind for years |

Phases 1 and 2 stand alone and are worth doing whatever happens to the rest.

---

## 8. Phase 1, part one: Discover reads the availability we already hold (2026-08-27) — SHIPPED

The reported symptom was the "Available on" filter counting 0 on every chip
(`advanced-filters.md` §6c). Half of that was a games outage; the other half is that Discover's feed
is built from provider LIST payloads, which carry no watch providers at all. **The data was already
in the database**: 1,536 tmdb links locally hold a `watch/providers` blob.

`lib/availability.ts` reads it, `annotateAvailability()` attaches it to a batch, and `/api/discover`
calls it beside the user-state annotation. **No provider call. No merge. No full-blob parse:** SQL
pulls out the winning region's small object and only that gets `JSON.parse`d.

**Measured after (local dev, real DB):**

| | |
|---|---|
| Query cost | 5 ms for 60 ids, 17 ms for 200, 30 ms for 400, 187 ms for all 2,781 (~0.07 ms/id) |
| Past-window movies now carrying availability | **17 of 20** |
| Default upcoming feed | 4 of 54, which is correct — an unreleased film streams nowhere |
| End to end | picking a chip narrows the list and the sheet's button reads "Show 1 title" |

⚠️ Rules this had to keep, each pinned by `availability.test.ts`:

- **The region fallback must match `mergeLinks`/`pickRegion` exactly** (country → US → GB → first
  key). If they drift, the filter and the item page disagree about the same title.
- **Bucket precedence is flatrate → free → ads → rent → buy**, and a projected row's stored
  `offerType` wins over re-deriving it. Getting this wrong says a film is "on Netflix" when it is
  only rentable.
- **Absent, never `[]`.** An empty array claims "on no service", and `matchesPlatforms` hides
  exactly those.
- **`linkable: false` items are skipped.** Their `id` is still a provider id, so a lookup would
  match nothing at best and the wrong row at worst.

**Not done, and deliberately out of this step:** the daily job that FILLS availability for titles we
hold but have never detail-read, and extending the same annotation to `/api/home` and the calendar.
Those are the rest of phase 1.

---

## 9. Phase 1, part two: the catalog fill job (2026-08-27) — SHIPPED

A row written from a provider list payload is thin: projection version 0, genres and a poster, no
credits, no keywords, no watch providers. Until now those healed **only when somebody opened the
title**, so an item nobody clicks stayed thin forever. `lib/catalogFill.ts` walks the same backlog on
a timer.

**It is not a new fetch path.** It calls the same `healLinks` the detail route does, so there is one
definition of healed and one place that writes. What is new is the ordering and the pacing.

- **Order**: items somebody acted on, then pool items (`browsed = 0`), then everything else by oldest
  sync. Pinned by `catalogFill.test.ts`, because the order is the only judgement in the file.
- **Pacing**: 10 items every 30 minutes, ~480/day, one provider call each. Local backlog was 680
  items, so it drains in about a day and then costs one cheap SELECT per pass.
- **Scheduling**: unref'd interval, after `pruneDone`, and **two minutes after boot rather than at
  boot**.

⚠️ **The boot-delay is a measurement, not caution.** The first scheduled pass reported `healed: 0`
on ten items that heal fine in 600–1,200 ms when run by hand a minute later. Boot is the slowest the
process ever is (cold routes, no Twitch token yet), and under the request path's 2.5 s per-call cap
every item took the `timeout` branch. That branch still persists the late result, so no work was
wasted, but the pass reported zero and looked broken. The fill now uses a **10 s per-call budget**,
because the request-path cap exists for a person waiting on a page and nobody waits for this.

⚠️ **This pacing is for a 680-item backlog, not for phase 4.** When 30–50k titles start arriving
thin, 480/day drains far too slowly, and the right response is to re-derive the numbers against
`docs/scalability.md`, not to turn the dial up and hope.

**Still open in phase 1:** extending `annotateAvailability` to `/api/home` and the calendar, so their
cards can show where a title streams too.

---

## 10. Phase 2, first slice: an outage stops emptying Discover (2026-08-27) — SHIPPED

Not the whole of phase 2. The one brick worth laying immediately, because we were living inside the
failure it fixes: on prod, RAWG latched on its quota 401 and IGDB answered 9 of 9 requests with
network errors, `?section=games` returned `{"items":[]}`, and **the entire games category vanished
from Discover while thousands of games sat in the database.**

`lib/catalogFeed.ts` serves stored rows for a type and window when the provider hands back nothing.
Wired into both places a section can come back empty: the `?section=` load-more branch and the
anonymous browse fan-out, **per section**, so one dead provider cannot take the other two categories
with it.

Decisions worth not re-litigating, each pinned by `catalogFeed.test.ts`:

- **Empty is the only trigger.** A short page is a real answer (the window genuinely holds few
  releases). Topping it up would make one feed out of two sources with one order.
- **Date order, not popularity.** `media_items` holds no popularity signal; votes live inside link
  projections, and reading those is the merge path this file exists to avoid (41 MB for the real
  library). Discover is a timeline, so date order is both the cheapest answer and an honest one.
  Taste ranking still happens downstream, through the same `decorateSection` path.
- **Pool membership is NOT applied.** The pool is a scoring candidate set; this asks "what do we
  have to show", and a `browsed` row we hold is a fine thing to show during an outage.

⚠️ **Found by running the pipeline rather than reading it**: the first version shipped 20 items that
were all `linkable: false` with no slug. Both uuid resolvers skip items without `raw`, and a catalog
row has none — it IS the row. `persistDiscoverBatch` now passes a uuid `id` straight through
(provider ids are composites, so they can never collide). Without that check the fallback would have
replaced an empty category with a full page of cards nobody could click, which is a worse failure
than the one it fixes and would have looked fine in every test that did not click something.

⚠️ **Verification honesty**: the fallback's own logic, shape and pipeline output are covered by
tests and by a scripted run through `decorateSection` → `persistDiscoverBatch` → annotate (every
item linkable, slugged, scored). **The live trigger has NOT been exercised end to end**, because
reproducing it needs both games providers down at once, and locally IGDB is healthy. The prod
symptom that motivated it is recorded in TASKS.md "Needs Nils" #2.

---

## 11. Phase 3, first half: scores are computed once, not per request (2026-08-27) — SHIPPED

`fandexScoresFor()` in `discovery.ts` computes one `Float64Array` of scores per (user, profile,
pool) and `find()` reads it by index. A score only changes when the ratings, the scoring config or
the item's facets change, so recomputing it on every page load was recomputing a known answer.

**And then the measurement moved the target again.** Decomposing `find()` (190 ms warm) turned up
something bigger than the scoring:

| | before | after |
|---|---|---|
| `librarySignature()` | **63 ms** | **1.4 ms** |
| `buildProfile()` (a cache HIT — the time was all signature) | 61 ms | 1.6 ms |
| Fandex scoring inside `find()` | ~60 ms | ~0 (precomputed) |
| **`find()` warm, whole** | **190 ms** | **86 ms** |
| `GET /api/discover` end to end | 198–248 ms | **81–92 ms** |

⚠️ **A cache key was more expensive than the thing it guarded, and it was a VIEW that made it so.**
`librarySignature` asked `user_library` for a COUNT and a MAX. `user_library` is a view over
`user_item_state` built from CTEs with `json_group_array` and two GROUP BYs, so every call
materialised the whole thing: **69 ms**, three times per request, to produce a cache key.

Two changes, both measured on the real DB:

- Sign off the **base table**, not the view. The count differs (the view is one row per item, the
  table one per item-and-source) and that is fine twice over: a signature only has to CHANGE when
  the data changes, and per-source is strictly more sensitive. The value shifts once, so every
  profile recomputes once.
- Add **`idx_links_item_synced ON media_links(media_item_id, last_synced)`** (db.ts). Without a
  covering index, `MAX(last_synced)` fetched every matching row, and a `media_links` row carries
  ~7 KB of `raw_data` — tens of MB of pages read to collect one integer per row. **41.5 → 1.0 ms**,
  42 ms to build, no measurable file growth.

**Verified**: full suite green, and the four scores captured before the change come back identical
(Pan's Labyrinth 83.6, Cars 55.7, Asterix and Cleopatra 65.6, The Twelve Tasks of Asterix 59.2).
`FANDEX_NO_CACHE=1` bypasses the precompute so `scripts/probe-score.mjs` can measure both paths in
one run: **193 ms with, 255 ms without**, at 2,553 items. That gap is the part that scaled with
catalog size, and it is now flat.

**Still open in phase 3**, and the reason it is half and not done: the memory levers (interning,
dropping display data, columnar) and the inverted index. Also unbuilt: moving the recompute itself
to a background job. At 2,553 items it costs ~55 ms on the first request after a rating; at 50k it
would be ~1 s on that one request, which is when it stops being acceptable.

### 11b. …and then the two things that were left

With scoring precomputed, `find()`'s remaining 86 ms was two queries and one loop, both of which
also grew with the catalog. Same treatment:

- **`getUserStateMap` asked two VIEWS with an `IN` list of every pool id.** 23 ms at 2,553 ids
  against 15 ms for the user's whole state fetched in one go — and the user's state is bounded by
  THEIR library (96 wishlist + 1,942 library rows here), not by the catalog. ⚠️ **It would also have
  thrown past ~32k items**: SQLite's default variable limit is 32,766, and the growth plan targets
  30–50k. Above 500 ids it now fetches the whole user; below that it still names them, which stays
  cheaper for a detail page or one batch of cards.
- **The ranking score (`scoreFacets`) is cached alongside the Fandex Score**, on the same key, for
  the unrefined profile only — a seed or a manual pill rewrites the weights per request and takes
  the recompute branch (verified: seeding moves the top score 21.64 → 27.05).
- **`reasons` are built for the RETURNED PAGE only.** They were computed for every item in the pool
  and all but ~60 thrown away, and nothing else reads them — not even the sort.

| `find()` warm, same machine and DB | |
|---|---|
| This morning | 384–610 ms |
| After the phase-0 hoist | 185–206 ms |
| After the precompute + the signature/index fix | 86 ms |
| After the state-map and rank-score fixes | **32 ms** |

**Verified byte-identical**, which matters more than the number: four request shapes (default sort,
date sort, type+year filtered, text query) captured against the committed code and again after,
comparing ids, Fandex scores, ranking scores and every reason label and contribution. **16,502
bytes, identical.**

---

## 12. Phase 3, second half: nothing on the request path scores the catalog (2026-08-28) — SHIPPED

§11 stopped a WARM request from scoring. It did not stop the first request after a change, and at
30–50k items that request is 0.6–1.0 s of BLOCKING CPU on a synchronous in-process database, which
is not a slow request but a stopped server.

`fandexScoresFor()` now **serves the previous numbers and refreshes them in the background**, in
512-item chunks with `setImmediate` between them (~10 ms of CPU each, measured; a timer set to 1 ms
fires four times during a 2,553-item pass). A user with no cached entry at all still scores
synchronously — there is nothing to serve and no honest way to fake it, and it happens once per user
per process.

⚠️ **Staleness is fine, MISALIGNMENT is not**, and that distinction is the whole design. The scores
live in a `Float64Array` indexed by position in the pool's vector array, so if the pool changes and
the array does not, index *i* stops meaning `vectors[i]` and one title renders another title's score
— silently, and plausibly, because both numbers are real. So `poolSig` is tracked separately from
`sig`: `sig` says "these numbers are current", `poolSig` says "index *i* still means `vectors[i]`",
and only the second is a correctness question. When the pool moved, the entry is **remapped** by id
through a Map built from the ids it was computed against (~10 ms at 50k, against ~1 s for a
rescore); an item NEW to the pool gets `NaN`, which the whole stack already reads as "no score yet"
and renders as `fandexPending`.

**And the decomposition moved the target again, twice.**

| the first request after a rating | |
|---|---|
| This morning | 397 ms |
| Fandex scoring's share of it | ~55 ms — the part everyone was looking at |
| `getLibraryFacetAnalysis`'s share | **350 ms** |
| After both | **117 ms** |

`analyzeLibraryFacets` was reading `ml.raw_data` for every library row. It never PARSED it
(`getDerivedForItem` only parses on a miss) but SQLite still had to fetch it: ~7 KB a row, 1,942
items, tens of MB of pages to reach a cache that then ignored them. It takes the same two-pass shape
`buildEntries` took in §A, and derives nothing at all for unrated rows (1,688 of 1,942 here are
rated). **396 → 71 ms warm**, output byte-identical over the whole analysis (8,064,556 bytes).

⚠️ **And then the freshness token turned out never to have worked for 1% of the catalog.** It was
SQL `LENGTH()` against JS `.length`, which count different things — code points and UTF-16 code
units. Any payload with an astral character (an emoji in an overview, a mathematical-alphanumeric
letter in a title) made them disagree, so the peek looked under a key `getDerivedForItem` would
never write: **56 of 7,006 links, 55 items, which had never once hit the facet cache** and were
re-read, re-parsed and re-merged on every pool rebuild and every library analysis. A permanent cache
miss has no symptom — the answer is right every time, it just costs what the cache was built to
save. Both sides are UTF-8 bytes now (`OCTET_LENGTH` / `Buffer.byteLength`), which is also **4–8×
cheaper**: `LENGTH()` on TEXT has to decode the whole string to count characters, and that scan runs
over the pool on every rebuild. Pool pass-1 query **67–84 → 8–12 ms**; `find()` COLD **1,502 → 890
ms**. Pinned by `facetCacheFreshnessToken.test.ts`, which fails against the old code.

**Verified**: `scripts/capture-find.mjs` over five request shapes (default sort, date sort,
type+year filtered, text query, deep offset) — ids, slugs, both scores, the center, `fandexPending`
and every reason label and contribution — **372,500 bytes, identical**. Plus
`discoveryScoreRecompute.test.ts` (stale-serve, remap alignment, the pending flag, `FANDEX_NO_CACHE`)
and a scripted run on a copy of the real DB proving both change paths converge to exactly the
synchronous answer.

## 13. Phase 3's memory question, re-measured — and §4 was wrong (2026-08-28)

`scripts/probe-memory.mjs` measures RETAINED heap (`--expose-gc`, release one structure at a time)
instead of `JSON.stringify` length. It reversed §4 completely.

| what a warm Discover request retained | before | after |
|---|---|---|
| **total** | **109.6 MB** | **39.9 MB** |
| `facetCache.derived` (2,553 entries) | 86.1 MB | 16.4 MB |
| `libraryAnalysis.facets` (1 entry) | 5.3 MB | 5.3 MB |
| the discovery pool | 13.5 MB | 13.5 MB |
| per pool item, all-in | 42.9 KB | 15.6 KB |

**The pool was never the problem.** It is 12% of the total, against §4's claim that it was "the
biggest single thing in memory". And interning — §4's lever 1, the cheap safe one — was measured at
its theoretical best: every live facet array, 130,737 occurrences collapsed to 22,341 distinct
objects, **5.85× reuse**, for **0.4 MB**. The 1,997 → 200 bytes/item projection was serialised
arithmetic about strings that were already shared.

**What was actually there.** `facetCache.ts`'s own header says it must never cache parsed
`raw_data`, in those words, with the OOM history as the reason. It cached all of it: `mergeLinks`
returns `sources[].data` — the entire parsed payload per link — and the cache stored the projection
whole. **19,311 of 25,518 serialised bytes per entry, 76%.** No caller wanted it: `/api/library` and
`/api/calendar` each destructure `sources` off and rebuild it with `data: {}` (the 2026-07-30 audit
caught the same blobs going over the WIRE and never thought to look at the cache), and
`loadMembershipGroups` even documents "raw per-source blobs aren't exposed by the cache", which was
the intent and not the behaviour. `/api/detail`, the one surface that needs them, calls `mergeLinks`
directly. The cached type now says so, so `tsc` is the proof rather than a comment asking callers to
remember.

**Three rules out of this, in descending order of how much they will save someone:**

- **`JSON.stringify` length does not size a memory fix.** It is fine for a growth RATE and it lied
  about both the ranking and the magnitude here. Reach for `probe-memory.mjs`.
- **A cache's biggest entry field is usually something nobody reads.** Two separate audits measured
  `sources[].data` on the wire; neither looked at the process holding the same bytes for weeks.
- **Price a cache's ENTRY before choosing its bound.** `facetCache.derived`'s `max: 6000` was chosen
  when an entry was assumed small; it was 34 KB retained, so the cap was a **~200 MB** ceiling. It
  is ~39 MB now.

⚠️ **The next real blocker for phase 4, found here and NOT fixed.** That 6,000-entry cap is fine at
2,553 pool items and fatal at 50k: `buildEntries` peeks the cache for every pool item, so a 50k pool
would evict what it just wrote and miss on **every** rebuild — a full re-derivation (JSON.parse of
~875 MB of blobs) every time the content signature moves, against ~890 ms for a cold rebuild at
2,553 today. Raising the cap does not help either: 50k × 6.4 KB is ~320 MB of heap. The honest
answer is to stop deriving the pool from blobs at request time at all — **persist the projection**
(a `media_item_projection` row per item, written by the fill/sync jobs) so a rebuild is a table scan
rather than a re-derivation. That is a schema change and a phase-4 decision. Size it before starting
phase 4, not during.

---

## 14. Phase 2, second slice — and why the third one waits for phase 4 (2026-08-28)

Picking phase 2 back up after phase 3 closed turned up a dependency this document
had backwards.

### The browse half is blocked on BREADTH, which is phase 4

Serving anon Discover from the DB by default needs a catalog worth serving. Measured
2026-08-28, the whole browse window:

| direction | game | movie | show | of which `browsed` |
|---|--:|--:|--:|--:|
| future (today → +550d) | 59 | 52 | 42 | **128 of 153** |
| past (−550d → today) | 99 | 110 | 25 | 88 of 234 |

**153 items in the future window, and five sixths of them are rows the provider feed
itself wrote** while somebody scrolled past. Serving that as the default browse would
be a circular feed, thinner than TMDB's upcoming list and made of the same data one
step staler. Phase 4's backfill is the prerequisite, not phase 3's shelf/pool split.

Two more measurements that shrink the case for doing it sooner:

- **Discover has no crawler cost to kill.** `/discover` is in `robots.ts`'s
  `DISALLOW` list and is entirely client-rendered, so no crawler fetches it or
  `/api/discover`. §2's "kills the crawler cost" row belongs to the FACET pages,
  which are a different surface with their own plan (`docs/seo.md`).
- **Anon browse already costs almost nothing.** `discoverFeed`'s `_pageCache` holds
  each page for 15 minutes across every visitor, so the fan-out is ~5 provider calls
  per quarter-hour regardless of traffic.

⚠️ **A cold-facet-page number was attempted and thrown away.** Prod had just
redeployed, and a CONTROL run with no page request at all moved TMDB +9, IGDB +1,
Steam +4 and Trakt +1 in six idle seconds — the whole delta a `/tag/` load appeared
to cause. Boot-time jobs make prod unmeasurable for a while after a deploy. The "a
cold `/tag/` page should now cost 10 calls" figure remains a PREDICTION.

### What did ship: search asks our own catalog first

§1 always said "a text search hits the DB first and falls through to the providers
only when we have no good answer". Half of that was already true and nobody had
noticed the other half was gated: the client calls `/api/discover/find` (our catalog)
for the primary results and `/api/discover?q=` (the providers) for "More from the
databases" — **but `find` was `withUser`**, so a logged-out visitor's search was
answered by the provider fan-out alone. Five uncached calls, two of which (RAWG on
its quota, Letterboxd with no key) 401 on prod every time, to answer a question the
catalog often already held.

`find()` now takes `userId: string | null`. The rule that makes it safe is that every
per-user field is empty **by construction** rather than by filtering: no profile is
built and no state map is fetched, so there is no branch that could return one
visitor another's state. `/api/discover/facets` had been public since 2026-08-18 for
the same reason, but the Discover call site kept its own `authed &&` gate, so the
People and Tags groups stayed invisible for ten more days. → `discoveryAnonSearch.test.ts`

**And the provider search was the last uncached provider boundary in the app**, which
AGENTS.md has required of every other one since August. Now `sharedCache`d for 15
minutes on (type, lowercased query), never caching an empty result. Measured on a
production build: `q=dune` **666 ms cold, 4 ms warm**.

⚠️ **`max: 60`, and the number is measured.** An entry carries each item's `raw`
payload, and `GET /api/dev/dbsize?caches=1` prices one at **51,003 bytes** over five
real queries. The first draft said 150 on a guess of "tens of KB" — a 7.7 MB ceiling
for a cache that mostly serves repeats inside one 15-minute window.

### What "no good answer" cannot mean

The obvious next step — skip the provider call entirely when the catalog answers
well — **does not survive scrutiny, and should not be attempted with a cleverer
heuristic.** Any bar has to decide completeness from our own rows, and a title is a
prefix of its own sequels: an exact match on "Blade Runner" would hide *2049*, and
"Cars" would hide *Cars 3*. The catalog cannot know what it is missing. The local
half is served first and fast; the provider half stays, and the cache is what makes
it cheap.

### Verifying an anonymous surface without logging out

`/api/auth/logout` bumps `session_epoch` and kills Nils's own browser session, and
the session cookie is `httpOnly` so JS cannot clear it. **`127.0.0.1` is a different
cookie jar from `localhost`**, which gives a genuinely anonymous context on the same
server. ⚠️ It must be the **`prod` launch config**: `next dev` rejects `127.0.0.1`
outright (403 on every chunk, HMR websocket refused), so the page never hydrates and
looks exactly like the documented dev-hydration failure.

---

## 15. Phase 4, step 1: the derived projection lives on disk (2026-08-28) — SHIPPED

§13 flagged `facetCache.derived`'s 6,000-entry cap as phase 4's blocker. It is, and
the size of it was measured rather than assumed — by shrinking the cap instead of
growing the catalog, which is the same ratio:

| pool rebuild | |
|---|--:|
| memory-warm | **64–72 ms** |
| memory 2.1× oversubscribed | 368 ms |
| memory 5.1× oversubscribed | 436 ms |
| memory 12.8× oversubscribed | **495 ms** (7.7×, and saturating) |
| cold, nothing cached anywhere | 590 ms |

The penalty saturates because `buildEntries` switches to a bulk read once most
items miss, so a thrashed rebuild simply *is* a cold one. That 590 ms decomposes as
107 ms reading 49 MB of blobs, 148 ms `JSON.parse`-ing them, and mergeLinks +
extractFacets for most of the rest. **A 50k pool sits permanently in the saturated
case: ~10 s of blocking CPU per rebuild**, on the 5-minute TTL plus every content
change.

`media_item_projection` is the same `{facets, merged}` value on a medium that costs
~75× less than RAM. The cap stops mattering:

| pool rebuild, projection table present | |
|---|--:|
| cold, table populated | **175 ms** |
| memory 5.1× oversubscribed | 171 ms |
| memory 12.8× oversubscribed | 171 ms |

**Verified byte-identical** with the table cold and warm: `capture-find.mjs` over
five request shapes (372,500 bytes) and the whole `analyzeLibraryFacets` output
(8,064,556 bytes).

### Three things that are not free choices

- **The key omits `scoringConfigSignature()`**, which the MEMORY key includes. In
  RAM that is a free safety margin (raw facets do not actually depend on the
  config). On disk it would mean every tweak in `/dev/scoring` orphans the whole
  table and rewrites it: at 50k items, ~315 MB of WAL for Litestream to ship, which
  is the shape of the PR16 incident that blew the spend cap. Freshness is
  `(last_synced, raw_len)`, which is what actually determines the value.
- **The DEFAULT region only.** Without that guard the real database stored TWO
  regions after a single session — `DEFAULT_COUNTRY` from the pool, the user's own
  country from `/api/library` and `/api/calendar` — **4,589 rows for a 2,553-item
  catalog**. Regions multiply, and each one is another ~315 MB at phase 4's target.
  Only the pool iterates the whole catalog, and it always uses the default; every
  other caller is bounded by one library or one month, which memory already covers.
- **NOT a `dbPrune` PRUNABLE_WHERE entry, and this is the one place that rule is
  deliberately not followed.** That predicate lists tables whose rows would take a
  USER'S OWN data with them; these are a pure function of `media_links` and cost one
  re-derive. Listing it would make every browsed row unprunable the moment it was
  rendered once, i.e. it would turn the boot prune off. `ON DELETE CASCADE` cleans
  up instead, pinned by a test.

Bounded by ROWS on the existing unref'd 15-minute sweep, in batches (PR16 again),
and with **no TTL at all**: a projection is stale only when its item's links change,
which the freshness token already catches on read. The sweep also clears rows for a
region it no longer persists, so a policy change self-heals instead of leaking.

⚠️ **`scripts/migrate.mjs` does not create this table**, or any other table in
`db.ts`'s CREATE block — it calls `runMigrations` only. Verified against a copy.
Harmless, because every query goes through `getDb()`, which runs that block first.

### ⚠️ What this does NOT finish

At 50k a rebuild is **~3.4 s, down from ~10 s**. Better, and still not a number that
can sit on a request path. The remaining cost is reading and parsing the projections
themselves (~315 MB at 50k) plus building vectors and folding the vocab.

**The next step is to stop rebuilding the pool wholesale.** `getCache()` already
patches membership changes incrementally; a CONTENT change forces a full rebuild
because un-counting a departing item's vocab contribution needs its RAW (pre-alias)
facets, and the pool vector only carries post-alias ones — which is exactly what the
code comment in `getCache()` says. **The projection table now stores those raw
facets**, so the missing input exists. Add a `WHERE updated_at > <last build>` query
for the changed set and the rebuild becomes proportional to what moved, not to the
catalog. That is the step that clears phase 4, and it should come before the backfill
rather than after it.

---

## 16. Phase 4, step 2: a content change patches the pool (2026-08-28) — SHIPPED

§15 stopped the memory cap deciding what a rebuild costs. This stops most rebuilds
happening at all.

Any write that moved `media_items.updated_at` on a pooled row threw the whole pool
away: every sync, every ingest, every heal by the fill job. **It could not be
incremental before, and `getCache()` said why in as many words** — removing an item's
contribution needs its RAW (pre-alias) facets to un-count the vocabulary exactly, and
the pool vector only carries post-alias ones. `_cache.rawFacetsById` now keeps them
(the same `Facet` objects the derivation already produced, so roughly one pointer per
occurrence), which makes `unfoldEntry` an exact inverse of `foldEntry`.

Measured on the real catalog, with `updated_at` spread over real time so a change is
a change rather than "the whole catalog shares one second":

| items changed | pool cost | vs a rebuild |
|---:|---:|---:|
| 1 | **5 ms** | 16.2× cheaper |
| 10 | 5 ms | 16.1× |
| 100 | 9 ms | 10.0× |
| 500 | 25 ms | 3.4× |
| *(full rebuild)* | *87 ms* | |

What remains is a FIXED cost — `sortVocab` + `computeIdf` over the whole vocabulary —
rather than one proportional to the catalog. That is the property that matters at 50k.

### Exactness is the only interesting question

A patched vocabulary that is merely close is not a small bug. `computeIdf` reads those
counts, so every ranking on the site shifts, silently, with nothing to look at. So a
patched pool was compared against a rebuilt one **on the real catalog** — the tag
vocab with counts, every IDF weight to nine decimals, and the full facet arrays of
400 items: **identical, 1.7 MB of comparison**. Plus `discoveryContentPatch.test.ts`,
which diffs the two field by field over eight cases, including:

- a facet only the changed item carried, which must LEAVE the vocab rather than
  linger at count 0 where `computeIdf` still weights it
- a facet two items share when one drops it: 2 → 1, not 0 and not 2
- an item carrying no tags at all (nothing to unfold from `rawTagCounts`)
- a deletion, which still rebuilds — which row went is unknowable from an aggregate,
  because it is gone
- membership and content moving in the same pass

**Every check that could be wrong runs BEFORE anything is mutated**, and a throw from
`unfoldEntry` is caught and answered with a rebuild. A wrong patch costs one rebuild,
never a wrong pool.

### Three things worth not rediscovering

- ⚠️ **The changed set is `updated_at >= prevMx`, not `>`.** `updated_at` is
  `strftime('%s','now')`, so a write in the same second as the previous watermark is
  invisible to `>` — a silently stale vector, which is much worse than the handful of
  idempotent re-derivations the overlap costs. Pinned by a test.
- ⚠️ **`contentSignature` cannot see a re-sync inside its own second at all** (neither
  count nor MAX moves). That predates this work — the old code did not rebuild either
  — and the 5-minute TTL is what covers it. It is also why the tests bump
  `updated_at` by hand: they run in milliseconds, so without it every re-sync is
  invisible and the assertions test nothing.
- ⚠️ **A same-length payload swap defeats the facet cache's freshness token**, which
  is `(last_synced, OCTET_LENGTH)`. Writing this section's tests hit it by accident:
  swapping a genre "Steampunk" for "Cyberpunk" is nine bytes for nine bytes inside one
  second, so the token does not move and the cache correctly serves the old
  derivation. That is the documented limit of a length-not-hash token, and it is worth
  knowing before blaming the code.

### What still rebuilds, and what phase 4 needs next

- **An alias or bundle edit.** A bundle changes what EVERY vector's facets resolve to,
  so there is no changed set smaller than the catalog. Correct as it stands.
- **The 5-minute TTL**, deliberately not refreshed by a patch — it is the backstop
  against any drift no signature here is watching, and a stream of ingests must not be
  able to hold a patched pool open forever. ⚠️ **At 50k this is now the dominant
  remaining cost**: one ~3.4 s rebuild every five minutes, landing on whichever
  request arrives. Before the backfill, decide whether to raise it (the patch path is
  now proven equal to a rebuild, which is the argument for) or to move the rebuild
  itself off the request path the way §12 moved scoring. **Measure it at size first.**

With those two, phase 4's remaining work is the backfill itself: the seeded ingest,
the tiered refresh, and §6's open questions on provider terms at scale — which are a
reading task, not an engineering one, and are still unanswered.

---

## 17. The provider terms, read at last (2026-08-28)

§6 asked whether a large stored derivative is allowed before anyone builds one. Read
2026-08-28, from the primary sources rather than summaries. ⚠️ **Not legal advice, and
the wording matters more than this summary** — the links are there to be read.

| provider | stored-data position | items | verdict for a 30–50k catalog |
|---|---|--:|---|
| **TMDB** | Cache capped at **6 months**; "make derivatives" prohibited; free tier non-commercial | 1,617 | 🟡 **conditional** — see below |
| **IGDB** | Twitch DSA: storing copies needs **prior written authorization**, else a **24-hour** cache | 1,008 | 🟡 **open, running behind a kill switch** (§17c) |
| **Steam** | Terms *contemplate* storage (declare it, name the country); **no retention limit** | 809 | 🟢 fine |
| **RAWG** | non-commercial, 20k/mo | 741 | already dropped from the facet paths (PL3) |

Sources: [TMDB API Terms of Use](https://www.themoviedb.org/api-terms-of-use) §1.C ·
[Twitch Developer Services Agreement](https://legal.twitch.com/legal/developer-agreement/) ·
[Steam Web API Terms](https://steamcommunity.com/dev/apiterms) ·
[IGDB API docs](https://api-docs.igdb.com/)

### TMDB: the cap is on AGE, not size, and that changes everything

The clause forbids caching TMDB information **for longer than six months**. It says
nothing about how many rows you may hold. So a 50k catalog is not the problem; a 50k
catalog nobody re-fetches is. **The terms turn phase 1's vague "tiered refresh" into a
specified one: a hard maximum interval of six months, per row.** At 50k items that is
~275 refreshes a day, against a fill job already pacing 480.

⚠️ **Nothing was enforcing it, and nothing would have.** `healLinks` re-fetches a link
whose PROJECTION VERSION is behind (`isStale`, `detail/enrich.ts`); age is not part of
that test, so once an item heals its `last_synced` never moves again. The catalog was
compliant only by being younger than six months: the oldest tmdb link measured
2026-06-05, so the first silent breach would have landed **around 2026-12-02**.
`lib/retention.ts` fixes that — §17b.

Two clauses stay unresolved and are Nils's call, not an engineering one: **"make
derivatives of TMDB Content"** is vague enough that a projected, facet-extracted
catalog could be read into it, and the free tier is **non-commercial**, which the ads
plan (H3) already collides with independently of anything here.

### IGDB: the licence and the product contradict each other

The Twitch DSA permits storing copies only with prior written authorization or a
**24-hour** cache. Fandex holds 1,008 igdb links indefinitely, so it is already outside
that on a literal reading, before any backfill.

But IGDB's own API ships **webhooks whose only purpose is keeping your copy of their
data current**, its docs open with a paragraph about the accessibility of their data,
and it offers a commercial partnership. A product built to maintain your local mirror
is hard to square with a 24-hour cache limit.

**That contradiction is not resolvable by picking a number, and this project has been
wrong about provider terms twice.** It needs one email to `partner@igdb.com`.
⚠️ Note the standing rule in TASKS.md is about not inviting scrutiny from TMDB and
Trakt *while monetizing on their free tiers*; IGDB is not in it and Fandex is not
monetizing yet, so the calculus differs — but it is still Nils's call to send.

### What this means for the build order

- **Steam-sourced breadth is unblocked today.**
- **TMDB-sourced breadth is unblocked once the refresh guarantee exists**, which it now
  does (§17b). The non-commercial question is unchanged by scale and already tracked
  against H3.
- **IGDB-sourced breadth runs, behind a kill switch** (Nils, 2026-08-28). The question is
  open, not answered, so the decision was to keep going and make a "no" cheap:
  **`IGDB_ENABLED=0`** stops every IGDB call at once, and **`scripts/purge-igdb.mjs`**
  removes what is already stored. → §17c.

## 17b. Retention enforcement (2026-08-28) — SHIPPED

`lib/retention.ts` marks an ageing link's `projection_version` back to 0, which is
exactly the queue `fillCandidates` already selects and `healLinks` already drains. A
contract deadline therefore reuses the existing fetch, pacing, budget and logging path
and adds **one UPDATE**. It runs before the fill on each tick, because a refresh on a
clock outranks an enrichment that is not.

- **Marking degrades nothing.** `raw_data` is untouched, so facets, scores and pages
  read exactly as before; the row is only queued.
- **A one-month LEAD before the cap.** Marking at exactly six months would guarantee a
  breach on any failure. The month is room for the queue to drain, an outage to pass,
  and a title TMDB now 404s to be noticed while it is still legal to hold.
- **`retentionStatus().expired` is logged as an ERROR, not a warning.** It is not a
  threshold, it is a term being breached, and it should be unreachable while the fill
  drains — which is why it is measured rather than assumed.
- ⚠️ **There is deliberately no DELETE fallback.** If a row ever ages out because the
  provider will not serve it, the strict remedy is to drop the cached content — but
  TMDB-derived content includes `media_items.title`, `poster_url` and `release_date`,
  so a literal purge takes the public page with it. That is a data-loss decision for
  Nils, not one to encode from a reading of a contract. The lead time exists so it
  stays hypothetical; `expired > 0` in the logs is the signal that it did not.

## 17c. The IGDB kill switch (2026-08-28) — SHIPPED, and ENABLED

Nils's call: keep going with IGDB while the licence question is open, and make a "no"
cheap to act on rather than waiting for an answer that may take weeks.

**`IGDB_ENABLED=0` stops every IGDB call at once. The default is ON.** Default-on is
deliberate for a KILL switch: a typo in the env var should leave the site working, not
silently drop a third of the catalog's games. The failure direction that matters is the
loud one.

It hangs off `igdbConfigured()`, which this codebase already treats as "IGDB is
optional, no-op cleanly". ⚠️ **Two exported functions did not honour that contract** —
`getIgdbGame` and `searchIgdbGames` reached `igdbQuery` directly — so the switch would
have been a **throw** on the `/r/` resolver page rather than a no-op. Both self-gate now.

`igdbKillSwitch.test.ts` pins the property, not the pattern:

- every async entry point resolves empty rather than throwing
- **`fetch` is never called at all.** Asking is the half the licence question is about,
  not only storing, so a call that reached IGDB and discarded the result would still be
  wrong
- the pure formatters keep working, so data we already hold still renders
- a structural check fails any future `export async function` that reaches `igdbQuery`
  without the guard — the exact shape that leaked the switch the first time

All three behavioural checks were verified to go RED when a guard is removed.

### If the answer is no: `scripts/purge-igdb.mjs`

Flipping the switch stops the flow; it does nothing about what is on disk. That is a
separate, explicit step, because deleting catalog data is not something a config flag
should ever do by itself.

**It deletes LINKS, not items.** Proven on a copy of the real database:

| | |
|---|--:|
| igdb links deleted | 1,008 (5.0 MB of `raw_data`) |
| derived projections deleted | 908 |
| external ids deleted | 1,008 |
| `media_items` surviving | **2,770 (all of them)** |
| `user_item_state` surviving | **2,482 (all of them)** |
| FK violations after | **0**, `integrity_check ok` |

It reports the set that actually matters **before** touching anything: **100 items where
IGDB is the only source**, none of them acted on by a user. Those keep their row, uuid,
slug and title, but lose every provider link, so they have no refresh path left. That
set is the real decision, and its size is not guessable in advance.

⚠️ **Set `IGDB_ENABLED=0` and deploy it before purging.** Purging a running app that
still calls IGDB just refills what you deleted, and burns quota doing it.

⚠️ **A WAL-mode database is the `.db` file PLUS its `-wal`.** Copying only the `.db`
gives a pre-WAL snapshot that reads as a perfectly valid database with stale contents.
It bit this script's own dry run: **1,580 projections reported against the 908 actually
there**, because a recent DELETE was still in the WAL. That is a bad way to decide what
to purge, so the script now says what it is reading.

---

## 18. Phases 4, 2 and 5, completed (2026-08-28)

Everything the plan still needed, minus the weeks of paced provider calls the backfill
deliberately takes. All three are **off by default**, because one grows the database,
one changes where browse comes from, and one deletes bytes.

### Phase 4 — the seeded backfill (`catalogBackfill.ts`)

Six lanes, one per (type, direction), walked page by page from a cursor that survives a
deploy. It reuses the **same fetchers the Discover feed calls**, so there is one
definition of a candidate, one circuit breaker, one page cache, and games stay
dual-source. `BACKFILL_ENABLED=1` to run it; `BACKFILL_MAX_ITEMS` (50,000) is a real
ceiling, not a formality.

**Proven against real providers on a copy**: 2,770 → 2,807 items over three passes,
every lane advancing, cursors persisting, and the future window growing from 51/40/62 to
52/51/73 across movies, shows and games.

⚠️ **Two faults the live run caught that no unit test would have**, both worth keeping:

- **A lane was retired on page 1 with nothing seen.** RAWG is quota-latched, and
  `fetchGamePageAllSources` SWALLOWS a provider failure and answers `[]` — so an empty
  page cannot tell "this window is finished" from "this provider is down". That is the
  same `undefined` vs `[]` confusion the prune invariant exists to prevent, here costing
  a lane that silently never runs again. **Three consecutive empties now**, and any good
  page resets the count.
- **One lane was hammered while five starved.** `last_run` is `strftime('%s','now')`, so
  every lane a pass touches ends up in the same second and the least-recently-run sort
  cannot separate them. Lanes are now tracked within a pass, tie-broken by
  **declaration order** rather than alphabetically, which would have quietly
  re-prioritised the `LANES` list.

### Phase 2 — the browse switch (`catalogFeed.ts`)

Once a (type, window) holds enough stored rows, the anonymous browse and load-more read
the database and cost **zero provider calls**. `CATALOG_BROWSE=1`, threshold
`CATALOG_BROWSE_MIN` (200).

⚠️ **The gate is the design, not a guard on it.** Serving the 153 items the future
window held before the backfill would have produced a circular feed: thinner than the
TMDB list it replaced, made of the same data one step staler, and **it would have looked
like it worked**. Readiness is measured per type and per window because the lanes fill
at different rates.

### Phase 5 — housekeeping by bytes (`catalogHousekeeping.ts`)

70% of the file is `media_links.raw_data`. This drops **blobs, never rows**, so a title
keeps its uuid, slug, public page and every user relation — deleting rows is what makes
public pages 404, which the archive already records as an accepted loss from last time.

A **size** trigger (`HOUSEKEEPING_START_MB`, 1200), not an age one: there is no benefit
to dropping a blob from a small database, and it costs a refetch later. The never-evict
list names every table one by one the way `dbPrune`'s predicate does, and each clause
has its own test: acted on, episodes tracked, in a public snapshot, named by a franchise
override, still waiting to be healed, or never projected.

⚠️ It only touches rows at the CURRENT projection version and with a stored projection.
The blob is redundant **because** the derived form exists (§15); without that, dropping
it loses the data outright until a refetch. The price stands either way: a future
`PROJECTION_VERSION` bump cannot re-derive an item whose blob is gone.

### Also

- **The pool TTL is 5 min → 60 min.** A re-sync of an acted-on browsed row now patches
  instead of rebuilding, so every real change path is patched and the TTL is a pure
  backstop — the last full rebuild left on a request path.
- **`/api/health` reports all four jobs** (`catalog`), because a background job that
  reports nothing is indistinguishable from one that is not running, which this project
  has shipped twice.

### What is left, honestly

**Data, not code.** The backfill is paced at ~2 pages per 30 minutes because 30–50k
titles is 60–120k provider calls and every row is WAL that Litestream ships. Turning
that up is how it becomes the PR16 incident again. Switch it on, leave it for weeks,
and flip `CATALOG_BROWSE=1` when `/api/health`'s `catalog.browse.windows` says a type is
ready. The one thing still worth an answer is IGDB (§17c), and the kill switch is what
makes that answer cheap.

---

# The facet pills that matched nothing (2026-08-28) — SHIPPED

**The bug.** The Filters sheet's must-include / must-exclude pills matched NOTHING on the
Library and Wishlist tabs unless the pill was a genre tag. Selecting "Rebecca Ferguson ·
Cast · 6" on `/wishlist?tab=library` took the list from **1,943 titles to 0**, while the
same pill on the Progress tab beside it correctly returned Silo.

**Cause.** `/api/library` and `/api/calendar` ship `sources[].data` as `{}` — the
2026-07-30 payload fix, which took 30.7 MB of raw provider blobs off the wire. The client
predicate `matchesFacets` rebuilt `MediaLink[]` out of exactly that field and re-ran
`extractFacets`, which reads people from `tmdb.credits`, companies from
`production_companies` / `networks` / `involved_companies`, and franchises from
`belongs_to_collection` / `franchises`. All of it inside the blobs. With them empty the
derivation returned tag facets and nothing else, so three of the four facet kinds silently
matched zero items. Broken since 2026-07-30; found 2026-08-28 while wiring the Progress
tab's toolbar, which needed the same ids and got them the right way.

**Why nothing caught it for a month.** A pill that matches nothing renders identically to a
genuine zero result — same empty list, same count, no error. And `facetFilter.test.ts` only
ever exercised TAGS, the one kind that still worked, so the suite was testing the half of
the feature that wasn't broken.

## The fix: delete the client derivation, don't repair it

Both routes now ship `facetIds: facets.map(facetId)` — `facets` is already in hand from the
`getDerivedForItem` call each route makes, so it costs no query, no parse and no extra
derivation, only bytes. `matchesFacets` and `itemFacetIds` are **deleted**; `matchesFacetIds`
is the only matcher left, and every surface that filters (`/api/library`, `/api/calendar`,
`/api/progress`) feeds it server-computed ids.

**Deleting the derivation is the fix; adding the field is only what makes it possible.** A
client that cannot derive facets cannot derive them wrong, and `tsc` now rejects the old call.

**Verified on the real account against a prod build**, not just in tests: "Rebecca Ferguson ·
Cast · 6" → **5 titles** (Silo, A House of Dynamite, Dune, Dune: Part Two, Mission:
Impossible - Fallout); the same pill on the Wishlist tab → Dune: Part Three. Checked all four
kinds against the LIVE vocab on both routes: `company|studio|a24`, `person|director|denis
villeneuve`, `company|studio|legendary`, `ip|ip|dune` all resolve on both.

## The three options, priced

| | raw | Δ raw | gzip | Δ gzip |
|---|---|---|---|---|
| today | 8.63 MB | — | 2,115 KB | — |
| (a) `facetIds`, all four kinds | 9.77 MB | +1,168 KB (+13.2%) | 2,440 KB | +324 KB |
| (b) interned: vocab + indices | 9.29 MB | +669 KB | 2,387 KB | +271 KB |
| (d) `facetIds`, non-tag only | 9.20 MB | +570 KB | 2,288 KB | +172 KB |
| (e) non-tag, interned | 9.04 MB | +415 KB | 2,261 KB | +146 KB |

1,943 items, 52,409 facet ids, 16,080 unique (3.26× reuse).

**(a) shipped.** **(b) interning was rejected** on its own numbers: a two-part payload
contract plus an index-mapping step on the client, to save 499 KB raw — and only **53 KB
gzipped**, because gzip already interns repeated strings.

**(d) was the interesting one, and it was rejected on naming, not on cost.** The client
already derives tag facets correctly from `tags`+`keywords` (that half never broke), so
shipping only the non-tag ids would have been correct and 598 KB cheaper. But a field called
`facetIds` that silently holds three of four kinds is **the same trap as `data: {}` wearing a
different name**, and that trap is this entire incident. Ship all four kinds or none.

**(c) server-side filtering was rejected on architecture.** It would need a round trip per
pill, and it breaks the platform-chip count contract: `platformOptions(beforePlatform)` needs
the whole pre-platform set in hand so a chip reading 269 yields exactly 269. It also
contradicts the standing rule that every filter here is client-side and the list is therefore
fetched whole.

## ⚠️ The measurement that was nearly the wrong one

Every number above was first taken **gzipped**, on the assumption that Next's default
`compress: true` covers API routes. It does not. Checked with `curl -I`, in dev and against
prod:

```
GET https://fandex.org/discover                    → Content-Encoding: gzip
GET https://fandex.org/api/discover/facets?q=…     → (no encoding header at all)
```

Next compresses pages and static assets; a route handler's `Response` goes out raw, and
Railway's edge does not add anything. So the real cost of the fix is **+1,168 KB raw**, and
the real headline is that `/api/library` ships **8.63 MB uncompressed where ~2.0 MB would
do** — a 6.6 MB saving on one request, **5.7× the entire facet fix**. That is now the top
payload item in `TASKS.md`, and it was deliberately not bundled here: it needs its own
verification (streaming, `Content-Length`, whether Railway's proxy re-buffers).

**The rule: check `Content-Encoding` on the actual response before pricing any payload change
in this repo.**

## Byte breakdown of `/api/library`, taken while this was open

1,943 items, 8.63 MB: `cast` 1,183 KB · `description` 1,014 KB · `images` 966 KB ·
`storeLinks` 853 KB · `links` 697 KB — **54% of the response in five fields**, none of which
`MediaCardItem` (what PosterCard and ListCard actually consume) names. `tags` + `keywords`
(552 KB) lost their last client reader when `itemFacetIds` was deleted. Trimming is real, but
it ranks below compression and carries more risk: the 2026-07-30 audit kept
cast/images/description deliberately, and dropping a field from a payload that two routes and
one component share is the exact shape of the bug this section is about.

## Two side observations

**A vocab-ranking quirk that will read as a bug if you meet it cold.** `searchFacets` merges
by `kind|key` and ranks by count, so typing "Dune" offers **`company|studio|dune`** (Legendary's
"Dune Entertainment") above the `ip|ip|dune` franchise. Pre-existing and unrelated.

**`/api/dev/login` 404s on the `prod` launch config**, because gate 1 is
`NODE_ENV !== "production"` and `next start` sets it. Logged-in verification still works there
only because cookies ignore PORT — a session minted against the dev server on :3000 is already
in the jar for :3100. Mint it there first.

## What guards it now

`src/lib/listRouteFacetIds.test.ts` drives the **real route handlers** (session mocked, DB
seeded with real TMDB-shaped blobs), takes the response each returns, and runs the predicate
the component actually calls. 12 of its 15 assertions fail with the routes reverted;
control-tested by commenting the field out. A source grep would not have done: it would pass
on a `facetIds` assigned to a local variable that never reaches the response, which is exactly
how `addedAt` went missing on `/api/calendar` for a month. It also pins the reason the field
must exist — re-deriving from the shipped payload yields tag facets and nothing else — so
nobody drops it as redundant.

---

# The portfolio KPI route (2026-08-29): SHIPPED

`GET /api/telemetry/kpi`, key-gated, answering the shared contract that the hub at
<https://nilsmlynarek.eu/analytics/> reads for every project. Fandex was on that hub as a plain
link with no numbers.

## What was actually blocking it, which was not CORS

Two things stopped the hub reading `/api/dev/analytics`, and only the second one mattered.
It is another domain, so no CORS headers, which is solvable on the hub side alone. **Its gate is a
logged-in session, not a key**: `withScoringAdmin` wraps `withUser` and checks `session.userId`
against `SCORING_ADMIN_USER_IDS`, with no bearer path through it, so a server-side proxy could not
authenticate either. That gate also protects `/dev/scoring` and `/api/dev/dbsize`, which serve
per-item and per-user data, so loosening it was the wrong fix. This is a second, much narrower door.

It sits under `/api/telemetry/` beside the pv beacon rather than under `/api/dev/`, where every
other route is session-gated: a key-gated route in that tree is a trap for the next reader.

## The one real judgement call: what counts as traffic

Neither counter table is pruned (`dbPrune.ts` touches `media_items` and its cascades only, and
nothing else deletes from them), so `runsTotal` could have been the raw all-time sum. **It is not,
and this is the part worth remembering.** `isCrawlerUserAgent` landed on prod at 2026-08-20T18:14Z;
before it, the counters were the ~80%-bot era already on file (4,314 of 5,365 pageviews in the 30
days to 2026-08-20 were facet-page crawls, against fourteen homepage views).

Publishing the raw sum would put roughly four times the real number on a public dashboard, which is
the exact failure the contract exists to prevent. So `runsTotal` counts from
`CRAWLER_FILTER_FROM_DAY = "2026-08-21"` (the first WHOLE clean day; the 20th is mixed and lands on
the excluded side) and the earlier total is reported as `simRuns`, the contract's field for records
excluded as not a person. Nothing is hidden, and the split is visible on the hub.

## Field mapping

| Contract field | Fandex source |
|---|---|
| `unit` | the literal `"pageviews"` |
| `weeklyActive` | `COUNT(*) FROM users WHERE last_seen_at >= now-7d` |
| `runsWeek` | `page_view_daily` over the same window `pageViewSeries(7)` uses |
| `newThisMonth` | `COUNT(*) FROM users WHERE created_at >= now-30d` |
| `usersTotal` | `COUNT(*) FROM users` |
| `runsTotal` | `page_view_daily` from `CRAWLER_FILTER_FROM_DAY` |
| `simRuns` | `page_view_daily` before it |

`weeklyActive` needed no new column: `users.last_seen_at` has been stamped once per user per UTC day
by `getSession()` since 2026-08-03, well outside a 7-day window. ⚠️ **It is a FLOOR on human
activity, not a total, and structurally so.** Migration 17 stores no user_id, no IP and no session
id, so an anonymous SEO visitor is active and uncountable. "Weekly active USERS" where a user means
an account is exactly what the number is, which is why it is safe to publish under that name. Do not
swap in a pageview-derived estimate. `newThisMonth` counts accounts CREATED in the window, which is
the contract's "first ever record" rather than "any record": a returning user of two years is not new.

## The gate

`KPI_READ_KEY`, presented as `X-BW-Admin`. Unset, or under 16 characters, and the route 404s for
everybody, matching how `SCORING_ADMIN_USER_IDS` already fails closed. Both sides are SHA-256'd
before `timingSafeEqual`, so the buffers are always 32 bytes and the length guard a raw compare
would need cannot leak the secret's length. The env var is read at CALL time, per the standing rule
that a gate read at module load is a gate nothing tests. 404 and never 401, so a wrong key and a
missing route look identical from outside; that is a portfolio-wide convention, not a local choice.

No session, no cookies, no CORS, `no-store`, aggregates only. The hub reaches this through a PHP
proxy on nilsmlynarek.eu that holds the key server-side, so CORS would only invite the secret into a
browser later.

## Verified

`npm run build`'s route table says `ƒ /api/telemetry/kpi`, so it is not a build-time snapshot with
the build phase's (absent) key baked in. On the `prod` launch config: no header 404, wrong key 404,
right key 200. **The cross-check that mattered**: against a real dev session, `/api/dev/analytics`'s
`pageViewSeries(7)` sum and the KPI route's `runsWeek` both read **227**, `users.total` 3 = 3, and
`users.wau` 1 = 1. Two routes over the same tables disagreeing is the failure worth catching here,
and a unit test now pins that equality rather than trusting the arithmetic. 1,271 tests pass, tsc
clean, lint 0 errors.

## What is left

**Both done the same day.** `KPI_READ_KEY` was set in Railway on 2026-08-29, and the URL plus the
var name went back to the Gets session, which writes the PHP proxy that holds the key server-side.

⚠️ **The gate was re-verified from outside AFTER a valid key existed**, which is the check worth
repeating on any keyed route: no header, a wrong key and an empty header value all still 404, so
making the secret real did not open the door for everybody. The variable change triggered its own
Railway redeploy, confirmed ACTIVE and successful.

---

# The search that could not find a new title (2026-08-29) — SHIPPED

Reported from the phone, with a screenshot: *"'Lucky' is a popular new show on Apple TV+ — how come
it does not show up in the search?"* Four cards were on screen under a sort control reading
**Popularity**: *Mr. Lucky* (Oct 1959), *Lucky Luke* (Dec 1984), a mid-80s film, *Stay Lucky* (1989).

That order is the whole diagnosis. It is ascending by release date, which is not what any of the
four sorts claims to do — and reproducing it took no provider access at all, just the three
functions on the path replayed over a plausible result set (`scratchpad/probe.mjs`, six lines of
output that matched the screenshot card for card).

## Two independent faults, either of which alone hides the title

**1. The search branch of `/api/discover` was the one feed in the app that never decorated.**
Load-more, `personalizedFeed` and the anonymous cold-start browse all run their provider records
through `decorateSection`, which is what attaches `communityVotes`/`communityScore`. The `q` branch
returned the raw records. The client's popularity sort reads `i.communityVotes ?? 0`, so **every
search result in the app tied at zero**; `Array.prototype.sort` is stable, so the ties kept their
incoming order, and that order is `sortByDate` **ascending**. Under a control labelled Popularity
the user was looking at an oldest-first list. Rating and Fandex Score were inert for the same
reason. A 2026 title was therefore always last, below however many local matches the catalog held.

⚠️ The reason it survived: **every assertion anyone would think to write here was true.** The
results were all present and correctly shaped. They were merely unsortable, and so unfindable.

**2. `dedupeWeb` keyed a title as `t:{title}:{type}`, with no year.** So the first work to claim a
name kept it and every other work of that name was discarded as its duplicate. Two unrelated shows
are called *Lucky* (FX 2003 · Apple TV+ 2026) and TMDB returns both — and because the list arrives
oldest-first (fault 1's `sortByDate` again), **the loser was always the newer one**. No error, no
empty state, no "N hidden": the search silently insisted the title did not exist while listing four
other things called Lucky. `searchAll`'s Letterboxd block had the same key shape and was worse — it
compared against **every** result of **every type**, so a game called *Lucky Luke* suppressed a film
of that name.

## The fix

`searchAll` now carries each provider's own crowd stats (RAWG `ratings_count`/`rating`, IGDB
`total_rating_count`/`total_rating`, TMDB `vote_count`/`vote_average` — the same normalisations
`discoverFeed.ts` already uses; Letterboxd's search payload genuinely carries none, so it says 0 /
null and means it), and the search branch calls `decorateSection`. **Outside `cachedSearchAll`, not
inside it**: that cache is keyed `(type, query)` with no viewer in the key, and decoration attaches a
per-user Fandex Score. It maps to new objects, so the cached array is not mutated — the property
`persist`/`annotate` already depend on.

An untyped `results: any[]` is what let a provider block omit the stats in the first place, so
`searchAll` now returns a declared `SearchResult[]` **whose `voteCount`/`voteAverage` are required**:
a new provider added there fails `tsc` rather than the search. (Typing it surfaced a second thing the
`any` was hiding — `FeedCandidate.ids` is declared `Record<string, number>` and Letterboxd film ids
are alphanumeric. Runtime never cared, `catalogFacets` `String()`s them.)

`itemKeys`/`dedupeWeb` moved out of the 900-line client component into `src/lib/searchDedupe.ts` — a
LEAF module, which is both what keeps `db.ts` out of a client component's graph and what makes the
bug testable at all — and the title key now carries the year. The cost of that is the opposite case:
the same work carrying two different dates across two sources no longer collapses on title alone, so
it can render twice. Deliberate. The id keys catch the same work whenever either side has a provider
id, which is the common case; **a visible duplicate is a fault the user can see and reason about, a
silent drop is indistinguishable from "we don't have it".**

## Verified

Both fixes were run as CONTROLS against the old code, which is the only thing that proves a test
catches its bug: reverting the year makes 3 of 6 dedupe tests fail; reverting the `decorateSection`
call makes 2 of 4 route tests fail. The route test drives the real `GET` handler with TMDB mocked and
asserts a **call count** (the tv search really is reached for the term) rather than only an invented
payload shape. 1,294 tests pass (10 new), tsc clean, lint 0 errors / 475 warnings (down 5 from 480).

⚠️ **Not verified in a browser against live providers** — this container has no provider keys and no
`data/rr.db`, so "the new show now appears near the top for a real query" is a prediction from the
mocked path, not a measurement. It is one search on prod to confirm.

## What this does NOT fix

There is still **no relevance term anywhere in the search**. `find()`'s local half is a bare
`title.includes(q)` and then a global sort, so an exact match on *Lucky* ranks below *Mr. Lucky* if
*Mr. Lucky* has more votes, and the merged list has the same property. That is a ranking design
change across all four sorts, and this repo's own precedent is to not slip one in beside a bug fix.
→ `TASKS.md`.

---

# Google sign-in, an identity-only provider (2026-09-01)

`c0f0390` (feature) · `e2966bb` (the coloured G) · `b9df0ab` (Google Cloud state)

## Why

Nils: "do you think its a good idea to let users create a new account without linking an existing
one? i am afraid we are loosing potential users because they dont have an account on those
platforms." The answer was yes, and the funnel was worse than "some people lack those accounts":
of the four doors offered, TMDB and RAWG are effectively developer accounts, Steam is games-only,
Trakt is niche, and the RAWG option asks a stranger to type another site's password into
fandex.org. A visitor who simply likes films and games had no door at all.

**Email plus password was considered and rejected** as far more expensive: password hashing, a
transactional mail vendor as a new sub-processor, verification and reset token tables that inherit
the request-path ceiling rule, credential-stuffing defence, and an ongoing support load on a solo
dev. A magic link is the middle option if the anti-Google slice ever matters; it skips passwords
and resets but still takes on the mail vendor. Anonymous/guest accounts were rejected outright
because they fight PR15's anon write gate.

## The new shape: an identity provider that holds no library

`AuthProvider` is a SUPERSET of `Source`. `Source` means "a place media comes from" and every value
in it has a sync-registry entry; `AuthProvider` means "a thing that can log you in". Putting
`google` in `Source` was the one-line option and would have made it a legal value for a store link,
a release date and an `/api/sync` target. `zSource` still rejects it for `/api/sync`; a new
`zAuthProvider` is what lets `/api/auth/disconnect` accept it.

## The trap it surfaced, which nothing would have caught

`staleProviders()` reads "this identity has no `sync_log` row" as "overdue". Correct for a provider
that CAN sync, permanently wrong for one that cannot. A google identity would have been due
**forever**: `MyStuffView` flips `autoSyncing` on and calls `syncToCompletion(due)` on mount, so
every load of `/library` and `/wishlist` would fire a `POST /api/sync` and show the syncing spinner,
for the life of the account.

**It would never have shown up in a log.** `providerQueue` is registry-filtered, so an unknown id
drains to an empty queue and the route answers `done: true`, 200. `SyncPostSchema.providers` is
`z.array(z.string())`, so it does not even 400. `IDENTITY_ONLY_PROVIDERS` in `syncClient.ts` is the
guard, with a test asserting `fetch` is never called for a google-only account.

## Decisions

- **Scopes are `openid profile`, NOT `email`.** The `sub` claim is the identity. Requesting the
  address would add a personal-data category, a privacy-policy line and a hand-written block in
  `/api/account/export`, for nothing the app does. One string from reversing.
- **`access_type=online`**, so Google issues no refresh token, and the stored access token is the
  empty string. Nothing calls a Google API after login.
- **One env var for the id, not two.** A Google client id is public by construction (it rides in the
  consent URL), so `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is read by both the button and the route, and they
  cannot disagree about whether Google is configured. Needs the Dockerfile `ARG`.

## The coloured G

Nils: "if its google policy, then use the colored G." It is, and firmer than first described.
Google's guidelines list "monochrome versions of the Google 'G'" under **Don't**, forbid changing
the logo's colour at all, and open by making compliance **a condition of app verification**. So the
no-brand-colour house rule has exactly one documented exception, `components/auth/GoogleMark.tsx`.

⚠️ **Read those guidelines in ENGLISH.** The German page is an AI translation that drops an "other
than" from "Don't put the standard color Google 'G' icon on a colored background **other than**
light, dark, or neutral", inverting it into forbidding what is required. Reading the German first
led toward a white tile the rules never ask for.

`brandMarksNoGoogle.test.ts` fails if a `Google` key returns to `brandMarks.ts`, the generator or
`BrandGlyph`'s map, if the four fills change, or if a fill becomes `currentColor`. The breach is
invisible: a monochrome G renders perfectly and looks tidier against this palette.

⚠️ One guideline is knowingly unmet: the button font should be **Google Sans Medium**. Self-hosting
a font for one button was judged not worth the bundle, and the CSP blocks external font hosts.

## The Google Cloud project

Project **fandex**, OAuth client **"Fandex web"**, consent screen External, app name Fandex, support
and developer contact `mlynareknils@gmail.com`, authorised domain `fandex.org`, home/privacy/terms
pointing at the live legal pages. Redirect URIs for prod and `localhost:3000`. **Publishing status:
In production.**

- **No verification review was needed.** The confirm dialog states the rule: required only above 10
  domains, with an uploaded logo, or with sensitive/restricted scopes. ⚠️ **Do not upload an app
  logo** — the Branding page says that alone forces a verification submission.
- **"Publish app" stays disabled until Branding is complete** (home page, privacy, terms). The
  Audience page's error points at Branding without naming the fields.
- A client secret is shown **once** and is unrecoverable after; the console states viewing and
  downloading are no longer available. Generating a second one is the supported fix and both stay
  valid.

---

## 2026-09-02 — the settings session, four asks from Nils

Moved out of TASKS.md the same session, per the doc convention. All four items
below are closed; the facet sweep and the Discord integration stay live there.

### ✅ `/import` got an entry point in Settings

The page, both API routes and `src/lib/import/` shipped 2026-08-23 with **nothing
anywhere in the app linking to them** — `grep '"/import"'` returned zero hits from
any component — so the only way in was typing the URL. Nils: *"i never tried the
letterboxd and backloggd import because i dont know how."* A dedicated Import
section now sits between "Add login method" and "Region", verified end to end on a
prod build. The page stays anonymous-reachable (importing before signup was Nils's
call, 2026-08-23). ⬜ Still open in TASKS.md: a second entry on an empty library.

### ✅ The media-type setting became a DEFAULT, not a scope (`d2dd618`, `4d0f7d0`)

Reported as *"i disabled games, went back to home and the collapsed type filters
still used all media types"*. **Three separate faults**, each of which alone looked
like the whole bug:

1. **The save never propagated.** `sessionProbe` caches `/api/auth/me` in a
   module-level promise and every list surface reads the preference through it;
   client navigation does not remount the module. `savePlatforms` had called
   `resetSessionProbe()` since it shipped, **with a comment naming this exact
   failure**, and `saveMediaTypes` twelve lines above it never got the line.
2. **The semantics were wrong for the ask.** Turning a type off removed its chip
   from the filter row, so there was no way to see games ad hoc. `visibleTypes`
   now lets an explicit chip selection win outright; `narrowTypeFilter` was
   **deleted** rather than left unused so the old shape cannot return. The guard
   and the hiding were two halves of one design — the stale-chip trap the guard
   existed for is gone *because* the chip is now always on screen.
3. **The chips then lied about the state.** Shipped in the first fix and reported
   within the hour: the lists filtered correctly while the row read `activeTypes`
   directly, so an un-narrowed row showed "All" lit while two of three types were
   on screen. The chips now resolve through `visibleTypes`, the same question the
   list asks. "All" had to change with it (clearing resolves to the default, so it
   was delivering two of three) and a type chip stays dim when nothing is
   narrowed, because it means "narrow to this", not "this is visible".

⚠️ `rr_type_filter` is **sessionStorage**, which is what makes "every new visit
starts from my default" true while one tap still overrides it for the session.

### ✅ Home's "Up next" rail ignored the type filter

`<ProgressRail />` rendered unconditionally while `upNext.ts` is
`WHERE m.type = 'show'`, so filtering Home to Games left a shows rail on top of the
page. Pre-existing, found while verifying the above.

### ⏸️ Backloggd import: parked, and now measured rather than assumed

Checked in Nils's own logged-in account: `/settings/import_export/` renders an
**empty panel**, `/settings/data` offers only destructive operations, and
*"Exporting — take your Backloggd data to-go with a CSV export tool"* is **roadmap
item 6, 7K votes, unbuilt**. So there is no export of any kind to parse. ⚠️ When
they ship it it is nearly free: they have committed to CSV, `parse.ts` already eats
a plain CSV, and Backloggd is built on IGDB ids exactly as our games are. The
import reads **Letterboxd and IMDb** meanwhile.

---

## 2026-09-02 (later) — Discord sign-in, the facet sweep, and account merging

Moved out of TASKS.md the same session. All closed and proven in use.

### ✅ Discord sign-in (`91098c6`)

The second identity-only provider, mirroring Google throughout. Client id
`1544627875955744818`. `scope=identify` only: no email, so no new category of
personal data, and deliberately no `guilds`. Keyed on the snowflake id, **not**
the username, which is reusable after a change and would eventually hand one
person's account to another. Both tokens discarded — Discord returns a refresh
token where Google under `access_type: online` does not, and keeping a
self-renewing credential for an integration that makes no further calls buys
nothing. **Round-trip proven by a real sign-in** the same day.

⚠️ The three registration points, each failing differently: `AuthProvider` (not
`Source`), `IDENTITY_ONLY_PROVIDERS`, and the Dockerfile `ARG`. The settings page
needs it in three places of its own, which its own `loginMethods` comment
predicts going wrong; `discordSignInWiring.test.ts` asserts all of them.

⚠️ **The deploy lesson**: it 404'd for 25 minutes with green CI, because the
`NEXT_PUBLIC_` var was added to Railway eleven minutes AFTER the deploy that was
serving. Next inlines those at build time on the server side too, so a restart
cannot fix it — only a rebuild. The 404 is ambiguous (the route answers 404 both
when absent and when unconfigured); `railway deployment list` is what separated
them. → [[next-public-env-needs-dockerfile-arg]]

### ✅ The facet link sweep, and the sitemap (`f4023a1`, `39a6aac`)

Measured before, across the 56 facets `/` links: **876 of 2,691 rendered items
linkable, 33%**. `src/lib/facetSnapshot.ts` now sweeps a bounded set daily off the
request path with `persist: true` — the shape the home and calendar snapshots use,
chosen over relaxing PR14, whose unbounded crawler writes grew `media_items` to
~676k rows. After, on the anonymous path: **419/419 on one run's 8 facets**.

⚠️ No sitemap or scoring impact from the rows themselves: they land `browsed = 1`,
so they sit outside `POOL_WHERE` by construction. ⚠️ The prune pin is not
theoretical — **177 of 419 pinned rows** would have been deleted by the next boot
prune without `facet_snapshot_item` in `PRUNABLE_WHERE`.

⚠️ **The bug that measured as working**: the payload cache key carries `persist`,
so the first version filled the persist entry while every anonymous visitor kept
reading the pre-write one for the full 24 h TTL. The sweep logged 419/419 while
the page served 214/419.

The swept facets are now advertised in `sitemap.xml` (the stated gate was fixing
the under-linking). **Only the swept ones** — the original objection still holds
for the other thousands.

Three dead genre chips (`indie`, `massively-multiplayer`, `platformer`) came off
`/` in the same pass. Root cause was **RAWG's retirement the day before**: those
keys come from `RAWG_GENRES` and nothing resolves them now. Dropping that map
would have stripped every game genre a second time, so the filter is the sweep's
own measurement instead, and the sweep targets `hubGenreCandidates()` rather than
the filtered list so the chip cannot oscillate.

### ✅ Account merging (`95d7e6d`, `428e433`)

Nils signed out, signed in with Discord (minting a new account), then connected
Google expecting to land back on his real account. `handleOAuthCallback` had one
unconditional token UPDATE with no ownership check, so it refreshed the OTHER
account's row, linked nothing, and still redirected to `?connected=` — "google
connected successfully" beside an unchanged Connect button.

Three outcomes now, not one: no session → log in as the owner; owner is this
session → refresh; **owner is someone else → merge, or refuse and say why.** The
signed-in account folds INTO the identity's owner, because that is the established
account; a merge switches which user the session is for, so it mints a new cookie.
Rows move through the schema-derived `userScopedTables()` erasure already uses.

**Second pass the same day**, after the first version refused outright when both
accounts held titles. Nils: *"it should give me a merge form for me to decide and
then execute the merge right after."* So the overlap is counted, sampled by title,
and resolved by an explicit keep-mine / keep-theirs choice with **no option
preselected**. A conflict is a row whose UNIQUE key already exists on the other
side, so the same film wishlisted on one account and in the library on the other
is not a conflict. Losing rows are DELETED FIRST and the rest moved with a plain
UPDATE — an `OR IGNORE` there would drop whichever side lost the race rather than
the side the user chose.

⚠️ The decision arrives on a LATER request than the callback, so a short-lived
signed cookie carries the proof; the execute route requires **both** that cookie
and that the live session is still the `from` account. Verified end to end against
real rows with two throwaway accounts, then cleaned up.

### ✅ The media-type setting is a DEFAULT, not a scope (`d2dd618`, `4d0f7d0`)

Two faults, either of which alone looked like the whole bug: `sessionProbe`'s
module-level cache was never invalidated on save (so the setting did nothing until
a full reload), and the semantics hid the type's chip entirely. Now an explicit
chip selection wins outright, the row always renders every type, and the chips
show what is ON SCREEN rather than what was clicked. `narrowTypeFilter` deleted so
the old shape cannot return. Home's "Up next" rail was gated on the filter in the
same pass — pre-existing, found while verifying.

### ✅ `/import` reachable, and Backloggd parked

`/import` shipped 2026-08-23 with nothing in the app linking to it. Settings now
carries an Import section. Backloggd has **no export of any kind** — checked in
Nils's own account: `/settings/import_export/` is an empty panel and a CSV export
tool is roadmap item 6, unbuilt. Nearly free when they ship it.

---

## Shipped 2026-09-02, archived out of STATUS.md on 2026-09-03

Four rows had accumulated in STATUS.md's "What's open" table marked 🟢 and blocked on
"Nobody", which is the archived-stub antipattern wearing a status icon. The surviving rules
went to AGENTS.md; the narratives are here.

### SM53 — the filter groups collapse

The calendar's sticky bar went **175px → 65px** at 375×812 (22% of the viewport to 8%).
Three groups, one 40px chip each, expanding on tap: `TypeFilter` **site-wide** (it renders
from one place, which is what made Nils's consistency requirement one change rather than
five), `ScopeFilter`, and the calendar's view toggle, which stopped being a labelled pill in
SubBar's sort row and took that whole row with it. Hit-tested at 320 and 375, one outcome
per target, page still never scrolls. The one question it left open (should desktop stay
expanded?) is TASKS.md's Needs-Nils item 2.

### `CATALOG_BROWSE=1` and migration 27

**Migration 27 was the substantive half**: `media_items.vote_count` / `vote_average` /
`stats_at`, filled by a bounded background pass from links already on disk at **zero
provider calls**, so a catalog-served card carries real crowd numbers instead of
`voteCount: 0`. Without it the client's Popularity sort would have tied every catalog row at
zero and shown arrival order under a control labelled "Popularity", which is the 2026-08-29
search bug again. The rule survives in AGENTS.md ("a catalog-served card must carry every
field the client SORTS on"). Watch `/api/health` → `catalog.stats` `{total, computed,
stale}`. Whether the switch has anything to feed on is a live question and stayed in
STATUS.md.

### Facet under-linking, fixed

Was 876 of 2,691 rendered items linkable across the 56 facets `/` links (33%); now
**419/419 on a swept facet**, measured on the anonymous path. `src/lib/facetSnapshot.ts`
sweeps a bounded set daily off the request path, the shape the home and calendar snapshots
use. The standing constraint (only the swept facets are advertised, and widening the sitemap
means widening the sweep first) is now an AGENTS.md invariant.

### Discord sign-in, and the account merge

Discord is the second identity-only provider (`scope=identify`, no email, no `guilds`, both
tokens discarded). Connecting a provider owned by another Fandex account used to say
"connected successfully" and do nothing; it now folds the two together, with a **form** to
resolve overlapping titles when both accounts hold some. A merge switches which user the
session is for and deletes the emptied `users` row, so it mints a new cookie and moves rows
through the schema-derived `userScopedTables()` erasure uses. Both rules are already
AGENTS.md invariants. → `src/lib/accountMerge.ts`

---

## The taxonomy sweep, built and worked through 2026-09-03

Nils: "can you do a sweep of all tags and franchises? the goal should be to have almost no
tag in the 'other' category and franchises cover all their items even spinoffs ... build me
an easy way to review those suggestions and either accept, deny or correct them right away."

Commits `4d44fb9` (bulk retag), `44b4b4e` (the Review queue), `0adb840` (the category-id fix
and the prod retune). Design and traps → [[taxonomy-admin-editing]].

### What it does

`/dev/scoring` → Taxonomy → **Review**. Four suggestion kinds, three verbs on every card:
accept, deny, or correct. Nothing is stored but the NOs (`taxonomy_suggestion_dismissed`,
migration 32); the suggestions themselves are recomputed from the live catalog on every load,
which is the only way they stay true as the catalog grows. Accepting posts to the SAME routes
the manual panels post to, so no suggestion can reach a write path that manual review does
not already exercise.

### The outcome, measured on prod after

| | before | after |
|---|---|---|
| `tag_category_override` | 233 | **1,379** |
| `ip_alias` (franchise bundles) | ~16 | **49** |
| hand-attached franchise members | ~450 | **591** |
| tag categories | 12 | **14** |
| tags in Other | 95% | **72%** (4,794 of 6,671) |

All 13 tag batches accepted, 33 of 67 merges accepted and 34 denied, all 137 missing members
added. `mechanics` (205 tags) and `perspective` (6) created; `character` / `object` / `mode`
REUSED rather than duplicated.

⚠️ **326 tags landed in Meta / Noise, which is weight 0**, so they stopped counting toward
every user's Fandex Score on the same day. That is the category doing its job, and it is the
reason scores moved.

### Two things that were wrong first, both caught by Nils

**The category ids differ per database.** The rules hard-coded the dev copy's
`people-characters` / `objects-elements` / `modes`; prod has `character` / `object` / `mode`
holding 233 of his own overrides. All three would have fallen through to "create" and made a
second category with nearly the same name, splitting a year of manual retagging across two
buckets that both look right on screen. `TagRule.categoryAliases` + `resolveCategory` now take
the first id the LIVE table has. He caught it from a number: "you said the categories i created
are almost empty. that cant be true."

**The rules were tuned on the wrong head.** The first pass was measured entirely on
`data/rr.db`, which carries 6,041 distinct tags to prod's 11,222, and reported as if it were
the product. Against prod's real vocabulary that pass covered 48% of everything appearing 20+
times, not the 100% quoted. Retuned to 91%. The biggest single miss was `role playing (rpg)` at
800 appearances, which `tags.ts` misses because IGDB writes the genre with its acronym attached.


## Railway prod box, as it ran until it was deleted on 2026-10-05 (moved from STATUS.md)

The site was stopped with `railway service source disconnect` and `railway down -y` on 2026-10-05 after a check that nothing depended on it (one account, user rows unchanged since the D1 seed, no reference to the site in the app or the Worker), and Nils deleted the project and cancelled the Hobby plan the same day. Usage stood at $9.88 against a $10 hard limit. What follows is the state of the box as STATUS.md described it.

- **Litestream is the only CONTINUOUS copy of the database, and it still lives in a Railway bucket.** Railway volume backups are Pro-plan only (re-confirmed 2026-08-20: the Backups tab reads "No Backups"). Since 2026-10-04 there is a second net off Railway: a verified snapshot in Cloudflare R2 (`fandex-backups/railway/`) and on disk under `data/prod-snapshots/`, and `node scripts/snapshot-prod-to-r2.mjs` takes a new one in 40 seconds. ⚠️ **A snapshot is a point in time.** The continuous replica to R2 is built and waits on two secrets (TASKS.md item 0); until they are set, run the snapshot script before touching anything on Railway.
- **The restore drill PASSED 2026-09-01 and is NOT due.** Run over `railway ssh`, so any future session can repeat it without Nils. Generation `c62d7dc17a0fd0cb`, replication lag **369 ms**, snapshot + **475 WAL files** replayed, restored file **byte-for-byte the size of live**, `integrity_check ok` on both, **all eight tables identical**. Covers migrations 23–26. ⚠️ **Re-run it after the next schema change** — a drill proves the backup you had that day. Commands → [TASKS.md](TASKS.md), the SM50 item.
  - Two checks that need no container and catch the way this has actually broken: **the schema carries nothing Litestream's older SQLite would reject** (zero aggregate-with-`ORDER BY`, no `string_agg`/`concat()`/`jsonb_*`/`GENERATED`/`STRICT`; all four schema `ORDER BY`s sit in a subquery), and **the real upgrade path applies clean** (a July backup copy went `user_version` **6 → 28** via `node scripts/migrate.mjs`, `integrity_check ok`). Green tests never exercise the second, since every DB test starts fresh.
- **No prod sweeps are outstanding.** Steam cross-link ran 2026-08-17, Wikidata franchise 2026-08-14. ⚠️ **`PRUNE_ON_BOOT` is NOT SET on Railway**, checked 2026-09-02, so the boot prune runs on every deploy at its default. That is the locked decision working as intended, not a gap — but this line used to imply the switch was set to 0, which it is not. Measured the same day: **0 rows prunable right after a boot** (4,266 `browsed = 0`, and all 259 `browsed = 1` rows pinned by user state or a snapshot), so it is not eating the backfill. The real cost is deploy churn: rows added and not yet enriched when a restart lands are swept.
- **A push that doesn't reach prod is a CI problem until proven otherwise.** Railway has Wait-for-CI ON, so a red CI silently blocks every deploy and `uptime` climbs straight through it. Check `gh run list --workflow=ci.yml` first. This has bitten twice, both times `npm audit` going red against an **unchanged** dependency tree.
- **Watch that it STAYS up.** The app never crashed in either historical outage: `uptime` climbed monotonically, so it was **un-routed**, which reads as a billing action rather than a technical one.

## Regional release dates, the upcoming refresh, and the D1 read-limit outage (2026-10-10)

Nils asked whether release dates switch when Germany is the country. They did in the calendar's popular cards and Home, half did on the item page, and no list did. What shipped, by commit:

- **`d61c24e` A country's date is its cinema date.** `pickRegionalReleaseDate` (`src/lib/sources/normalize.ts`) replaced "earliest date of any kind", which put a festival premiere ahead of the cinema release for 7 of 48 German calendar films and 8 of 17 US item pages. The order (earliest of limited or wide, then digital, then premiere) was taken from a probe of TMDB's regional discover: 19 of 19 films whose limited and wide dates differ. `DERIVE_VERSION` went to 2 and an item read re-merges a doc with an older stamp. The calendar's own titles are placed by the country's date through `POST /v1/catalog/release-dates` and `mobile/src/lib/regionalDates.ts`.
- **`67eab48` Upcoming titles are refetched daily or weekly** (`runUpcomingRefreshStep`). Measured first: 63 of 1,674 TMDB links, 11 near. Found because *Jumanji: Open World* read 2 December on a copy 47 days old after TMDB had moved it to the 23rd.
- **`bbf2a11` The site's build compares `deriveVersion`.** Its per-title cache was keyed on `updatedAt` alone, so the first publish after the rule change uploaded nothing. The rebuild changed 657 film pages.
- **`765b006` The outage.** The `release-dates` join, left to the planner, started from `media_links` by primary key and read every TMDB link per call: 110,394 rows a call, 3,863,794 in 35 calls. D1 Free refused every query from about 18:22 UTC to midnight. It was estimated, never measured; CPU and wall time looked fine. Found on the phone (September still showed two films twice), then `wrangler tail`, then `wrangler d1 insights`. Fixed with a pinned join order and a test on the plan and `meta.rows_read`. The incident in full → memory `cloudflare-worker-d1`; the rule → AGENTS.md, the Worker section.

Left open at the end of that day, in TASKS.md items 5 and 6: the corrected query unmeasured on live D1, whether the lists should follow the country, and the kept counts built by another session and not deployed.

## The kept counts deployed, and the row-read measurements that were owed (2026-10-11)

D1 answered again after midnight UTC. Everything below was read on live D1 with `wrangler d1 execute --remote --json --command`. ⚠️ `--file` is no use for this: it reports the upload ("Rows read: 5"), not the query.

- **`release-dates`, corrected query: 438 rows for 50 films with DE, 975 with a country no film lists.** That is 9 to 20 a film (the local D1 said four), so 200 films is about 1,750 to 3,900. It was 110,394 whatever the number of ids.
- **The upcoming refresh worked overnight.** *Jumanji: Open World* reads 2026-12-23 in `media_items`. Two films are on its skip list (`tmdb_upcoming_skip`, TMDB ids 1684860 and 374771): a fetch failed and they wait three days.
- **`GET /v1/admin/users`: 30,597 rows a view** with one account of 2,484 state rows. The estimate in docs/worker.md was ten to fifteen thousand. Four of its nine queries group `user_item_state` and each costs two to four times the table.
- **A platforms build: 5,800 rows for games and 13,853 for one country's streaming**, not the "about 5,000" docs/worker.md gave for both.
- **The kept counts (`03d67c8`) are live**: migration `0002` applied, then `wrangler deploy` (version `22139436`). The pool count answered 4,561 from `kv` and a fresh COUNT said 4,561. After one signed-in load of fandex.org the user's row held `2484:…`, `12414:…` and `1:…`, the same three numbers a fresh count of the tables gave.
- **`syncCatalog` starts over once.** It reset and downloaded again without limit when the Worker's count was lower than what the device held. Now one start-over per sync, and one that fixed nothing is not tried again for a day (`catalog_reset_futile_at`). The count itself was tried as the marker first and a test showed why not: a low count and a real removal can be the same number.

## Scoring → Taxonomy → Review, on the new site (2026-10-11)

The last piece of the admin pages. The old site ran the sweep on its server (`src/lib/taxonomySuggestions.ts`); the new one runs it on the device (`mobile/src/lib/taxonomySweep.ts`) over the surveys the Tags table and the Franchises list already make, with `@/lib/taxonomyRules` and `categorizeTag` imported as they are.

- **Only a "no" is stored**: `taxonomy_suggestion_dismissed` (migration `0003`, `WITHOUT ROWID`, no `user_id`), behind `/v1/admin/suggestions/dismissed`. The 34 rows of the old database (all franchise merges, from `rr-2026-10-05.db`) were inserted with their original timestamps: 34 row writes.
- **Checked against the live data before anything was looked at**: a run in Node over the live delta and taxonomy gave 34 merge proposals without the denials and 2 with them, 7 cards in all, in 91 ms. The live page in Nils's Chrome showed the same 7 and "34 suggestions denied and hidden". Other holds 4,865 of 6,746 tags (72%), where the 2026-09-03 sweep left it at 4,794 of 6,671.
- **A card goes when its write answers.** Every taxonomy write returns the taxonomy as stored and the sweep is a `useMemo` over it, so there is no second request and no "settle" step as on the site.
- **The panel shows nothing until the denials have loaded.** A sweep without them would present every old "no" as new.
- `suggestFranchisesByTitle` split every franchise key into words once per title (seven million splits on the real catalog). The keys long enough to be a prefix are now picked once.
- Not done: nobody has pressed Accept, Deny or Add. `Select` moved out of `TaxonomyPanel.tsx` into its own file because two panels use it.

## The item page's score panel, hide, related rails and gallery (2026-10-11)

`2dfc5a9` and `0863215`. Four ports from `src/components/item/`: `FandexScoreSection.tsx`, the advanced row of `PersonalSection.tsx`, `RelatedRails.tsx` with `src/lib/detail/relatedRails.ts`, and `MediaGallery.tsx`.

- **The score panel** (`mobile/src/components/FandexScorePanel.tsx`, rules in `lib/scoreReasons.ts`). The breakdown is a sheet where the site floated it under the panel. Seen signed in on the live site: Inception, baseline 67, twelve counted rows summing to 16.4, total 83, the left-out rows under their one line, 26 reason links.
- **The score moved while a tab was still loading**: 79, then 85, then 83 for one film. A second tab runs on an in-memory copy and downloads rows and catalog again, and the profile is rebuilt as they land. The panel now holds its box until both have settled.
- **Hide from suggestions** is the first caller of the `hidden` half of `PUT /v1/me/state`. Never pressed by anybody.
- **The rails are picked on the device** (`lib/related.ts`): one pass over the catalog copy builds facet → titles (204 ms in Node for 4,561 titles and 20,504 facets), then `franchiseForItem` and `rankSimilar`, imported from the site, take 0.3 ms a title.
- **`rankSimilar` returned nothing for 1,074 of 4,561 titles.** It scores the eight rarest facets, and 12,140 of the catalog's 20,504 facets belong to a single title, so for those titles all eight places went to facets that can match nothing. The site had this too. The caller now offers only facets some other title carries: 4,432 titles get a rail. Found by looking at Alien in a browser, then measured over the whole live catalog.
- **The gallery**: thumbnails and hover arrows from 1024 px, in a browser only and only once the pager has measured itself, so a phone downloads no thumbnails and a static page carries no dead control. The sticky box moved from the artwork to its column (`data-item="art"`), which changed every static page: 4,566 files uploaded in 123 s.
- **CI's app job was red on three pushes while every local check was green** (`cab7ff0`). The two rankers imported the `DiscoveryVector` type from `discovery.ts`, which imports `db.ts`. The app's `tsc` resolves `better-sqlite3` and Node's types on this machine, because the site's `node_modules` sit one folder above `mobile/`, and not in CI. Both rankers are generic now and import nothing from there; `src/lib/appSiteImports.test.ts` walks the app's imports into the site and fails on any chain that ends at `db.ts`. Proven against the old module: it names `related.ts → similarItems.ts → discovery.ts → db.ts`. The site and the APK were published from the commit before; the change is types only.
- ⚠️ The site's full suite timed out in six file-scanning tests on this machine while OneDrive was syncing a fresh APK and 4,611 built pages, a different set each run. Alone they pass, and CI passed them. A timeout there is the disk, an assertion is not.
- ⚠️ The browser pane does not fire `ResizeObserver` until something makes it draw. The pager measured itself only after a screenshot, so "no thumbnails" was the pane and not the page.

## The 13th smoke test's findings fixed, and the test accounts (2026-10-11)

`0d588e5` (Worker), `62fd586` (app), `63cb3e8` (site build), `956050d`. Sixteen of the seventeen findings SM54 to SM70; SM63 stays open in TASKS.md at Nils's word. Worker version `f9cb6f64`, site published the same day.

- **SM54, a first visit downloaded the catalog through D1** (31 requests, 9,122 rows read, so about 550 new visitors a day would have spent the 5 million). The site build now writes the catalog as files, `catalog/index.json` plus one file per page of 150, and a device with nothing starts from them (`startFromFiles` in `mobile/src/lib/catalogSync.ts`). Seen on the live site with storage cleared: 24 files, 1.45 MB, done in under 11 s in the pane, then ONE `/v1/catalog/delta` request. The Android app reads the same files from fandex.org.
- ⚠️ **The first publish refused the bundle**: "it does not call /v1 on its own origin". Deciding "is this the production app" by comparing with the API's address put that address into the web bundle, and the build's own check caught it. `CATALOG_FILES_URL` now asks whether an address was configured at all. The old site stayed up in between.
- ⚠️ **The files are the production catalog.** An app pointed at any other Worker gets `null` and syncs through its own API, or its ids and cursor would be another database's.
- **SM55, "No connection" while online.** Trakt answers a rate-limited preflight with 429 and the browser reports a failed fetch. `traktGet` now throws `TraktBusyError` for a 429, and for a failed fetch while `navigator.onLine` is true; the rail says Trakt limits how often it can be asked, and stops asking for that run.
- **SM56**: "Always Use HTTPS" switched on in the Cloudflare dashboard (SSL/TLS, Edge Certificates), in Nils's Chrome at his request. `http://fandex.org` is a 301 now.
- **SM57**: a static title page carries the signed-out score panel and Rate / Add to wishlist, all three as links to `/profile` (`mobile/web/render.tsx`).
- **SM58 and SM59** (`mobile/src/lib/sortCards.ts`): Rating is the site's vote-damped average, and Popularity across types ranks each title within its own type, since a game's count includes Steam reviews. The default order on the live site now opens Cyberpunk 2077, Interstellar, Game of Thrones.
- **SM60**: a tab title per route (`lib/pageTitle.ts`, on focus, because every tab screen stays mounted).
- **SM61**: a card links `/{type}/{slug}`. Left as they were: `/open/…` still lands on `/item/{id}`, and the rows on Insights, Profile and Up next still link there.
- **SM62, SM64, SM68, SM69**: wording, a loading state in the Filters sheet that no longer reads as empty, `aria-pressed` on the type chips, taller tag chips, uppercase title addresses 308 to lowercase, `http-equiv` spelled as HTML, "nolan" lists Christopher Nolan first.
- **SM65**: a person's page counts director, creator and writing credits. ⚠️ Counting every crew credit was the OLD site's behaviour too, so this is a change and not a regression fix.
- **SM66**: a game search strips `<` and `>` before IGDB sees them. The five-in-a-row latch was never tried.
- **SM67**: a wrong method on a real route is 405 with `Allow`, `HEAD /v1/health` answers, a film's id on `/episodes` is 404, and health lists open provider circuits.
- **SM70, the test accounts.** `POST /v1/dev/login` (`worker/src/devLogin.ts`) signs in as one of two fixed accounts whose identity is `google`, so nothing they do reaches Trakt. Two gates: `DEV_LOGIN=1`, which exists only in `worker/.dev.vars`, and a loopback host. On both live hosts the route is a 404. `node worker/scripts/dev-stack.mjs` writes `.dev.vars`, migrates a local D1 and loads the catalog without anybody's library; the launch configurations `worker-local` and `app-web-local` start the pair, and a "Test account" button appears on the sign-in card. Tried there: rate, wishlist, hide, unhide, remove from library.
- ⚠️ **The Worker's vitest pool reads `.dev.vars`.** A test of "this route does not exist when deployed" passed in CI and failed on the machine that had run `dev-stack.mjs`. It passes an explicit environment now.

## The 14th smoke test: every write on a test account, and its five findings fixed (2026-10-11)

`c3c2f09` (the run), `4fc0404` (the fixes). Section N-F of smoketest.md against a Worker and database on this machine, each write read back from the local D1. Site published the same evening, `mobile/dist/fandex-0.2.3.apk` installed on the Pixel 8 at 16:56 and seen open on Home with Up next.

**What passed:** rate, clear a rating, wishlist, rating a wishlisted title, hide, country, default types, platforms (each held over a reload and Search followed without one), Download (this account's rows and nobody else's), the refusal to disconnect the only sign-in, Review's Accept, Deny and Bundle, two accounts on one device, and Delete (gone from all four user tables, the other account untouched, a new sign-in starts empty).

- **SM71, an accepted Review change came back after a reload.** The rows were saved. The Scoring admin read `/v1/taxonomy` through the browser's cache, and the route is `max-age=300`. Proof was one line in the page: `fetch(url)` against `fetch(url, { cache: 'no-store' })`. The admin's read is `no-store` now (`api.taxonomy`). The device's own scores were never wrong: a write's answer is adopted directly.
- **SM72, a hidden title stayed in Search's default list.** Home's rails filtered it and Search did not. `lib/hidden.ts` is one hook for both; with nothing typed the list leaves hidden titles out and the count drops, a name still finds them. Seen: 4,559 → 4,558, *Game of Thrones* gone from the default list and found by name.
- **SM73**: Settings said the filter "offers all 3" with nothing picked. The 3 was the services the account's own library is on; the filter offers every service in the catalog (119 for Germany). The sentence names no number now. ⚠️ The old site's sentence was the same and was right THERE, because its filter ran over your own library.
- **SM74**: an account with no Trakt got every episode box and "Trakt needs you to sign in again" on each press. A tick goes to Trakt before anything is saved, so the tracker now says once that episodes are tracked through Trakt and shows the list without boxes. Only a test account can be in that state until Google sign-in exists.
- **SM75**: toggle buttons carry `aria-pressed` in a browser (`lib/a11y.ts`; react-native-web writes nothing for `accessibilityState.selected` on a button), and the episode box `aria-checked`. Deleting an account raises a toast, which survives the move to Home because the provider sits above every screen. A show's header says "/ep" after its runtime. A season with no episodes reads "No episodes yet" and has nothing to mark.
- **SM61, the rest**: the rows on Insights, Profile and Up next, and where `/open` lands for a title the device holds, go through `itemHref` to `/{type}/{slug}`.
- **SM63 narrowed, still open**: rating a wishlisted title on a test account took it off the wishlist, and `rateItem` removes it from Trakt's watchlist too. Clearing a rating keeps the title as watched by design. So the rated title on Nils's wishlist is Trakt holding both.
- ⚠️ I wrote "Home's rails and Up next drop a hidden title" in the finding before checking Home's Popular rail. The code does filter it (`withoutHidden` in `useHomeRails`); the title simply was not popular that week.

## Two items closed on 2026-10-10 that sat in TASKS.md item 0 until 2026-10-11

- **The privacy policy was read by Nils on 2026-10-10, no objection.** It had been rewritten that day for Cloudflare, Trakt-only sign-in, what stays on the device, the YouTube embed, and export and deletion by email. Terms and Contact lost their references to the old Settings page.
- **The 30-day expiry rule exists.** `expire-d1-exports` is on the R2 bucket `fandex-backups` for the `d1/` prefix only, set by me at his request on 2026-10-10: `npx wrangler r2 bucket lifecycle add fandex-backups expire-d1-exports d1/ --expire-days 30 --jurisdiction eu`. It is what makes the policy's "nightly copies are kept for 30 days" true. The `railway/` snapshots are not touched by it.

## "Fandex impact" on tag, person and studio pages (2026-10-11)

`b0be5f4`, published to fandex.org the same evening. Nils asked for it with a screenshot of the Steampunk page: the item page's breakdown showed him +4.3 for the tag, and the tag's own page said nothing about it.

- The old site had the line for tags (`PublicFacetView.tsx`, fed by `/api/facet/mine`'s `tagImpact`), and the port had left it out. It is back under the three numbers: a pill with the points, and a sentence with how many of your rated titles carry the facet. Green above half a point, red below minus half, grey between: the site's threshold.
- The number is `facetImpact` (now in `mobile/src/lib/fandexScore.ts`, the site's function of the same name), which `computeFandexScore` also calls for a reason's `impact`. One function, so the page and the breakdown cannot print different numbers.
- **Beyond the site:** a person or a studio gets one line per role you have rated them in, because a director and a cast member are separate profile entries. For cast it is the lead-billed value. `mobile/src/lib/facetImpact.ts` finds the entries: by the key as the address spells it, and through `tagAliases` for a bundled tag's member spelling.
- Nothing shows signed out, below three ratings, when no rated title carries the facet, or for a tag in an ignored category.
- **Checked on the local stack with the test account** (four games rated, then removed again): Steampunk +8.8 on its page and +8.8 in BioShock's breakdown, Robots a red −3.2, Irrational Games +2.5 as developer matching the breakdown, no sideways scroll at 375 px, no line on an empty account. Not seen on Nils's own account.
- ⚠️ `app-web-local` would not start: `EINVAL: readlink` on a different `web/dist/site` file each try. Metro's file list was from before the afternoon's site build. Deleting `metro-file-map-expo-*` in the temp folder cured it (docs/website.md).

## Google sign-in on the Worker and the app, browser only (2026-10-11)

`2bfa3ed`, live on fandex.org the same evening. Nils asked "can we bring back google sign in now". The Worker had verified Google ID tokens since phase 1 and nothing called it.

- **A full-page redirect, not Google's script.** The page goes to Google with `response_type=id_token` and comes back to `/auth/google` with the token after the `#`. Google Identity Services would have put a Google script on every page with a sign-in card, which sends a visitor's IP to Google before any click and would have reopened the consent question the privacy policy avoids. Its button is also an iframe the dev server's COEP header blocks.
- **The Worker demands the secret behind the nonce.** The tab makes a secret, Google writes its SHA-256 into the token, and `POST /v1/auth/google {idToken, nonce}` refuses a token without the matching secret. Checking the nonce on the client only, which is the textbook implicit flow, would have left the Worker accepting any token for our audience from whoever read it out of an address.
- **Settings got a Connect row for each way in an account lacks**, because an account made with Google had no way to add Trakt short of becoming two accounts. That made a latent bug reachable: `AuthProvider.finish()` kept Trakt's tokens before asking the Worker, so a refused link would have synced another person's Trakt into the account on the next start. The order is swapped.
- **`publish.mjs` refuses a build with the button** unless Google accepts `https://fandex.org/auth/google` and the live API answers 400 for a missing nonce. It refused on the first run, before the address existed, which is the proof it works. `--check` runs every check and stops before deploying.
- **Privacy policy and terms, both languages:** Google as a sign-in provider, what it confirms (an id, the account's name and picture, no email), and the one-time value the tab keeps. "No real name" became "no name other than the display name your provider gives us". Published before Nils read them, under the standing rule.
- **Done in Nils's Chrome at his word** ("you can do this in chrome yourself"): the two redirect URIs on the "Fandex web" client, and one real sign-in on fandex.org with his account, started from the console because a signed-in account with Google connected is shown no button. The API answered 200. The old site's two callback URIs and two client secrets are still on the client, dead and untouched.
- **Not run:** the button pressed signed out on the live site, a Google account Fandex has not seen, and the Connect Trakt row past its error (the browser pane cannot reach Trakt).

## Calendar-month pages, the game-search latch, and game ports in search (2026-10-15)

The last three items of Nils's "do the entire list" that same day.

- **`/calendar/{YYYY-MM}` is back as static pages** (`mobile/web/build.mjs`, `render.tsx`'s `CalendarMonthPage`). Last month and the next six, US dates from `/v1/calendar`, the day on each card (`CardFace`'s `dateText`), chips to the other months, `ItemList` JSON-LD, the old site's title and description. No app on them, since the app has no per-month address and would show "not found". Fewer than three releases is written `noindex` and left out of the sitemap, the old `monthRobots` line. `robots.txt` gained `Allow: /calendar/` next to `Disallow: /calendar`. Checked in the browser pane at desktop and 375 px (no sideways scroll).
- **SM66, the game-search latch, now has a Worker test** (`worker/test/routes.test.ts`): five 401s from IGDB answer 502 each; the sixth search answers 502 without a request; browse answers an empty page, uncached, without a request; fifteen minutes later one probe goes out and a working key closes the latch.
- **Game search leaves out ports and editions** (`searchIgdbGames`, `where version_parent = null & game_type != 11`). Measured first: the pool held no doubled film or show (the *Andor* / *Star Wars: Andor* pair from 2026-09-03 was on the old Railway database) and 77 game rows with an IGDB parent, in 62 same-name-same-year groups. ⚠️ The first version of this filter was `parent_game = null`, copied from the browse queries, and was live for about an hour: IGDB gives a `parent_game` to every DLC, expansion, remaster and remake too (1,155 of the pool's 2,836 games have one: *Oblivion Remastered*, *Metal Gear Solid Delta*), so it hid all of those from search. A port is `game_type` 11; an edition has a `version_parent`. Live after the fix, "Tony Hawk's Pro Skater 3" returns the game, its 2025 remake and *3+4*, and no ports.
- ⚠️ **The publish failed four times with `ECONNRESET` mid-upload** (every page had changed, 9,451 files). Uploaded files survive a failed try, so repeating `publish.mjs --skip-build` converges: 9,451 → 8,552 → 7,715 → 6,508, and the seventh try deployed. Cloudflare then served old and new versions side by side for about ten minutes (the same address 200 and 404).
- Build 0.2.7 on the Pixel 8 (`mobile/dist/fandex-0.2.7.apk`), opened on Home.

## The game ports folded (2026-10-15)

Nils said yes to the proposal above the same evening.

- **66 rows deleted from D1, out of the 77**: 63 ports or editions folded into their main game, which the pool held, and three whose main game we do not hold folded into a same-name sibling (two *Forgotten Sands*, two *Downhill Jam*, the *Rival Swords* port). Left alone: 8 of the 77 that IGDB calls a remake, remaster, expansion or expanded game (*Dead Space* 2023, *Monster Hunter Rise: Sunbreak*, *GTA V Enhanced*), and *Gothic II: Gold Edition*, whose IGDB row holds Nils's Steam library entry and whose twin is RAWG-only (TASKS.md). Every target has exactly the port's name.
- **No user row moved**: none sat on the 66. `worker/scripts/fold-items.mjs` refuses if one does, backs every deleted row up to `data/backups/` (raw_data included), deletes the doc, external ids, links and row by name, and drops the kept pool and user counts. Rehearsed on the local D1, which holds the same ids, then run on production: pool 4,562 → 4,496.
- **The way back in is shut twice**: search leaves ports out, and `resolveItem` (`worker/src/catalog/resolve.ts`, `mainGameId`) opens a port's or an edition's main game, so an old link to a port lands on the game. Tested in `worker/test/routes.test.ts`; live, `/v1/resolve/igdb/game/234861` answers the main *Tony Hawk's Pro Skater 3*.
- Phones holding the old catalog see a pool smaller than what they hold and download it again once (`catalogSync.ts`). The website was rebuilt and published after, so the 66 old addresses are gone from the sitemap. ⚠️ **40 of the 66 held the plain address** (`/game/tony-hawks-pro-skater-3`) while the main game had the one with a year, so after the fold the most natural address opened "not found". They now 301 to the main game: `mobile/web/folded.json` lists old → new, and the build writes it to `_redirects`, leaving out any address a live title holds again. A future fold adds its pairs to that file.
- Wrangler from a script on Windows: call `node worker/node_modules/wrangler/bin/wrangler.js` with no shell. Through `npx.cmd` Windows splits a SQL argument at its spaces, and a `--command` with three 66-id lists is past the command-line limit.

## The 15th smoke test's three 🟠 findings fixed: SM76, SM77, SM78 (2026-10-16)

The 15th smoke test (randomised, web plus a side-by-side native build on a test account, smoketest.md "N-G" and "N-H") logged SM76 to SM84. Nils asked for the three 🟠 the same day. Each was re-run on the web and on a fresh native test build before it was called fixed; the other six stay in TASKS.md.

- **SM76, Android Back into a dead "Opening…".** Every screen of the app is a tab of one navigator with `backBehavior="history"`, and expo-router turns a replace there into a jump, so `open/[source]/[type]/[id].tsx` stayed in the Back history. Back returned to it, its effect did not run again, and the spinner stayed. The screen now dispatches a `RESET` of the tab state without its own key on `blur`, resolves on every focus (a second tap on the same card no longer sticks either), and jumps only while it is still focused, so a late answer cannot pull you to the title after you left. Phone: three cards from Home, Android Back returned Home each time, and Back from Home went to You and then out of the app. Web: Back, the same card twice, Forward, no console errors.
- **SM77, other devices' changes never reached a running app.** Three holes. Sync on an account with Trakt linked ran only the Trakt sync, which returns at once on a device with no Trakt sign-in, so it pulled nothing and said nothing: `runTraktSync` now returns false then and `syncTraktNow` falls back to `pullRows(true)`. Nothing asked on coming back to the app: an `AppState` "active" listener now pulls at most once a minute (on the web that is every switch back to the tab, hence the limit). And the Trakt path re-read the lists only when Trakt changed something, though its first `syncState` may have brought in another device's rows: `TraktSyncResult.rowsPulled` covers that, which is Nils's own phone's case. A 401 during any pull now signs the device out, so "Sign out signs out every device" holds for a running app and not only after a restart. Measured with a script playing the other device (dev login, `PUT /v1/me/state`): web Sync 12 → 13 titles; phone after Home and back 13 → 14, with no `/v1/me` in the log (a resume, not a restart); phone Sync 14 → 15; a sign-out from the script put the running phone on its sign-in screen at the next Sync.
- **SM78, accents.** `normalizeName` turns every letter outside a to z into a space, so "Pokémon" was "pok mon" and "pokemon" found none of the Pokémon games. A new `searchKey` (`src/lib/normalize.ts`) folds accents with an explicit table (NFD leaves ø, æ, ł, ß, œ, đ, þ alone, and an engine without `normalize` would fold nothing) and keeps the letters of other scripts. Search, its people and tag groups (`facetVocab.ts`) and the Wishlist, Library and Progress filters use it; the stored `norm_title` and the matcher keep `normalizeName`. Search also keys the pool once instead of once per keystroke. `src/lib/searchKey.test.ts`. Web: `pokemon` 36 → 57 with the games, `amelie` finds Amélie, `エヴァ` no longer lists the whole catalog. Phone: `pokemon` 28 → 65, 48 of them games. A lone `ß` now searches "ss", which matches *Assassin's Creed*; left as is.
- **Shipped the same evening.** fandex.org published (`5b9a79a`, 114 files changed). Build 0.2.8 (`mobile/dist/fandex-0.2.8.apk`, live API, checked in the bundle: no `localhost:8787`) installed over Nils's app at his word, sign-in and library kept (1,953 tracked). On it, read only: Android Back from two Home cards landed on Home, `pokemon` found 65 titles where 0.2.7 found 28. Not tried there: the Sync and foreground pulls, which need a second device writing to his account.
- **CI's app job had been red since `dfedcc4`** (2026-10-15), and stayed red through this fix's push: `discover.tsx`'s Search chip typed its style callback `{ hovered?: boolean }`, which TypeScript rejects as a weak type once only the app's packages are installed. Locally the site's packages one folder up hid it. Fixed in `1e54ad3` the way `kit.tsx` already did it; all four jobs green.
- **The same evening, with Nils:** he approved the privacy policy's Google paragraphs and the new Download and Delete lines ("privacy looks fine") and the CD PROJEKT RED studio page on his phone. The two dead `_railway-verify` TXT records (`fandex.org` and `www.fandex.org`) were deleted in his Chrome at his word, since Wrangler's login can only read DNS; public DNS stopped returning them at once, and the zone keeps 8 records (3 MX, 3 TXT, the two Worker routes). Done the day before (2026-10-15), recorded here when the TASKS bullet closed: the sitemap resubmitted in Search Console, and the empty R2 bucket `fandex-litestream` (the Railway era's Litestream replica) deleted.
- **2026-10-17: Up next said "You are caught up" on fandex.org while Sunny, Lucky and Dorohedoro all had aired episodes he had not seen** (Trakt's public episode lists confirm 4, 5 and 11). Cause: the 2026-10-16 fold of 66 game ports left every device holding more titles than the pool, so each one started its catalog over, and Up next ran on every page of the refill. A show not yet back in the copy had no Trakt id to look up and was stored as caught up without asking Trakt, an answer kept for a day (active show) or a week (dormant). Fix: Up next only looks at shows the copy holds (`watchedShows`, `upNextPending`), a missing catalog row stores nothing, schema step 5 deletes every stored "caught up" row once so each is asked again, and both Up next surfaces say "Loading your shows" while the catalog or the rows are still arriving. `upNextCatalog.test.ts` runs real SQL on `node:sqlite` and fails on the old code.
- **2026-10-17, the same morning: the phone put Sunny first while the website put ZDF Magazin Royale first.** ZDF's new episode aired the day before; the phone had asked Trakt before that, kept the answer for a day, and never asked again while it stayed open, because every tab stays mounted and Up next only re-ran on start or a change to your rows. Now Trakt's date for the next episode is stored (`up_next.next_air_at`, schema step 6) and the show is asked about again as soon as it passes, the undated case waits 6 hours instead of 24, and Up next re-runs when its screen comes into view or the app comes back to the front (at most once a minute; a run with nothing due makes no request).

## 2026-10-18, his fourth list, and the weekly taxonomy sweep

Nils's list of 2026-10-18 (franchise navigation, the widget, Recommended, Popular people, the gallery's X, Monday weeks, the type filter, books in the rails, scores on facet pages, a weekly AI sweep, franchise pages, sort and filter on facet pages, a missing impact line) and his three answers to the 2026-10-17 franchise calls, worked in one session.

- **The three calls applied on live D1** (`docs/archive/franchise-decisions-2026-10-18.sql`, undo beside it): Joker and Joker: Folie à Deux attached to Batman (their Joker Collection stays their series); 28 MCU films and Moon Knight attached to Marvel, keeping their own collections; 17 game twins and test builds folded with `fold-items.mjs --move-user-rows` (PUBG, ABZÛ, Google Blocks; Mortal Shell II beta, Onimusha demo, Pathogenic demo, Lost Ark CTB, Waltz of the Wizard legacy demo, Fallout 76 PTS, Rainbow Six Siege test server, Danganronpa V3 demo, and six playtests whose games had no row: Nightingale, ARC Raiders, H1Z1, Veiled Experts, Mechabellum and Park Beyond were created through `/v1/resolve` first). 11 library rows moved, 4 dropped as the same fact twice, one plain "owned" row on the Rainbow Six test server deleted by hand so the fold could run (the kept title holds "played" and a rating). THE FINALS PLAYTEST stays: IGDB's search did not find THE FINALS. The 17 old addresses are 301s in `mobile/web/folded.json`.
- **A series rail** (`lib/related.ts`, `seriesForItem`): the provider's own set of this medium, from the RAW ip key, oldest first, "Harry Potter books" or "The Dark Knight series", before "More from". Static pages carry it too.
- **Franchise pages** `/franchise/{key}`: the app route, the site Worker's route list, static pages from `facetPages` (now given the taxonomy so bundles and attaches count), the score panel's chips and the item page's Collection fact link to them.
- **Facet pages**: a media-type row and the Filters sheet, four sorts; a title the device does not hold gets a score estimated from the page's own facet (`pageFacets`) where it showed the crowd's rating; an impact line that is missing now says why (`impactAbsence`). Stephen King's case: the films he wrote carry no `stephen king` person facet (TMDB's "Novel" credit is not in the stored crew), only his books do, so the page said nothing.
- **Home**: Recommended and Upcoming share the rail evenly across the types on screen (`balanceByType`); the Worker's calendar months carry up to five books when the ranking placed none (`BOOK_FLOOR`), which is why no book had ever reached Upcoming; Popular people deals a fresh hand every six hours from a pool of 150, ranked with the titles' vote counts, book authors in with Open Library portraits.
- **Smaller**: the type filter's one-tap semantics and a fold control; the calendar starts weeks on Monday; the photo gallery pads the system bars; the widget's heading is a small mono eyebrow.
- **Later the same morning, from his testing:** `5752cbb` rating a card threw the page back to the top. A rating that brings a title into the catalog copy bumps the catalog revision, and the facet page set its list to null (a loading screen, then a new grid at 0) while the item page's rails vanished and came back. Both keep their content now and blank only for another page; reproduced and checked on the local stack (5,253 px reset to 0 before, 1,263 px held after). `e20fd68`, `593de0c` Paolo Bacigalupi's page showed crowd ratings only: the estimate read the author alone, so a provider card scores from its genres too (Open Library subjects, TMDB genre ids, IGDB genres and themes, which the Worker had fetched and dropped), with `GAME_CARD_VERSION` in the game routes' cache keys. 0.3.6 at 10:05 and 0.3.8 at 11:16 on the phone; the other session's 0.3.7 (11:06, the taxonomy check on every start) is in 0.3.8.
- **The weekly taxonomy sweep**: `scripts/taxonomy-sweep/prepare.mjs` (the catalog files, the taxonomy, the dismissals, the rule proposals and a 270 KB worklist), `apply.mjs` (typed actions, hand-made rows never overwritten, per-kind limits, backup, undo and report under `docs/archive/taxonomy-sweeps/`, `decided.json` for the no's), and the scheduled task "Fandex weekly taxonomy sweep" on this PC, Mondays 08:08. It was run twice by hand the same day (the two entries below).

## 2026-10-17, his list

Nils went through the open list and decided each item (docs/decisions.md, "Added 2026-10-17"). What was built the same day:

- **SM79 to SM84, the 15th smoke test's six small findings.** SM79: Insights' two crowd columns take only their own sign. SM80: `/v1/lookup` returns each held title's slug and every card built from it links `/{type}/{slug}` (Home's rails, the calendar, tag and studio pages, a film's collection); checked on the local stack, 0 `/item/` links on Home. SM81: "Xbox Series S/X" and four other spellings fold into "Xbox Series X|S". SM82: an id that is not an id answers "Nothing here" with no Try again, on the title page and `/open`. SM83: `+not-found.tsx` replaces Expo's "Unmatched Route" page. SM84: `lib/plural.ts` ("1 title"), and Import counts rows with no score apart from ratings.
- **Every date is the one in your country.** `catalog.world_date` keeps the worldwide date, `catalog.release_date` holds the local one, `regional_date` keeps the Worker's answers per country (schema step 7, `lib/localDates.ts`). Filled after each catalog sync and on a change of country: 1,376 films is seven `release-dates` calls; seen on the local stack, and a reload asks nothing again. The catalog sync writes a row through the same table, so a re-synced film keeps its local date (`localDates.test.ts`, real SQL on `node:sqlite`).
- **The type filter and the calendar's sources open whenever they fit**, measured, from 768 px (`useChipRoom` in `SubBar.tsx`). At 900 px the live site folded all three groups with half the bar empty.
- **"More like this" is `rankLike`** (`mobile/src/lib/related.ts`): cosine over every shared facet weighted by kind and rarity, a shared genre required, another medium at 0.4, the better-known title first among equals. On the live catalog: Alien gets Prometheus, Aliens, The Martian, Blade Runner (it had Saving Private Ryan and Top Gun); Inception gets Tenet, The Prestige, Dark City; Hades gets Hades II, Dead Cells; Breaking Bad gets Better Call Saul, Fargo. 1 to 13 ms a title.
- **Discord sign-in, built and switched off** until the return addresses are on the Discord application (docs/app.md, "Discord sign-in"). Implicit grant, `/oauth2/@me` checks the application, no client secret. Privacy policy in both languages updated the same day.
- **The parity list.** The nav bar's search box (`NavSearch.tsx`), the poster card's score explainer (`ScoreExplainer.tsx`, hover after 350 ms or a long press), the rails' hover arrows, the month column beside a release-date list, the list header hiding on scroll on a phone (`lib/barScroll.tsx`), a folded group closing on a tap outside, hidden shows findable by name on Progress, "Your platforms" folding at two measured rows, and a game's "More from" rail filled from IGDB (`/v1/facet/games?kind=franchise`). Seen in the browser on the local stack. Most of the doc's other "still owed" lines turned out to be built already; app-parity.md was rewritten to say what is true.
- **Four game twins folded on live D1** (`fold-items.mjs`, new `--move-user-rows`): Gothic II: Gold Edition, Blade & Sorcery, GTA III, GTA San Andreas. Two rows moved to the kept title, two were the same Steam entry twice and went; rehearsed on the local database first; backups under `data/backups/fold-items-remote-2026-10-17T09-00-53-188Z.*`; old addresses in `mobile/web/folded.json`. Space Marine II waits on him: his two RAWG ratings for it are 6 and 8.
- **The restore drill passed on the 2026-10-17 export**: every row, key and foreign key; the only differences from live were the morning's fold. **The export read about 34,000 rows** that day (D1 insights), against about 230,000 before it paged by key.

## 2026-10-17, books and board games

His second list that day: a person's photos, books, board games, both new types in every feature, and the franchise average in the score.

- **A person's picture opens every photo TMDB holds of them** (`PhotoGallery.tsx`, `FacetScreen.tsx`): a full-screen pager with arrows, keys on the web, a swipe and a thumbnail strip. Seen on Sigourney Weaver (18 photos). An author TMDB does not know falls back to Open Library's photo and bio.
- **Books, from Open Library** (`src/lib/sources/openlibrary.ts`, `bookPure.ts`). A book is a WORK, not an edition. Search, Discover, Home's popular row, the calendar, author and publisher pages, a series rail on the title page. Authors count as creators in the score, publishers as companies, a series as a franchise. Ratings are out of 5, rescaled. Three traps, each handled: search is full text ("project hail mary" brought Macbeth), so `relevantBooks` keeps only results whose title and authors hold every word; "January 1" is how Open Library writes "some time that year", so it reads as the year; and almost nothing is known about books not yet out, so the calendar's books are thin and that is the data, not a bug.
- **Board games, from BoardGameGeek** (`src/lib/sources/bgg.ts`, `bggPure.ts`), built and OFF. Their terms (2025-07-02) need a registered application and a Bearer token; without `BGG_TOKEN` the Worker answers 503 `not-configured`, `/v1/features` says `boardgames: false` and the app hides the type everywhere. Designers count as creators, families named Series or Franchise as a franchise.
- **The Worker** (`worker/src/shelves.ts`): `/v1/search/{books,boardgames}`, `/v1/browse/…`, `/v1/facet/books`, `/v1/features`; resolve takes `openlibrary` and `bgg` with each provider's own id shape. Answers are edge-cached under a version (`CACHE_VERSION`), because a day-old answer from before the relevance filter was served locally after it shipped.
- **The pool got 228 books once** (`worker/scripts/seed-books.mjs`): Open Library's trending lists plus the most wanted of eight fiction subjects, opened through the Worker's own resolve and moved into the pool. Without it nobody's Discover or "More like this" could offer a book until somebody rated one.
- **A rating of a book or board game is stored as source `local`, status `read` or `played`**: neither provider has a write-back (`itemActions.ts`, `onTrakt`, `statusFor`).
- **The franchise average was already in the score** and needed nothing: an ip facet carries the person's own average for that franchise (class weight 3), and a book series and a game family are ip facets.
- **Dates that name only a year or a month** print as "1965" or "Apr 1965" everywhere (`mobile/src/lib/dates.ts`), never as the 1st of January.
- **Space Marine II folded (2026-10-17, later).** Nils: "space marine is a 6". The RAWG-only twin's 8 was backed up (`data/backups/space-marine-8-rating-*.json`) and deleted, then the twin folded into the kept IGDB title with `fold-items.mjs` (backup `fold-items-remote-2026-10-17T11-23-50-145Z.*`); its old address is in `mobile/web/folded.json`. The 0.3.1 APK is on the phone.
- **Joining two accounts in the app (2026-10-17, later).** Nils picked it as the next piece. The Worker had the merge since 2026-10-04; what was missing was the app's form. Settings now shows a port of the old site's `MergePanel` when a way in you add belongs to another account and both hold the same titles; the 409 carries both accounts' summaries for it. A third local test account ("with Discord") and a connect mode on the test route make a join triable on this machine through the real `signIn()`; walked through in the browser pane (keep-theirs kept the 9 over the 6). In 0.3.3 on the phone and on fandex.org. Also that afternoon: Discord sign-in switched on (its three redirect addresses added through Nils's Chrome), and the website build now passes `--clear` because a new `EXPO_PUBLIC_*` value had not reached the first publish.

## 2026-10-17 evening, Hardcover as the second book source

Nils asked for a provider with better data on announced books, because Patrick Rothfuss's next
book could not be wishlisted: Open Library holds it only as "Untitled Rothfuss 3 Of 3" with no
cover. Hardcover's API Rules had changed since it was parked on 2026-08-03 (a professional project
may use facts about books, editions and series; never other users' ratings, reviews, lists or
counts; covers must be self-hosted; no attribution asked). Nils said yes the same day ("yes i want
it, 4000 limit is ok, covers only if the other provider has none") and had the session make the key
itself once his Chrome was signed in ("the session should do the handle tokens itself and do the
legal page").

Built and live the same evening, commits 7fdde3e, bd653df, d2830ee:

- `src/lib/sources/hardcover.ts` + `hardcoverPure.ts`: one GraphQL POST per call with
  `appScopedAuth`, behind `HARDCOVER_TOKEN` and the `HARDCOVER_ENABLED` kill switch; a record holds
  only the fields `HardcoverBook` names, and a test proves `rating`, `users_count` and `lists_count`
  never survive parsing. `worker/src/hardcover.ts` spends a 4,000-a-day `hardcover` budget before
  each call and answers nothing rather than a 502. `/v1/search/books` and the series facet merge
  Hardcover's cards behind Open Library's by ISBN-13 or title plus author (`mergeBookCards`); the
  calendar does the same. A Hardcover cover shows only where Open Library has none.
- Covers: `/v1/cover/hardcover/{path}` copies a cover once into R2 `fandex-covers` (EU, made with
  `wrangler r2 bucket create --jurisdiction eu`) and serves it a year immutable. Measured live:
  20 KB for Doors of Stone, via fandex.org and the Worker's own address.
- Identity: `GET /v1/resolve/hardcover/book/{id}` asks Open Library by ISBN first and attaches
  the Hardcover link to the work; only a book Open Library has no edition of becomes a `hardcover`
  item. A stub at Open Library (no cover, no rating) cannot claim one: its ISBN lookup answers
  "Untitled Rothfuss 3 Of 3" for Hardcover's placeholder editions of Doors of Stone.
- What the live data taught (d2830ee): cover addresses come under `edition/` and `editions/`,
  with hashes, uuids or sized names; a series answer files translations, limited editions and box
  sets at the original's position (one per position is kept, by edition count, 108 against 1);
  every list card needs a cover; `unreleased` is not a GraphQL field, so Doors of Stone reads
  2013-04-01, Hardcover's own placeholder date.
- The key: made in Nils's Chrome through Claude in Chrome (the browser pane had been refused the
  account page as a "real-world transaction"), named "Fandex (api worker, read catalog)", scope
  `read:catalog`, **expires 2027-10-17**. Read off the page by a script into the clipboard and
  written to `.env` and `worker/.dev.vars` by PowerShell without ever being printed; pushed with
  `push-secrets.mjs` (51 chars). Deployed as Worker version 4d6f35ba.
- Verified end to end on the live API: searching "doors of stone" answers F. T. Prince's book of
  that title from Open Library and Rothfuss's from Hardcover with a Fandex cover; resolving
  427839 created item 98ba3eb9 titled "The Doors of Stone" with its author, series and tag facets,
  no ratings, and a Hardcover store link; the Kingkiller rail lists all six books.
- Docs: PLATFORMS.md row, docs/worker.md (routes, R2, budgets, health), docs/app.md,
  docs/decisions.md (identity, facts-only, the cover rule), AGENTS.md, README env rows, and the
  support page's takedown sentence in both languages (Hardcover's docs ask for one; Nils approved).

## 2026-10-17 late, a hand-made franchise sweep across media

Nils asked whether the Review sweep still works and for a manual pass, especially across media and books, and for titles in no franchise at all ("this should go into a dracula franchise"). The sweep runs and its 23 tests pass; over the live pool (4,725 titles, 766 franchises, 35 dismissals) it proposed nothing, because its rules only fold near-identical franchise names and attach a title that STARTS with a franchise's name. It never proposes a new franchise, and never pairs a book with its film when neither has one.

Run in Node over the published catalog files plus the delta, with the device's own `runTaxonomySweep` and `surveyFranchises` (the scripts lived in a session scratchpad). Then by hand, written as the Scoring page's own rows (`ip_alias`, `item_ip_override` source `manual`, `facet_label_override`):
- **9 bundles**: A Song of Ice and Fire into Game of Thrones, The Dark Knight into Batman, Hulk Koleksiyonu (TMDB's Turkish label) into Hulk, the two Oz book series together (named "Oz"), The Heroes of Olympus into Percy Jackson, Wonka into Charlie and the Chocolate Factory, Disney's Pinocchio and Disney's Robin Hood into new Pinocchio and Robin Hood, Adventures of Sherlock Holmes into Sherlock Holmes.
- **152 attaches**, 39 new franchises among them: adaptation pairs (Dracula with both Nosferatus and Renfield, Frankenstein with The Bride!, A Christmas Carol with Scrooged, The Green Mile, Ready Player One, The Handmaid's Tale and a dozen more), game series with no provider franchise (Fable, Just Cause, Ori, SuperHot, The Outer Worlds, Ghost of Tsushima and Yōtei, Monster Train, A Plague Tale), shows into their franchise (House of the Dragon, Hannibal, Bates Motel, Wednesday, Dune: Prophecy, Sherlock, the Marvel and DC shows), and stray editions (Fallout: London, Overwatch 2 Season 2, a Wolfenstein II edition, two NieR titles).
- **1 denial**: the sweep then proposed Monster Train into Monster (the anime); recorded as a no.
Undo, every row: `docs/archive/franchise-sweep-2026-10-17-undo.sql`.

Left for Nils, judgment rather than fact: the Joker films apart from Batman; most MCU films sit in their own collections and not in "Marvel"; twins and test builds in the games (PUBG twice, ABZÛ twice, Google Blocks twice, a dozen playtests, betas and demos).

## 2026-10-17 afternoon, his third list: recommendations, books, credits, the You tab

- **`2113c5e`, `1bb9a18` Recommended for you is the green band only, chosen from the whole catalog copy.** `recommend` keeps a title only when `scoreBand` says high (the badge's margin over your average). The calendar's three months alone, scored by genre, left one card, so the rail now fills in three tiers from every catalog title not in your library, scored with full facets: still to come, the last year, the rest (`tierOf`). An account whose average sits near the top still gets no rail, by the rule.
- **`2113c5e` One book per language.** Open Library files a translation as its own work; every shelf answer keeps works with an English edition or no language, and drops split editions and box sets (`isWholeBook`). Shelf `CACHE_VERSION` 2.
- **`2113c5e`, `1bb9a18`, `67e4ef6` A book's series comes off its editions** (`seriesFromEditions`): the search row names one for a few works only. The 181 books stored before the fix are refetched by a cron step (`runOpenLibraryRefetchStep`), two a run, through the same upsert a resolve uses; The Way of Kings was moved to the front by hand and showed "The Stormlight Archive" at 16:20 UTC.
- **`2113c5e` A person's or a studio's cards say what they did on each title** (`lib/creditLine.ts`): the catalog's roles, plus the part played where TMDB names it. The static facet pages write the same line.
- **`2113c5e` The You tab lost Recently added, Coming up, Wishlist and Your ratings, and gained Import** (Nils). Recorded in decisions.md so a parity pass does not restore them.
- **`8edc1a1` CI's App job had been red since the morning**: a type import from the website build reaching `db.ts` through `jsonLd.ts`, missing `@types/react-dom`, and Pressable hover callbacks typed as a weak type. `appSiteImports.test.ts` walks `mobile/web` too now.
- Published to fandex.org twice that day; the API Worker deployed with each Worker change; **0.3.4 installed on the Pixel 8 at 18:29** with all of it, checked on his account (the You tab, and a Recommended rail hidden only because the phone's type filter was on Books).
- **2026-10-18 weekly taxonomy sweep, the first run by the scheduled task**: 43 attaches (18 of them forming 9 new franchises), 16 bundles, 30 detaches of publisher imprints from books, 46 tag aliases and 400 tag moves out of Other, no new categories. Most notable: Apocalypse Now joins Heart of Darkness, the Enola Holmes films join Sherlock Holmes, and Avowed joins Pillars of Eternity. Report and undo: `docs/archive/taxonomy-sweeps/2026-10-18.md`.
- **2026-10-18 second sweep, Other emptied** (Nils asked for Other as small as possible): all 5,996 remaining Other tags placed by hand-checked AI classification, 0 left. 2,393 to theme, 1,303 character, 582 object, 578 setting, 403 meta, 300 genre, the rest to mechanics, mood, audience, artstyle, mode, source and perspective. The 400-per-sweep cap was lifted for this run on his ask (in practice nothing in `apply.mjs` changed: its limit counts actions, and this run was 26 actions of up to 500 tags each). Report and undo: `docs/archive/taxonomy-sweeps/2026-10-18-0822.md`.
- **2026-10-20 weekly taxonomy sweep**: 49 attaches (4 forming one new franchise, Balatro), 0 bundles, 13 detaches of publisher imprints from books, 0 tag moves (Other was already empty), no new categories. Most notable: the Hobbit films join The Lord of the Rings, the Super Mario films join Mario, and Baldur's Gate, Civilization and Mario Kart finally hold their own games instead of one each. Report and undo: `docs/archive/taxonomy-sweeps/2026-10-20.md`.

## 2026-10-23, a whole-codebase review, fixed the same day

Nils asked for a review of the whole codebase and then for all of it to be done. Five reviewers
(Worker security, Worker bugs and D1 cost, the app's data layer, the website and screens, shared
code with CI and dependencies) reported; every finding was checked before it was fixed, and one
was wrong (non-Latin titles already slug to `untitled`).

- **Worker** (`8fbfd4e`): `/v1/lookup` and `/v1/catalog/delta` rate limited and capped per day;
  a per-account share of the state writes; covers checked by bytes; `api.fandex.org`; the
  `provider_aliases` table (migration 0004); a guarded link write; cron housekeeping and the TMDB
  retention fix; Trakt identities keyed on the uuid; a join always asks when the account folded
  away holds titles. Deployed with the migration at 17:47.
- **App** (`14a2eaa`): the session counter, the Trakt sync's edit guard and last-activities skip,
  per-kind state pulls, one token refresh at a time, `not_found` rows saved as local, re-runs
  instead of dropped syncs, throttled catalog revisions, single-flight Up next. `0.3.11` installed
  on the Pixel 8 at 17:59 and opened on Home with the library.
- **Website** (`663b314`): facet-page and rails count checks, a report-only CSP, a nightly that
  fails loudly and builds the newest commit whose CI passed. Published 17:52.
- **Shared code, scripts, CI** (`a159be2`): empty title keys never match in the import, the
  breaker's probe and the gate's slots expire, the taxonomy sweep never changes an existing row,
  CI audits all three packages, Dependabot watches them, workflows read-only and SHA-pinned.
- **The old site deleted**: 532 files (its routes, components, about 250 site-only `src/lib`
  files, the Dockerfile, Litestream, the probes), at the tag `old-site-final`. The root keeps the
  shared modules, now linted together with the Worker and the app. AGENTS.md 80 → 47 KB; its 64
  site-only rules are in `docs/archive/old-site-invariants.md`.

## 2026-10-23 evening, the open tasks

Nils: "do all open tasks in tasks.md". Done the same evening:

- **The never-run checks**, on the local stack with the test accounts: Save weights (config
  version 9 → 10), a Review tag card accepted, Review's **Add** on a missing-members card (an
  attach row, `source = manual`), a category created and deleted, a tag name chosen and reset,
  an alias added and removed, and **disconnecting one of two sign-ins** (identity gone, session
  epoch moved, the app stayed signed in). Each read back from the local D1. On the way:
  `wrangler dev` sends every request under the first `routes` host (`api.fandex.org` since that
  morning), so the test login's loopback gate refused; `dev:local` now passes
  `--local-upstream localhost:8787`.
- **Hand-made taxonomy rows are marked** (migration 0005): `source` on `tag_category`,
  `tag_category_override`, `tag_alias`, `ip_alias`, `facet_label_override`, `'hand'` by default and
  for every admin write, `'sweep'` for the sweep, whose undo deletes only those.
- **TMDB writer jobs** (the Stephen King gap): the stored blob kept four crew jobs while
  `facets.ts` read twelve. One list in `src/lib/crewJobs.ts`, `PROJECTION_VERSION` 4, and a cron
  walk refetching the 1,698 TMDB links stored before it, four a run.
- **THE FINALS PLAYTEST** folded into THE FINALS (IGDB 214417, found through IGDB's
  `external_games` by Steam app id 2073850, which its search does not surface). `fold-items.mjs`
  now promotes a target that gains a user row into the pool and keeps the duplicate's provider ids
  in `provider_aliases`. Its address 301s.
- **`/dashboard`** 301s to `/wishlist` again, as on the old site.
- **Lint at 0 warnings**, and the old site's five reference docs moved to `docs/archive/old-site/`.
- Ten TASKS.md items flagged as outdated rather than done; they wait for Nils's word.

## 2026-10-23 late, Steam sync on the new stack

Nils: "do this task here". Steam had shown as connected on his account and synced nothing since
the old site went.

- **Worker** (`worker/src/steam.ts`): `GET /v1/me/steam` reads the owned games and the wishlist with
  the Worker's `STEAM_API_KEY` (pushed as a secret the same evening). Whole or an error, and a
  private profile is a 409, never an empty library. `GET /v1/resolve/steam/game/{appid}` answers
  with the IGDB game `external_games` names and keeps the app id in `provider_aliases`.
- **App** (`mobile/src/lib/steamSync.ts`): the Trakt sync's shape and guards (session counter, edit
  guard, deletes blocked while any app is unmatched for a reason that may pass, refused past a
  tenth). Runs with the Trakt sync and from a Sync button in Settings.
- **Proven on the local stack** with the local test account given his Steam id (removed after):
  the real Steam API answered 481 owned (238 played) and 22 wishlisted; the first sync wrote 501
  rows (241 owned, 238 played, 22 wishlist), four apps resolved through IGDB, one app has no game;
  a second sync changed nothing.
- **The privacy policy** names what is asked of Steam, in both languages (updated 2026-10-23).

## 2026-10-23 night, a hygiene pass, and the stale tasks archived

Nils asked for a hygiene pass that questions whether each file is still needed. The ten tasks
flagged earlier the same day as outdated were archived with it, as they stood:

- **Search Console, 4,089 of 4,090 URLs "Discovered – currently not indexed"** (2026-09-02). Written against the old site's 4,341-URL sitemap. Since then the sitemap is the static site's (10,132 URLs, facet pages included, which was the internal-depth step the plan asked for). What is left is his: external links (nilsmlynarek.eu, Show HN, Product Hunt, subreddits). The reasoning is in [docs/archive/old-site/seo.md](docs/archive/old-site/seo.md).
- **The tag tail: ~9,000 tags in Other appearing three times or fewer** (2026-09-03). Other was emptied on 2026-10-18 by the AI sweep, and the weekly sweep keeps placing new tags.
- **Desktop mockups for the filter panel** (older). The old site's `FilterPanel.tsx`; the app has its own Filters sheet.
- **Nothing uses the media-type setting to SPEND less** (older). About the old site's `/api/discover`, `/api/library` and `/api/calendar`, which no longer exist.
- **The list payload carries ~4.7 MB only the detail page reads** (older). The old site's `/api/library`.
- **`/library`, `/wishlist`, `/settings` dead under `next dev`** (2026-08-17). The old site is deleted.
- **Fandex Score `priorStrength` (C=5) and class weights may want re-tuning** (2026-08). Time-gated to "after a few weeks of real scores"; the live config already reads C=2 since then, and a re-tune is a design call for him, not a cleanup. Keep if he wants it looked at.
- **The 2026-08-23 optimization sweep pointer** and **the platform-integrations standing context** (AniList blocked on its terms, books postponed then shipped 2026-10-17). Neither has a next action; the first is about the old site, the second belongs in [docs/decisions.md](docs/decisions.md) and [PLATFORMS.md](PLATFORMS.md).
- **Two light-theme contrast gaps** (`--color-accent-hover` 3.47:1, accent on `--color-surface-inset` 4.32:1). Old-site tokens; the app has one dark theme.
- **From the 2026-10-11 smoke test, "not re-logged":** `/dashboard` 404 is fixed (a 301 to `/wishlist` since 2026-10-23), Profile's "Coming up" no longer exists (Profile was made lighter on 2026-10-17), Steam syncs again since 2026-10-23, and "a title removed from the pool between two site builds sends new visitors to the API" is how a static site works, not a bug.


The pass itself: AGENTS.md split into a CLAUDE.md per package (always-loaded 61.4 to 16.6 KB),
the old site memory moved to `memory/old-site/`, `.claude/plans/` and `.design/` deleted, the old
half of `smoketest.md` and eight old-site docs moved to `docs/archive/old-site/`, about twenty
rules that named deleted code rewritten against the Worker and the app.
- **Housekeeping, the same night, on his word:** the two finished worktrees (`practical-jennings-151cbf`, merged; `cranky-sutherland-b5b333`, whose one commit `d17ac5b` was superseded by the `afterReset` guard and whose branch is kept) and the old site's local databases (`data/rr.db` and the July 2026-07-17 backup, 274 MB) were deleted. `data/prod-snapshots/` stays.
- **2026-10-26 weekly taxonomy sweep**: 9 attaches, 1 bundle (Mario Bros. into Mario, whose 15 titles all carried Mario already), 3 tag moves (one spelling fold, two placements), no new categories; Baldur's Gate and Civilization got proper display names. Most notable: Split and Glass join Unbreakable as the Eastrail 177 Trilogy, Coyote vs. Acme joins Looney Tunes, and the 2013 Evil Dead and Evil Dead Burn join Evil Dead. Report and undo: `docs/archive/taxonomy-sweeps/2026-10-26.md`.

## 2026-10-25 to 10-26, the pull axis before the model (superseded the same week)

The Fandex Score's first pull axis, as `docs/fandex-score.md` §3.7 described it until the 2026-10-26 rework (the model against the baseline). Kept for the measurements; nothing here runs.

#### 3.7 (old) Pull: "do you seek this out?" (added 2026-10-25)

The taste axis above learns from RATINGS, and the owner's ratings turned out to be mostly about quality, not taste: across 558 tags with enough evidence, the tags he consumes most are rated LOWER relative to his average (rank correlation −0.34), because completionism means watching the bad steampunk and only the acclaimed war films. Anime, 220 of 349 catalog titles consumed, rated exactly at his average, got −0.1 points. Every person he named (Burton, Depp, Dafoe, Swinton, del Toro, Shinkai) sat at 100% of the catalog and near zero taste points. The signal for "my taste" as people mean it is in what they CHOOSE. That is this axis.

For every facet with at least `PULL_MIN_CATALOG` (3) catalog titles:

```
usualShare = Σ weights of consumed titles / catalog total          // library 1, wishlist WISHLIST_WEIGHT (0.5)
lift_f     = log2( ((consumed_f + pullPrior·usualShare) / (catalog_f + pullPrior)) / usualShare )
salience_f = clamp( ln(total / catalog_f) / ln(total / 10), 0.15, 1 )   // 1 for ten titles or fewer, a floor for "action"
value_f    = lift_f · salience_f · roleWeight(class)                 // tags 1; people, companies, ip by roleWeights
kept       = top pullTopTags tags ∪ pullTopPeople ∪ pullTopCompanies ∪ pullTopIps, by |value|
pullRaw    = pullGain · pullWeight[medium] · Σ kept value
```

- **The denominator is the reference population where the device has it, the catalog copy otherwise** (data fix d, 2026-10-25). The copy alone was measured and found wanting: the pool's films are 68% the owner's and its shows 97%, so a broad facet lifted little (anime p52 among tags) while a small one saturated (126 of 1,087 tags at 100%), and "you versus the catalog" could not say anime was his thing while the catalog was him. The website's build (`mobile/web/referencePopulation.mjs`) takes the 2,000 most voted films and shows from TMDB, the 2,000 most rated games from IGDB and the 2,000 most read books from Open Library once a week, extracts their facets with the Worker's own `extractFacets`, and ships every facet on two or more of them as counts per medium in `/catalog/reference.json` (536 KB, 128 gzipped, on 2026-10-25; a medium whose provider fails is left out, never written short). The device keeps the file like the taxonomy, asks again daily (`refreshReference`), and `catalogCountsFrom` turns it into `expected`: per medium, the reference's share of a facet scaled to the copy's size in that medium, plus the copy's own count on media the file does not cover. `facetPull` divides by `expected` where it exists (zero when the reference lacks the facet on that medium: rarer than one in two thousand, which the prior absorbs), by the copy's count otherwise; the gate stays on the copy's count (`PULL_MIN_CATALOG`), and the lift is held to `log2(1/usualShare)`, since your consumed titles can outnumber the expectation. The Why row keeps "you've seen 46 of 64" and carries `expected` for the day a sentence wants it. `pullReferenceBlend` in the scoring config (0 to 1) says how much the reference counts against the copy's own count, without a deploy; 0.35 since the tuning of 2026-10-26 (§3.10), which found a mix beats either alone.

  Measured on the owner's library (the pool as of 2026-10-25, with fixes a to c in): the reference says anime is 1% of the most voted films and 14% of his pool's. Games order his ratings right 62% of pairs, ρ 0.211 → **0.279**; films 61%, 0.295 → 0.288; the held-out wishlist bar DROPS, films 85% → 79% (pull alone 83 → 74) and games 87% → 82%, held-unrated 79% → 69%, because the pool's untouched titles are the One Piece entries and the franchise siblings his own library pulled in, and against a neutral population anime and those franchises are now his thing on every one of them. Labels on unseen films move from "your usual" 46% to "tryout" 37% and "bycatch" 16%: the pull band reads high far more often, which `pullBandMargin` (an admin knob since fix e) can re-anchor. Shipped on; §3.10 then tuned it to a blend.
- **A title you hold is scored with its own place in the counts left out** (`consumedIds`), as its rating is on the taste axis.
- **A follow sets `lift_f` to the maximum, `log2(1/usualShare)`; an avoid to the minimum.** Nothing on the taste axis moves (`facetPull`, tested). A taste override was measured and rejected: steampunk set to 10 lifted Mortal Engines (rated 3) from 82 to 93.
- **`pullWeight` is per medium** (games 0.5 by default): what the owner plays and what he rates disagree (pull alone ranks his wishlist at 96% and his ratings at −0.12). **The band reads the axis BEFORE this weight** (and before the bend, §3.8): the weight says how much pull counts in the number, not whether you seek games out; with it applied no game was ever a safe bet.
- Both axes are bent together by `softRange` so 100 stays the maximum; every counted row shrinks by the same share and the breakdown still adds up.

## 2026-10-25 to 10-27, the label from two axes (superseded by the calibrated number)

For two days the score was a LABEL and no surface printed the number (decisions, 2026-10-25: Nils read "82" as "I'll rate it 8", and the number predicted his rating within one point 41% of the time, which is what guessing his average did). On 2026-10-27 he asked for the number back, calibrated to that very reading (`docs/fandex-score.md` §3.11, §13). What went: `ScoreLabel`, `labelFor`, `LABEL_TEXT`, `LABEL_TONE`, `labelSentence`, `MatchLabel`, `AxisBars`, the odds line (`oddsLine`, `DEFAULT_LABEL_ODDS`, `DEFAULT_LABEL_EVIDENCE`, `MIN_LABEL_EVIDENCE`), `pullWeight`, and the labels in the score report (the column keeps the name; it holds the bands' counts).

**The matrix** (Nils, 2026-10-25): each axis's raw points landed in a band against its margin (`tasteBandMargin`, `pullBandMargin`), and where the two landed was the label, which said what to DO with the title:

| | pull low | pull usual | pull high |
|---|---|---|---|
| taste above usual | hidden gem | hidden gem | safe bet |
| taste usual | your usual | your usual | tryout |
| taste below usual | skip | skip | bycatch |

Without a pull axis the taste band alone named it. Measured on the owner's library before the matrix was final: films in the taste-high band he gave 7.1 (43% an 8 or more) against 6.0 in the low; on unseen films the high-pull cells were 23 to 24% wishlisted and the low-pull cells 0%; "hidden gem" games were rated 8.0 (72% an 8+) and 0% wishlisted (the Metal Gear and Persona back catalog). Under the tuned config of 2026-10-26: a safe-bet film was rated 8+ 1.52× as often as usual, a skip film 0.15×, a bycatch film 0.60×; games' hidden gems 1.27×, safe bets 1.21×, skips 0.59×.

**The odds line** under the label ("Films like this: an 8 or more about 1.4× as often as usual (1.2× to 1.7×)") was the one number shown: per label and medium, how much more often than usual titles with that label were rated 8 or more, with the 90% Wilson range its counts allowed, or "too few rated titles" below 20 (Nils, 2026-10-26: "make the Why sheet honest"). Seeded from the owner's ratings, meant to be replaced by the goalpost's sums over every user.

The label names were never settled: Nils disliked the gambling theme (safe bet, coin flip) and "hidden gem" (it describes fame, which the score does not know); they waited on pull, and the number came back first.

## 2026-10-27, the calibrated number (0.3.22)

Nils: the labels were ambiguous, a flat number is intuitive, and "82 means I'd rate it 8" is an assumption to accept and get as close to as the data allows, from his own picks and ratings only. The measurements, the search and the choices are `docs/fandex-score.md` §3.11 and §13 (commit 21a4737); what moved and why, in one line each:

- **Shipped:** the score is what you would probably rate it, times ten: your average for the medium (`centreFor`), the facets' raw sum, two gains fitted by least squares (1.2 up, 5.3 down, prior 2), the weights re-tuned for the rating error on half the titles and checked on the other half, the band 4 points over the medium's average. Pull is said beside the number and not in it. Shown as a whole number with "You'd probably give this an 8, above your usual for games", "You give games 7.2 on average", the pull line, and in the Why sheet the device's own measurement (`lib/scoreCalibration.ts`). Labels, odds line, `MatchLabel`, `AxisBars`, `pullWeight` gone; `SCORE_VERSION` 3.
- **Measured, the app's own maths:** films within one point of his rating 44% (41% guessing his average), games 38% (38%), shows 36% (36%); 70 to 75 → 7.5, games 80+ → 8.5; unseen films 47 to 68 for most, none 80 or more. On the phone: 1,731 titles in 370 ms, 40% / 72%.
- **Live:** the Worker, the tuned config (`scoring_config` version 11, the category rows), fandex.org (two publishes; the second needed `--accept-shrink`, see `docs/website.md`), the APK on the Pixel 8.
- **Traps met:** Git Bash rewrites robocopy's `/E` (the first build carried the old code); OneDrive's read-only folders under `node_modules` stop Gradle (five failed builds); both in `docs/app.md`.
- **Next:** Thursday 2026-10-29, pull's own wishlist bar once the baseline fill is done (TASKS.md, the calendar reminder); a gain refit after the re-derive and Wikidata walks (`--fit-gains`).


## 2026-10-29, the baseline test and the gain refit

- **Every cron walk of 2026-10-23 to 26 had finished on prod** (`kv`: `baseline_cursor` draw 1 done, `rederive_cursor` done:4, `steam_tags_cursor` and `wikidata_people_cursor` done, `tmdb_projection_cursor` done:4). The pool: 11,496 titles, 7,499 of them the baseline, 6,829 of those new to the pool. Spot checks on the catalog delta: Hideo Kojima as director and creator on Metal Gear Solid V, Stephen King as a writer on The Shining, It, Misery, Doctor Sleep, Pet Sematary and Stand by Me, and the game tags carry their tiers (genre, theme, keyword, voted; 2,302 of 4,882 games with Steam's voted tags, 701 with a person).
- **The real pull test** (`docs/fandex-score.md` §3.7): the 100 wishlist titles held out against the untouched baseline titles, pull alone, films 82%, shows 93%, games 81% (provisional: 82 / 56 / 94). Stripping Steam's tags or the game people from both sides moves games to 82%, so the drop is not a facet source but the untouched side, now the pool's own titles. The penalty sweep (0.5 → 88 / 96 / 85 with 2,586 facets, 1.0 → 84 / 94 / 84 with 922, 2.0 → 79 / 92 / 78; the ridge changes nothing) kept 1.5: the gain is inside what 27 wishlist games can tell, and it would show two and a half times the facets.
- **The gains refitted** on 1,735 rated titles: 0.129 up, 0.531 down, so `mappingConstantUp` 1.2 → 1.3 (`scoring_config` version 12, written by SQL with the taxonomy's `kv` copy dropped, the live `/v1/taxonomy` confirmed). Films within one point 42% → 43%, the rest unchanged.
- **The inputs**, all in a session scratchpad and never in the repo: Nils's `user_item_state` rows (2,527, 1,917 rated, 118 wishlist) by `wrangler d1 execute --remote --json`, the catalog delta paged into files (58 pages), `/v1/taxonomy` and `/v1/catalog/baseline`.
- **The site's catalog files were from 2026-10-27** (8,000 titles) because the nightly did not run on the 28th (PC off) and failed on the 29th (`git fetch` before DNS was up, 16:08, right after boot). Published by hand the same session from commit 6de9b6c: the first `nightly.mjs` stopped on the shrink guard (item pages with rails 5,254 → 4,618, the baseline-only drop `docs/website.md` predicts), the second with `--accept-shrink` built and then lost the upload ("fetch failed"), and `publish.mjs --skip-build` in `C:/fx/site` got Cloudflare's 10013 on the upload session once, "fetch failed" once, and went through on the third try. Live: `/catalog/index.json` says 11,496 titles at derive version 4. The same session made `nightly.mjs` try the `git fetch` five times a minute apart (`retrying` in `buildChecks.mjs`, two tests in `webBuildChecks.test.ts`).

## 2026-10-29, app 0.3.23: Google on the phone, Settings rows that fit

- **Google signs in on the phone** (`lib/google.ts`, `startGoogleSignIn` in `lib/AuthProvider.tsx`, `app/auth/google.tsx`). docs/app.md had it as needing an Android OAuth client, a SHA-1 and a native module. It did not: Discord's phone flow (2026-10-24) already showed the way, a browser sheet that comes back to fandex.org and is handed on to `fandex://`. Google's is safer than Discord's because the nonce's secret never leaves the phone. Nothing changed in Google Cloud or the Worker. Checked: 303 app tests (three new for the hand-on), the live `/auth/google` with a made-up token in the browser pane (an `app.` state shows "Back to the Fandex app", any other is refused without asking the API and the token leaves the address bar), and the button on 0.3.23. **Not checked: a real Google sign-in from the phone.** Nils's account already has Google, so the test is Disconnect then Connect in Settings (TASKS.md 0b).
- **Settings' sign-in rows** squeezed Steam and Trakt to "Ste…" and "Tra…" beside Connected, Sync and Disconnect (Nils's screenshot, 2026-10-29). Below `breakpoint.sm` the row now stacks, as the old site's did (`flex-col` below `sm`, its own 2026-08-14 fix). Seen on the Pixel 8: "Steam @Ramses", "Trakt.tv @Nils Mlynarek".
- **Published and installed:** fandex.org (`publish.mjs`, first try), the APK built in 6 minutes after a prebuild for the version, installed with Play Protect's "Nicht senden".
- **Trap met:** robocopy from Git Bash with `C:\fx\mobile` (escaped backslashes) wrote 1.9 GB into `fxmobile/` and `fxsrc/` inside the repo, in OneDrive. Deleted at once with `rd /s /q "\?\…"` (long paths beat `Remove-Item`). The copy that worked ran from PowerShell. docs/app.md's forward-slash form with `MSYS_NO_PATHCONV=1` is the one to use from Bash.
- **2026-11-02 weekly taxonomy sweep**: 200 attaches (the cap; about 40 new franchises among them), 35 bundles, 12 tag placements moving about 265 Other tags plus 13 spelling folds, no new categories. Most notable: the Arrowverse and other DC shows join DC Comics, Torchwood, The Sarah Jane Adventures and Class join Doctor Who, and The Omega Man joins I Am Legend. About 680 more proposals (Lupin and Arsène Lupin among them) did not fit under the cap and wait in the local work folder's `leftover.txt`. → `docs/archive/taxonomy-sweeps/2026-11-02.md`

## 2026-11-05, the Miro board's UI notes (0.3.31 and 0.3.32)

Nils's 39 notes on the UI review board ([[ui-review-miro-board]]), worked as one list of 31 items in two releases.

- **0.3.31, bugs and removals:** a Home card the device does not hold showed the crowd's "7.6/10" (TMDB trending dropped its genres; it keeps them now and Home scores the card by genre, as Recommended did); the person page's "1.4 lower than the crowd" sentence went (it compared the crowd on your titles against tiles over all of them); the title page header became the full local date, seasons, runtime and credit, without "dir.", the per-source dates and the Runtime row; Status only when not "Released"; the score panel the label, number and Why?; Wishlist's "still loading" line went for a spinner on Sync; Progress counts shows; Fandex Score first in every sort; See all a quiet pill; the type badge more opaque; no recommendations on You, no "You vs the crowd" on Insights; Settings' Account card went (Sign out everywhere under Your data) and "This device" is admin only.
- **0.3.32, the rest:** IGDB's two numbers in one pill; the facts table's people, studios and franchise as chips; a long description clamped with "Read more"; "Original language". The Why sheet lost its opening paragraph, the core/detail label and both closing paragraphs; its rows read "7.6 avg · 41 titles", quieter than the chip; it ends with a link to the new `/score` page (`app/(tabs)/score.tsx`, five short sections plus the device's own "within one point" per medium). People chips are dusty rose (`#D4A0A7`, was `#E0B15C`, too close to genre gold). The person page's role line has room above the photo, and "your average / 12 rated" is two centred lines. Insights: the overview one row with type icons, no media colour on a chart (gold), icons on each medium's distribution, taste by era a sideways rail, the tag controls the grid's search, sort and a minimum menu, and every facet box 4 rows with its taste impact, sorted by it, bars aligned, "Show all" in a sheet (`lib/insightsImpacts.ts`, sliced and cached per profile; about 0.5 ms a facet in Node).
- **Not done, and why:** whether a dub in your language exists. No provider Fandex uses says (TMDB's translations are titles and synopses, not audio).
- Checked on the local stack with the test account at 375 px; all tests, lint and the three typechecks green.
- **0.3.33, the same evening:** Insights' rating boxes open on 5+ titles sorted Highest, "Most watched" is gone, and "Most picked" (the most rated titles carrying it) joined the sorts in its place.
- **0.3.34, the same night:** Insights took seconds on Chrome with only a faint "…" per cell (Nils). Every row had asked `impactsFor`, which scans the whole profile per facet (0.43 ms a row on a 1,139-facet test profile, so seconds on his 6,800). `tasteImpactIndex` (`lib/facetImpact.ts`) answers them all from one pass (4 ms, then 1 ms for a thousand lookups), tested equal to `pageImpacts` per tag, role and alias; a spinner shows until the boxes fill. Highest and Lowest sorted by the smoothed average `ba` while the row shows the plain one, so feudal japan (8.8 on 5) sat under Post-apocalyptic (8.0 on 71); they sort by the shown average now.

## 2026-11-07, new seasons on the calendar and Home, episodes without Trakt (0.3.40, 0.3.42)

Nils: Rings of Power's season 3 (10 November) was on no calendar. The calendar placed a show by its first air date only; the season dates were in `show_seasons` all along. The rule (decisions.md, 2026-11-07): a later season shows only when every episode before it is watched.

- **The calendar** (feecd00): `GET /v1/catalog/season-premieres?month` over a new `idx_show_seasons_air` (migration 0009; 8 rows read for November against 5,829 without it). The device keeps the premieres of shows Up next's Trakt answer calls caught up (`lib/seasonPremieres.ts`). Up next also asks again on a caught-up show's premiere day and the day after (`withPremieres`), where it waited up to a week before.
- **Episodes without Trakt** (d2d5446, 0.3.40): a device with no Trakt saves a tick as source `local` and works out Up next from TMDB's `/tv/{id}` (`nextLocalEpisode`); the next full Trakt sync on a device with Trakt sends `local` ticks to Trakt's history and marks them `trakt` (`pushLocalEpisodes`). TMDB keeps no watch history, so there is nothing to sync with it. All 13,569 live episode rows were `trakt` that day, so nothing of Nils's was sent.
- **Home's rails** (f1226f4, 0.3.42): Upcoming always carries the waited-for seasons (up to 7 of 15), Recommended counts one as still to come on a strong match, a trending show is labelled with its season. The other session's 0.3.44 moved the label into the type chip.
- Checked on the local stack with a test account (no Trakt): ticks saved as `local`, Up next from TMDB, the calendar showing season 3 when caught up and dropping it when season 2 was unticked, Upcoming carrying "Season 3". On the phone: Rings of Power on the 10th and first in Upcoming. The send to Trakt is unit-tested only.
- **2026-11-21 weekly taxonomy sweep** (built on decisions an unfinished 2026-11-11 session had prepared and never applied): 199 attaches (55 new franchises among them), 2 bundles, 0 tag aliases, 2 tags out of Other (the only two there), no new categories, 1 deny, 0 bundles to decide; 26 checked attaches wait for next week under the cap. Weights kept: the search gained 0.002 on the checking half against the 0.01 it needs; off by 1.40 films, 1.55 games, 1.50 all, and the fitted gains (1.39 up, 5.24 down) sit within 0.1 of the stored 1.3 and 5.3. Most notable: Netflix's Lupin joins Arsène Lupin, Ti West's Ebenezer joins A Christmas Carol, and Parasyte: The Grey joins Parasyte. → `docs/archive/taxonomy-sweeps/2026-11-21.md`
- **2026-11-21: six open PRs merged and shipped as 0.3.59.** #76 (a rating no longer posts a show with ticked episodes to `/sync/history`), #72 (Up next follows the device's ticks past a gap Trakt fills first), #71 (one card per book; `primaryDate` shared by the doc and the canonical row) and Dependabot #73, #74, #75. #69 (vitest 5 in `worker/`) stays open, still blocked on pool-workers. Worker deployed, `data-fix-book-dates-2026-11-13.sql` run after a count of 230 books (232 rows written), site published, APK installed and opened on the phone. Tests 404, 338, 429; tsc and lint clean; `expo install --check` clean.
- **2026-11-21: a title's names in every language (0.3.60; 98d3253, 0016c04, 73c3573).** Nils: one entry per title whatever language it is searched in, shown in the account's language, every media type. `src/lib/titles.ts`; TMDB translations and alternative titles (PROJECTION_VERSION 5), IGDB alternative names, Hardcover and Open Library editions; DERIVE_VERSION 5; the app writes `catalog.title` in the country's languages and searches the other names. Found on the way: "der weg der könige" answered nothing until the Open Library search asked for the edition it matched, Hardcover's first forty editions held half a book's languages (now one per language), and a summary edition stood for a book's English title until a title that only adds a subtitle counted as the same. The two version walks moved onto the every-minute trigger as well; version 5 was through in under a day. On the phone: "Kimi no Na wa" shows "Your Name. - Gestern, heute und für immer", once.
- **2026-11-21: release reminders (0.3.61 24a74aa, episodes 0.3.62 ab1b88a).** Nils chose reminders set on the phone over server push: day-of only, 09:00, a wishlisted title of any type, a new season, and the next episode of a show he is caught up on, each a switch in Settings. expo-notifications, no push service. On the phone: permission granted, 12 set, the first for 2026-11-24.
- **2026-11-21 and 22: dubbed episode dates, checked and closed.** No source has them in a form Fandex may use (the list is in decisions.md). The Streaming Availability API was tested with a real key on two shows and lists Japanese audio only per episode; its account was deleted afterwards. A per-show delay setting was offered and declined. BoardGameGeek's application read "pending" in Nils's Chrome on 2026-11-21.
- **2026-12-04 weekly taxonomy sweep**: 19 attaches (one new franchise link, The Cosmere, among them), 5 bundles, 8 tag aliases, 101 tags out of Other (all of them), no new categories, 2 denies, 0 bundles to decide. Review, Other and the bundle check all read 0 afterwards. Weights kept: the search gained 0.004 on the checking half against the 0.01 it needs; off by 1.40 films, 1.54 games, 1.50 all, and the fitted gains (1.34 up, 5.35 down) sit within 0.1 of the stored 1.3 and 5.3. Most notable: Stormlight, Mistborn and Tress of the Emerald Sea join Elantris under The Cosmere while keeping their own series, Mistborn's four provider names became one franchise, and Blade Runner 2099 joins Blade Runner. → `docs/archive/taxonomy-sweeps/2026-12-04.md`
- **2026-12-07 weekly taxonomy sweep**: 0 attaches (the five new titles were already in the right franchise or alone), 0 bundles, 9 tag aliases, 80 tags out of Other (all of them), no new categories, 2 denies, 0 bundles to decide. Review, Other and the bundle check all read 0 afterwards. Weights kept: the search gained 0.005 on the checking half against the 0.01 it needs; off by 1.40 films, 1.55 games, 1.51 all, and the fitted gains (1.34 up, 5.35 down) sit within 0.1 of the stored 1.3 and 5.3. Most notable: "Arthur" on The Winter King and The Once and Future King folds into King Arthur, the French name of the 1948 war folds into its English one, and "Parties" was kept apart from Steam's party-game "Party". → `docs/archive/taxonomy-sweeps/2026-12-07.md`
- **2026-12-14 weekly taxonomy sweep**: 2 attaches, 0 bundles, 4 tag aliases, 24 tags out of Other (all of them), no new categories, 1 deny, 0 bundles to decide. Review, Other and the bundle check all read 0 afterwards. Weights kept: the search gained 0.002 on the checking half against the 0.01 it needs; off by 1.39 films, 1.55 games, 1.50 all, and the fitted gains (1.34 up, 5.34 down) sit within 0.1 of the stored 1.3 and 5.3. Most notable: the 2020 film of The Secret Garden joins Burnett's novel and the 1993 film, the BioShock game IGDB lists for 2028 joins BioShock, and the Orphan Black comic was kept apart from the 2009 horror film Orphan. → `docs/archive/taxonomy-sweeps/2026-12-14.md`
- **2026-12-26 weekly taxonomy sweep** (the run due on the 21st): 0 attaches (the one new title, Through the Looking-Glass, was already under Alice), 2 bundles, 11 tag aliases, 30 tags out of Other (all of them), no new categories, 0 denies, 1 bundle decided (Short stories now counts under Audience / Format, in a one-action follow-up, `2026-12-26-0651`). Review, Other and the bundle check all read 0 afterwards. Weights kept: the search made the checking half worse by 0.005; off by 1.40 films, 1.54 games, 1.50 all. The fitted gains (1.35 up, 5.40 down) reached 0.1 from the stored 1.3 and 5.3, and 1.4 with 5.4 left "all" at 1.50, so they stayed. Most notable: "The Vampire Diaries (Complete)" folds into The Vampire Diaries, "Holmes" on The Adventures of Sherlock Holmes folds into Sherlock Holmes, and "Banks" on the same book folds into the heist films' Bank. → `docs/archive/taxonomy-sweeps/2026-12-26.md`
- **2026-12-08: the security audit's own rows closed, and four small ones.** D2 and D9 (ab63c26): a per-account read allowance of 200,000 rows a day (429 past it), and callers with no account take at most half of each shared cap. D11 (91adc16): 5,000 new pool titles a day per account, and a book with a year missing joins another only on a shared author. D10 (5ea3acb): the fetch cap from 2,000 to 500 (busiest real day 176), a daily drop of browsed titles untouched for 90 days, the database size recorded (267 MB). B4 (502d90f): the one Trakt row was already uuid-keyed, so the username re-key is gone and a Trakt answer without a uuid is refused. A3 (ae69db6): the nightly installs root and worker with `--ignore-scripts`. The second review of the Play sign-in (9c6ddb8) found the code in the site Worker's logs and in a Referer; fixed (5a75d94). The Windup Girl is Steampunk (derive 8, b348a5e; its facets wait for Nils's go). Expo's seven patch updates, the sqlite patch re-made, two tabs tried (5e244dc).
