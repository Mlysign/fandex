# Putting the Fandex app on Google Play

**Decided 2026-10-23 (Nils): Play gets the native app, not the TWA.** The native app is what is
on his phone already: the catalog offline, the widget, Trakt and Steam synced on the device. The
TWA would have put a wrapper around the website in the store instead. The TWA plan, with the
steps it shares with this one written out click by click, is archived at
[archive/twa-play-store.md](archive/twa-play-store.md).

## Where it stands

| | State |
|---|---|
| Play developer account | Exists (InFlucx), $25 paid, identity verified. ✅ **Organisation since 2026-11-29**: Google verified the payments profile on 2026-11-23, Nils linked it on 2026-11-29, and the account type reads "Organisation". |
| The business behind it | Einzelunternehmen in Düsseldorf: Gewerbe registered 2026-09-01 (NRW Wirtschafts-Service-Portal), tax registration (FsE EUn) sent through ELSTER the same day, Steuernummer and USt-IdNr issued by letter, W-IdNr ready in ELSTER since 2026-10-25. **The D-U-N-S number arrived and was accepted by Google on 2026-11-22.** It came from the free request to D&B (sent 2026-11-05 under "Nils Mlynarek", since D&B stores a sole trader under the owner's name). The organization form was sent and the documents were uploaded the same day; Google verified it (see the row above). The organization website is **nilsmlynarek.eu**, verified in Search Console (HTML file `google42413e863d201e6e.html` in its docroot; deleting it un-verifies) and in Play on 2026-11-05, so "Change account type" is unlocked. |
| Trader status | ✅ **Declared on 2026-11-29**: the account is an organisation account and Account details reads "Trader", so the deadline of 2027-02-01 is met. The confirmation for this app is saved since 2026-12-26. |
| Play Console app entry | ✅ **`org.fandex.app` exists since 2026-12-06** ("Fandex: Know what's next", app id `4972205801524957768`; he ticked its declarations). The older entry is the TWA's package `org.fandex.twa`, never published, and stays a draft: a package name can never change in Play. |
| Upload key | ✅ **Exists since 2026-11-22**: `android-package/fandex-app-upload.jks`, made by a script. The password was never shown to a session. It is in `android-package/fandex-app-upload-key-info.txt` beside it and in `~/.gradle/gradle.properties`, where the build reads it. Every other release build signs with the debug key, as the sideloaded APKs always have. `android-package/signing.keystore` is the TWA's upload key, not this one. |
| The signing | ✅ Built 2026-10-23: `mobile/plugins/withPlayUploadSigning.js`, a config plugin, so it survives `expo prebuild`. A build run with `-PfandexPlay` signs with the upload key; without it, nothing changes. |
| Version | ✅ `version` and `android.versionCode` live in `mobile/app.json` since 2026-10-23 (`0.3.14`, `314`). |
| A build Play accepts | ✅ The `.aab` builds for all four architectures: 80 MB, 8 min 17 s cold, signed by a throwaway key on 2026-10-23 and then deleted. **The real one exists since 2026-11-22:** `android-package/fandex-0.3.65-play.aab`, signed with the upload key (its certificate's SHA-256 starts `30:6F:9C`), built by `C:\fx\build-365.sh`. It is rebuilt with a higher version before the first upload if the app has moved on. `app.json` blocks three Android permissions the app does not use (2026-11-22). Targets API 36 (React Native 0.86's default); re-check Play's minimum before the first upload. |
| Store listing, Data safety, content rating | **Drafts in Play since 2026-12-06, nothing sent for review.** Listing en-US and de-DE (texts from `docs/release-plan/drafts/store-listing.md` with the Steam line, icon, banner, images 2, 5b, 7, 8 for phone, 7-inch and 10-inch tablet; the German listing has its own set with German captions, `docs/release-plan/assets/de`). The tablet screens are the website at 600 and 800 dp wide, the layout the app picks at those widths; never checked on a real tablet. The texts for es-ES, es-419, fr-FR, pt-BR, it-IT, zh-CN and ja-JP are drafts too since 2026-12-26 (`docs/release-plan/drafts/store-listing-languages.md`). Store settings: Entertainment, hello@fandex.org, fandex.org. App content saved: privacy policy, ads none, advertising ID no, government, financial and health none, Data safety as a draft (answers in `drafts/play-app-content.md`; App interactions is now "collected, optional, Analytics" since the usage counters are live). **Content rating submitted 2026-12-26:** USK 16, ClassInd 16, ESRB Teen, PEGI Parental guidance, 12+ for the rest of the world, Russia and South Korea. **Saved the same day:** Sign-in details (the reviewer login), target audience 18+, Data safety. App content has nothing open. The app-level trader confirmation is saved since 2026-12-26, with https://fandex.org/legal/en/terms. |
| The bundle for the first upload | `android-package/fandex-0.3.93-play.aab` (2026-12-26, versionCode 393, upload key), the first one with the reviewer login. **Released to Internal testing on 2026-12-26**, uploaded like 0.3.79 (step 3 below), which it replaced. Testers are the email list "Fandex internal testers" in Play, never named here. Until Google has reviewed the app, testers see the name "org.fandex.app (unreviewed)". The store pictures carry no AI label (his call, 2026-12-26). |

## What changes compared with the TWA plan

- **Same as before:** the account upgrade, Play App Signing (Google holds the app signing key, the
  key you keep is only an upload key and can be reset), the listing (short and full description,
  512×512 icon, 1024×500 graphic, two screenshots, privacy policy
  `https://fandex.org/legal/en/privacy`), the content rating questionnaire, and the check after
  the upgrade on whether the 12-testers / 14-days rule applies (it is for PERSONAL accounts only).
  → memory [[twa-play-store-gates]]
- **Gone:** PWABuilder, the service worker, the TWA's `assetlinks.json` claim and its second
  fingerprint.
- **New:**
  - An upload key for `org.fandex.app`, and a release build that signs with it without the key
    or its passwords entering the repo (built, below).
  - `versionCode` and `version` in `mobile/app.json`, raised on every upload (set, below).
  - **The Data safety form describes the app, not the website**: the app stores your library on
    the device and in the Worker, signs in with Trakt, Google or Discord, connects and reads Steam
    (since 0.3.64, Settings), and sends no pageview counter (the beacon is website-only). The
    anonymous usage counts are built and off (docs/app.md); if they go live before the form is
    filled, the answers change. Check each answer against
    `src/lib/legal/content/en/privacy.ts`.
  - **The Trakt redirect is an `https://` App Link since 0.3.82** (step 4 below). Google sign-in on
    Android needs no Android OAuth client: it runs through the site.
  - Re-check Play's current target API level requirement against the Expo SDK the app is on
    before the first upload.

## Trader status

Google's email of 2026-11-04 (to both the Gmail and the InFlucx address): every developer
account must declare trader or non-trader under the EEA and UK rules **by 2027-02-01**. Missed,
the account can submit no updates and its profile and every app are removed from Play. Where:
Play Console, Manage account > Account details > About you > Trader status. A trader then
confirms the status on each app as well (App content > Needs attention), optionally with a link
to terms of service.

- **Decided 2026-11-22 (Nils): trader.** Ads-first is the plan, and Google counts ad revenue as
  commercial (STATUS.md, "Monetization"); a false non-trader declaration breaches §11.4 of the
  Developer Distribution Agreement. Non-trader would have been accurate while nothing is published
  and monetization is off.
- **What goes public**: an individual trader must verify a phone number, and Play shows it and
  the address. The address is already public in the Impressum; the phone number would be new.
- ⚠️ Unverified: the email describes only an individual's declaration. Read what the business
  account asks for when upgrading, since the declaration belongs to that sitting.

## The order

0. **State on 2026-11-22:** the D-U-N-S number is accepted, the organization form is sent and its
   documents are uploaded. Waiting for Google to verify. Then Nils declares "trader" and re-reads
   the testing rule.
1. Nils: upgrade the account to a business account and declare the trader status in the same
   sitting (below), then re-read the testing rule. **The upgrade converts the existing account**
   (checked 2026-11-05, support.google.com/googleplay/android-developer/answer/16260648): Manage
   account > Account details > About you. First the organization website (fandex.org) is verified
   through Search Console (automatic when the Search Console owner is the Play Console owner's
   Google account), then "Change account type" appears. It asks for a new organization payments
   profile with the **D-U-N-S number** (free from Dun & Bradstreet, dnb.com/de-de/kleinunternehmen/duns.html;
   paid "services" are not needed), organization type and size, an organization phone, and a
   contact plus a public developer email and phone, each confirmed by a one-time code. Google may
   ask for documents (the Gewerbe receipt). Wait 72 hours after the switch before submitting an
   app. One way only: it can't go back to personal. Steuernummer and USt-IdNr are not asked for.
2. ✅ Mine: the upload-key plugin and `versionCode` (2026-10-23). ✅ The upload key and its
   settings (2026-11-22, below). Then mine: build the real `.aab`.
3. Nils: create the `org.fandex.app` entry, fill App content (privacy policy, Data safety,
   content rating, target audience, ads: none), upload the `.aab` to a test track.
   **The 0.3.79 bundle is uploaded (2026-12-07, by a session through Chrome: the file went in
   as nine 9 MB pieces joined inside the page, SHA-256 checked against the file on disk).**
   Internal testing release "379 (0.3.79)", saved as a draft, not rolled out, no testers. Replaced by 393 (0.3.93) on 2026-12-26, which is released. Play
   App Signing is on (no terms dialog appeared). **The app signing certificates** (public; `assetlinks.json`
   names all three). Play had changed the key by 2026-12-26 (App signing in Play Console shows a previous key and a
   "quantum-ready" one in use), so 0.3.93 on the phone was signed with keys the site did not name and
   `fandex.org` stayed unverified. SHA-256 of the key in use `9A:09:CB:08:42:1C:F2:56:BA:70:A4:87:29:B6:5E:05:B1:4B:D1:62:CE:F8:EF:12:DE:D2:28:AA:06:DD:62:E6`,
   of its post-quantum half, which Android 17 reports, `32:B8:69:AE:B4:CA:FA:BB:05:BD:9F:AB:DC:B9:52:0E:47:7F:D5:D5:DC:1F:C8:C1:30:54:09:A9:8A:63:13:D2`.
   The first key of 2026-12-06: SHA-256 `15:23:5E:A5:E0:40:18:35:C1:C5:9B:12:56:3D:86:4C:20:45:86:CB:A8:06:2E:BC:77:2E:29:27:CC:8C:7A:94`,
   SHA-1 `D1:ED:FD:C2:E2:E1:35:B4:AC:F6:1C:7B:7B:E1:99:A8:4F:56:6B:BF`.
4. Done 2026-12-07 (0.3.82): `https://fandex.org/.well-known/assetlinks.json` names
   `org.fandex.app` with the SHA-256 above; `app.json`'s `intentFilters` claims
   `https://fandex.org/auth/trakt` with `autoVerify`; Trakt's redirect is that address, added to the
   Trakt app beside `fandex://auth/trakt` (docs/app.md, "Signing in"). **Google sign-in on Android
   needed nothing**: it has gone through the site with the Web client since 0.3.23, so no Android
   OAuth client and no SHA-1 is used. ⚠️ The App Link half (the address opening the app itself) works
   only on a Play install and is unchecked until a Play build is on a phone:
   `adb shell pm get-app-links org.fandex.app` should say `fandex.org: verified`.
5. Testers if the rule still applies, then production.

## The upload key

**Made on 2026-11-22 by a script** (the password was generated there and never shown to a
session), at `android-package/fandex-app-upload.jks`; the settings are in
`~/.gradle/gradle.properties`. The command and the four lines below are how it is made again if
the key is ever reset (Play can reset an upload key). The keystore sits next to the TWA's in
`android-package/`, which is gitignored and backed up by OneDrive. Keep the password in the
password manager as well.

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v -storetype PKCS12 -keystore "C:\Users\n-mly\OneDrive\04_Projects\Fandex\releaseradar2\android-package\fandex-app-upload.jks" -alias fandex-app-upload -keyalg RSA -keysize 2048 -validity 10000
```

Then four lines in `C:\Users\n-mly\.gradle\gradle.properties` (outside the repo; create the
file if it is not there). A PKCS12 keystore has one password, so both password lines carry it:

```properties
FANDEX_UPLOAD_STORE_FILE=C:/Users/n-mly/OneDrive/04_Projects/Fandex/releaseradar2/android-package/fandex-app-upload.jks
FANDEX_UPLOAD_KEY_ALIAS=fandex-app-upload
FANDEX_UPLOAD_STORE_PASSWORD=<the password>
FANDEX_UPLOAD_KEY_PASSWORD=<the password>
```

⚠️ A session never reads that file or prints those properties. The same four names also work as
environment variables.

## Building the bundle

In the short-path copy (`C:\fx\mobile`, see docs/app.md "Building the APK"), after copying in
`mobile/app.json` and `mobile/plugins/` with the rest, regenerate the project and build:

```bash
npx expo prebuild --platform android --no-install
```

```bash
./gradlew.bat bundleRelease -PfandexPlay
```

The bundle lands in `android/app/build/outputs/bundle/release/app-release.aab`. Two guards stop a
wrong one: `-PfandexPlay` without the four settings fails naming the missing one, and with
`-PreactNativeArchitectures` narrowed to one architecture it fails too, since a store build
carries every phone. **Raise `version` and `android.versionCode` in `mobile/app.json` before every
upload** (`0.3.14` is `314`: minor times 100 plus patch); Play refuses a number it has seen.

⚠️ `expo prebuild` CLEARS `android/` and writes it again, build caches included, so the next
build is a cold one. The debug key it writes is the same one as before (SHA-256 `FA:C6:17:45…`),
which is why sideloaded updates keep installing over the old app.

⚠️ The app Play installs is signed with Google's app signing key, not the debug key, so the phone
has to uninstall the sideloaded app once before installing from Play. Its rows come back from the
Worker on sign-in; anything only on the device (the widget's placement) does not.
