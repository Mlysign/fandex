# Fandex: settled decisions

**Every line here is closed. Do not re-open one without Nils saying so.**

This file exists because `TASKS.md` kept filling up with things that were not tasks.
A decision is not open work, and a standing constraint is not a task either — but both
need to be somewhere a session will actually read before acting.

- **Open work** → [TASKS.md](../TASKS.md)
- **One-page state** → [STATUS.md](../STATUS.md)
- **How things were built, and why** → [docs/archive/history.md](archive/history.md) (grep it)
- **Rules you must not break while coding** → [AGENTS.md](../AGENTS.md)

⚠️ **A decision recorded here is the ANSWER, not the argument.** If you want the reasoning,
the commit and the archive have it. Re-litigating one of these in a new session is the exact
waste this file was created to stop.

---

## Decided 2026-12-26: adult games stay visible

- **Games with the tag "Erotic" stay in search, browse and the app** (Nils), over hiding them everywhere or in the Android app only. His basis: the providers keep explicit pictures out. IGDB's [rules](https://github.com/twitchtv/igdb-contribution-guidelines/wiki/Adult-Games) do that for covers, screenshots and videos (its artwork page says nothing). TMDB flags pornography as adult, which Fandex never asks for, but [accepts brief nudity](https://www.themoviedb.org/bible/image/59f7582c9251416e7100005f) on some posters. So Play's content rating says: sexual images yes, nudity yes, pornographic no.
- **If Google objects in the review, the fallback is to hide these games in the Android app only.** Google's [policy](https://support.google.com/googleplay/android-developer/answer/9878810) names an exception for book and video catalogs, not for games.

## Decided 2026-12-26: two databases, nothing deleted

- **The catalog's raw provider answers get a second free D1 database, and intake stops at 350 MB** (Nils), over deleting stored titles and over a paid plan. → [worker.md](worker.md), "Two databases"

## Decided 2026-12-21: the name stays, no trademark lawyer

- **Fandex launches under its name without a lawyer's opinion** (Nils), accepting the risk from the US mark FANDEX of Fandex Inc. (classes 9, 41, 42, sports prediction software; `docs/release-plan/drafts/lookups.md`). Estimated low to medium; worst realistic case a letter asking for a rename.

## Decided 2026-12-21: social accounts

- **No Bluesky account** (Nils). The accounts are TikTok, YouTube, Instagram and Reddit, all on social@fandex.org with the handle fandexapp.

## Decided 2026-12-23: the mood picker

- **Discovery asks for a mood (nine) and a pace (four), nothing else** (Nils). No tenth mood, no setting category, no page headline, moods as a row of tickets, pace as four growing circles. → [mood-picker.md](mood-picker.md)

## Decided 2026-12-23: the community votes on a title's tags

- **Everybody signed in can vote a title's tags up or down and add a known tag** (Nils). Enough votes change it for everybody. **Mood and pace are shown on a title's page but not voted on** (his call, the same day: they need more interpretation than a tag), and a tap on them does nothing, so nobody leaves the page by accident. Setting is no category of its own (his call, the same day): the setting tags cover it. Not a premium feature: nothing extra is planned for subscribers for now (his call, the same day, over his first idea).
- **Upvoted tags change which tags the Fandex Score uses** (Nils).
- **A tap on a tag keeps opening its page; voting sits behind a plus beside "Tags"** (Nils). Struck through is your own no and leaves your own score; a tag the community removed is gone from the page, except for somebody who said yes to it: your own vote always wins on your own page.
- **One vote per person and tag, kept, changeable and synced** (Nils). How it all works is the plan, mine to propose → [community-votes.md](community-votes.md)

## Decided 2026-12-22: no launch blog post

- **No "Why I built Fandex" post** (Nils, he does not want a personal story out). Launch posts and press link to fandex.org and the Play Store. Plan item `as-blog` is dropped; the draft `docs/release-plan/drafts/blog-post.md` was deleted and stays in git history.

## Decided 2026-11-29: "Where to buy" on a book's page

