# Community votes on tags: the plan

> **Status: planned, nothing built** (Nils, 2026-12-23). What he decided is in the first section; everything after it is mine and his to overrule. The mockup to tap through: [Arrival, votes on tags](https://claude.ai/artifact/75JcorLhDGC54yqf8yFn5S).

## What Nils decided (2026-12-23)

- **Everybody who is signed in can vote.** Nothing extra for subscribers for now (this replaced his first idea, a premium feature, the same day).
- **Vote a tag on a title up or down**, and **add an existing tag** the title lacks. Enough votes against a tag and the system removes it.
- **Only tags are voted on.** Mood and pace were part of it at first; he took them out the same day, because they need more interpretation than a tag. A title's page still shows both. Setting is no category of its own; its tags are voted like every tag.
- **A tap on a tag opens the tag's page, as today.** Voting happens in one sheet behind the plus beside the "Tags" heading.
- **Struck through means your own no**, and that tag no longer feeds your own Fandex Score. A tag the community removed is not on the page at all.
- **Upvoted tags change which tags the Fandex Score uses**, because the score takes only the most relevant ones.
- **A vote belongs to a person:** stored per account, the same when you come back, one per tag, changeable later, and synced.

This replaces "no per-title tag overrides" (2026-10-25), which was about Nils curating titles by hand.

## What a person sees

1. A title's page shows **mood and pace** as one slim ticket under "Rate it" and "Save". It is not tappable (Nils, 2026-12-23: nobody should leave the page by accident) and has no votes. On the website a hover may say where the mood comes from; optional.
2. **Tags are cut like luggage tags.** A lit hole is your yes, a line through the name is your no, everything else is plain. A tap opens the tag's page.
3. **The plus beside "Tags" opens one sheet** with every tag of the title, thumbs up and down with their counts, a search, then what others suggested and what the community removed. Tapping the other thumb changes a vote, tapping the same one takes it back. A row stays where it is while the sheet is open.
4. **Adding a tag** is the same search, over tags Fandex already knows, never free text. Steam opened with free text in 2014 and got insults and spoilers on store pages ([PC Gamer](https://www.pcgamer.com/uk/steam-lets-the-internet-tag-games-with-predictable-consequences)). Adding is your yes. The tag shows for you at once with how many votes it has ("1 of 3"), and for everybody once enough people agree.
5. Signed out you see all of it, and the plus leads to the sign-in card.

The question is "describes it well", not "is true": "car chase" is true of many films and says little about most. Upvotes steer the score, so the wording matters.

## The rule

**A change happens when it leads by at least 3 votes and holds at least two thirds of the votes on it.** It is undone when the votes are level again, so nothing flickers at the limit. Both numbers are settings, to be raised as the number of voters grows.

| Votes on a tag | Result |
|---|---|
| 3 up, 0 down | **Confirmed**: counts fully in the score. A suggested tag appears for everybody. |
| 0 up, 3 down · 2 up, 5 down | **Removed**: gone from the page, the tag's own page and the score |
| 7 up, 10 down | Unchanged: too close |

**For you, your own vote always wins, at once.** A tag you said no to leaves your score even if everybody else likes it; a tag you said yes to stays on your page even if the community removed it.

**Who wins for everybody:** a correction by hand (admin), then the community, then Claude's judgment or the points, then the provider. No sweep, provider refresh or re-derive undoes a community result.

**Not votable:** mood and pace (his call), and people, studios, franchises, dates and ratings, which are facts with a source.

At launch few titles will reach three voters. Corrections by hand through the admin cover that time with the same machinery.

## The Fandex Score

"Only the most relevant tags" is still right, and it happens in two steps:

1. **Per title:** of the keywords providers list, only the **first eight in the provider's order** count, at half weight. Genres, themes and tags ranked by a crowd (Steam, Hardcover) have their own caps; crowd tags count in full (`TIER_CAPS`, `src/lib/merge.ts`).
2. **Per person:** of those, the **twelve that speak most for** the title and the **two that speak most against** it, by your own ratings (`topTagsPositive`, `topTagsNegative`).

**Votes act on step 1.** Step 2 stays personal: it is your taste.

- **A confirmed tag joins the crowd tier** and stands first in it, most agreed first. It counts in full instead of half, and it counts even when the provider listed it twentieth. The place it held among the eight goes to the next keyword.
- **A removed tag leaves the score**, for this title and in what your ratings teach about that tag.
- **A confirmed genre is only protected, not strengthened.** Everybody will agree that an action film is Action, and that says little about one person's taste.
- **Votes below the rule change nothing for others.** Your own vote moves your own score at once (Nils, 2026-12-23, for the no; the yes is mine, so both thumbs work alike): a no takes the tag out, a yes counts it in full, a yes on a genre changes nothing.
- **Your own votes are applied on the device**, in `resolveFacets` (`mobile/src/lib/fandexScore.ts`), which the score, your taste profile and the recommendations all read. Only the community's result goes through the Worker.
- **The score stays taste only.** Votes say what a title is, never how good it is, so "never reads a crowd rating" (2026-10-23) holds.

**What to expect:** small shifts. In the test of 2026-11-26, no other choice of keywords moved the rating error by more than 0.004 of a point. That test never raised a tag to full weight, so confirmed tags could move it more. Before votes reach the score, run `scripts/score-backtest.mjs` with a set of corrections made by hand. If it gets worse, confirmed tags keep half weight.

## Storage (one D1 migration)

| Table | Key | Holds |
|---|---|---|
| `user_item_votes` | `media_item_id, kind, tag_key, user_id` | `vote` (1 or -1), `updated_at` |
| `item_vote_tally` | `media_item_id, kind, tag_key` | `up`, `down` |
| `item_corrections` | `media_item_id, kind, tag_key` | `state` (`confirmed`, `removed`), `source` (`hand`, `community`), `rank`, `locked`, `pending` |
| `users.votes_rev` | | goes up by one with every change of that person's votes |

- **The key makes a second vote impossible.** The same person voting again on the same tag overwrites the row, whatever the app, a retry or a second device sends. `kind` is `tag` for now; a second kind would need no migration.
- **An index on `(user_id, vote)`** serves the person's own pull, the export and erasure.
- **The tally is recounted from the votes on that one tag, in the same batch, never added up.** So a retried request counts once and the numbers cannot drift.
- **`votes_rev` instead of "count and newest date"**, which the other kinds use: changing up to down within the same second would leave both the same, and another device would never notice.
- **Votes sit under a bundle's main tag** (`tag_alias`, resolved by the Worker on write). When the weekly sweep bundles two tags, it moves the votes; where one person voted on both, the newer one stays.

## A vote, step by step

1. The app sends it with the write it already uses for ratings, `PUT /v1/me/state`, as `votes: { set, remove }`. Only a signed-in session is accepted (`actingSession`), and the person is read from the session, never from the request.
2. The Worker checks it: the title exists, the tag is a known one, the vote is 1 or -1, the day's limit is not spent.
3. One batch saves the vote recounts the tally, raises `votes_rev`, and writes a pending correction if the rule now says something else.
4. The answer carries the new counts. The app then saves the vote on the device, in a new table `item_vote`.
5. A cron step picks up pending corrections and derives the title again. It is not done in the request, which has 10 ms of CPU.
6. The new `updated_at` carries the title to every device with the next catalog sync, and to fandex.org with the nightly build.

**If the save fails**, the thumb goes back and says so, like a rating does today. There is no offline queue; that would be new for all of the app's writes and is not part of this. Quick taps on one tag are sent one after the other, so the last tap wins.

## Sync between devices

It follows the pattern of `follows` in `mobile/src/lib/stateSync.ts`, as a fifth kind, `votes`:

- `/v1/me/state/counts` carries `votes_rev`; when it differs, the device pulls all of the person's votes (`GET /v1/me/state/votes`, paged) and replaces its copy in one transaction.
- **The prune invariant applies:** a failed or partial pull throws and leaves the device's votes alone. A Worker that does not know the kind yet says nothing about it, which is not "no votes".
- Signing out clears the device's votes (`clearState`), and a pull that outlived its session writes nothing.
- The counts of all voters are fetched only when a sheet opens (`GET /v1/items/{id}/votes`, kept for a minute), never with a list or a page.

## Applying a correction: in one place

**`mergeTagTiers` (`src/lib/merge.ts`) takes the corrections as input.** Everything reads its result: the title's page, the score, the tags' own pages, the rails, "More like this" and the website. APKs already installed get it too, without an update.

- Every caller passes them: `deriveItem` for a write and `mergedForRegion` for a read. A path that forgets brings a removed tag back, so a test fails when `mergeLinks` is called in the Worker without them.
- A removal covers every spelling bundled under the tag. Bundles resolve on the device, so the Worker looks up the title's aliases when it derives a title with corrections.

An earlier version of this plan applied the community's corrections on the device too. That needs every screen to know about them, so it is dropped.

## The places that break if forgotten

- **Erasure** finds the table through `user_id`, and then has to recount the tallies of those tags. The results that already happened stay until the rule undoes them.
- **Export** needs a block of its own (`worker/src/account.ts`).
- **Merging two accounts:** where both voted on the same tag, the side the person picked wins, then a recount. Without that rule the merge fails.
- **The clean-up of old browsed titles** (`worker/src/cron.ts`) must spare a title with votes, or it deletes them.
- **Folding two titles into one** (`fold-items.mjs`, `regroup-items.mjs`) moves the votes, one per person.
- **The person's own vote on a removed tag** must stay reachable: the sheet lists "Removed by the community" so a wrong removal can be voted back.

## Limits and abuse

- **100 votes a day per account, 2,500 for everybody together**, in a budget of their own, so votes can never block ratings. A vote is about 6 row writes, so a full day is about 15,000 of the 100,000 that D1 allows. Raise the total with the plan, not before.
- **Three accounts can change a little known title.** That is the price of a low limit at the start. Against it: an admin list of new results, newest first, showing how many of the voters are accounts younger than a week, with undo and a lock.

## Legal and texts

- The privacy policy names votes as stored data, and that only counts are shown to others, never who voted. The terms say a result stays when the account goes. Both need Nils's OK, in German and English.
- The sheet's texts in all eight languages.
- One usage count ("vote") in `APP_COUNT_KEYS`, with the policy, in the same change.

## Checks before it goes live

- **Worker tests:** voting twice counts once · up to down moves both counts · taking it back · the same request sent twice · two people at once · every row of the rule table and the undo at level · a bundled spelling · signed out is a 401 · the daily limits · erasure, export and merge · clean-up spares voted titles · rows read and written per vote.
- **Shared tests:** a confirmed twentieth keyword counts in full, a removed tag is gone in every spelling, a hand correction beats the community, a refresh changes nothing.
- **App tests:** a failed pull keeps the votes, sign-out clears them, a second account never sees the first one's, a failed save goes back, your own no leaves your score and nobody else's.
- **By hand on the local stack with test accounts**, never on fandex.org: vote on one device, see it on a second, change it there, see it back on the first, restart, sign out and in. Then three accounts confirm and remove a tag, and page, tag page, score and Why sheet agree.
- **The score backtest**, as above.

## Order

1. **With the mood picker** (built 2026-12-23): mood and pace stored with their source, in `item_mood_pace` ([mood-picker.md](mood-picker.md)). Showing them on a title's page is not built. It needs no votes, so it can come before the rest.
2. **Corrections by hand:** `item_corrections`, `mergeTagTiers`, the cron step, the admin list, the backtest. It proves the path to the score without a voter.
3. **Votes:** the migration, the route, the sync, account erasure, export and merge. Worker first, then the app, so no app asks for something the Worker does not know.
4. **The sheet and "Add a tag"**, the texts, the legal changes, then the APK and the website.

My recommendation: step 1 with the mood picker, 2 to 4 after the launch on 16 February. Votes need people, and the launch plan is full.
