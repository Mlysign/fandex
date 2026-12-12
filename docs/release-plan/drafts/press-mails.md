# Press mails: drafts

_Draft for Nils to edit, 2026-11-22. Sent on launch day, Tuesday 16 February 2027 (`plan-data.js`, `lw-tue`, `ch-press-de`, `ch-press-en`). Five lines each, plus a subject, pointing at fandex.org/press. Facts are from `facts-sheet.md`._

_The German mail avoids "du" and "Sie" in the body by talking about the app, not the reader, because a tip address is read by whoever is on duty. Change the greeting if you write to a named person._

---

## German: mobiFlip, Caschys Blog, SmartDroid

**Betreff**

```text
Fandex: Filme, Serien, Spiele und Bücher in einer Android-App, ab heute bei Google Play
```

**Text**

```text
Hallo zusammen,

ich bin Nils Mlynarek, Spieleentwickler aus [Nils: Ort], und habe allein Fandex gebaut, eine kostenlose Android-App, die Filme, Serien, Spiele und Bücher an einem Ort sammelt.
Ein Kalender zeigt alle Erscheinungstermine mit den Daten für das eigene Land, und am Erscheinungstag kommt um 9 Uhr eine Benachrichtigung.
Aus den eigenen Wertungen schätzt Fandex, wie man einen Titel bewerten würde, auch über Medien hinweg: Wer Serien bewertet, bekommt passende Bücher vorgeschlagen.
Die Titel erscheinen in der Sprache des eingestellten Landes, die App selbst ist auf Englisch, und es gibt keine Werbung und kein Tracking-SDK.
Screenshots, Fakten und Kontakt liegen unter fandex.org/press, und für Fragen oder einen Testzugang bin ich direkt erreichbar.

Viele Grüße
Nils Mlynarek
[press contact address]
```

---

## English: Android Authority, 9to5Google

**Subject**

```text
New Android app: one tracker and release calendar for movies, shows, games and books
```

**Text**

```text
Hi,

I'm Nils Mlynarek, a game developer in Germany, and today I launched Fandex, a free Android app I built on my own that keeps movies, shows, games and books in one place.
Everything you're waiting for sits on one calendar, with the release dates for your country and a notification at 9am on the day it comes out.
Rate what you know and Fandex guesses what you'd rate the rest, across media, so the shows you rate help it pick your next book.
It syncs with Trakt and Steam, imports Letterboxd and IMDb lists, has an Up next widget, and carries no ads and no tracking SDKs.
Screenshots, facts and contact details are at fandex.org/press, and I'm happy to answer questions.

Thanks,
Nils Mlynarek
[press contact address]
```

Steam connect is live (app 0.3.64), so the English mail names it since 2026-12-12. The German mail has no sync line. If you want Steam in it, this goes after line 4:
- DE: `Wer mag, verbindet sein Steam-Konto, und Bibliothek und Wunschliste kommen mit.`

---

## Unsure

- **fandex.org/press** is written and hidden. It goes live with `LAUNCHED` in `mobile/src/lib/launch.ts` and a publish, which has to happen before these go out.
- **"No tracking SDK"** is still true: Fandex counts usage with its own counters since 2026-11-29, with no id and no outside service. Say it that way if somebody asks.
- **"Testzugang"** in the German mail: the app needs no test account (sign-in is through Trakt, Google or Discord). Drop the word if you'd rather not offer one.
- **The place** in the German mail is left open. The facts sheet only says "in Germany".
- **"Spieleentwickler":** the brief says you are a professional game developer. Cut it if you don't want your day job in a press mail.
