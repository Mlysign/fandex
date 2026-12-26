# Community votes on tags

> **Status: live since 2026-12-26** (`TAG_VOTES` is `"1"` in `worker/wrangler.jsonc`; the app has it from 0.3.92). The score backtest passed and the privacy wording Nils approved on 2026-12-23 is on fandex.org. Mood and pace on a title's page need no switch. What Nils decided is in the first section; everything after it is mine and his to overrule. The mockup to tap through: [Arrival, votes on tags](https://claude.ai/artifact/75JcorLhDGC54yqf8yFn5S).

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

1. A title's page shows **mood and pace** as one slim ticket under "Rate it" and "Save". It is not tappable (Nils, 2026-12-23: nobody should leave the page by accident) and has no votes. No hover either.
2. **Tags are cut like luggage tags.** A lit hole is your yes, a line through the name is your no, everything else is plain. A tap opens the tag's page.
3. **The plus beside "Tags" opens one sheet** with every tag of the title, thumbs up and down with their counts, a search, then what others suggested and what the community removed. Tapping the other thumb changes a vote, tapping the same one takes it back. A row stays where it is while the sheet is open.
4. **Adding a tag** is the same search, over tags Fandex already knows, never free text. Steam opened with free text in 2014 and got insults and spoilers on store pages ([PC Gamer](https://www.pcgamer.com/uk/steam-lets-the-internet-tag-games-with-predictable-consequences)). Adding is your yes. The tag shows for you at once with how many votes it has ("1 of 3"), and for everybody once enough people agree.
5. Signed out you see all of it, and the plus leads to the sign-in card.

The question is "describes it well", not "is true": "car chase" is true of many films and says little about most. Upvotes steer the score, so the wording matters.

## Where it lives

| Part | Where |
|---|---|
| The rule, saving a vote, the counts, by hand, folding | `worker/src/votes.ts` (`SETTLE_SQL` is the only place the rule is applied) |
| The two numbers and the shared types | `src/lib/tagVotes.ts` |
| A title's corrections, into the merge | `worker/src/catalog/corrections.ts` → `mergeTagTiers` in `src/lib/merge.ts` |
| Your votes on the device: sync, saving, your own score | `stateSync.ts` (kind `votes`), `itemActions.ts` (`setTagVote`), `fandexScore.ts` (`withVotes`, `applyOwnVotes`), all in `mobile/src/lib` |
| The page and the sheet | `MoodTicket.tsx`, `LuggageTag.tsx`, `TagVoteSheet.tsx` in `mobile/src/components`; the words in `lib/tagVoting.ts`, the state in `lib/useTagVotes.ts` |
| Results and settling by hand | `/dev/votes` in the app, `GET` and `PUT /v1/admin/corrections` |

## The rule

**A change happens when it leads by at least 3 votes and holds at least two thirds of the votes on it.** It is undone when the votes are level again, so nothing flickers at the limit. Both numbers are settings, to be raised as the number of voters grows.

| Votes on a tag | Result |
|---|---|
| 3 up, 0 down | **Confirmed**: counts fully in the score. A suggested tag appears for everybody. |
| 0 up, 3 down · 2 up, 5 down | **Removed**: gone from the page, the tag's own page and the score |
| 7 up, 10 down | Unchanged: too close |

**For you, your own vote always wins, at once** (Nils, 2026-12-23). A tag you said no to leaves your score even if everybody else likes it; a tag you said yes to stays on your page even if the community removed it.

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

**What to expect:** small shifts. In the test of 2026-11-26, no other choice of keywords moved the rating error by more than 0.004 of a point. That test never raised a tag to full weight, so it was measured on Nils's library before the switch.

**Measured 2026-12-26 (`scripts/score-backtest.mjs --corrections`, 1,825 rated titles): confirmed tags keep full weight.** The average miss over all media, in rating points:

| Corrections | Off by |
|---|---|
| none | 1.50 |
| 70 well-known titles judged tag by tag (178 confirmed, 36 removed) | 1.50 |
| tags that say nothing removed, on 1,650 titles | 1.50 |
| the first three keywords confirmed, on 10,127 titles | 1.49 |
| three keywords at random confirmed (three draws) | 1.49 |
| every keyword confirmed | 1.49 |

No medium got worse by more than 0.01. One small cost: with ten thousand film and show titles confirmed, wishlisted films rank above untouched ones 60 to 62% of the time, against 63%. The judgments were Claude's, not Nils's, and the keyword that would move up into a freed place is not in the test.

## Storage (migration 0015)

| Table | Key | Holds |
|---|---|---|
| `user_item_votes` | `media_item_id, kind, tag_key, user_id` | `vote` (1 or -1), `updated_at` |
| `item_vote_tally` | `media_item_id, kind, tag_key` | `label`, `up`, `down` |
| `item_corrections` | `media_item_id, kind, tag_key` | `label`, `state` (`confirmed`, `removed`, `none`), `source` (`hand`, `community`), `pending`, `updated_at` |
| `users.votes_rev` | | goes up by one with every change of that person's votes |

- **The key makes a second vote impossible.** The same person voting again on the same tag overwrites the row, whatever the app, a retry or a second device sends. `kind` is `tag` for now; a second kind would need no migration.
- **No rank and no lock column.** The order is the lead at the time of deriving, and `source = 'hand'` is the lock.
- **An index on `(user_id)`** serves the person's own pull, the export and erasure.
- **The tally is recounted from the votes on that one tag, in the same batch, never added up.** So a retried request counts once and the numbers cannot drift.
- **`votes_rev` instead of "count and newest date"**, which the other kinds use: changing up to down within the same second would leave both the same, and another device would never notice.
- **Votes sit under a bundle's main tag** (`tag_alias`, resolved by the Worker on write). When two tags are bundled later, the daily housekeeping moves the votes (`foldVoteAliases`), so neither the admin page nor the sweep has to know them; where one person voted on both, the newer one stays.

## A vote, step by step

1. The app sends it with the write it already uses for ratings, `PUT /v1/me/state`, as `votes: { set, remove }`, sent alone because votes have a budget and an answer of their own. Only a signed-in session is accepted (`actingSession`), and the person is read from the session, never from the request.
2. The Worker checks it: the title exists, the tag is a known one (on the title, already voted on there, or on the title the app names as `seenOn`), the vote is 1 or -1, the day's limit is not spent.
3. One batch saves the vote, recounts the tally, raises `votes_rev`, and writes a pending correction if the rule now says something else.
4. The answer carries the new counts. The app then saves the vote on the device, in a new table `item_vote`.
5. A cron step picks up pending corrections and derives the title again. It is not done in the request, which has 10 ms of CPU.
6. The new `updated_at` carries the title to every device with the next catalog sync, and to fandex.org with the nightly build.

**If the save fails**, the thumb goes back and says so, like a rating does today. There is no offline queue; that would be new for all of the app's writes and is not part of this. A second tap on the same tag waits until the first is saved. The person's scores are worked out again once, when the sheet closes, not per vote.

## Sync between devices

It follows the pattern of `follows` in `mobile/src/lib/stateSync.ts`, as a fifth kind, `votes`:

- `/v1/me/state/counts` carries `votes_rev`; when it differs, the device pulls all of the person's votes (`GET /v1/me/state/votes`, paged) and replaces its copy in one transaction.
- **The prune invariant applies:** a failed or partial pull throws and leaves the device's votes alone. A Worker that does not know the kind yet says nothing about it, which is not "no votes".
- Signing out clears the device's votes (`clearState`), and a pull that outlived its session writes nothing.
- The counts of all voters are fetched only when a sheet opens (`GET /v1/items/{id}/votes`, never cached), or with a page that shows a tag only this person sees, for its "1 of 3".

## Applying a correction: in one place

**`mergeTagTiers` (`src/lib/merge.ts`) takes the corrections as input.** Everything reads its result: the title's page, the score, the tags' own pages, the rails, "More like this" and the website. APKs already installed get it too, without an update.

- Every caller passes them: `deriveItem` for a write and `mergedForRegion` for a read. A path that forgets brings a removed tag back, so the argument is required and the typecheck fails without it.
- A removal covers every spelling bundled under the tag. Bundles resolve on the device, so the Worker looks up the title's aliases when it derives a title with corrections.

An earlier version of this plan applied the community's corrections on the device too. That needs every screen to know about them, so it is dropped.

## The places that break if forgotten

- **Erasure** finds the table through `user_id`, and then has to recount the tallies of those tags. The results that already happened stay until the rule undoes them.
- **Export** needs a block of its own (`worker/src/account.ts`).
- **Merging two accounts:** where both voted on the same tag, the side the person picked wins, then a recount. Without that rule the merge fails.
- **The clean-up of old browsed titles** (`worker/src/cron.ts`) must spare a title with votes, or it deletes them.
- **Folding two titles into one** (`fold-items.mjs`, `regroup-items.mjs`) moves the votes, one per person (`moveTitleVotesSql`).
- **The person's own vote on a removed tag** must stay reachable: the sheet lists "Removed by the community" so a wrong removal can be voted back.

## Limits and abuse

- **100 votes a day per account, 2,500 for everybody together**, in a budget of their own, so votes can never block ratings. A vote is about 6 row writes, so a full day is about 15,000 of the 100,000 that D1 allows. Raise the total with the plan, not before.
- **Three accounts can change a little known title.** That is the price of a low limit at the start. Against it: an admin list of new results, newest first, showing how many of the voters are accounts younger than a week, with undo and a lock.

## Legal and texts

- **The wording, approved by Nils on 2026-12-23** and in `src/lib/legal/content` since then:

  | Where | English | German |
  |---|---|---|
  | Privacy, what is stored | Votes on tags: which tags of a title you said fit or do not fit, and when. Other people see only how many voted each way, never who. | Stimmen zu Tags: bei welchen Tags eines Titels Sie angegeben haben, dass sie passen oder nicht passen, und wann. Andere sehen nur, wie viele so oder so gestimmt haben, nie wer. |
  | Privacy, legal bases, first line | add "votes on tags" to the list | „Stimmen zu Tags“ in die Aufzählung |
  | Privacy, how long | Your votes are deleted with your account and no longer counted. A tag that votes already added to or removed from a title can stay that way; it holds nothing about you. | Ihre Stimmen werden mit dem Konto gelöscht und nicht mehr mitgezählt. Ein Tag, den Stimmen bei einem Titel bereits ergänzt oder entfernt haben, kann so bleiben; er enthält nichts über Sie. |
  | Terms, your content | When you vote on a title's tags, Fandex may use the result to change the tags everybody sees. | Wenn Sie über die Tags eines Titels abstimmen, darf Fandex mit dem Ergebnis die Tags ändern, die alle sehen. |

- The sheet's texts are in all eight languages, machine translated.
- No usage count for votes: the database already holds how many there are.

## Checked, and still to check

**Done on 2026-12-23:** the tests (`worker/test/votes.test.ts`, `merge.test.ts`, `stateSync.test.ts`, `fandexScore.test.ts`, `tagVoting.test.ts`), and by hand on a local stack with the three test accounts and made-up titles: two votes shown as a suggestion, the third confirmed one tag and removed another, the cron changed the title, a second device got the same votes and the same score, a vote without a connection went back and said so.

**Open:** a vote tried on the phone, and native speakers for the texts.

**Switching votes off again:** remove `TAG_VOTES` in `worker/wrangler.jsonc` and deploy. An app without the feature notices nothing; one with it shows "Vote or add" from its next start while the switch is on.
