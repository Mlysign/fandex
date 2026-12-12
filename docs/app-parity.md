# Parity with the old site: what the app still owes

_Written 2026-10-05, after Nils said the app "looks vastly different and is missing features".
Rewritten 2026-10-10, after he said it again about the live website and the kit and five screens
were ported in one pass. This is the list the parity work is done from._

**The rule: a screen is at parity when somebody who used the site would not miss anything on it,
and it looks like the same product.** Not pixel for pixel. The site's mobile layout is the target
for the phone; its desktop layout is the target for a wide browser window.

## How to look at the old site

`src/app` and `src/components` still hold it. It needs TWO local servers for a signed-in look:

1. `prod` (launch config, port 3100) is the one to look at. `/library`, `/wishlist`, `/settings`
   and the facet pages never hydrate under `next dev`.
2. `/api/dev/login` answers 404 on `prod` (it refuses a production build). Start `dev` (port 3000)
   too, open `http://localhost:3000/api/dev/login` once, and the session cookie works on 3100 as
   well: a cookie belongs to the host, not the port.

⚠️ Opening the old site signed in runs its Trakt sync against `data/rr.db`. That is a pull into a
local file, nothing more, but it is a call on Nils's Trakt account.

**Port a component by reading it, not by looking at it.** The first rebuild was made from the
token file and a memory of the screens, and it came out as a different product on the right
colours. `node` a comment-stripper over the old file and copy its sizes: every number in
`mobile/src/components/{kit,cards,SubBar,AppNav,UpNext}.tsx` is the old component's.

## Where it stands (2026-10-17)

Legend: **yes** at parity · **partial** exists, differs as noted · **no** not built.

| Screen | State | What is still owed |
|---|---|---|
| Navigation | **yes** | The desktop bar's search box since 2026-10-17 (`components/NavSearch.tsx`): People, Tags and Titles from the catalog copy, arrows and Enter, and Enter with nothing picked hands the text to Search. |
| The kit | **yes** | See the kit table below. |
| Home | partial | Popular people since 2026-10-15 (ranked by the site build into `/catalog/people.json`, with portraits). "Popular right now" is real trending since 2026-10-15: TMDB's week for films and shows, and the last sixty days' most rated games (`/v1/browse/games?window=recent`), taken in turn. Recommendations are ranked from each title's full facets: the catalog copy's, or for a title outside the pool the ones the lookup sends (since 2026-11-07; genres alone weigh 0 and scored nothing). Since 2026-10-17 only the green band is shown: a title the badge would paint orange is not recommended (Nils). |
| Wishlist / Library | **yes** | Grouping by your rating, and the month column beside a release-date list on a wide window (2026-10-17). |
| Progress (Up next) | **yes** | A hidden show is listed again while a name is typed (2026-10-17). Up next asks Trakt again when the next episode airs and when the app comes back to the front. |
| Search (Discover) | **yes** | The query survives Back and a reload; the tab stays mounted, so its scroll does too. |
| Calendar | **yes** | The slide between months, and the country setting (both checked 2026-10-17). |
| Item page | **yes** | Franchise titles the catalog does not hold: a film's TMDB collection, a game's IGDB franchise or collection (2026-10-17, `/v1/facet/games?kind=franchise`). "More like this" ranks with the app's own `rankLike`. Rate it, your rating per account and your review, and coming back after signing in, were all there already. |
| Profile | **yes**, lighter on purpose | The Support Fandex row is there (`EXPO_PUBLIC_SUPPORT_URL`). Since 2026-10-17 (Nils): no "Recently added" and "Coming up" lists, no Wishlist or Your ratings rows (the tabs already are those), and an Import row instead. Do not restore them for parity. |
| Settings | partial | Joining two accounts (app.md). Google signs in on the phone since 0.3.23. "Your platforms" folds each group at two measured rows (2026-10-17). Steam syncs, with its own Sync button and last-synced line (2026-10-23). The delete dialog lists what the device holds. |
| Facet pages (tag, person, studio) | **yes** | "Also known as" and "you score X higher than the crowd" are there. Beyond the site since 2026-10-17: each card on a person's or a studio's page says what they did on it (`lib/creditLine.ts`). |
| Insights | **yes** (2026-10-15) | The three rating sections have the site's search, minimum count, Highest or Lowest, and a panel per live tag category or role. The panels sit on one sideways rail since 2026-11-07, not the site's two-column grid (Nils: it took too much space), and a row's average is adjusted for medium as the score's is, not the site's plain mean (0.3.46). Not carried: the admin's hover category editor on a tag row (that lives on `/dev/taxonomy`). |
| Admin pages (`/dev`) | **yes** | Users, Scoring and Traffic are built, Review included since 2026-10-11. See "The admin pages" below. |
| Import | **yes** (2026-10-15) | Letterboxd and IMDb, read on the device (`lib/listImport.ts` over the site's own `parseText.ts` and `matchCore.ts`). Seen end to end on the local stack with a test account. Two differences from the site, on purpose: an import never overwrites a rating the account already has, and with Trakt signed in on the device the new ratings and watchlist go to Trakt too. Choosing a file on Android needs the next APK. |
| Sign-in | yes | Trakt, Google (on the phone since 0.3.23) and Discord (a code with PKCE on the phone since 0.3.84), and joining two accounts (app.md, "Joining two accounts"). Steam is a connection in Settings since 0.3.64, never a way in. Never run: a brand-new account through any of the three. |

### What changed on 2026-10-10

- **Addresses are the site's**: `/` Home, `/discover`, `/calendar`, `/wishlist` (`?tab=progress`,
  `?tab=library`), `/library` (redirects), `/profile`, `/settings`. Browse and Search became one.
