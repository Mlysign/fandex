# First Play release notes: draft

_Draft for Nils, 2026-11-22. Play's "What's new" field allows 500 characters per language. Counts were made with `node` (characters, line breaks included). Facts from `store-listing.md`._

## English (497 characters)

<!-- count:en -->
```text
The first public version of Fandex.

Keep movies, shows, games and books in one wishlist and library.
See their release dates on one calendar, in the dates for your country.
Get a reminder at 9am on release day, when a new season starts, or when the next episode airs.
Rate titles from 1 to 10. Fandex guesses what you'd rate the rest, from your own ratings only.
Sync with Trakt and Steam, or import a Letterboxd or IMDb file.

Something wrong or missing? Send feedback on the You tab reaches me.
```

## Deutsch (460 Zeichen)

<!-- count:de -->
```text
Die erste öffentliche Version von Fandex.

Filme, Serien, Spiele und Bücher in einer Liste.
Alle Termine in einem Kalender, mit den Daten für dein Land.
Erinnerung um 9 Uhr am Erscheinungstag, bei neuer Staffel und nächster Folge.
Bewerte von 1 bis 10. Fandex schätzt, wie du den Rest bewerten würdest, nur aus deinen Wertungen.
Sync mit Trakt und Steam, Import aus Letterboxd und IMDb.

Etwas falsch oder fehlt? Schreib mir über „Feedback senden“ im Tab „Du“.
```

Steam is in both notes since 2026-12-12 (connect is live since app 0.3.64).

## Notes

- The German note lost its line that the app is in English and names the German labels (2026-12-23): the app is translated, but not in any build yet, so these notes go only with a translated bundle.
- The other six languages are in [store-listing-languages.md](store-listing-languages.md).
- "Send feedback on the You tab" is the row's label in the app since 0.3.74 (`mobile/src/app/(tabs)/profile.tsx`).
- The reminder line is Android only, which is fine here: these notes only show on Play.
