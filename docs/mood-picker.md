# The mood picker on Discovery

> **Built 2026-12-23, not live yet** (the steps are in STATUS.md, "Back at the PC"). Read before changing the picker, a mood, a pace rule or the mood sweep. Nobody votes on either (Nils, 2026-12-23); votes are for tags only → [community-votes.md](community-votes.md).

Discovery opens with two questions. Either can be answered alone, or both.

- **"What are you in the mood for?"** Nine moods, calm to intense: Slow me down, Cheer me up, Touch my heart, Feed my brain, Mess with my head, Take me away, Keep me in suspense, Scare me, Excite me. A title has as many as fit it, or none.
- **"How much time do you have?"** Four paces on one scale: Small bites (under 90 min), One sitting (under 4 h), A weekend (under 10 h), Get lost in it (10 h and more). A title has one.

A pick puts one title first ("Start with this"), then "More that fits", then the page's own "Because you like" rails with only what fits. It is kept in memory for the day and changes no score. No page headline.

## Settled (Nils, 2026-12-23)

- **Nine moods and no tenth.** Every name is a verb towards me, so the row reads as one sentence. "Something dark" was a tone and overlapped everything. Where (setting) was dropped: the tags cover it.
- **Never a literal "excite me" in fr, es, it, pt or de**: it is sexual there. Each language has its own verb.
- **Pace stays visible beside mood**, under its own question and not as chips.
- **Unsure means no mood.** A wrong mood costs more than a missing one.

## Where each part lives

| Part | File |
|---|---|
| The keys, in display order | `src/lib/moodPace.ts` |
| Pace from a title's length and tags | `src/lib/pace.ts`, hand lists in `paceLists.ts` |
| The table (`item_mood_pace`), the walk, the answer | `worker/src/moodPace.ts`, migration 0014 |
| Words, what fits, the order shown | `mobile/src/lib/moodPick.ts` |
| The device's copy, refreshed daily | `mobile/src/lib/useMoodPaces.ts` |
| The picker, the pill, the first title | `mobile/src/components/MoodPicker.tsx`, `MoodStart.tsx` |
| Claude's judgments and how to add more | `scripts/mood-sweep/` (`brief.md` first) |

**Data flow.** Ingest writes a title's pace with its doc, in the same batch. Moods come from `scripts/mood-sweep/judged/`, one line a title, applied as SQL. The app reads both in one list, `GET /v1/catalog/mood-pace`. An empty table hides the question it would answer, so the app can ship before the data.

## Rules

- **Every value has a source** (`auto`, `community`, `hand`), and automatic writes touch only `auto`. A corrected title is never judged back.
- **`moods` NULL is "not judged", `''` is "suits none".** Do not merge them: the first is the sweep's to-do list.
- **Changed a pace rule? Raise `PACE_VERSION`.** The walk then goes over every title again, 25 a minute, and parks itself.
- **A pace is added up over a franchise only when its films tell one story** (`SAGAS`, 19 of them). The Lord of the Rings is a weekend, Harry Potter is Get lost in it. The picker offers the next part you have not seen.
- **Per episode, not per run:** anthologies, sitcoms, sketch shows, and any comedy with episodes of 25 minutes or less that is not anime. Per season: `STORY_PER_SEASON` (True Detective, Fargo).
- **Books count 50 pages an hour.** A game's time is IGDB's normal playthrough; match and run games are small bites.

## Coverage (live catalog, 2026-12-23)

Pace: about 90% of the 11,628 pool titles by the rough count (games 77%). Moods: 10,310 titles judged. The rest are mostly DLC and packs, textbooks, and titles not known well enough: they get no mood rather than a guess. `scripts/mood-sweep/prepare.mjs` lists them, new arrivals included. One judge (Claude) made every call from title, year and tags; nobody has checked them against a person's.