- **Every book's page has Amazon, Kindle and Audible rows**, whether or not the book is on a list (Nils). That is his call over "a buy link only helps before a purchase" below, which was about affiliate income, not about whether the rows are useful.
- **The links are PLAIN: no tag, no redirect.** He asked for affiliate links if they can be had; they cannot yet (the Amazon account's 180-day clock, and the first tagged link makes Fandex commercial), so "Do NOT apply to the Amazon affiliate programme" stands. When that changes, the tag goes into `shopLink` (`src/lib/buyLinks.ts`) and every row owes the "Affiliate" marker (`docs/design/where-to-buy-mockup.html`, frame C).
- **Three shops are enough for now.** A book split in two volumes in a language opens on the first.
- **The edition follows the country's language, then English.** A book states no original language, so there is no "original" step. Amazon opens the edition's own page when Hardcover names a print ISBN in that language, else a search; Kindle and Audible are always a search (a direct Audible link worked 2 of 6 times).

## Decided 2026-11-29: the launch plan, by Nils's clicks on the plan page

His picks are in `docs/release-plan/comments.js` (`picks`, `order`); this is what they say.

- **Slogan: "Know what's next."** Message 1: "Rate your shows. Find your next book." (the two media types swap by audience). Message 3: "Your taste, in numbers." Message 2 stays "Everything you're waiting for, on one calendar."
- **Store images show real covers** (his pick against my advice; the risk is a rejected store page). Style C: slogan on top, screenshot below, no frame. **Of the eight drafted images he ticked four: the calendar (2), "And see why" (5), "Films, shows, games and books in one app" (7), the import (8).** No main banner picked: he wants more versions first, one per message and one with the slogan.
- **Target groups, in his order:** people who use several tracking apps, people who follow upcoming releases, people who like statistics about their taste, people who lost their show tracker, people outside the English-speaking countries.
- **The first start gets two more steps:** what Fandex does in three lines, and connect Trakt or import a list.
- **The "Why?" sheet does not name the media behind a score.** `pr-crosswhy` is dropped.
- **App additions:** Send feedback is a row on the You page; Share stays the round button; the Play rating sheet comes once, right after the tenth rating; "Get the app" is a card under the sign-in card; the provider notices go in a new About part at the end of Settings.
- **Legal texts: approved for publishing as drafted** (`docs/release-plan/drafts/legal-texts.md`), with: usage counts on by default with a Settings switch; "InFlucx (Einzelunternehmen)" in the Impressum; the VAT ID only; no phone number in the Impressum; the TMDB logo shown; "under review pending legal advice" removed; today's version of the terms.
- **Hosting stays on the free plan** (clicked again).
- **Account settings he allowed in chat the same day, now set:** GitHub secret scanning, push protection, Dependabot alerts and a ruleset on `main`; Cloudflare minimum TLS 1.2, SSL strict, a DMARC record (`p=quarantine`) and one rate-limit rule on the API.
- **Social accounts all sign up on `social@fandex.org`** (2026-12-21, his call). It forwards to his Gmail. YouTube: a Google account created on that address, no new Gmail. TikTok and Instagram: email and password, never "Continue with Google". Handle `fandexapp`. No Bluesky (see 2026-12-21 above). Reddit already exists there since 2026-12-06.

## Standing constraints

Not tasks. Not decisions to be revisited. Things that must stay true.

- **Ko-fi: no tiers, no perks, no memberships.** A donation with consideration is a taxable
  supply *and* a much stronger "commercial use" reading against TMDB's non-commercial-only
  free tier.
- **The support page never quotes a running-cost figure.** Permanently, not "until we have
  one". The qualitative line stays; no number ever joins it.
- **Do NOT contact TMDB or Trakt about commercial terms** while monetizing on their free
  tiers. The accepted risk is key revocation, and asking invites it. ⚠️ This does not cover
  IGDB (see below).
- **Do NOT apply to the Amazon affiliate programme.** Its 180-day / 3-sale clock starts at
  signup, and the self-referral shortcut closes the account rather than being a loophole.
- **Watch that prod stays up.** Continuous since 2026-08-12; both prior outages were
  un-routings, never crashes.

---

## H3 monetization: the economics, settled 2026-08-19

**The plan is ads-first**: go live → wait for traction → ads → premium (ad-free + extras).
Affiliate is **demoted, not cancelled**; the code stays built and dark behind
`MONETIZATION_ENABLED`. Moved here from TASKS.md on 2026-09-03: it is a decision record with
no next action, and that file is for open work. Runbook →
[monetization-go-live.md](archive/old-site/monetization-go-live.md).

The three findings that decided it, so nobody re-derives them:

- **Per 1,000 monthly actives: ads ~€150, premium ~€60, donations ~€14, affiliate ~€3.**
  Affiliate is last by 20 to 50 times.
- **Fandex is past-tense.** People log what they already played or watched, so a buy link on
  an item already in a library arrives after the purchase decision. Only the **wishlist** and
  the **calendar** are pre-purchase surfaces.
- **Affiliate is the only method that cannot clear its own cliff.** Covering upkeep once
  TMDB’s $149/mo commercial tier applies needs ~1,000 users on ads, ~2,300 on premium, and
  **~45,000 on affiliate**.

**The economics pivot on TMDB, not on hosting.** Upkeep is small (Railway Hobby $5/mo +
usage, domain ~€10/yr, all APIs currently €0), but TMDB’s free API is **non-commercial only**
and commercial use is **$149/mo**, so “commercial” multiplies upkeep ~10× overnight. Trakt
requires case-by-case approval for monetizing apps. ⚠️ **RAWG no longer figures in this** — it
was retired 2026-09-02, so the old “$298/mo commercial minimum” is TMDB alone. **Donations are
the gray zone**: TMDB does not say whether donation-funded counts as commercial.

**Consciously accepted risk:** Fandex monetizes on the free TMDB/Trakt tiers. The failure
mode is **API-key revocation without notice**, not a fine.

**The two gates, approved 2026-08-17 and instrumented 2026-08-19** (`/dev/analytics` measures
both directly):

- **Ads → 10,000 pageviews/mo** (Monumetric’s stated minimum). A better-RPM tier exists at
  50k+ pv (Freestar/Mediavine, $15–40+ vs Monumetric’s $10–20). Not a second gate, just worth
  re-checking which network fits.
- **Freemium → 3,500 sustained weekly actives.** The old “roughly 1k+” napkin figure never
  netted out TMDB’s $149/mo licence. Actives needed to clear **just** the licence (≈€137, no
  margin): 2%/1€ → 6,850 · 2%/2€ → 3,425 · 5%/1€ → 2,740 · 5%/2€ → 1,370. Even the best-case
  corner is above 1k. 3,500 clears it with real margin at a conservative 3%/1.50€.

⚠️ **The WAU meter is `users.last_seen_at`**, stamped by the Worker at most once per user per
UTC day and counted in `worker/src/telemetry.ts`. A visitor who never signs in is in no user
count at all; the pageview counters are the only measure of them. → [[telemetry-self-hosted]]

---

## Locked 2026-08-17

Nils answered the whole open-decision list in one pass. One was later superseded by him and
is struck through rather than deleted, so the reversal stays visible.

1. **Impressum: APPROVED as-is.** H4.2 closes, and all of H3 is unblocked.
2. **~~Affiliate signups: GO, starting with GOG.~~ SUPERSEDED 2026-08-19 by Nils**: the plan
   is ads-first and affiliate is demoted. (GOG itself was then dropped outright, below.)
3. **H3.0 is CLOSED as WON'T DO**, permanently. See the support-page constraint above.
4. **~~Fandex Score range: RELABEL, not re-tune.~~ The overflow half is SUPERSEDED 2026-10-23
   by Nils** ("100 is the max score", normalized, not clamped; see "Added 2026-10-23, the
   product review"). Still standing: no re-tune, no top-N change, `ip` stays at 3. ⚠️ Not
   violated by the 2026-08-22 selection fix, which changed no top-N count and refitted no gain.
5. **H3.8 thresholds: APPROVED.** Ads at **10,000 pageviews/mo**, freemium at **3,500
   sustained weekly actives**. These are real triggers, not placeholders.
6. **`PRUNE_ON_BOOT` stays ON.** The guard has held in prod three times.
7. **`priorStrength` / role-weight re-tune: NOT needed.** Current tuning approved as good.
8. **Android TWA: needs more detail before he acts** — since answered; see P15/P16 in
   `TASKS.md`, which is still genuinely open on the account upgrade.

---

## Decided 2026-10-04: the direction

The plan is [app-plan.md](app-plan.md). Nils took every recommendation as given.

- **Fandex becomes a native Android app AND a website on one Cloudflare backend (Workers +
  D1, free tiers); Railway goes.** Bill target: the domain only. The Next.js site is a private
  tool until the switch-over, with the public catalog OFF (`PUBLIC_CATALOG=0`,
  `BACKFILL_ENABLED=0`, `FACET_SWEEP_ENABLED=0` on Railway) so it sits at the $5 floor.
- **Stack: React Native / Expo. Kotlin only for the home-screen widget.** Reason: one
  codebase for the app and the website's personal layer, a third of today's TypeScript and its
  tests carry over, and the widget is native code in every stack anyway. ⚠️ Expo with custom
  native code means Gradle dev builds, not Expo Go.
- **The Up Next widget is a requirement, not a nice-to-have:** tick episodes watched from the
  home screen. Written in Kotlin (Glance) inside the Expo app, reading the on-device SQLite,
  posting to Trakt directly.
- **Trakt tokens live ON THE DEVICE (and in the browser), not in D1.** Each client syncs
  Trakt itself and writes the result to the user's rows. Consequence accepted: no background
  sync with the app closed; the widget covers the one case that matters.
- **Accounts stay, in D1.** Google, Trakt and Steam are three ways to prove it is you; no
  provider is the identity. Game ratings and wishlists have no provider home, which is the
  reason. Export, erasure and counters come back with them.
- **Steam: KEPT, but phase 5, not the minimal app.** The only provider that forces a browser
  page for sign-in.
- **The public web pages: ONE React component for crawlable HTML and interactive page, no
  template.** Where it renders is decided by a measurement at the start of phase 3 (free
  Worker if the heaviest item page renders well under 10 ms; else the daily Pages build by
  default, $5 Workers Paid as the upgrade). Exactly one route gets built.
- **IGDB licence email: SEND IT NOW** (reverses the 2026-09-02 hold). Sent to partner@igdb.com
  the same day. **Since 2026-10-17 not to be raised again** (see "Added 2026-10-17"): nobody chases
  it, and IGDB stays behind its kill switch.
- **Step 0, whatever else happens: the Litestream replica moves to R2 and the restore drill
  re-runs BEFORE the Railway plan is touched.** The only backup lives in a Railway-provisioned
  bucket.
  - _How it was carried out, 2026-10-04:_ as a SECOND replica beside the Railway one, not a
    move (`litestream-r2.yml`), so the existing replica keeps its generation until the drill
    has passed against R2. It is inert until Nils sets the two R2 secrets. A verified snapshot
    is in R2 meanwhile. The "before the Railway plan is touched" condition still stands.

### Added 2026-12-08, the first run stays two windows (Nils, after replaying it on the phone)

- A new account sees two windows and no more: which types it follows, then rate five. No window
  explaining the score; `/score` stays where that lives. Nils: "it's good this way."

### Added 2026-10-05

- **Railway was deleted ahead of the website** (Nils), to stop the cost and to prove nothing
  depended on it. fandex.org serves nothing until phase 3 does. The Litestream step above was
  overtaken: the database left Railway as two verified snapshots, not a replica.
- **UI and feature parity with the old site is a requirement, not a later phase** (Nils: the app
  "looks vastly different and is missing features"). The list, the order and the rule for when
  a screen counts as done are in [app-parity.md](app-parity.md).
- **The public pages are a daily static build.** The measurement the bullet above called for came
  out at a median 4 ms and a worst 35 ms against the free Worker's 10 ms, so the plan's own rule
  picked the build. Workers Paid at $5 stays the upgrade.

### Added 2026-10-15

- **Trakt and Fandex are kept in sync, and the sync may write to Trakt to do it** (Nils: "always
  keep trakt and fandex accounts in sync"). First case, SM63: a title rated on Trakt while on its
  watchlist is taken off Trakt's watchlist by the next sync (`ratedButWishlisted`,
  `mobile/src/lib/traktSync.ts`). A watched, unrated title stays on it.

### Added 2026-10-17 (Nils, going through the open list)

- **Every date is the one in your country, on every screen.** Not only the calendar, Home and the
  item page: the lists too. A film's local date is what `catalog.release_date` holds on a device
  (`mobile/src/lib/localDates.ts`). A title the catalog does not hold yet shows its provider's date.
- **"More like this" is the app's own ranking now**, delegated to me: every shared facet counts,
  weighted by kind and rarity, a shared genre is required, another medium counts less, and the
  better-known title wins a tie (`rankLike` in `mobile/src/lib/related.ts`). The old site's
  `similarItems.ts` is untouched.
- **The type filter opens whenever the bar has room, from 768 px; a phone keeps it folded** (SM53
  stands for phones).
- **Discord sign-in comes back**, without a client secret (implicit grant, checked against
  `/oauth2/@me`), and the leaked secret is rotated.
- **Dropped, not to be raised again:** the IGDB licence email, pressing Import for his Letterboxd
  file, and rotating the Steam key. The widget's look "works fine for now".
- **"Recommended for you" carries the green band only.** The rail uses the badge's own threshold
  (`scoreBand`, `BAND_MARGIN` over your average); a title it would paint orange is not a
  recommendation. An empty rail is the right answer when nothing upcoming is a strong match.
- **The You tab is lighter than the site's profile page, on purpose.** No "Recently added" and
  "Coming up" lists and no Wishlist or Your ratings rows: the tabs already are those. An Import row
  instead. A parity pass must not put them back.
- **A book list shows English and the user's country's languages** (Nils, 2026-11-03, replacing
  English alone). The country is the one set in Settings, sent as `?region=`; `bookLanguagesFor`
  maps it (Switzerland is German, French and Italian). Open Library files a translation as a work
  of its own; every shelf answer keeps the works with an edition in those languages (or no language
  given) and drops split editions and box sets (`isWholeBook`). Hardcover's lists read each book's
  edition languages the same way and title a book after an edition in those languages
  (`editionsInLanguages`). An audiobook or large-print work ("… Lib/E") is the same book
  (`withoutEditionMarker`), and of one provider's two cards the one with more votes stays. A book's
  series is read off its English editions when the search row has none.
- **Release reminders are set on the phone, on the day itself only** (Nils, 2026-11-21, picked
  over server push): a wishlisted title of any type on its release day in your country, and a new
  season of a show you are caught up on (the calendar's rule, hidden shows never), 09:00 local.
  Since 0.3.62 also the next episode of a show you are caught up on (nothing aired left to watch),
  on TMDB's air date. No "in a week" reminder. Each kind is a switch in Settings, per phone. No
  push service and no push token, so nothing new is stored about anybody and the privacy policy is
  unchanged.
- **No provider Fandex uses has a dubbed episode's release date** (checked 2026-11-21 on Die
  Tagebücher der Apothekerin, season 3: subtitled from 2 October, German dub from 24 October).
  TMDB, Trakt, AniList, TVmaze and AnimeSchedule (English dubs only) carry the original airing.
  fernsehserien.de's and German Wikipedia's "Crunchyroll" dates are the SUBTITLED simulcast, the
  same day as Japan, not the dub. Crunchyroll's RSS feed stopped on 2026-10-03, its calendar and
  watch pages are empty without its private API, and that API is undocumented (not used). The
  Streaming Availability API (movieofthenight.com) looked right on paper and was TESTED with a
  real key on 2026-11-22 (this show and Black Clover, Germany): it does not have it either. Per
  episode it lists Crunchyroll's Japanese audio only (German shows at show level alone), it holds
  episodes of Crunchyroll's first season only (24 of 60, 51 of 196; nothing for a season now
  running), and its "available since" is the day it first crawled the title (January 2026 for
  2023 episodes), not a release date. A per-show "dub delay" setting was offered and declined
  (Nils). Episode dates and reminders are the original's.
- **A title's names: one entry per title in every language, shown in the account's language**
  (Nils, 2026-11-21, every media type: "if I'm searching for Kimi no Na wa, I want to see Your
  Name", shown once, under its German title). The account's language is its country's
  (`titleLanguagesFor`: the country's languages, then English, then the catalog's own title; no
  separate language setting). A title carries a display name per language and search-only names
  (`src/lib/titles.ts`): TMDB's translations and home-country alternative titles, IGDB's
  alternative names, Hardcover's and Open Library's editions. Search matches the catalog title,
  English, the account's languages and the search-only names, never every language. A book's
  translation filed as its own Open Library work folds into the book through Hardcover's ISBNs.
  The page title, the catalog copy's `title` and TMDB's live search all follow the country.
  **Changing (Nils, 2026-12-20):** titles will follow the planned app language setting, not the
  country (release plan item `pr-applang`). The app ships in English, German, Spanish, French,
  Portuguese, Italian, Simplified Chinese and Japanese (Nils, 2026-12-20). Until that is built, the country rules as above.
- **Hardcover is the SECOND book source, facts only, behind `HARDCOVER_TOKEN`** (Nils: "please
  add the token yourself", 2026-10-17, which settled the yes). Its API Rules now allow a
  professional project to use facts about books, editions and series; what they forbid is used
  nowhere: no Hardcover rating, review, list or count of readers is asked for, stored or shown
  (`src/lib/sources/hardcoverPure.ts` is the guarantee), and its covers are copied into R2 and
  served from Fandex, never linked. The one aggregate touched is the sort key of the upcoming
  query (most shelved first, Hardcover's own order), and that number is neither kept nor shown.
- **A book's identity is its Open Library work; a Hardcover id is a fallback, not a second
  identity.** `GET /v1/resolve/hardcover/book/{id}` asks Open Library by the book's ISBNs first
  and, when a work comes back, resolves that and attaches the Hardcover link to it. Only a book
  Open Library has no edition of (announced and not out: "The Doors of Stone") is created under
  source `hardcover`, with its Hardcover id as the only cross id. A STUB at Open Library (no
  cover and not one rating, which is how it holds "Untitled Rothfuss 3 Of 3" under the very ISBNs
  Hardcover's placeholder editions carry) cannot claim a Hardcover book: the book would take the
  stub's title. ISBNs are not cross ids: the
  matcher holds one id per namespace per item, and two editions' ISBNs would read as two works.
  In every list, Open Library's card wins a book both know (same ISBN-13, or same title and
  author), and Hardcover's cards follow.
- **Hardcover's moods are taken, and every Open Library book is asked for its Hardcover link**
  (Nils, 2026-11-02: Dune Messiah "has missing all the mood tags from hardcover"; he chose the
  backfill). Moods are reader tags like the genres and tags already taken, filed under Mood /
  Tone; content warnings stay out. The link comes from a cron walk with its own share of the
  Hardcover day (`worker/src/hardcoverWalk.ts`), never from a resolve. Open Library stays the
  identity. A book's date is Hardcover's only when it names the same year as Open Library's;
  otherwise Open Library's first year of print stands (`bookDateDisagreement` in `merge.ts`).
- **A Hardcover cover only where Open Library has none** (Nils: "covers only if the other
  provider has none", 2026-10-17). On an item, the poster priority puts Open Library ahead of
  Hardcover; in a merged list, a book both know keeps Open Library's cover and takes Hardcover's
  only when Open Library's card has no cover. The 4,000-a-day budget with the Open Library
  fallback is his too ("4000 limit is ok").
- **A Hardcover-fed book page credits Open Library and Hardcover, though neither asks for it.**
  Hardcover's docs warn that its images are user-uploaded, so the support page names
  hello@fandex.org for takedown requests, in both languages.

### Added 2026-10-18 (Nils, answering the 2026-10-17 list, and his new one)

- **The Joker films join Batman and keep their own series** (TMDB's Joker Collection is that
  series already). **The MCU films and shows join "Marvel" by ATTACH, keeping their own
  collections**: attach, never bundle, is the pattern for an umbrella franchise.
  `docs/archive/franchise-decisions-2026-10-18.sql`, undo beside it.
- **The game twins and test builds are folded** (PUBG, ABZÛ, Google Blocks; the playtests,
  betas and demos into their games, six of which were created for it). Serious Sam Fusion
  2017 (beta) stays: it is a product. THE FINALS PLAYTEST stays: IGDB's search did not find
  THE FINALS.
- **A series rail beside the franchise rail**, read from the provider's own franchise key and
  shown OLDEST first: a series is read in order, where "More from" (newest first, 2026-08-23)
  is a shelf. Both stand.
- **Recommended and Upcoming give each media type on screen an even share.** The calendar
  month itself is NOT re-balanced (2026-07-28 stands); books get a floor of five in a month
  because their reach signal cannot place them at all.
- **The type filter: one tap on a type means "only this type" from a full row.** Add and drop
  from a narrowed row, long press to hide one, the logo shows all and folds the row.
- **The weekly taxonomy sweep APPLIES its changes** (Nils: "the sweep should do all things"),
  with an undo file and a report per run, under per-kind limits, and never over a row made
  by hand. Monday 08:00 on this PC, `scripts/taxonomy-sweep/`. Review stays for the rules'
  own proposals.
- **A franchise has a page**, `/franchise/{key}`, static like the other facet pages. The old
  site's "ip is not a linkable kind" (`src/lib/facetUrl.ts`) was about that site's lint gate
  and is left as it is.

### Added 2026-10-23 (a hygiene pass Nils asked for)

- **Agent rules live in a `CLAUDE.md` per package** (`worker/`, `mobile/`, `mobile/web/`,
  `src/`, `scripts/taxonomy-sweep/`), and the root `AGENTS.md` keeps only what spans packages.
  This supersedes 2026-09-02's "keep every invariant inline": Claude Code loads a folder's
  file as soon as a file there is read, so the reader who doesn't know which subsystem they
  are in still gets its rules, which was the reason for keeping them inline. Always-loaded
  context went 61.4 to 16.6 KB with no live rule dropped.
- **Google Play gets the native app, not the TWA** (Nils). The TWA was planned when the only
  app was the website in a wrapper; the native app has the offline catalog, the widget and
  on-device sync. The TWA plan is archived (`docs/archive/twa-play-store.md`); the live one is
  `docs/play-store.md`. The account upgrade to a business account still comes first.
- **The old site's docs, smoke-test plan and memory are archive, not reference.** They sit in
  `docs/archive/old-site/` and `memory/old-site/`, read only when porting that feature.

### Added 2026-10-23, the product review (TASKS.md, RV#)

- **The Fandex Score stays taste only: it never reads a crowd rating** (spec §4 stands). Measured and
  turned down: the crowd's rating alone predicted his ratings better (rank correlation 0.42) than
  the taste score (0.29), and the crowd plus taste learned as the difference from the crowd did
  best (0.44).
- **A title you rated is scored as if you had not rated it** (leave-one-out). It was reading its
  own rating, which is how The Last of Us Part I scored 101.
- **100 is the max score, by normalizing, not clamping.** A soft knee: unchanged up to halfway
  between your average and 100 (or 0), then bending toward it. Supersedes the 2026-08-17 overflow.
- **No re-tune.** Leave-one-out, no prior strength, `ip` weight, minimum count or top-N count beat
  today's config, which confirms 2026-08-17's item 7.
- **Remove from library undoes**: a toast with Undo, and the removal waits for it.
- **Sign out is this device; "Sign out everywhere" is today's behaviour.**

### Added 2026-10-25, the score rework (docs/fandex-score.md §3.7, §3.8, §11, §12)

- **~~The score is a LABEL from two axes, and no surface prints the number.~~ Superseded 2026-10-27** (above). Taste (your ratings, as before) and pull (how much of the catalog's titles carrying a facet you have been through, against your usual share). Measured: the number predicted the owner's rating within one point 41% of the time, which is what guessing his average does, and he read "82" as "I'll rate it 8". The number ranks rails and feeds the goalpost.
- **Facets are pooled across media; the one per-medium step is the rating offset.** Cross-media scoring is a USP (Nils): a book is scored from your films and games. Each rating is moved by its medium's gap to your overall average before a facet learns from it.
- **~~Pull weighs per medium, games at half.~~ Gone 2026-10-27**: pull is not in the number. What he plays and what he rates disagree (pull alone: wishlist 96%, ratings −0.12).
- **Only typed ratings count on the taste axis. No implicit rating from episodes watched, hours played or rewatches** (Nils), although completion predicted his show ratings at 0.31 where facets sat at 0.01.
- **A follow moves pull only; there is no taste override.** Steampunk set to 10 lifted Mortal Engines (rated 3) from 82 to 93; a follow leaves it "bycatch", which is right.
- **The goalpost is one admin chart over all users** (`/dev/score`), fed by per-device counts, never a per-user page. (The odds line it was to feed went with the labels, 2026-10-27; the device's own measurement feeds the Why sheet instead.)
- **The ten-point rating scale stays.** A coarser scale inflated the hit rate exactly as much as guessing the most common step, and the score learned less (ρ 0.22 → 0.16 at three steps).
- **~~The labels are Nils's matrix of 2026-10-25~~ Gone 2026-10-27** with the odds line; the matrix is in `docs/archive/history.md`.
- **Every change to the score is measured first on two bars, per medium, wishlist held out** (`scripts/score-backtest.mjs`), and `public/score-how-it-works.svg` changes with the score.
- **Not built, by Nils's call:** hand-curated tag bundles ("outsiders") and per-title tag overrides. Systemic data fixes only. (Overrides by community vote are built since 2026-12-23, above.)

### Added 2026-11-26, tags on a title's page (Nils)

- **A title's page shows a tag even when the score does not count it.** Nils: "in the details page tags should show up even if they don't contribute to the score" (The Windup Girl was on the steampunk page and its own page had no steampunk). The page lists every source's keyword tier, up to 24 (`merged.keywords`); the score still counts eight, and the Why sheet lists only what counted.
- **Which keywords count stays as it is: the first eight in the provider's order.** Measured that day on 1,750 of his rated titles: no cap from none to all and no rule for choosing them (tags the pool knows first, weighted categories first, most common first) moved the rating error by more than 0.004 of a point, and none held on both halves of the library. → `docs/fandex-score.md` §3.9
- **A card scores as its title's page does.** A title Fandex holds is scored from its stored facets wherever it shows, or shows no number; an estimate is only for a title nobody holds.

### Added 2026-11-07, the calendar and Up next (Nils)

- **The calendar shows a show's own release (its first season), and a later season only when you have watched every episode before it.** Rings of Power, seasons 1 and 2 seen: season 3 is on the calendar. A show left halfway through season 1: its season 2 is not, because you have episodes left. "Watched everything before it" is Up next's answer from Trakt, never a count against TMDB's episode numbers (`mobile/src/lib/seasonPremieres.ts`).
- **Up next lists a show only while it has an aired episode you have not watched.** A tick moves the show to the top; so does a new episode airing. A show with nothing left drops off until its next episode airs.
- **Episode tracking does not need Trakt** (Nils, same day). A device without Trakt saves a tick to Fandex alone (source `local`) and works out what is next from TMDB's `/tv/{id}`; the next Trakt sync on a device that has Trakt sends those ticks there. TMDB keeps no record of watched episodes, so there is nothing to sync with TMDB.
- **Home's rails follow the same season rule** (same day). Upcoming always carries the new seasons you are waiting for over the next three months, up to 7 of its 15, the popular titles filling the rest. Recommended counts one as still to come, scored from the show's full facets, and carries it only on a strong match, though the show is in your library. Popular right now labels a trending show "Season n" while its new season is out or due; it cannot make a show trend.

### Added 2026-11-29, a franchise's rail is in order and says each title's part (0.3.75, Nils)

- **"More from" reads in order: the numbered parts, then what sits between them, then the rest
  oldest first.** This replaces newest first (2026-08-23) and "Both stand" (2026-10-18). Nils:
  the entries were "in a seemingly random order", with nothing saying which part comes first.
- **The rail holds the title you are on too, at its place** (0.3.76, Nils the same day: "I just
  want to see the entire thing, Dune 1, 2, and 3").
- **An author's page has a rail per series of the author's, in reading order** (0.3.77, Nils the
  same day). His words: it fits authors, and not tags or cast.
- **A card says its part in the type chip**, where a new season says "Season 3": "Part 2",
  "Novella", "Short story", "Collection", "Side story", "Spin-off". The place was already his
  (C2, 2026-11-07); the wording is mine and his to change.
- **Only what a provider states is printed.** A book's place is Hardcover's. A film's number is
  its place in its TMDB collection by RELEASE date, so Star Wars (1977) is part 1 and The
  Phantom Menace part 4. A game gets no number: IGDB states no order.

### Added 2026-11-29, the label is built for facets (0.3.68, docs/fandex-score.md §3.7.2)

- **Insights is Nils's Version B and a facet's page his Version A** (Miro, "Insights mockups" and "Facet Page Mockups"): one facet list on four tabs with Completion, Rating and Recommendation, and on a facet's page two circles (completion, your average), no number tiles, and the medallion with its sentence. Signed out, and on the website's static page, a facet's page keeps its tiles.
- **The seal is draft D, at icon size D5** (his picks, 2026-11-28): rim lettering on the medallion; at icon size a beaded outline for HIGH and VERY HIGH, tails left and right on VERY HIGH only, a plain ring for AVERAGE, a dashed ring for LOW. Its colour is the level's.
- **A row's seal and a page's medallion hold the score impact.** Where the score gives a class no weight (cast, writers), the number is the impact it would have at a weight of 1, as on the drafts he picked from, and the Why sheet says so in words. Mine to flag: this puts a number on cast, which the score itself leaves out.
- **The cut-offs are placed per person, by share** (mine, his to overrule): the balance was set that way on the sheet, and fixed numbers would be one library's. His own numbers stand in under 20 counted rows.
- **One row per person or studio** (the sheet's rule), where the old rating sections had one per role.
- **Completion counts your library against the titles Fandex holds**, on the row and on the page, over the device's own titles in both places.
- **Your average on a row and in the page's circle is the one the score learns from** (each rating moved by its medium's average), so the number and the seal beside it never point opposite ways. Nils's call of 2026-11-07 for Insights, now on the page too.
- **"Taste by era" stays**, though his mockup does not draw it: nothing said to remove it. His to say.
- ~~Not built: a title's label on a card or a title's page.~~ Built the same day as 0.3.69, on his "Yes, titles too": the section below.

### Added 2026-12-20, Discovery scrolls on, stronger ones higher (Nils, on a call)

- **Discovery is an endless page of rails, ordered by how strongly Fandex recommends each facet**, where it was up to twelve rails in a daily shuffle. Every HIGH and VERY HIGH entry gets its turn, in a weighted shuffle drawn each day (Nils, same evening: "the order should be random too"): an entry's place is the label's own number (impact plus the pull bonus) plus a random draw, so a stronger entry tends to come higher and a weaker one can still lead (`DISCOVERY_SPREAD`: one point stronger comes first about 2.7 times as often). The kinds still take turns (a tag, a person, a studio, a franchise), and the cap of five per kind is gone, so one kind runs on once the others are through. Rails are built as the reader nears them (`railFeed`, `lib/seekOut.ts`).
- Mine, his to overrule: AVERAGE entries make no rail, so the page does end. Each rail's titles still rotate daily.
- **A mood or length filter is a design task, not decided** (TASKS.md). The feed takes it as one predicate on a title (`accept`), so a rail is made only of what passes.

### Added 2026-11-29, Discovery and the plain-words sheets (0.3.71, Nils's notes of that day)

- **Discovery replaces Search in the bottom bar.** It is the Recommendations page renamed; its address stays `/recommendations` because `/discover` is Search's. Search is a round button at the right of the header bar on Home, the calendar and Discovery, on a phone; a wide window keeps the top bar's search box.
- ~~**Discovery's rails are the facets Fandex very highly recommends, in a new order each day** ("Because you like X"). Mine: high ones fill in where the very high ones run out, so the page is never three rails long.~~ **Superseded 2026-12-20** (the section above): a shuffle weighted by strength, and the page scrolls on. **Its titles are green-scored ones wherever possible** (Nils, same day, 0.3.72: "plenty below average"): a rail with four or more in the score's high band holds only those; a shorter one is topped up to four with the best of the usual band.
- **A Recommendation sort** on Wishlist and Library, Search and a facet's page: the title's recommendation score, ties by the Fandex Score.
- **Insights' rating bars wear the medium's colour**, stacked by medium with every type on. A search over every facet sits above the tabs; while it holds text it ignores the tab, the chips and the minimum count.
- **A facet page's whole seal block is the button for its Why sheet**, and the sheet speaks in sentences with one number left (the seal's). **The two circles open a sheet** with the counts in words: in the catalog, in your library, on your wishlist, rated, your average against your usual.

### Added 2026-11-29, titles get the seal too (0.3.69, Nils: "Yes, titles too")

- **A card's Fandex Score sits in the D5 seal, 36 px across the poster's lower edge** (his picks of 2026-11-28), in place of the pill in the card's meta row. The number is the score, whole, as before. Every seal's centre is on one line, 29 px from the card's right edge (his D4 spot, "on the edge on the right side", 0.3.70), so a plain seal's edge is 11 px in and VERY HIGH's tails end at the card's side.
- ~~The seal's colour is the level's; the score's band colour is gone from a card.~~ **Overruled by Nils the same day (round 3 on the design board, 0.3.73): a title's seal wears its Fandex Score's band again**: green above your usual, grey about it, and below it a Bordeaux (`color.sealLow`, #B83A48) in place of the score's orange, which beside the seal's gold read as one more gold. The shape says how strongly Fandex recommends the title, the colour how its score sits. A facet's seal (Insights, a facet's page) has no score and keeps the level's colour. The orange stays everywhere else the score's low band shows.
- **The medallion is his G4, the card's seal his G3** (round 3, 0.3.73). On a title's page every medallion is full strength and full size, since it stands alone there; each level has one ornament fewer: very high tails (now on the medallion too), beads and the solid band; high beads and the dotted inner ring; average a plain rim and the inner ring; low a dashed rim. On a card, where seals stand side by side, average and low also step back (60% and 40%, their number 90% and 75%).
- **A title's page holds the same number in the medallion** (draft D, "Fandex Score" over the number), in the old score seal's place at its size, so the ratings row does not move. The score seal stays for every state without a label: signed out, still reading your library, too few ratings, no score, and while the labels are worked out.
- **The seal's ? opens the one Why sheet**: the score's ring and rows as before, then how strongly Fandex recommends the title, with what speaks for it and what against, each with its own step in words. No points there: what you pick is part of a label, and that is said in words only.
- **The cut-offs for titles are placed over the titles you have not touched**, as on the sheet: the catalog copy without your library, your wishlist and the titles only the baseline draw brought in. The pass that scores the copy for Home places them (`CandidatePoolProvider`), so there is no second pass, and the device keeps them for the next start. His own cut-offs (−1, 0.85, 2.01) stand in on a device that has never placed any.
- **Until the labels are known, a card's seal is a faint plain ring with the number in grey.** The number never waits for the label.
- **Every screen with cards now asks for the pull fit**, where only Insights, a facet's page and Recommendations did. The fit is made once per set of picks and kept for a week; a start shows the kept list. On the Pixel the first fit took 30 s (2026-11-27).

### Added 2026-11-28, the recommendation label (Nils's balance; built for facets 2026-11-29)

Nils tuned it on a balancing sheet with his own library and keeps it. The full settings are `chosen-balance-2026-11-28.json` in `fandex-score-lab/recommendation-table/` beside the repo, with the sheet and its maths. It is built once his Insights mockup is done.

- **One label, four steps: LOW, AVERAGE, HIGH, VERY HIGH.** It says how strongly Fandex recommends something. It is not a guess at a rating, and the Fandex Score stays what it is.
- **A facet's label comes from its score impact plus a bonus for pull.** Anything sought gets +1, and up to +1 more by where its pull stands among the sought facets of its kind. Pull is the model's, or the plain ratio where the model gives none (1.5× or more on 5 titles). A facet the score gives no weight (cast) uses the impact it would have at weight 1. A clearly negative impact never reads above AVERAGE.
- **A title's label adds up its facets' labels.** LOW −1, AVERAGE 0, HIGH +1, VERY HIGH +2, times billing or tag tier. Strongest first, each next one × 0.7; reasons against count in full. A facet's impact counts from 5 rated titles.
- **The cut-offs are shares: 15% low, 55% average, 20% high, 10% very high.** Facets over the rows counted, titles over the titles not touched.
- ~~Open: per person by share or fixed numbers, and where the label is shown.~~ Answered 2026-11-29, above.

### Added 2026-11-26, what you seek out (docs/fandex-score.md §3.7.1)

- **How many titles of a facet you logged stays out of the score, and is shown as what it is.** The score predicts a rating; what you pick is pull. Pull is on the screen again in two places where no score stands beside it: Insights' "What you seek out" and the Recommendations page. In words and counts, never points. `PULL_SHOWN` stays false: nothing returns to a title's page or the Why sheet, and no pull points or Follow to a facet page.
- **A facet's page says what its Insights row says** (Nils): one "Picks 4×" line in words under the Taste pill, marked "not part of your score".
- **An Insights row is the name, the sentence and "picked of what Fandex holds"; a tap lists your own titles under it** (Nils: no bar, no "vs avg" column).
- **Home's Recommended rail leads to `/recommendations` with See all** (Nils). The page is rails: the best matches, then "Because you seek out X".
- **On those rails the facet picks and the score gates.** A title the score puts below your usual is never recommended (2026-10-17 stands), whatever you seek out. The kinds take turns, or franchises fill the page.
- **The pull fit belongs to the screens that show it, never to the score's profile.** Fitted on demand, kept on the device, and no score waits for it.
- ~~Open, with Nils on his own mockup since 2026-11-28~~ **Built 2026-11-29 (0.3.68) from his mockups:** "What you seek out" and the three rating sections are one facet list, a row holding completion, rating and the recommendation seal, and the facet page follows it (below).
- **Open, Nils's to decide after seeing the page:** Recommendations in the bottom bar in Search's place, with search as an icon at the top right that opens a window (TASKS.md).

### Added 2026-11-05, the UI review

- **Pull is off the screen, and so are Follow and Not interested.** Nils: shown beside the score it read as part of it (Brad Pitt's page showed a pull row, Helena Bonham Carter's said cast carries no weight), "more confusion than benefit". The model still fits and follows still sync; one switch (`PULL_SHOWN`, `mobile/src/lib/scoreReasons.ts`) brings it all back. It returns with the "what now?" page, where picking is the question.

### Added 2026-10-27, the calibrated number (docs/fandex-score.md §3.11, §13)

- **The score is ONE NUMBER, read as the rating you would give, times ten.** Nils: the labels were ambiguous, a flat number is intuitive, and "82 means I'd rate it 8" is an assumption to accept and get as close to as the data allows. Supersedes 2026-10-25's "a LABEL from two axes, no number"; the labels, the matrix and the odds line are gone (`docs/archive/history.md`).
- **Pull is said beside the number and is never in it.** On a title you rated it reads high almost by construction (you picked it), so it was an offset, not information: films off by 1.63 with it, 1.40 without. Its sentence, rows, pills and follows stay (off the screen since 2026-11-05, above); the per-medium pull weight went.
- **The centre is your average for the medium**, below ten ratings in it your overall average.
- **The gains are fitted to the person's own ratings by least squares, one each way, and refitted after any weight change** (`scripts/score-backtest.mjs --fit-gains`). The weights were re-tuned for the rating error on half the titles and checked on the other half.
- **The Bayesian average stays; no regression, no crowd ratings** ("do not rely on user ratings"). Measured: the regression ties on films and loses on games.
- **The number is honest in the interface**: a whole number (no decimals), colour by distance from the medium's average, and the device's own "within one point X% of the time", since 2026-11-05 on the `/score` page the Why sheet links to. No percent sign, no stretching of the spread (most unseen films read 47 to 68). ~~The medium average beside it~~: since 2026-11-05 the item page's panel is the label, the number and "Why?" only, and the Why sheet is its rows and that link (Nils, Miro board: "too much").
- **Recommended carries the green band only, four points over the medium's average.** Films' wishlist bar dropped from 82% to 70% without pull in the ranking, accepted.

### Added 2026-10-26, pull against a baseline (docs/fandex-score.md §3.7)

- **Pull compares your picks with a baseline of ordinary titles drawn at random, never with the pool.** The pool was mostly the owner's library, so it counted itself ("4 of 4 firefighter films"). The baseline is in the pool, tagged by the same pipeline as every title, so every tag from every provider has a comparison (Nils: no counting only what a provider can count). Not "fill every facet to fifty titles" either: that makes every tag look equally common.
- **All facets are weighed at once, and a facet needs evidence before it counts.** A tag that only rides along with another gets no weight, and **is not shown** (Nils: "don't let firefighter influence the pull if it's explained by anime, therefore don't show it either"). A row shows only when the model weighs it and the plain count agrees on its direction; nothing else moves the score.
- **The Why sheet's pull sentence is Nils's**: "you pick it 5 times more often than average (88 of your films)", "3 times less often". "Than average", not "than others", until Fandex has other people to compare with.
- **A title only the baseline put in the pool gets no web page, rail card or facet-page card**, and stays in the catalog files (the free plan's 20,000 files).
- **~~The label names wait until pull has settled.~~ Moot since 2026-10-27**: there are no labels.
- **DLC, packs, seasons and bundles rank last in search and stay out of every rail**, Recommended
  included. Their own pages stay.
- **Recommended may show wishlisted titles, at most two per rail.**
- **Kept as they are:** the Wishlist opens on "Recently added"; the calendar is a top-40 of the
  month, on purpose; Search keeps the titles you already rated (the filters can hide them).
- **Search opens on Picks, not Popularity** (Nils, 2026-10-30: "always starts with cyberpunk"):
  random titles with a high score, your Fandex Score with the crowd's as the fallback, a new
  hand every visit, and none from your library. Picks is a sort in the menu; a search ignores it.
- **A same-title remaster stays folded into its original** (Nils, 2026-10-24, "keep them folded
  for now"): God of War II 2009, Resident Evil 4 2011, the Ratchet HD versions (RV11). A remake
  stays its own title; a port folds, as on 2026-10-18.

---

## Decided 2026-09-02

Answered in one rapid-fire pass.

- **Catalog future windows: WIDEN THE BACKFILL QUERY.** Drop `region` and
  `with_release_type` from the backfill's fetch only, never from browse. Rejected: lowering
  `CATALOG_BROWSE_MIN` (a 25-title local section runs out under the reader) and leaving it
  (converges for `past` on its own but never for `future`, which is the direction the initial
  feed uses). ✅ Shipped.
- **Search: exact title match ranks FIRST.** ⚠️ Accepted trade, stated when asked: it
  overrides all four sort controls for that row. ✅ Shipped.
- **SM53 filter bar: COLLAPSE, do not shrink.** Three groups (type filters, list filters,
  view toggle), each one chip that expands on tap. ⚠️ **"shrinking the type filter must apply
  to all pages, not just calendar. consitency is key."** ✅ Shipped: 175px → 65px.
- **RAWG: RETIRED as a data provider.** It had answered 401 since 2026-08-20 and still did on
  2026-09-02. ⚠️ Games are now single-sourced on IGDB, which is the provider with the
  unresolved licence and a kill switch. ⚠️ 16 games are RAWG-only and all 16 are in the
  user's library, so the stored links stay and there is no purge script. ✅ Shipped.
- **GOG affiliate: DROPPED PERMANENTLY.** Not "later", not "if ads stall". ~€3 per 1,000
  monthly actives, and the free click meter was its only remaining argument.
- **IGDB licence email: HOLD OFF.** ~~Nothing is blocked, the kill switch is proven, and asking
  invites a "no" we do not have to live with. Revisit if Fandex monetizes.~~ **Superseded
  2026-10-04: send it now** (see "Decided 2026-10-04"); the Cloudflare Worker's design depends
  on the answer. ⚠️ The "do not contact TMDB or Trakt" constraint does not cover IGDB.
- **The 0–10 rating colour and the Fandex Score ramp: one definition each, on the tokens.**
  ✅ Shipped.

---

## Earlier decisions still in force

- **2026-06-18: public website first, Android as a PWA/TWA wrapper.** Fandex ships to the
  Play Store as a thin app displaying fandex.org, not a second codebase.
- **2026-10-17: books and board games ARE media types** (Nils), superseding the 2026-08-03
  postponement below. Books come from Open Library, board games from BoardGameGeek behind
  `BGG_TOKEN`. Neither has a two-way sync: a rating is stored as source `local`.
- **2026-08-03 (superseded 2026-10-17): books POSTPONED as a media type**, and
  **Backloggd/Hardcover parked** — Hardcover's docs call its API "only for offline use at
  this time", which a hosted multi-user site is not.
- **2026-08-19: monetization is ADS-FIRST.** Go live → wait for traction → ads → premium.
  Affiliate demoted, code built and dark behind `MONETIZATION_ENABLED`. Per 1,000 monthly
  actives: ads ~€150, premium ~€60, donations ~€14, affiliate ~€3.
- **2026-08-23: AniList is connector-blocked** on a terms clause barring "competing
  non-complementary services… anime and manga list or tracker services". Its metadata half is
  unaffected and could ship alone.
- **2026-08-28: IGDB continues, behind a kill switch.** `IGDB_ENABLED=0` stops every call;
  removing what is stored is a separate step (the old site's `scripts/purge-igdb.mjs`, at
  the tag `old-site-final`; nothing does it on D1 yet). Default ON, because a typo must leave
  the site working.