- **The type scale is the site's**, size for size. It had been one step larger "for a phone".
- **Every screen is inside the navigation**, the item page too, as it was on the site.
- **A weak Fandex Score is orange**, and the score is a bare serif number. It was a red box.
- **"Movie", not "Film"**, on every chip and card.

## The order from here

| # | Stage | Why here |
|--:|---|---|
| 1 | ~~Settings' rest~~ (2026-10-15): Import and the download on a phone. A second login method on Android waits on Nils (app.md). | |
| 2 | ~~Static facet pages, the related rails on static item pages, games on a studio's or tag's page~~ (done 2026-10-15). Popular people on Home. | The screens ask TMDB from the device now; a crawler still gets the app's shell. New Worker routes. Also what Google already holds addresses for. The rails are the site's own internal links, which is the one lever on crawl priority that is ours ([seo.md](archive/old-site/seo.md)); the build holds every title and can pick them with `lib/related.ts`. |
| 3 | ~~The provider-fed Discover feed, trending on Home~~ (done 2026-10-15). | Makes two "partial" rows honest. Price each in row writes and CPU first (docs/worker.md). |
| 4 | **Import, sign-in beyond Trakt, and the rest of Insights.** | Insights is computed on the device and needs no route. |

## The admin pages

An admin is a user id in the Worker's `ADMIN_USER_IDS` (wrangler.jsonc). `/v1/admin/*` answers
anybody else 404, and `/v1/me` carries `admin: true` for an admin, which is what makes the app
offer the pages (a section at the foot of Settings; on the site the addresses were typed).

