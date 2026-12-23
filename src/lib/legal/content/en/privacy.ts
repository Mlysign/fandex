import type { LegalDocument } from "@/lib/legal/types";

// H4.3: every factual claim here must be traceable to this repo (a table, a
// cookie, a provider, a config value).
//
// Rewritten 2026-10-10 for the move to Cloudflare (docs/app-plan.md). What each
// section was checked against:
//   what is stored        worker/migrations/0001_init.sql, the five user tables
//   no provider tokens    user_identities has no token column (docs/worker.md)
//   on your device        mobile/src/lib/storage.ts, db.ts, AuthProvider.signOut
//   one cookie            worker/src/auth/session.ts, sessionCookie()
//   usage statistics      worker/src/telemetry.ts: daily counters, no identifier (counting again since 2026-10-10)
//                         worker/src/usage.ts and mobile/src/lib/usageCounts.ts: the server's and the
//                         app's day totals, no identifier (text approved by Nils 2026-11-29)
//   votes on tags         worker/migrations/0015_tag_votes.sql, worker/src/votes.ts
//                         (text approved by Nils 2026-12-23)
//   last seen, daily      worker/src/auth/session.ts
//   TMDB from the device  mobile/src/lib/tmdb.ts
//   Trakt from the device mobile/src/lib/trakt.ts, traktSync.ts
//   Google sign-in        mobile/src/lib/google.ts (scope `openid profile`, the
//                         tab's one-time value), worker/src/auth/verify.ts (name
//                         and picture kept, keys fetched, nothing sent to Google)
//   Discord sign-in       mobile/src/lib/discord.ts (implicit grant, scope
//                         `identify`, the one-time `state`), worker/src/auth/verify.ts
//                         (one call to /oauth2/@me with the token, then dropped;
//                         id, display name and avatar kept)
//   backups               worker/src/cron.ts (nightly, to R2, EU), D1 Time Travel
//   export and deletion   Settings → Your data, Download and Delete
//                         (mobile/src/app/(tabs)/settings.tsx) on GET /v1/me/export
//                         and DELETE /v1/me; email only for a lost sign-in
// ⚠️ The 30-day backup figure is a lifecycle rule on the R2 bucket, not code.
// If the rule is ever removed, that sentence is false.
const privacy: LegalDocument = {
  title: "Privacy Policy",
  updated: "2026-12-23",
  intro: [
    "Fandex is run by one person, Nils Mlynarek, as a small business (InFlucx, a sole trader in Düsseldorf). This policy is written to be plain and accurate about exactly what the app stores and why, rather than assembled from a template.",
    "It covers the website at fandex.org and the Fandex app for Android. Both are the same app and work the same way.",
  ],
  sections: [
    {
      heading: "Who controls your data",
      body: [
        "Nils Mlynarek, trading as InFlucx, contactable at hello@fandex.org.",
        "The controller's full postal address is published in the Imprint, which forms part of this notice.",
      ],
    },
    {
      heading: "What Fandex stores about you",
      body: [
        "You can use Fandex without an account: the calendar, search and every title page work signed out, and nothing about you is stored. If you sign in, Fandex does not ask for your email address or for a password. Your account is identified only by the provider account you sign in with. Specifically, the database stores:",
        {
          list: [
            "Account: an internal account id, when the account was created, the day you were last seen, your country and display preferences if you set them (which media types and platforms you want shown), and a counter used to end your sessions when you sign out.",
            "Sign-in provider: which provider you signed in with (Trakt, Google or Discord), that provider's own account id and display name for you, and your avatar image URL if the provider supplies one. For a Google account the display name is the name on that account and the avatar is its profile picture. For a Discord account it is your Discord display name (or, without one, your username) and your Discord avatar. Fandex's servers do not store a password or an access token for your provider account.",
            "Connected Steam account: if a Steam account is connected to yours, its Steam account id (a public number Steam gives every account) and its public profile name, if Steam gives one.",
            "Your library and wishlist: which titles you've marked watched or played, which you want, your rating and any written review, the status of each, and where each entry came from (Trakt, Steam, or Fandex itself).",
            "Episodes: which episodes of a show you've marked watched.",
            "Hidden titles: the titles you asked Fandex not to suggest.",
            "Follows: the people, tags, studios and series you chose to follow or avoid, with the name as it was shown and when you chose it.",
            "Votes on tags: which tags of a title you said fit or do not fit, and when. Other people see only how many voted each way, never who.",
          ],
        },
      ],
    },
    {
      heading: "What is kept on your own device",
      body: [
        "Fandex keeps a working copy on the device you use it on, so that it is fast and works without a connection. That copy holds the public catalog, your own library rows, your Fandex session and, if you signed in with Trakt, the Trakt access tokens.",
        "In a browser this lives in the browser's own storage for fandex.org. In the Android app it lives in the app's private storage, with the session and the tokens in the system keystore. The Trakt tokens are used only to talk to Trakt from your device. They are never sent to Fandex's servers, apart from the single moment of sign-in described below.",
        "If you sign in with Google or Discord, the browser tab (in the Android app, the app itself) keeps a one-time random value while you are on that provider's page, so that its answer can be matched to the sign-in that asked. It is deleted when you come back, and it is gone in any case when the tab closes.",
        "In the Android app, release reminders you turn on are scheduled on the phone itself; no server sends them. A Letterboxd or IMDb export you import is read on the device, and only the titles and ratings in it are saved, as library rows. The file itself is not sent anywhere.",
        "Signing out removes the session, the tokens and your library rows from the device.",
      ],
    },
    {
      heading: "What Fandex does NOT store",
      body: [
        "No email address, no name other than the display name your provider gives us (for a Google account that is the name on the account, for a Discord account your Discord display name), no payment information (Fandex has no payment feature today), no provider password or token on its servers, and no third-party analytics or advertising identifiers. Fandex does count how it is used, but it does so itself and without identifying anyone; see \"Usage statistics\" below.",
      ],
    },
    {
      heading: "Cookies and device storage",
      body: [
        "Fandex sets one cookie: a session cookie, so that you stay signed in in a browser. It is strictly necessary and is not used for tracking or advertising. The device storage described above is likewise only what the app needs in order to work. Because all of it is strictly necessary for a service you asked for, German law (§25 TDDDG) doesn't require a consent banner for it.",
        "If Fandex ever adds analytics, advertising, or affiliate-tracking cookies, a consent banner will be added before that happens, not after.",
      ],
    },
    {
      heading: "Usage statistics",
      body: [
        "Fandex counts how much it is used, so the operator can tell what works, what breaks, and whether it is worth continuing to run. The counting is done by Fandex itself, in its own database. There is no Google Analytics, no other third-party analytics service, no tracking script, no advertising identifier and no fingerprinting.",
        "Every count is a running total for one calendar day, such as \"the calendar was opened 312 times on 3 March\". No count holds a user id, a device id, an IP address, or a time more precise than the day, and none records a single event. There is no way to work out from them what any one person did.",
        "On the website, each page opened adds to a count of: the day, what KIND of page it was, whether the visitor was signed in, and a coarse category for where the visit came from (a search engine, a social site, a link inside Fandex, or no referrer at all). It also adds to a count of whether the browser said it was on a phone, a tablet or a computer. That is read from the description every browser sends with a request, and only those three words are kept, in a count of their own for the day. \"Kind of page\" means a route template, so opening a specific tag, person or title page is recorded only as \"a tag page\", \"a person page\" or \"a title page\", never as the particular one you looked at.",
        "So that automated visitors are left out, a page is counted only after you have touched, clicked, typed, moved the mouse or scrolled with a wheel on it, and not when the request comes from the network of a data centre or hosting company. Which network a request came from is read when it arrives and is not stored.",
        "Fandex's servers also count, by themselves:",
        {
          list: [
            "how many accounts were active on each day and in each week. An account counts as active on its first request of the day, at the moment its last-seen day is stamped (see below). The count records that an account was active, not which one;",
            "of the accounts active in a week, how many signed up in each earlier calendar week, so the operator can see whether people come back. A signup week is shared by everyone who joined in it, so it identifies nobody;",
            "new accounts per sign-in method (Trakt, Google or Discord), and how often a further provider, such as Steam, was connected to an existing account;",
            "how many requests of each kind the servers answered (a search, a title page, the calendar, your library, and so on);",
            "how many requests failed, or were turned away because there was too much traffic.",
          ],
        },
        "The operator can also see a few totals worked out from what accounts already store, at the moment the admin page is opened: how many accounts rated titles of one, two, three or four kinds; per signup week, how many new accounts rated five titles within their first week; and how many accounts added their first title of a kind they had none of before. These totals are not stored.",
        "The operator can also open a single account on the admin page. It shows the account's display name, country, sign-in providers, when it was created and last seen, and what its library holds: how many titles of each kind, the ratings, the follows and hidden titles, and which tags, people, studios and series come up most among the titles it rated. This is there to understand how people use Fandex and to help when someone writes in. It is read from what the account already stores, only while that page is open, and nothing new is stored by looking.",
        "The Android app counts how it is used and sends those counts to Fandex. The website does not do this; it has the page count above. The app may send only these counts, and the server ignores anything else:",
        {
          list: [
            "which screens were opened, and how often: home, search, discover, the calendar, your wishlist, your library, a title page, your taste overview, settings, and a person, tag, studio or series page;",
            "how often the \"Why?\" explanation of a Fandex score was opened;",
            "how often a title was opened from \"Recommended for you\", per kind (film, show, game, book);",
            "release reminders: how many were set, how many arrived, and how many were tapped;",
            "the first start: whether you finished choosing what kinds of titles you want, and whether the first rating step ended with five ratings or was skipped;",
            "that a list import (from Letterboxd or IMDb) finished;",
            "how long the visit lasted, as one of four ranges: under 1 minute, 1 to 5 minutes, 5 to 15 minutes, or over 15 minutes;",
            "three once-a-day marks: \"the app was used today\", \"a release reminder is set\" and \"a Why? was opened today\". Each is sent at most once a day per phone. They exist because the counts carry no device id. Without them the operator could see that \"Why?\" was opened 40 times, but not whether that was one person or forty. Dividing one mark by \"the app was used today\" gives a share of phones, without knowing any phone.",
          ],
        },
        "How the app sends them: while you use the app the counts are kept in the phone's memory. When the app goes to the background, they are sent as one batch and cleared. At most 20 batches a day are sent, and a batch that fails is dropped, not retried. A batch is sent without your account's sign-in token, so it is not tied to your account even when you are signed in, and there is no install id or device id. Like every request, it shows the phone's IP address to the server. That address is used only for the rate limit and is not stored. The server adds a batch to the day's totals straight away and does not keep the batch.",
        "To keep to these limits, the app stores three small things on the phone: your choice in Settings, how many batches it sent today, and the day each once-a-day mark was last sent. Nothing about individual screens or actions is written to the phone's storage.",
        "You can turn the counts off in the app's Settings, under \"Share anonymous usage counts\". They are on until you turn them off. Turning them off throws away what is waiting in memory, and nothing more is counted or sent from that phone.",
        "Legal basis. The stored totals are not personal data, because none of them can be traced to a person. Receiving a batch, or noting that an account was active, briefly involves personal data: the IP address of the request, or which account made it. Fandex does this on the basis of its legitimate interest in knowing how the service is used and whether it works (Art. 6(1)(f) GDPR). You can object at any time; in the app, the Settings switch does exactly that. On the website, nothing is stored on or read from your device for the page count, and the request is an ordinary one that every page makes. In the app, the counts and the three small settings above are kept on the phone only for this measurement. Fandex considers this a minimal, anonymous measurement that you can switch off at any time (§ 25 TDDDG).",
        "For signed-in accounts Fandex records the day each account was last seen, at most once per day, so the operator can tell how many accounts are still in use. That date is stored on your account and is removed when you delete it.",
        "For signed-in accounts the app also sends, about once a day, a small set of counts about how well the Fandex match fits your own ratings: per kind of title (films, shows, games, books), how often the match was one, two or three points above or below the rating you gave, and how many titles with each match label you rated 8 or more. These are counts only. They name no title and contain no rating, they are stored on your account, they are included in your data export, and they are removed when you delete your account. The operator sums them over all accounts to check that the match still means what it says, and nothing else is done with them.",
        "Which titles Fandex adds to its catalog. When the app or the website shows you a list of titles, such as search results, it asks Fandex's servers which of them the catalog already holds. For a title it does not hold yet, the server notes the title's number at its provider (TMDB, IGDB, Open Library or Hardcover) and the day. A title noted on two different days is added to the catalog. When you are signed in and open the page of a person or a studio, the best known titles on that page are added right away. For this the server checks only that the request comes from somebody signed in, and does not keep who. Nothing else is kept with that note: no account, no device, no IP address, and not what you searched for. A note that gets no second day is deleted after 30 days. Like the totals above, such a note cannot be traced to a person.",
      ],
    },
    {
      heading: "Providers we work with, and what is sent to them",
      body: [
        "TMDB, IGDB, Open Library, Hardcover and Wikidata supply the information Fandex shows about films, shows, games and books (titles, covers, descriptions, genres, people). None of them is told anything about your account.",
        {
          list: [
            "TMDB (The Movie Database): Fandex's servers ask TMDB about titles. In addition, when you search in the app, your device asks TMDB directly. TMDB then receives your search term and, like any server you contact, your IP address.",
            "IGDB (part of Twitch): game information, asked for by Fandex's servers only. IGDB never sees anything about you individually.",
            "Open Library (run by the Internet Archive): book information, asked for by Fandex's servers. In addition, a person page for an author asks Open Library directly from your device. Open Library then receives that name and, like any server you contact, your IP address.",
            "Hardcover and Wikidata: book, series and game-credit information, asked for by Fandex's servers only. Book covers from Hardcover are copied to Fandex's own storage, so your device never contacts Hardcover.",
            "Trakt: if you sign in with Trakt, the app on your device talks to Trakt directly. It reads your Trakt history, ratings and watchlist, and it sends your ratings, watched status and watchlist changes to your Trakt account. Fandex's servers contact Trakt once, at sign-in, to confirm which Trakt account is signing in. The token used for that one request is not kept.",
            "Google: if you choose to sign in with Google, your browser leaves Fandex for Google's own sign-in page and comes back. Nothing is sent to Google before you press that button, and no Google script runs on Fandex. Google then confirms three things to Fandex: an account id, the name on your Google account and its profile picture. Fandex does not ask for your email address and gets no access to anything in your Google account. Google learns that you signed in to Fandex and when. Fandex's servers send Google nothing about you; they only download Google's public keys, to check that the confirmation is genuine.",
            "Discord: if you choose to sign in with Discord, your browser (in the Android app, a browser window) leaves Fandex for Discord's own sign-in page and comes back. Nothing is sent to Discord before you press that button. Fandex asks Discord only who you are (the permission Discord calls \"identify\"), not for your email address, your servers or your messages. Discord hands your browser a short-lived access token for that. Fandex's servers use it once, to ask Discord which account it belongs to and whether it was issued to Fandex, and then discard it. What Fandex keeps is an account id, your Discord display name and your avatar. Discord learns that you signed in to Fandex and when.",
            "Steam: you can connect a Steam account in Settings once you are signed in; Steam is not a way to sign in. Your browser goes to Steam's own sign-in page and comes back, and Steam tells Fandex your Steam account id and nothing else: no password, no email address and no access token. Fandex's servers then ask Steam once whether it really issued that answer, and once for the account's public profile name. Once a Steam account is connected to yours, Fandex's servers ask Steam, with Fandex's own Steam key and your Steam account id, for the games you own (with how long and when you last played each) and for your Steam wishlist, and hand the answer to your device. Your device saves which games you own or have played and which are on your wishlist, as described above. Steam is asked only when your library is synced, and only if your Steam profile's game details are public. Steam receives a request from Fandex's servers, never from you, and nothing about you except the account id it already knows.",
            "Images: posters, covers and artwork are loaded by your device straight from the image servers of TMDB, IGDB, Open Library and, for some games, Steam. For a few older entries they still come from RAWG. Each of them receives your IP address when an image loads, as any website does.",
            "Streaming availability is supplied by JustWatch through TMDB. Your device does not contact JustWatch unless you open one of its links.",
            "Trailers: a title page with a trailer embeds YouTube's player. YouTube (Google) receives your IP address when that page loads and may set its own cookies. What YouTube does with that is governed by Google's privacy policy.",
          ],
        },
        { rich: ["Google's privacy policy, which applies to YouTube's player: ", { href: "https://policies.google.com/privacy", label: "policies.google.com/privacy", external: true }, "."] },
        "Most of these providers are based in the United States. What that means for your data depends on which of them we are talking about, so rather than one blanket statement, here is each case:",
        {
          list: [
            "Catalog information only: no personal data leaves Fandex's servers. A request from Fandex to TMDB, IGDB, Open Library, Hardcover or Wikidata carries a title or an id and nothing about you.",
            "Requests your own device makes. Searches to TMDB, author pages at Open Library, images and trailers go from your device to that provider, as they would if you visited its website. They carry your IP address and nothing from your Fandex account.",
            "The account you sign in with. If you sign in with Trakt, data goes to an account you already hold there, at your instruction, and only while you stay signed in. That transfer happens because you explicitly asked for it (Art. 49(1)(a) GDPR), and from the moment it arrives Trakt handles it under its own privacy policy, not this one. If you sign in with Google, Fandex transfers nothing to Google. You are on Google's own page for that step, as you would be signing in to Google anywhere else, and what Google records there is governed by Google's privacy policy. If you sign in with Discord, Fandex's servers send Discord one request, carrying the access token Discord gave your browser, to ask whose account it is. That request is made because you asked to sign in with Discord (Art. 49(1)(a) GDPR), it carries nothing else about you, and Discord handles it under its own privacy policy. If you connect Steam, Fandex's servers send Steam your Steam account id, which Steam already knows, because you asked to connect it (Art. 49(1)(a) GDPR).",
            "The provider that processes data on Fandex's behalf. That is Cloudflare, which delivers the website, runs the database and its backups, and routes the hello@fandex.org mailbox. The database and the backups are kept in the European Union. Cloudflare is based in the United States and its staff can reach what it hosts for us, which counts as a transfer, so Cloudflare self-certifies under the EU-US Data Privacy Framework and additionally commits to the European Commission's Standard Contractual Clauses as a fallback should that certification lapse. Checked August 2026. Certifications can be withdrawn, so this is re-checked rather than assumed.",
          ],
        },
        "Cloudflare processes this data as part of running the service, not for its own purposes. To deliver a page it necessarily sees your IP address, and it keeps short-lived technical logs of requests (the address requested, the time, and details such as the country the request came from) for a few days.",
      ],
    },
    {
      heading: "How long we keep it",
      body: [
        "Your account data is kept for as long as your account exists. When an account is deleted, every table that stores anything about you is erased in one step.",
        "Your votes are deleted with your account and no longer counted. A tag that votes already added to or removed from a title can stay that way; it holds nothing about you.",
        "The database is backed up for disaster recovery in two ways: Cloudflare can restore it to any point in the last 7 days, and a copy is written to backup storage in the European Union every night and kept for 30 days. After an account deletion, backups made before it can therefore still hold the pre-deletion state for up to 30 days, purely as a byproduct of that backup cycle rather than active retention of deleted data.",
      ],
    },
    {
      heading: "Why Fandex may use your data (legal bases)",
      body: [
        {
          list: [
            "Your account, library, ratings, episodes, hidden titles, follows, votes on tags, country and display preferences, and the sign-in and Steam data above: to provide the service you signed up for (Art. 6(1)(b) GDPR).",
            "Syncing with Trakt or Steam: because you asked for it, by connecting that account (Art. 6(1)(b) GDPR).",
            "The last-seen day, the usage counts, the match counts, the rate limit and the short technical logs: Fandex's legitimate interest in running the service safely and knowing whether it works (Art. 6(1)(f) GDPR).",
            "The operator looking at a single account, as described under \"Usage statistics\": Fandex's legitimate interest in understanding how the service is used and in supporting the people who use it (Art. 6(1)(f) GDPR).",
            "Keeping records that the law requires a business to keep, if any ever apply to your data: Art. 6(1)(c) GDPR.",
          ],
        },
        "You have the right to object, at any time and on grounds relating to your situation, to any use based on legitimate interest (Art. 21 GDPR). Write to hello@fandex.org. For the app's usage counts, the switch in Settings does it at once.",
      ],
    },
    {
      heading: "Your rights",
      body: [
        "Under the GDPR you have the right to access the data held about you, correct it if it's wrong, have it erased, restrict or object to its processing, and receive it in a portable format.",
        {
          list: [
            "Export your data: in Settings, under \"Your data\", press Download. You get a JSON file of everything the app holds about you, readable on its own without any knowledge of the app's internals. On the website it is saved as a file; in the Android app you choose where it goes.",
            "Delete your account: in Settings, press Delete and type DELETE to confirm. Every table holding anything about you is erased at once. This is irreversible; there is no undo.",
          ],
        },
        "If you can no longer sign in, write to hello@fandex.org for either one instead. You will be asked to show that the account is yours before anything is sent or erased, and a person answers.",
        "For anything else, such as correction, restriction or objection, contact hello@fandex.org.",
        "You also have the right to lodge a complaint with a data protection supervisory authority. Under Art. 77 GDPR you can do that with the authority in the EU or EEA country where you live, where you work, or where you believe the problem occurred. It does not have to be a German one, even though Fandex's controller is based in Germany.",
      ],
    },
    {
      heading: "Changes to this policy",
      body: [
        "This is a living document for a project that is itself still being built out, so check the \"updated\" date at the top of the page. Material changes (e.g. adding a new provider, adding analytics, or adding a payment flow) will update that date.",
      ],
    },
  ],
};

export default privacy;
