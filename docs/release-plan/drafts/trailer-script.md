# Feature trailer: voiceover script

A second film beside the store video. The store video shows the real app, because Play asks for that. This one is the advert: drawn motion graphics in the app's look, one voice, a feature at a time. Landscape, about 52 seconds, 105 words. Third draft.

The model is a spec ad for Letterboxd that Nils liked on 2026-12-06 ("Your Life in Film", by a motion designer, not by Letterboxd).

The frames are in `trailer-storyboard.png` beside this file. Its source is `assets-src/video/storyboard.html`.

## What it is built on

Nils's own pitch to a friend (2026-12-06), in his order. This order is the priority:

1. It is many apps in one: you track and rate books, films, games and shows in the same place.
2. Your ratings become a personal profile of what you like.
3. From that profile it recommends new titles across media. "It can give you a book recommendation based on the movies that you watch."
4. Every recommendation is transparent: you always understand why, and whether it fits your mood or what you are looking for.
5. Apart from this: you keep track of everything you are waiting for.
6. And you get insights into your habits: how you rate, your favourite settings and directors, which ones you seek out.

Smaller things he wants touched briefly near the end, "only if it doesn't bloat the video": the import from Letterboxd, Trakt and Steam, the Discovery page with personal recommendations, and the search that filters by the platforms you own or subscribe to.

## How the voice talks

His note on the second draft: too many lists. It listed the apps, then the verbs, then the facets, then the facets again. So in this draft **the voice talks plainly and the picture holds the examples.** The four media are drawn, not read out. The reasons behind a recommendation are drawn, not read out. The voice reads one list in the whole film, the extras in frame 8.

He will reword lines as he records. These are a starting point, not a text to read off.

## As Nils recorded it (rough pass 1, 2026-12-06)

His own wording, from the takes picked out of his first recording. The times are where each line starts in `footage/voice/rough-1-picked.wav` (54 s; not in git). **The animation is timed to this, not to the draft table below.**

| # | Starts | He says |
|---|---|---|
| 1 | 0.0 s | Everything you enjoy has its own app, and none of them talk to each other. |
| 2 | 5.5 s | Fandex puts it all in one place. |
| 3 | 9.0 s | Rate things as you go, and it gets to know your taste. |
| 4 | 13.4 s | So it can tell you what's next. Even a book, because of the films you love. |
| 5 | 18.9 s | And it always shows you why, so you can tell whether it's the right thing for tonight. |
| 6 | 24.8 s | It keeps a calendar of everything you are waiting for. |
| 7 | 28.6 s | And it shows you your own taste. The settings you like, the directors you watch the most, and franchises you cannot resist. |
| 8 | 37.7 s | And there is much more. Bring in what you've already rated elsewhere. Browse a discovery page made just for you. And search only what's on the services that you have. |
| 9 | 50.8 s | Fandex. Know what's next. |

**First cut (2026-12-06):** `assets/video/fandex-trailer-sound.mp4`, 56 s, drawn by `assets-src/video/trailer.html`. Every scene and every item in it carries the second it appears at, taken from the table above, so a new voice take means new numbers in that file and one render. The voice lines also run as a caption along the bottom (`CAPTIONS` in the page turns it off). The music is the store video's track at gain 0.13, well under the voice. The film holds his voice, so it is not in git; the page is.

**Second cut (2026-12-06), on his notes:** the app's own UI is redrawn from its components (poster cards, the month view, the Insights chart stacked by media type with its star labels, the seal, the Why sheet), with real and famous titles. Frames 4 and 5 are one sequence: The Fellowship of the Ring (rated 9) and Elden Ring (rated 10) give up their facets, each facet takes your average for it, A Game of Thrones appears at your usual 64, and the facets it shares fly into its score: Fantasy +6, Epic +5, George R. R. Martin +4, Adventure +3, so 82. The camera goes into the seal, which opens into the Why sheet with the book's other reasons (dark +2, tense +1, sad -1, so 84), and the mood rows stay lit for "the right thing for tonight". Every facet is the catalog's own for that title, checked against `api.fandex.org/v1/items/...` (George R. R. Martin is a writer of Elden Ring). **The ratings, averages and points are an example, not a run of the score.** The calendar is December 2026 with that month's real releases.

**Third cut (2026-12-06), on his note that the score sequence had "too many things moving at the same time":** it now runs one step after another and takes 20 s instead of 11 (13.2 s to 33.4 s; the film is 65 s). The two cards and their ratings, then the facets out one at a time, then the bars one at a time, then the book, then four facets into the score one at a time, then the zoom and a row at a time. The voice has not been recorded again: `footage/voice/rough-1-stretched.wav` is the same takes with silence put in, so line 4's second half starts at 20.8 s, line 5 at 27.0 s, line 6 at 33.6 s and everything after it 8.85 s later than in the table above. **A new take needs more words or longer pauses over this stretch**: about 5 s pass with music only while the facets come out.

**The voice now disagrees with the picture in line 4:** it says "because of the films you love", the picture shows a film and a game. He said the line would change. Posters are real artwork: they sit in `footage/posters/` and are not in git.

Line 7 is his: he put three examples back into the voice, so frame 7's lists follow his words (settings, directors you watch the most, franchises). Other wordings he tried for line 5: "right for you", "the right thing for right now", "the right thing for this moment".

## The draft he recorded from

| # | Time | The voice says | On screen |
|---|---|---|---|
| 1 | 0 to 5 s | Everything you enjoy has its own app, and none of them know about each other. | Four separate app tiles, one per medium, apart |
| 2 | 5 to 8 s | Fandex puts it all in one place. | The tiles slide together into the logo; four posters on one shelf |
| 3 | 8 to 13 s | Rate things as you go, and it gets to know your taste. | Stars land, and a taste profile grows out of them |
| 4 | 13 to 21 s | So it can tell you what's next. Even a book, because of the films you love. | Two rated films, a thread through what they share, a book at the end of it |
| 5 | 21 to 28 s | And it always shows you why, so you can tell whether it's right for tonight. | The seal opens into its reasons, a line at a time |
| 6 | 28 to 32 s | It keeps a calendar of everything you're waiting for. | A month fills with all four media |
| 7 | 32 to 38 s | And it shows you patterns in your own taste that you might never have noticed. | A rating chart, then three short lists |
| 8 | 38 to 46 s | There's more. Bring in what you've already rated elsewhere, browse a Discovery page made for you, and search only what's on the services you have. | Three small cards: Import, Discovery, Search |
| 9 | 46 to 52 s | Fandex. Know what's next. | The closing card, with fandex.org |

Frame 4 is the centre of the film and gets the most time. Frame 8 is the one to cut if the film runs long. If the film is ever cut to 15 seconds, frames 2, 4 and 9 are what stays.

## What every line rests on

Each claim is something the app does today: four media types in one library, ratings, the Fandex Score and the recommendation label, the Why sheet, the calendar, Insights, the Trakt and Letterboxd imports and the Steam connection, the Discovery page, and the platform filter. Nothing says "free" and nothing names a number of titles.

**To check before the film is drawn:** frame 8's search card shows "On services I have" and "On consoles I own". Its final wording must match what the app's search and platform setting offer.

## Open

- **The voice.** Nils records it himself ("I can do this when I record it", 2026-12-06).
- **Posters.** Stand-ins with invented titles and people, so nobody's artwork or name is in an advert and the film can be in the public repo.
- **Music.** The jazz track of the store video ("Faster Does It", CC BY 4.0), lower still under a voice.
- **German.** A second voice track later; the pictures carry little text.