| Page | State | What is owed |
|---|---|---|
| `/dev/users` | **yes** | Signed-in pageviews end on 2026-10-04: nothing counts one now. |
| `/dev/weights` (was `/dev/scoring` → Weights & Tuning) | **yes** | Save has not been pressed by anybody. The preview runs on the device, not on a server. |
| `/dev/taxonomy` → Categories, Tags, Franchises | **yes** | No write has been made from them by anybody. The tag table and the franchise list are counted on the device from its catalog copy (`lib/tagVocab.ts`, `lib/ipSurvey.ts`). A select is a button that opens a sheet. The franchise list shows the first 300 and asks you to filter. |
| `/dev/taxonomy` → Review | **yes** (2026-10-11) | The sweep runs on the device (`lib/taxonomySweep.ts`) over the Tags table's and the Franchises list's own surveys, with the site's rules imported. A card goes when its write answers: the taxonomy that comes back is swept again on the spot. Accepting uses the routes the other three sections use; a "no" is a row in D1 (`taxonomy_suggestion_dismissed`, `/v1/admin/suggestions/dismissed`). The 34 he denied on the site were carried over from `rr-2026-10-05.db`. Seen on the live site in his Chrome: 7 cards (2 tag batches, 2 merges, 3 members, all from titles added since September), "34 suggestions denied and hidden", and the same 7 a run in Node over the live catalog gave. **No Accept, Deny or Add has been pressed by anybody.** A membership's franchise field offers the known names as chips while you type, where the site had a browser's datalist. **Since 2026-10-17 a fourth kind, New franchises** (`suggestNewFranchises` in `lib/ipSurvey.ts`), which the site never had: the same name, or the part before a colon, in two or more media with one title in no franchise (a game only where a book is in the group too, so Limbo the game and Limbo the film never pair); and a run of two real words that three loose titles begin with, or any run a numbered sequel follows (Just Cause 2 and 3). Where the placed half of a pair already sits in a franchise, the card joins that one instead. A title counts as placed when an attach adds it, not only its provider. Accept is one attach per title; a no is the franchise's key under kind `franchise-new`. Run in Node over the live pool with the hand sweep's rows taken out: 21 cards, every one of them a franchise that sweep also made by hand. With them in: none. |
| `/dev/analytics` (Traffic) | **yes** | Counting again since 2026-10-10 evening, after the privacy policy said so (Nils's call). The website only: the Android app sends no beacon. 2026-10-05 through 2026-10-10 were never counted and the page says so. |

**What an edit costs.** The device applies aliases, category moves, labels and the scoring config
when it scores, from `/v1/taxonomy`. Nothing stored per item is rewritten, so an edit is a few
row writes and reaches a device the next time it fetches the taxonomy (the next time the app opens or comes back,
at most a minute apart, or at once for the admin who made it). I had this wrong on 2026-10-10 morning and wrote that an alias
would have to rewrite every item carrying the tag.

## The kit

Same as the site now: colours, radii, spacing, fonts, the type scale, and these components.

| Thing | Site | App |
|---|---|---|
| Poster card | `PosterCard.tsx`, `ActionCells.tsx` | **yes** (`cards.tsx`). The score explainer since 2026-10-17 (`ScoreExplainer.tsx`): after the pointer rests on a card, or on a long press as a sheet. Not carried: "View details" on hover. |
| Poster card's face | `PosterCard.tsx` | **changed on purpose** (Nils, 2026-11-07). No title line under the poster since 0.3.43 (`CARD_TITLE`). Since 0.3.44 the type chip is the type's icon in its colour plus the word, a new season reads "Season 3" inside it, and the date is "05 Nov" within two months of today, else "Nov 2026" (`cardDate`, `lib/dates.ts`). |
| Star picker | `ActionCells.tsx` | **yes, and past it on purpose** (Nils, 2026-11-06). Opens under the card's bar; the star that is your rating clears it. Since 0.3.37 the stars fill the phone's width with no gaps, a slide moves star by star with a number read out above the finger, and a pick pops with haptics (`components/feel.tsx`, `lib/feel.ts`). |
| Rail, grid, month dividers | `Rail.tsx`, `GroupedView.tsx` | **yes**. The rail's hover arrows and the month column on a wide window since 2026-10-17. List view: the site never offered it on any page. |
| Type filter | `ui/TypeFilter.tsx`, `ui/CollapsibleChips.tsx` | **yes**. Open whenever every group fits on the bar from 768 px (measured, 2026-10-17); a phone keeps it folded and closes it on a tap outside. |
| List header | `SubBar.tsx`, `LibraryWishlistTabs.tsx`, `SearchBar.tsx`, `ui/Menu.tsx` | **yes**. Hides while a list scrolls down on a phone and comes back on any scroll up (`lib/barScroll.tsx`, 2026-10-17). Floats over the list rather than resizing it, so a held thumb no longer makes it flicker (2026-10-18). |
| Filters sheet | `discovery/FilterPanel.tsx`, `FacetAutocomplete.tsx`, `ui/TriToggle.tsx` | **yes** (`Filters.tsx`): must include and exclude, available on, your lists, release year. The year is two fields, as on the site (its slider was `/dev`'s tag frequency). |
| Episode row, Up next rail | `EpisodeRow.tsx`, `ProgressRail.tsx` | **yes** (`UpNext.tsx`), with the tick's fill, hold and fade. |
| Nav bars | `AppNav.tsx` | **yes** (`AppNav.tsx`). |
| Button, Panel, Eyebrow, EmptyState, Avatar, StatStrip, Skeleton, Sheet, Toast | `ui/*` | **yes** (`kit.tsx`, `Toast.tsx`). The skeleton breathes where the site's shimmers. |
| Score badges | `FandexScoreBadge.tsx`, `CommunityScoreBadge.tsx` | **yes**. |
| A title's ratings and your score | `ItemView.tsx` (score pills, Fandex panel) | **changed on purpose** (Nils's B3b, 2026-11-07, 0.3.50). One row over the title: the media type with its icon, every outside rating as a circle with its provider's logo, your rating in a gold circle, and your Fandex seal at the right end, on one bottom line (`TitleBlock` in `ItemPage.tsx`, `ScoreSeal.tsx`). Measured per screen and title (0.3.53, the media type's own width): when the title fits beside the group in two lines without breaking a word, the group sits on the title's last line; otherwise on the media type's line, with the title full width under it; and where not even the type fits beside it, on a line of its own. The image dots stay right over the media type. The seal's ? opens the Why sheet, which leads with a ring of what moved the number (solid up, striped down) and shows each row in whole points. Steam's words moved into the line under the title. IGDB is one circle: its critics' score where it has one, else its players' (0.3.53). Rate and Save come before the library line. |
| Logo, type glyphs | `Logo.tsx`, `LogoOutline.tsx`, `Badges.tsx` | **yes** (`Logo.tsx`). |
| Not in the app at all | `Tooltip.tsx`, `ui/ConfirmDialog.tsx`, `DualRangeSlider.tsx`, `ListCard.tsx`, `auth/SignInDialog.tsx` | |

