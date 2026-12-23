# Community votes on tags, mood, pace and setting: the plan

> **Status: planned, nothing built** (Nils, 2026-12-23). His ask is in "What Nils decided"; everything under "Proposed" is mine and his to overrule. Read this before building the mood picker's storage, since the two share it.

## What Nils decided (2026-12-23)

- **Votes on a title's data are a premium feature**, once there is a subscription. The reason: iterations on Fandex keep running into data that is missing or wrong.
- **Vote a tag on a title up or down.** Enough votes against it and the system removes it.
- **Add an existing tag to a title** that lacks it.
- **Every title's page shows its mood, pace and setting**, and people vote on those too. The community can override them.

This replaces one line of 2026-10-25: "no per-title tag overrides" was about Nils curating titles by hand. Corrections by many people are the systemic version of it.

## Open, asked on 2026-12-23: who can vote

The recommendation is **every signed-in account votes, and premium gets more**. A vote needs several people on the same title, and premium is gated at 3,500 weekly actives. At 3% paying (the rate behind that gate) that is about 105 subscribers for the 11,628 titles in the pool. Voting for everybody can also start before there is a subscription.

| | Everybody signed in | Premium |
|---|---|---|
| See mood, pace and setting | yes | yes |
| Vote on what a title already has | yes | yes |
| Your own correction counts for you at once, in your app, your score and the mood picker | no | yes |
| Suggest a tag a title does not have | no | yes |

"Subscribers only" is the other option. It works with the same design; only the check on the route changes.

## Proposed: how it behaves

**One rule for tags.** A change happens when it leads by at least 3 votes and has at least two thirds of all votes on it. 3 against 0 removes a tag, 5 against 2 does too, 10 against 7 does not. It is undone when the votes are level again, so a tag does not flicker around the limit. Both numbers are settings: raise them as the number of voters grows.

**Mood, pace and setting are choices.** You pick what fits, up to as many as the mood picker allows for that row. The value that is there keeps its place until another one meets the same rule. Someone who agrees votes for it, which protects it.

**Community beats automatic, always.** The order is: a correction by hand, then the community, then Claude's judgment or the points, then the provider. A weekly sweep, a provider refresh or a re-derive never undoes a community correction.

**Only tags Fandex already knows.** The field is a search over existing tags, never free text. Steam opened with free text in 2014 and got insults and plot spoilers on store pages ([PC Gamer](https://www.pcgamer.com/uk/steam-lets-the-internet-tag-games-with-predictable-consequences)). It also means no new texts to moderate or translate.

**You vote on titles you know.** Only a title in your library, one vote per person and value, changeable at any time, and at most 100 votes a day. A new account has to rate five titles first.

**On the page.** Mood, pace and setting stand as one row of chips above the tags. A tap on a chip or a tag opens a small sheet: "Fits", "Doesn't fit", and how many people said so. No thumbs beside every tag, because a title has up to 24.

**People, studios, franchises, dates and ratings are not votable.** They are facts with a source; a mistake there is a report, not a vote.

## Proposed: how it is built

- **`user_item_votes`** (`user_id, media_item_id, kind, key`, vote, updated_at; that key, `WITHOUT ROWID`). `kind` is `tag`, `mood`, `pace` or `setting`. The `user_id` column makes erasure find it; the export and the account merge each need a block by hand (`worker/src/account.ts`).
- **`item_vote_tally`** (`media_item_id, kind, key`, up, down), written in the same batch as the vote. A vote is then two row writes and no count over all votes. Erasing or merging an account takes its votes out of the tally.
- **`item_corrections`** (`media_item_id, kind, key`, mode `add` or `remove`, source `hand` or `community`). The pattern is `item_ip_override`, which does this for franchises today.
- **A correction is applied on the device, after the tag bundles.** Bundles resolve there (`resolveFacets`, `mobile/src/lib/fandexScore.ts`), and a tag removed before that would come back through a second spelling. The same goes for the page's own list (`itemTags.ts`), and the website build uses the same code.
- **Votes are stored under the bundle's main tag.** When the sweep bundles two tags, the tallies have to move with it.
- **Corrections travel with the title in the catalog delta, not in `/v1/taxonomy`.** The taxonomy is one file every device loads again after any change. `buildVector` therefore has to read the corrections, or the next refresh of a title wipes them.
- **An added tag counts like Steam's voted tags** (tier `voted`). A removed one leaves the score. This does not break "the score never reads a crowd rating" (2026-10-23): it is what a title is, not how good it is. Run `scripts/score-backtest.mjs` before the first corrections reach the score.
- **The budget.** 1,000 votes a day are 2,000 of the 100,000 daily row writes, plus a few per correction. It runs as a small save with its own cap in `worker/src/me.ts`.
- **Admin:** a list of new corrections with undo, and a lock per title and value for a campaign.
- **Legal:** the privacy policy names votes as stored data, and the terms say that a correction stays when the account goes. Both need Nils's OK.

## Order

1. **With the mood picker:** store mood, pace and setting with their source from the first day, and show them on a title's page. This is the only part that is urgent, because adding the source later means judging everything again.
2. **Corrections by hand** through the admin. It proves the whole path with one voter.
3. **Votes**, for whoever the open question says.
4. **The premium part**, with the subscription.

Not checked yet: how a subscription is sold inside the Android app (Google's billing rules and fees).
