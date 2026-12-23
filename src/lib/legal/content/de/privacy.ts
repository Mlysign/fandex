import type { LegalDocument } from "@/lib/legal/types";

// H4.3: jede Tatsachenbehauptung hier muss aus diesem Repository ableitbar
// sein (eine Tabelle, ein Cookie, ein Anbieter, ein Konfigurationswert).
//
// Neu gefasst am 2026-10-10 für den Umzug zu Cloudflare (docs/app-plan.md).
// Woran jeder Abschnitt geprüft wurde, steht in der englischen Datei; beide
// Fassungen müssen Abschnitt für Abschnitt dasselbe sagen.
// ⚠️ Die 30 Tage für Sicherungen sind eine Lifecycle-Regel am R2-Bucket, kein
// Code. Entfällt die Regel, ist der Satz falsch.
const privacy: LegalDocument = {
  title: "Datenschutzerklärung",
  updated: "2026-12-23",
  intro: [
    "Fandex wird von einer Person betrieben, Nils Mlynarek, als kleines Unternehmen (InFlucx, Einzelunternehmen in Düsseldorf). Diese Erklärung ist bewusst einfach und exakt formuliert: Sie beschreibt genau, was die App speichert und warum, und ist kein Vorlagentext.",
    "Sie gilt für die Website fandex.org und für die Fandex-App für Android. Beide sind dieselbe App und funktionieren gleich.",
  ],
  sections: [
    {
      heading: "Verantwortlicher",
      body: [
        "Nils Mlynarek, handelnd unter InFlucx, erreichbar unter hello@fandex.org.",
        "Die vollständige ladungsfähige Anschrift des Verantwortlichen ist im Impressum veröffentlicht, das Bestandteil dieser Erklärung ist.",
      ],
    },
    {
      heading: "Welche Daten Fandex über Sie speichert",
      body: [
        "Sie können Fandex ohne Konto nutzen: Kalender, Suche und jede Titelseite funktionieren ohne Anmeldung, und es wird nichts über Sie gespeichert. Wenn Sie sich anmelden, fragt Fandex weder eine E-Mail-Adresse noch ein Passwort ab. Ihr Konto wird ausschließlich über das Anbieterkonto identifiziert, mit dem Sie sich anmelden. Konkret speichert die Datenbank:",
        {
          list: [
            "Konto: eine interne Konto-ID, den Erstellungszeitpunkt, den Tag Ihres letzten Besuchs, Ihr Land und Ihre Anzeige-Einstellungen, sofern Sie sie festlegen (welche Medientypen und Plattformen angezeigt werden sollen), sowie einen Zähler, mit dem Ihre Sitzungen beim Abmelden beendet werden.",
            "Anmelde-Anbieter: mit welchem Anbieter Sie sich angemeldet haben (Trakt, Google oder Discord), die Konto-ID und den Anzeigenamen dieses Anbieters für Sie sowie die URL Ihres Avatarbilds, falls der Anbieter eines liefert. Bei einem Google-Konto ist der Anzeigename der Name dieses Kontos und der Avatar dessen Profilbild. Bei einem Discord-Konto ist es Ihr Discord-Anzeigename (ohne einen solchen Ihr Benutzername) und Ihr Discord-Avatar. Die Server von Fandex speichern weder ein Passwort noch ein Zugriffstoken für Ihr Anbieterkonto.",
            "Verbundenes Steam-Konto: wenn ein Steam-Konto mit Ihrem verbunden ist, dessen Steam-Konto-ID (eine öffentliche Nummer, die Steam jedem Konto gibt) und dessen öffentlicher Profilname, sofern Steam einen liefert.",
            "Ihre Bibliothek und Wunschliste: welche Titel Sie als gesehen oder gespielt markiert haben, welche Sie sich wünschen, Ihre Bewertung und eine etwaige geschriebene Rezension, den Status jedes Eintrags sowie seine Herkunft (Trakt, Steam oder Fandex selbst).",
            "Episoden: welche Episoden einer Serie Sie als gesehen markiert haben.",
            "Ausgeblendete Titel: die Titel, die Fandex Ihnen nicht vorschlagen soll.",
            "Folgen: die Personen, Tags, Studios und Reihen, denen Sie folgen oder die Sie meiden wollen, mit dem damals angezeigten Namen und dem Zeitpunkt.",
            "Stimmen zu Tags: bei welchen Tags eines Titels Sie angegeben haben, dass sie passen oder nicht passen, und wann. Andere sehen nur, wie viele so oder so gestimmt haben, nie wer.",
          ],
        },
      ],
    },
    {
      heading: "Was auf Ihrem eigenen Gerät liegt",
      body: [
        "Fandex hält auf dem Gerät, auf dem Sie es nutzen, eine Arbeitskopie vor, damit die App schnell ist und ohne Verbindung funktioniert. Diese Kopie enthält den öffentlichen Katalog, Ihre eigenen Bibliothekseinträge, Ihre Fandex-Sitzung und, wenn Sie sich mit Trakt angemeldet haben, die Trakt-Zugriffstokens.",
        "Im Browser liegt sie im Speicher des Browsers für fandex.org. In der Android-App liegt sie im privaten Speicher der App; Sitzung und Tokens liegen im Schlüsselspeicher des Systems. Die Trakt-Tokens werden ausschließlich verwendet, um von Ihrem Gerät aus mit Trakt zu sprechen. Sie werden nie an die Server von Fandex gesendet, abgesehen von dem einen Moment der Anmeldung, der unten beschrieben ist.",
        "Wenn Sie sich mit Google oder Discord anmelden, merkt sich der Browser-Tab (in der Android-App die App selbst) einen einmaligen Zufallswert, solange Sie auf der Seite dieses Anbieters sind, damit seine Antwort der Anmeldung zugeordnet werden kann, die gefragt hat. Er wird gelöscht, sobald Sie zurückkommen, und verschwindet in jedem Fall, wenn der Tab geschlossen wird.",
        "In der Android-App werden Erinnerungen an Veröffentlichungen, die Sie einschalten, auf dem Telefon selbst geplant; kein Server versendet sie. Ein Letterboxd- oder IMDb-Export, den Sie importieren, wird auf dem Gerät gelesen, und nur die darin enthaltenen Titel und Bewertungen werden als Bibliothekseinträge gespeichert. Die Datei selbst wird nirgendwohin gesendet.",
        "Beim Abmelden werden die Sitzung, die Tokens und Ihre Bibliothekseinträge vom Gerät entfernt.",
      ],
    },
    {
      heading: "Was Fandex NICHT speichert",
      body: [
        "Keine E-Mail-Adresse, kein Name außer dem Anzeigenamen, den Ihr Anbieter liefert (bei einem Google-Konto ist das der Name des Kontos, bei einem Discord-Konto Ihr Discord-Anzeigename), keine Zahlungsdaten (Fandex hat derzeit keine Zahlungsfunktion), kein Anbieter-Passwort oder -Token auf den eigenen Servern und keine Analyse- oder Werbe-Kennungen Dritter. Fandex zählt zwar, wie es genutzt wird, tut dies aber selbst und ohne jede Identifizierung; siehe „Nutzungsstatistik“ weiter unten.",
      ],
    },
    {
      heading: "Cookies und Gerätespeicher",
      body: [
        "Fandex setzt ein Cookie: ein Sitzungscookie, damit Sie im Browser angemeldet bleiben. Es ist technisch notwendig und dient weder Tracking noch Werbung. Auch der oben beschriebene Gerätespeicher enthält nur, was die App zum Funktionieren braucht. Da all das für einen von Ihnen gewünschten Dienst unbedingt erforderlich ist, verlangt § 25 TDDDG hierfür kein Consent-Banner.",
        "Sollte Fandex jemals Analyse-, Werbe- oder Affiliate-Tracking-Cookies einführen, wird vorher ein Consent-Banner eingeführt, nicht nachträglich.",
      ],
    },
    {
      heading: "Nutzungsstatistik",
      body: [
        "Fandex zählt, wie stark es genutzt wird, damit der Betreiber erkennen kann, was funktioniert, was nicht, und ob sich der weitere Betrieb lohnt. Gezählt wird von Fandex selbst, in der eigenen Datenbank. Es gibt kein Google Analytics, keinen anderen Analysedienst Dritter, kein Tracking-Skript, keine Werbe-Kennung und kein Fingerprinting.",
        "Jede Zählung ist eine laufende Summe für einen Kalendertag, etwa „der Kalender wurde am 3. März 312-mal geöffnet“. Keine Zählung enthält eine Nutzer-ID, eine Geräte-ID, eine IP-Adresse oder eine Uhrzeit, die genauer wäre als der Tag, und keine hält ein einzelnes Ereignis fest. Aus ihnen lässt sich nicht ableiten, was eine einzelne Person getan hat.",
        "Auf der Website erhöht jede geöffnete Seite eine Zählung aus: dem Tag, der ART der Seite, ob die Person angemeldet war, sowie einer groben Kategorie für die Herkunft des Aufrufs (Suchmaschine, soziales Netzwerk, ein Link innerhalb von Fandex oder gar kein Verweis). Außerdem erhöht sie eine Zählung danach, ob der Browser angab, auf einem Smartphone, einem Tablet oder einem Computer zu laufen. Das wird aus der Beschreibung gelesen, die jeder Browser mit einer Anfrage mitschickt, und nur diese drei Wörter werden behalten, in einer eigenen Zählung für den Tag. „Art der Seite“ bedeutet ein Routen-Muster: Der Aufruf einer bestimmten Tag-, Personen- oder Titelseite wird nur als „eine Tag-Seite“, „eine Personenseite“ bzw. „eine Titelseite“ gezählt, niemals als die konkrete Seite, die Sie angesehen haben.",
        "Damit automatisierte Besucher nicht mitgezählt werden, wird eine Seite erst gezählt, nachdem Sie sie berührt, angeklickt, darauf getippt, die Maus bewegt oder mit dem Mausrad gescrollt haben, und nicht, wenn die Anfrage aus dem Netz eines Rechenzentrums oder Hosting-Anbieters kommt. Aus welchem Netz eine Anfrage kommt, wird beim Eingang gelesen und nicht gespeichert.",
        "Die Server von Fandex zählen außerdem von sich aus:",
        {
          list: [
            "wie viele Konten an jedem Tag und in jeder Woche aktiv waren. Ein Konto zählt als aktiv bei seiner ersten Anfrage des Tages, in dem Moment, in dem sein letzter Besuchstag vermerkt wird (siehe unten). Die Zählung hält fest, dass ein Konto aktiv war, nicht welches;",
            "von den in einer Woche aktiven Konten, wie viele sich in welcher früheren Kalenderwoche angemeldet haben, damit der Betreiber sieht, ob Menschen wiederkommen. Eine Anmeldewoche teilen alle, die sich in ihr angemeldet haben; sie identifiziert niemanden;",
            "neue Konten je Anmeldeweg (Trakt, Google oder Discord) und wie oft ein weiterer Anbieter, etwa Steam, mit einem bestehenden Konto verbunden wurde;",
            "wie viele Anfragen welcher Art die Server beantwortet haben (eine Suche, eine Titelseite, der Kalender, Ihre Bibliothek usw.);",
            "wie viele Anfragen fehlgeschlagen sind oder wegen zu vieler Zugriffe abgewiesen wurden.",
          ],
        },
        "Der Betreiber sieht außerdem einige Summen, die beim Öffnen der Admin-Seite aus dem berechnet werden, was die Konten ohnehin speichern: wie viele Konten Titel aus einer, zwei, drei oder vier Arten bewertet haben; je Anmeldewoche, wie viele neue Konten in ihrer ersten Woche fünf Titel bewertet haben; und wie viele Konten ihren ersten Titel einer Art hinzugefügt haben, von der sie vorher keinen hatten. Diese Summen werden nicht gespeichert.",
        "Der Betreiber kann auf der Admin-Seite außerdem ein einzelnes Konto öffnen. Es zeigt den Anzeigenamen des Kontos, das Land, die Anmeldeanbieter, wann es angelegt und zuletzt gesehen wurde, und was seine Bibliothek enthält: wie viele Titel jeder Art, die Bewertungen, die Follows und ausgeblendeten Titel, und welche Tags, Personen, Studios und Reihen unter den bewerteten Titeln am häufigsten vorkommen. Das dient dazu, zu verstehen, wie Fandex genutzt wird, und zu helfen, wenn jemand schreibt. Es wird aus dem gelesen, was das Konto ohnehin speichert, nur solange diese Seite offen ist, und durch das Ansehen wird nichts Neues gespeichert.",
        "Die Android-App zählt, wie sie genutzt wird, und übermittelt diese Zählungen an Fandex. Die Website tut das nicht; für sie gibt es die Seitenzählung oben. Die App darf nur die folgenden Zählungen senden, alles andere verwirft der Server:",
        {
          list: [
            "welche Bildschirme wie oft geöffnet wurden: Start, Suche, Entdecken, Kalender, Wunschliste, Bibliothek, eine Titelseite, Ihre Geschmacksübersicht, Einstellungen sowie eine Personen-, Tag-, Studio- oder Reihenseite;",
            "wie oft die „Why?“-Erklärung eines Fandex-Scores geöffnet wurde;",
            "wie oft ein Titel aus „Recommended for you“ geöffnet wurde, je Art (Film, Serie, Spiel, Buch);",
            "Erinnerungen an Veröffentlichungen: wie viele gesetzt wurden, wie viele eingetroffen sind und wie viele angetippt wurden;",
            "der erste Start: ob Sie die Auswahl der gewünschten Titelarten abgeschlossen haben und ob der erste Bewertungsschritt mit fünf Bewertungen endete oder übersprungen wurde;",
            "dass ein Listenimport (von Letterboxd oder IMDb) abgeschlossen wurde;",
            "wie lange der Besuch gedauert hat, als einer von vier Bereichen: unter 1 Minute, 1 bis 5 Minuten, 5 bis 15 Minuten oder über 15 Minuten;",
            "drei Tagesmarken: „die App wurde heute genutzt“, „eine Erinnerung ist gesetzt“ und „heute wurde ein Why? geöffnet“. Jede wird höchstens einmal am Tag je Telefon gesendet. Es gibt sie, weil die Zählungen keine Geräte-ID enthalten. Ohne sie sähe der Betreiber, dass „Why?“ 40-mal geöffnet wurde, aber nicht, ob von einer Person oder von vierzig. Eine Marke geteilt durch „die App wurde heute genutzt“ ergibt einen Anteil der Telefone, ohne dass ein Telefon bekannt wäre.",
          ],
        },
        "Wie die App sie sendet: Solange Sie die App nutzen, liegen die Zählungen im Arbeitsspeicher des Telefons. Wenn die App in den Hintergrund geht, werden sie als ein Paket gesendet und gelöscht. Höchstens 20 Pakete am Tag werden gesendet; ein Paket, das nicht ankommt, wird verworfen und nicht erneut gesendet. Ein Paket wird ohne das Anmelde-Token Ihres Kontos gesendet, ist also auch dann nicht mit Ihrem Konto verbunden, wenn Sie angemeldet sind, und es gibt keine Installations- oder Geräte-ID. Wie jede Anfrage macht es dem Server die IP-Adresse des Telefons sichtbar. Diese wird ausschließlich für die Rate-Begrenzung verwendet und nicht gespeichert. Der Server addiert ein Paket sofort zu den Tagessummen und bewahrt das Paket selbst nicht auf.",
        "Um diese Grenzen einzuhalten, speichert die App drei kleine Angaben auf dem Telefon: Ihre Wahl in den Einstellungen, wie viele Pakete sie heute gesendet hat, und an welchem Tag jede Tagesmarke zuletzt gesendet wurde. Über einzelne Bildschirme oder Handlungen wird nichts in den Speicher des Telefons geschrieben.",
        "Sie können die Zählungen in den Einstellungen der App unter „Share anonymous usage counts“ ausschalten. Sie sind eingeschaltet, bis Sie sie ausschalten. Beim Ausschalten wird verworfen, was im Arbeitsspeicher wartet, und von diesem Telefon wird nichts mehr gezählt oder gesendet.",
        "Rechtsgrundlage. Die gespeicherten Summen sind keine personenbezogenen Daten, weil sich keine von ihnen auf eine Person zurückführen lässt. Der Empfang eines Pakets oder der Vermerk, dass ein Konto aktiv war, berührt kurz personenbezogene Daten: die IP-Adresse der Anfrage oder welches Konto sie gestellt hat. Fandex tut das auf Grundlage seines berechtigten Interesses daran, zu wissen, wie der Dienst genutzt wird und ob er funktioniert (Art. 6 Abs. 1 lit. f DSGVO). Sie können jederzeit widersprechen; in der App tut der Schalter in den Einstellungen genau das. Auf der Website wird für die Seitenzählung nichts auf Ihrem Gerät gespeichert oder ausgelesen, und die Anfrage ist eine gewöhnliche, wie sie jede Seite stellt. In der App liegen die Zählungen und die drei kleinen Angaben oben nur für diese Messung auf dem Telefon. Fandex hält dies für eine minimale, anonyme Messung, die Sie jederzeit ausschalten können (§ 25 TDDDG).",
        "Für angemeldete Konten speichert Fandex den Tag, an dem das Konto zuletzt gesehen wurde, höchstens einmal pro Tag. So lässt sich erkennen, wie viele Konten noch genutzt werden. Dieses Datum liegt an Ihrem Konto und wird mit dessen Löschung entfernt.",
        "Für angemeldete Konten übermittelt die App außerdem etwa einmal täglich einige wenige Zählwerte dazu, wie gut der Fandex-Match zu Ihren eigenen Bewertungen passt: je Art von Titel (Filme, Serien, Spiele, Bücher), wie oft der Match einen, zwei oder drei Punkte über oder unter Ihrer Bewertung lag, und wie viele Titel mit dem jeweiligen Match-Label Sie mit 8 oder besser bewertet haben. Es sind ausschließlich Zählwerte. Sie nennen keinen Titel und enthalten keine Bewertung, sie liegen an Ihrem Konto, sind Teil Ihres Datenexports und werden mit der Löschung Ihres Kontos entfernt. Der Betreiber summiert sie über alle Konten, um zu prüfen, dass der Match noch bedeutet, was er aussagt; etwas anderes geschieht damit nicht.",
        "Welche Titel Fandex in seinen Katalog aufnimmt. Wenn die App oder die Website Ihnen eine Liste von Titeln zeigt, etwa Suchergebnisse, fragt sie die Server von Fandex, welche davon der Katalog schon enthält. Für einen Titel, den er noch nicht enthält, vermerkt der Server die Nummer des Titels bei seinem Anbieter (TMDB, IGDB, Open Library oder Hardcover) und den Tag. Ein Titel, der an zwei verschiedenen Tagen vermerkt wurde, wird in den Katalog aufgenommen. Wenn Sie angemeldet sind und die Seite einer Person oder eines Studios öffnen, werden die bekanntesten Titel dieser Seite sofort aufgenommen. Der Server prüft dafür nur, dass die Anfrage von einem angemeldeten Konto kommt, und speichert nicht, von welchem. Mit diesem Vermerk wird nichts weiter gespeichert: kein Konto, kein Gerät, keine IP-Adresse und auch nicht, wonach Sie gesucht haben. Ein Vermerk, zu dem kein zweiter Tag hinzukommt, wird nach 30 Tagen gelöscht. Wie die Summen oben lässt sich ein solcher Vermerk keiner Person zuordnen.",
      ],
    },
    {
      heading: "Anbieter, mit denen wir zusammenarbeiten, und was ihnen übermittelt wird",
      body: [
        "TMDB, IGDB, Open Library, Hardcover und Wikidata liefern die Informationen, die Fandex zu Filmen, Serien, Spielen und Büchern anzeigt (Titel, Cover, Beschreibungen, Genres, Personen). Keiner von ihnen erfährt etwas über Ihr Konto.",
        {
          list: [
            "TMDB (The Movie Database): Die Server von Fandex fragen TMDB nach Titeln. Zusätzlich fragt Ihr Gerät TMDB direkt, wenn Sie in der App suchen. TMDB erhält dann Ihren Suchbegriff und, wie jeder Server, den Sie kontaktieren, Ihre IP-Adresse.",
            "IGDB (Teil von Twitch): Spieleinformationen, ausschließlich von den Servern von Fandex abgefragt. IGDB erhält keinerlei individuelle Informationen über Sie.",
            "Open Library (betrieben vom Internet Archive): Buchinformationen, von den Servern von Fandex abgefragt. Zusätzlich fragt eine Personenseite für eine Autorin oder einen Autor Open Library direkt von Ihrem Gerät aus. Open Library erhält dann diesen Namen und, wie jeder Server, den Sie kontaktieren, Ihre IP-Adresse.",
            "Hardcover und Wikidata: Informationen zu Büchern, Reihen und Mitwirkenden an Spielen, ausschließlich von den Servern von Fandex abgefragt. Buchcover von Hardcover werden in den eigenen Speicher von Fandex kopiert, Ihr Gerät kontaktiert Hardcover also nie.",
            "Trakt: Wenn Sie sich mit Trakt anmelden, spricht die App auf Ihrem Gerät direkt mit Trakt. Sie liest Ihren Trakt-Verlauf, Ihre Bewertungen und Ihre Merkliste und sendet Ihre Bewertungen, Ihren Sehstatus und Änderungen an der Merkliste an Ihr Trakt-Konto. Die Server von Fandex kontaktieren Trakt einmal, bei der Anmeldung, um zu bestätigen, welches Trakt-Konto sich anmeldet. Das für diese eine Anfrage verwendete Token wird nicht aufbewahrt.",
            "Google: Wenn Sie sich für die Anmeldung mit Google entscheiden, verlässt Ihr Browser Fandex, öffnet die Anmeldeseite von Google und kehrt zurück. Bevor Sie diese Schaltfläche drücken, wird nichts an Google gesendet, und auf Fandex läuft kein Skript von Google. Google bestätigt Fandex anschließend drei Angaben: eine Konto-ID, den Namen Ihres Google-Kontos und dessen Profilbild. Fandex fragt Ihre E-Mail-Adresse nicht ab und erhält keinen Zugriff auf Inhalte Ihres Google-Kontos. Google erfährt, dass und wann Sie sich bei Fandex angemeldet haben. Die Server von Fandex senden Google nichts über Sie; sie laden lediglich die öffentlichen Schlüssel von Google, um die Echtheit der Bestätigung zu prüfen.",
            "Discord: Wenn Sie sich für die Anmeldung mit Discord entscheiden, verlässt Ihr Browser (in der Android-App ein Browserfenster) Fandex, öffnet die Anmeldeseite von Discord und kehrt zurück. Bevor Sie diese Schaltfläche drücken, wird nichts an Discord gesendet. Fandex fragt bei Discord nur ab, wer Sie sind (die Berechtigung, die Discord „identify“ nennt), nicht Ihre E-Mail-Adresse, Ihre Server oder Ihre Nachrichten. Discord übergibt Ihrem Browser dafür ein kurzlebiges Zugriffstoken. Die Server von Fandex verwenden es ein einziges Mal, um Discord zu fragen, zu welchem Konto es gehört und ob es für Fandex ausgestellt wurde, und verwerfen es danach. Fandex behält eine Konto-ID, Ihren Discord-Anzeigenamen und Ihren Avatar. Discord erfährt, dass und wann Sie sich bei Fandex angemeldet haben.",
            "Steam: Ein Steam-Konto können Sie in den Einstellungen verbinden, sobald Sie angemeldet sind; anmelden können Sie sich mit Steam nicht. Ihr Browser öffnet die Anmeldeseite von Steam und kehrt zurück, und Steam teilt Fandex Ihre Steam-Konto-ID mit, sonst nichts: kein Passwort, keine E-Mail-Adresse und kein Zugriffstoken. Die Server von Fandex fragen Steam danach einmal, ob die Antwort wirklich von Steam stammt, und einmal nach dem öffentlichen Profilnamen des Kontos. Sobald ein Steam-Konto mit Ihrem verbunden ist, fragen die Server von Fandex bei Steam, mit dem eigenen Steam-Schlüssel von Fandex und Ihrer Steam-Konto-ID, nach den Spielen, die Sie besitzen (mit Spielzeit und dem Zeitpunkt, zu dem Sie jedes zuletzt gespielt haben), und nach Ihrer Steam-Wunschliste, und geben die Antwort an Ihr Gerät weiter. Ihr Gerät speichert, welche Spiele Sie besitzen oder gespielt haben und welche auf Ihrer Wunschliste stehen, wie oben beschrieben. Steam wird nur gefragt, wenn Ihre Bibliothek abgeglichen wird, und nur, wenn die Spieldetails Ihres Steam-Profils öffentlich sind. Steam erhält eine Anfrage von den Servern von Fandex, nie von Ihnen, und nichts über Sie außer der Konto-ID, die Steam bereits kennt.",
            "Bilder: Poster, Cover und Artwork lädt Ihr Gerät direkt von den Bildservern von TMDB, IGDB, Open Library und, bei manchen Spielen, Steam. Bei einigen älteren Einträgen kommen sie noch von RAWG. Jeder von ihnen erhält beim Laden eines Bildes Ihre IP-Adresse, wie jede Website.",
            "Die Angaben, wo ein Titel gestreamt werden kann, liefert JustWatch über TMDB. Ihr Gerät kontaktiert JustWatch nur, wenn Sie einen seiner Links öffnen.",
            "Trailer: Eine Titelseite mit Trailer bindet den Player von YouTube ein. YouTube (Google) erhält Ihre IP-Adresse, wenn diese Seite lädt, und kann eigene Cookies setzen. Was YouTube damit tut, richtet sich nach der Datenschutzerklärung von Google.",
          ],
        },
        { rich: ["Die Datenschutzerklärung von Google, die für den Player von YouTube gilt: ", { href: "https://policies.google.com/privacy", label: "policies.google.com/privacy", external: true }, "."] },
        "Die meisten dieser Anbieter sitzen in den USA. Was das für Ihre Daten bedeutet, hängt davon ab, um welchen Anbieter es geht. Deshalb hier die Fälle einzeln statt einer pauschalen Aussage:",
        {
          list: [
            "Nur Kataloginformationen: Es verlassen keine personenbezogenen Daten die Server von Fandex. Eine Anfrage von Fandex an TMDB, IGDB, Open Library, Hardcover oder Wikidata enthält einen Titel oder eine ID und nichts über Sie.",
            "Anfragen, die Ihr eigenes Gerät stellt. Suchen bei TMDB, Autorenseiten bei Open Library, Bilder und Trailer gehen von Ihrem Gerät an den jeweiligen Anbieter, so wie beim Besuch seiner Website. Sie enthalten Ihre IP-Adresse und nichts aus Ihrem Fandex-Konto.",
            "Das Konto, mit dem Sie sich anmelden. Wenn Sie sich mit Trakt anmelden, gehen Daten an ein Konto, das Sie dort bereits besitzen, auf Ihre Veranlassung und nur solange Sie angemeldet bleiben. Diese Übermittlung erfolgt, weil Sie sie ausdrücklich veranlasst haben (Art. 49 Abs. 1 lit. a DSGVO); ab dem Eingang behandelt Trakt die Daten nach seiner eigenen Datenschutzerklärung, nicht nach dieser. Wenn Sie sich mit Google anmelden, übermittelt Fandex nichts an Google. Für diesen Schritt befinden Sie sich auf der Seite von Google selbst, wie bei jeder anderen Anmeldung bei Google; was Google dort erfasst, richtet sich nach der Datenschutzerklärung von Google. Wenn Sie sich mit Discord anmelden, senden die Server von Fandex eine einzige Anfrage an Discord, mit dem Zugriffstoken, das Discord Ihrem Browser gegeben hat, um zu erfragen, wem das Konto gehört. Diese Anfrage erfolgt, weil Sie die Anmeldung mit Discord veranlasst haben (Art. 49 Abs. 1 lit. a DSGVO), sie enthält sonst nichts über Sie, und Discord behandelt sie nach seiner eigenen Datenschutzerklärung. Wenn Sie Steam verbinden, senden die Server von Fandex Steam Ihre Steam-Konto-ID, die Steam bereits kennt, weil Sie die Verbindung veranlasst haben (Art. 49 Abs. 1 lit. a DSGVO).",
            "Der Anbieter, der Daten im Auftrag von Fandex verarbeitet. Das ist Cloudflare: Cloudflare liefert die Website aus, betreibt die Datenbank und ihre Sicherungen und stellt das Postfach hello@fandex.org zu. Die Datenbank und die Sicherungen liegen in der Europäischen Union. Cloudflare sitzt in den USA, und seine Mitarbeitenden können auf das zugreifen, was es für uns hostet; das gilt als Übermittlung. Cloudflare ist daher nach dem EU-US Data Privacy Framework selbstzertifiziert und verpflichtet sich zusätzlich auf die Standardvertragsklauseln der Europäischen Kommission für den Fall, dass diese Zertifizierung entfällt. Stand August 2026. Zertifizierungen können widerrufen werden, dies wird daher nachgeprüft und nicht unterstellt.",
          ],
        },
        "Cloudflare verarbeitet diese Daten im Rahmen des Betriebs des Dienstes und nicht zu eigenen Zwecken. Um eine Seite auszuliefern, sieht Cloudflare zwangsläufig Ihre IP-Adresse, und es führt für einige Tage kurzlebige technische Protokolle über Anfragen (die angefragte Adresse, die Uhrzeit und Angaben wie das Land, aus dem die Anfrage kam).",
      ],
    },
    {
      heading: "Wie lange wir Daten speichern",
      body: [
        "Ihre Kontodaten werden gespeichert, solange Ihr Konto besteht. Wird ein Konto gelöscht, werden alle Tabellen mit Bezug zu Ihnen in einem Schritt gelöscht.",
        "Ihre Stimmen werden mit dem Konto gelöscht und nicht mehr mitgezählt. Ein Tag, den Stimmen bei einem Titel bereits ergänzt oder entfernt haben, kann so bleiben; er enthält nichts über Sie.",
        "Die Datenbank wird zur Notfallwiederherstellung auf zwei Wegen gesichert: Cloudflare kann sie auf jeden Zeitpunkt der letzten 7 Tage zurücksetzen, und jede Nacht wird eine Kopie in einen Sicherungsspeicher in der Europäischen Union geschrieben und 30 Tage aufbewahrt. Nach einer Kontolöschung können Sicherungen, die vorher entstanden sind, daher bis zu 30 Tage lang noch den Zustand vor der Löschung enthalten, rein als Nebeneffekt dieses Sicherungszyklus und nicht als aktive Aufbewahrung gelöschter Daten.",
      ],
    },
    {
      heading: "Rechtsgrundlagen",
      body: [
        {
          list: [
            "Ihr Konto, Ihre Bibliothek, Bewertungen, Episoden, ausgeblendeten Titel, Folgen, Stimmen zu Tags, Ihr Land und Ihre Anzeige-Einstellungen sowie die Anmelde- und Steam-Daten oben: zur Bereitstellung des Dienstes, für den Sie sich angemeldet haben (Art. 6 Abs. 1 lit. b DSGVO).",
            "Der Abgleich mit Trakt oder Steam: weil Sie ihn durch das Verbinden dieses Kontos veranlasst haben (Art. 6 Abs. 1 lit. b DSGVO).",
            "Der letzte Besuchstag, die Nutzungszählungen, die Match-Zählwerte, die Rate-Begrenzung und die kurzlebigen technischen Protokolle: das berechtigte Interesse von Fandex, den Dienst sicher zu betreiben und zu wissen, ob er funktioniert (Art. 6 Abs. 1 lit. f DSGVO).",
            "Das Ansehen eines einzelnen Kontos durch den Betreiber, wie unter „Nutzungsstatistik“ beschrieben: das berechtigte Interesse von Fandex, zu verstehen, wie der Dienst genutzt wird, und die Menschen zu unterstützen, die ihn nutzen (Art. 6 Abs. 1 lit. f DSGVO).",
            "Aufzeichnungen, die ein Unternehmen gesetzlich aufbewahren muss, falls solche Ihre Daten je betreffen: Art. 6 Abs. 1 lit. c DSGVO.",
          ],
        },
        "Sie haben das Recht, jeder Verarbeitung auf Grundlage eines berechtigten Interesses jederzeit aus Gründen, die sich aus Ihrer besonderen Situation ergeben, zu widersprechen (Art. 21 DSGVO). Schreiben Sie an hello@fandex.org. Für die Nutzungszählungen der App wirkt der Schalter in den Einstellungen sofort.",
      ],
    },
    {
      heading: "Ihre Rechte",
      body: [
        "Nach der DSGVO haben Sie das Recht auf Auskunft über die zu Ihnen gespeicherten Daten, auf Berichtigung, Löschung, Einschränkung oder Widerspruch gegen die Verarbeitung sowie auf Datenübertragbarkeit.",
        {
          list: [
            "Ihre Daten exportieren: Drücken Sie in den Einstellungen unter „Your data“ auf „Download“. Sie erhalten eine JSON-Datei mit allem, was die App über Sie speichert, eigenständig lesbar ohne Kenntnis der internen Struktur der App. Auf der Website wird sie als Datei gespeichert; in der Android-App wählen Sie selbst, wohin sie geht.",
            "Ihr Konto löschen: Drücken Sie in den Einstellungen auf „Delete“ und bestätigen Sie mit der Eingabe DELETE. Jede Tabelle mit Bezug zu Ihnen wird auf einmal gelöscht. Dies ist unwiderruflich; es gibt kein Rückgängigmachen.",
          ],
        },
        "Wenn Sie sich nicht mehr anmelden können, schreiben Sie für beides stattdessen an hello@fandex.org. Sie werden gebeten nachzuweisen, dass das Konto Ihres ist, bevor etwas versendet oder gelöscht wird, und es antwortet ein Mensch.",
        "Für alles Weitere, etwa Berichtigung, Einschränkung oder Widerspruch, kontaktieren Sie hello@fandex.org.",
        "Sie haben zudem das Recht, sich bei einer Datenschutzaufsichtsbehörde zu beschweren. Nach Art. 77 DSGVO können Sie sich an die Behörde des EU- oder EWR-Staates wenden, in dem Sie wohnen, in dem Sie arbeiten oder in dem der mutmaßliche Verstoß stattgefunden hat. Es muss keine deutsche Behörde sein, auch wenn der Verantwortliche von Fandex in Deutschland ansässig ist.",
      ],
    },
    {
      heading: "Änderungen dieser Erklärung",
      body: [
        "Dies ist ein lebendes Dokument für ein Projekt, das selbst noch im Aufbau ist; siehe dazu das Datum „Zuletzt aktualisiert“ oben auf der Seite. Wesentliche Änderungen (z. B. ein neuer Anbieter, Analyse-Funktionen oder eine Zahlungsfunktion) aktualisieren dieses Datum.",
      ],
    },
  ],
};

export default privacy;