## What the Worker does not serve yet

Checked against `worker/src/index.ts`.

- Trending (Home's "Popular right now") and popular people.
- The Discover feed: paged provider browse, and catalog find with filters.
- Autocomplete over people, tags and studios.
- Facet pages: a studio's or a tag's GAMES. Films, shows and a person's biography come from TMDB on the device.
- Franchise members (`franchise_members` is built and not applied, docs/worker.md).
- Steam (sign-in and owned games), the import, telemetry, and every admin write.
- Episodes for most seasons. The site stored a season's episodes the first time somebody opened
  it, so D1 holds them for those seasons only. The app asks TMDB for the rest, from the device.
- A way to disconnect that also removes episode rows (the site left them too).

A route that exists and the app does not call: `POST /v1/auth/merge`.

⚠️ Every new route is priced in D1 row writes and Worker CPU before it is built (docs/worker.md).

## What the app has that the site did not

Parity must not cost any of these.

- The catalog, library and wishlist on the device: Search, Wishlist, Library and Progress work
  offline, and a search or a sort never waits on a server.
- The Up next home-screen widget, with a tick that works in the background.
- Trakt sign-in with no secret on the device, and Trakt sync from the device with its four guards.
- The Fandex Score computed on the device, identical to the site's on 4,559 titles.
- The device panel (now under Settings): catalog counts, sync status, "Check for changes".

## Not checked

- **Writes, signed in.** Seen on Nils's account in his Chrome on 2026-10-10, with every save
  blocked in that tab: Home, Search, the item page in two columns, a person page, Insights, the
  Filters sheet, Settings with its three connected accounts, and a show's "Your progress" (19 of
  19 on a show he has finished, a season's episodes loading from TMDB). Clicking a rating and
  un-ticking an episode sent Trakt the right requests. Nils has since rated a film for real, and
  it worked, and so have an episode tick from a title page and a change of default types.
  Later the same day, the same way: "Your platforms" with his 13 stored platforms selected,
  `/dev/users`, and `/dev/scoring`: a preview, the tag table, a franchise opened, and the requests
  a category change and a franchise Remove would send. **Run on a test account on this machine on
  2026-10-11, each read back from the local D1** ([worker.md](worker.md), "The test accounts";
  smoketest.md, N-F): rating and clearing a rating, wishlist, hide and un-hide, remove from library,
  country, default types and platforms, Download, Delete, the refusal to disconnect the only
  sign-in, Review's Accept, Deny and Bundle, and two accounts on one device. What it found (SM71
  to SM75) was fixed the same day and is in the archive. **Still never run by anybody:** disconnecting one of two sign-ins,
  anything through Trakt on an account that is not Nils's, and Save weights, a category, an alias,
  a name or an attach on the Scoring page.
- **The item page's new parts (2026-10-11).** Seen signed out in a local browser at 1280 px and
  375 px: the sign-in panel, both rails, thumbnails, hover arrows, an arrow moving the picture.
  Seen signed in on the live site, read as text: the scored panel, the whole breakdown and its sum,
  the quiet row with Remove and Hide, the rails with his scores. Not seen: the breakdown sheet as a
  picture, the no-match face of the panel. The cold-start face was seen on an empty test account.
  On the phone, read off the screen's text: the same film's panel (83), the breakdown sheet opening
  and closing, and "More like this" with its cards. Hide from suggestions was pressed on a test
  account: the row is written, and un-hiding removes it.
- **The phone.** An APK of each pass is on the Pixel 8 and opens. Nils has tapped through it; I
  have seen its first screen only.
- The mockups in `docs/design/fandex-handoff/04-pages/`. The live site was the reference.
