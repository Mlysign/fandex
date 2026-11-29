// What's new: the public list on fandex.org/whats-new, newest first.
//
// One entry per app version that changed something a person would notice.
// 1 to 3 lines each, in plain words: what you can do now, not how it was built.
// Versions that only changed things behind the scenes are left out.
// Add the new entry at the top when a version ships (mobile/app.json `version`).

export interface WhatsNewEntry {
  /** The app's version, as in mobile/app.json. */
  version: string;
  /** The day it shipped, YYYY-MM-DD. */
  date: string;
  /** 1 to 3 short lines. */
  lines: string[];
}

export const WHATS_NEW: WhatsNewEntry[] = [
  {
    version: '0.3.78',
    date: '2026-11-29',
    lines: ["A book's page now has Where to buy: Amazon, Kindle and Audible, in your country's shop and in your language when there is an edition in it."],
  },
  {
    version: '0.3.77',
    date: '2026-11-29',
    lines: [
      "An author's page now has a row for each of their series, in reading order: on Brandon Sanderson's page, Mistborn, The Stormlight Archive, Skyward and the rest.",
      'A series no longer shows an old, shorter list for an hour after an update.',
    ],
  },
  {
    version: '0.3.76',
    date: '2026-11-29',
    lines: ['"More from" now holds the title you are looking at too, at its place, so you see the whole series: part 1, 2 and 3.'],
  },
  {
    version: '0.3.75',
    date: '2026-11-29',
    lines: [
      'A series now reads in order. On a title\'s page, "More from" starts with part 1, 2, 3, and each card says which part it is.',
      'Novellas, short stories and spin-offs are labelled as such, and a line under the heading says which part you are looking at.',
      'A book series is complete now: Mistborn shows all seven books, where it showed two.',
    ],
  },
  {
    version: '0.3.74',
    date: '2026-11-29',
    lines: [
      'Send feedback is a new row on the You page: it opens your mail app with a mail to us.',
      'Settings ends with a new About part: the app\'s version and the credits for where the data comes from.',
      'The app opens faster on a second start, because it keeps Home\'s lists for a few hours and asks the server for less.',
    ],
  },
  {
    version: '0.3.73',
    date: '2026-11-29',
    lines: [
      'A title\'s seal is coloured by its Fandex Score again: green above your usual, grey about it, a dark red below it. Its shape still says how strongly Fandex recommends it.',
      'On a title\'s page the four levels look more different: very high has tails, and each level below has one ornament fewer.',
    ],
  },
  {
    version: '0.3.72',
    date: '2026-11-29',
    lines: ['Discovery\'s rails now hold titles with a green Fandex Score wherever there are enough of them.'],
  },
  {
    version: '0.3.71',
    date: '2026-11-29',
    lines: [
      'Discovery takes Search\'s place in the bottom bar. Its rails are the things Fandex recommends most for you, and they change every day. Search is the round button at the top right.',
      'Lists can be sorted by recommendation. On Insights the rating bars wear each type\'s colour, and a search finds any tag, person, studio or franchise.',
      'On a tag\'s or a person\'s page, tap the seal or the two circles at the top for a short explanation.',
    ],
  },
  {
    version: '0.3.70',
    date: '2026-11-29',
    lines: ['The seal on a card sits closer to the poster\'s right corner.'],
  },
  {
    version: '0.3.69',
    date: '2026-11-29',
    lines: [
      'Your score on a card now sits in a seal on the poster. Its shape says how strongly Fandex recommends the title: tails for very high, a beaded edge for high, a plain ring for average, a dashed ring for low.',
      'A title\'s page shows the same seal, larger. Tap it to see what speaks for the title and what against.',
    ],
  },
  {
    version: '0.3.68',
    date: '2026-11-29',
    lines: [
      'Insights has a new look. One list holds your tags, people, studios and franchises. Each row shows how much of it is in your library, what you rated it, and a seal that says how strongly Fandex recommends it.',
      'The page of a tag, a person, a studio or a franchise shows the same seal, with a line on how you rate it and how often you pick it. Tap the seal to see how it came about.',
    ],
  },
  {
    version: '0.3.67',
    date: '2026-11-28',
    lines: [
      'Tapping a title opens its page again. Since 0.3.64 most titles said "Nothing here" instead.',
    ],
  },
  {
    version: '0.3.66',
    date: '2026-11-27',
    lines: [
      'A Recommendations page. It shows the titles that fit your taste most, then rows of titles chosen for the things you pick most often. Open it with See all on Home.',
      'Insights has a new section, "What you seek out". It lists the tags, people, studios and franchises you pick far more often than most people do.',
      'A title\'s page lists more of its tags.',
    ],
  },
  {
    version: '0.3.64',
    date: '2026-11-22',
    lines: [
      'You can connect your Steam account in Settings. Fandex then shows the games you own and your Steam wishlist.',
      'Your Steam profile\'s game details have to be public for that.',
    ],
  },
  {
    version: '0.3.62',
    date: '2026-11-21',
    lines: [
      'A reminder on the day the next episode of a show comes out, if you are up to date with it.',
      'You can turn it off in Settings. Reminders are in the Android app only.',
    ],
  },
  {
    version: '0.3.61',
    date: '2026-11-21',
    lines: [
      'Release reminders. The Android app tells you at 9:00 on the day something on your wishlist comes out.',
      'You also get one on the day a new season of a show starts.',
      'Each kind of reminder has its own switch in Settings.',
    ],
  },
  {
    version: '0.3.60',
    date: '2026-11-21',
    lines: [
      'One entry for each title, whatever language you search in.',
      'Titles are shown in the language of the country you picked.',
    ],
  },
  {
    version: '0.3.59',
    date: '2026-11-21',
    lines: [
      'One card for each book, not one for each edition.',
      'Rating a show no longer adds it to your Trakt watch history.',
    ],
  },
  {
    version: '0.3.58',
    date: '2026-11-15',
    lines: ['Your Fandex Scores are right from the start when you sign back in.'],
  },
  {
    version: '0.3.56',
    date: '2026-11-13',
    lines: ['An episode you tick in Up next shows as watched on the show\'s page straight away.'],
  },
  {
    version: '0.3.55',
    date: '2026-11-11',
    lines: ['Up next and the home screen widget move on to the next episode as soon as you tick one, even when Trakt is slow.'],
  },
  {
    version: '0.3.54',
    date: '2026-11-07',
    lines: ['Press and hold a card to see why it got its Fandex Score.'],
  },
];
