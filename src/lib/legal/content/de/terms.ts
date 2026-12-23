import type { LegalDocument } from "@/lib/legal/types";

// H4.5: Nutzungsbedingungen für den kostenlosen Dienst, plus Abschnitte, die
// Platzhalter für eine kostenpflichtige Stufe sind, die es nicht gibt. Seit
// 2026-11-29 sagt der Monetarisierungs-Absatz, was heute stimmt: kostenlos,
// keine Werbung, keine Affiliate-Links, nur Spenden (Text von Nils
// freigegeben; docs/decisions.md). Die englische Datei nennt den Entwurf für
// den Tag des ersten Affiliate-Links.
const terms: LegalDocument = {
  title: "Nutzungsbedingungen",
  updated: "2026-12-23",
  intro: [
    "Fandex ist ein kostenloser Dienst, den eine Person, Nils Mlynarek, als kleines Unternehmen (InFlucx) betreibt. Diese Bedingungen sind bewusst einfach und ehrlich formuliert, kein Vorlagentext.",
  ],
  sections: [
    {
      heading: "Der Dienst",
      body: [
        "Fandex ist ein kostenloses Verzeichnis- und Geschmacks-Tracking-Tool für Filme, Serien, Spiele und Bücher. Es gibt derzeit keine Zahlungsfunktion, und nichts in der App verlangt aktuell Geld. Fandex wird von Nils Mlynarek unter InFlucx bereitgestellt (Anschrift und Kontakt siehe Impressum).",
      ],
    },
    {
      heading: "Ihr Konto",
      body: [
        "Sie legen kein Fandex-eigenes Passwort an. Sie melden sich mit einem Anbieterkonto an (Trakt, Google oder Discord); Fandex identifiziert Sie über diese Verknüpfung. Für die Sicherheit Ihres Anbieterkontos sind Sie selbst verantwortlich. Fandex verwaltet keine eigenen Zugangsdaten dazu.",
        // H4.10 (2026-08-02) — deutsche Entsprechung des EN-Absatzes; siehe dort
        // für die Begründung und die geprüfte Code-Grundlage.
        "Ihr Passwort geben Sie auf der Seite des Anbieters ein, Fandex bekommt es nie zu sehen.",
      ],
    },
    {
      heading: "Zulässige Nutzung",
      body: [
        "Nutzen Sie Fandex für seinen vorgesehenen Zweck: das Verfolgen und Entdecken von Medien. Versuchen Sie nicht, Ratenbegrenzungen zu umgehen, den Katalog in einem Umfang zu scrapen, der den Dienst für andere beeinträchtigt, oder die Anbieterintegrationen für etwas anderes als das Synchronisieren Ihrer eigenen Bibliothek und Bewertungen zu nutzen.",
      ],
    },
    {
      heading: "Ihre Inhalte",
      body: [
        "Bewertungen, Rezensionen sowie Bibliotheks- und Wunschlisteneinträge, die Sie in Fandex erstellen, gehören Ihnen. Sofern sie zusätzlich mit einem verknüpften Anbieter synchronisiert werden (z. B. eine an Ihr Trakt-Konto übertragene Bewertung), unterliegt diese Kopie den Bedingungen dieses Anbieters, nicht diesen hier. Fandex beansprucht keine Rechte an Ihren Inhalten und teilt Ihre Rezensionen nicht öffentlich in Ihrem Namen, außer im Rahmen dessen, was Sie bei einem verknüpften Anbieter konfiguriert haben.",
        "Wenn Sie über die Tags eines Titels abstimmen, darf Fandex mit dem Ergebnis die Tags ändern, die alle sehen.",
        "Trailer werden mit dem Player von YouTube abgespielt. Wenn Sie einen in Fandex ansehen, stimmen Sie den Nutzungsbedingungen von YouTube zu (https://www.youtube.com/t/terms).",
      ],
    },
    {
      heading: "Verfügbarkeit",
      body: [
        "Fandex wird von einer Person betrieben, ohne Verfügbarkeitszusage. Fandex wird „wie besehen“ bereitgestellt, ohne Verfügbarkeitsgarantie, und der Dienst kann jederzeit pausiert, geändert oder eingestellt werden. Sollte er dauerhaft abgeschaltet werden, ist der in der Datenschutzerklärung beschriebene Datenexport der Weg, Ihre eigenen Daten vorher mitzunehmen. Ihn anzufordern, solange der Dienst noch läuft, ist die richtige Vorgehensweise, falls dies eine Sorge ist.",
      ],
    },
    {
      heading: "Beendigung der Nutzung",
      body: [
        "Sie können die Nutzung von Fandex jederzeit beenden, indem Sie die App einfach nicht mehr verwenden, sich abmelden oder Ihr Konto samt allem, was Fandex über Sie speichert, dauerhaft löschen lassen. Die Kontolöschung ist unwiderruflich. Wie Sie sie anfordern und was genau gelöscht wird, ist in der Datenschutzerklärung beschrieben.",
        "Fandex kann den Zugang bei einem Verstoß gegen den obigen Abschnitt zur zulässigen Nutzung aussetzen oder beenden.",
      ],
    },
    {
      heading: "Haftung",
      body: [
        "Fandex wird kostenlos und ohne Gewähr bereitgestellt. Soweit gesetzlich zulässig, ist die Haftung für Schäden auf Vorsatz und grobe Fahrlässigkeit beschränkt; dies berührt nicht die Haftung für Schäden aus der Verletzung des Lebens, des Körpers oder der Gesundheit sowie sonstige nach deutschem Recht nicht beschränkbare Haftung.",
      ],
    },
    {
      heading: "Anwendbares Recht",
      body: [
        "Diese Bedingungen unterliegen dem Recht der Bundesrepublik Deutschland, unbeschadet zwingender verbraucherschutzrechtlicher Bestimmungen Ihres Wohnsitzstaates.",
      ],
    },
    {
      heading: "Künftige Monetarisierung (heute nicht aktiv)",
      body: [
        "Fandex ist kostenlos. Es gibt keine Werbung, keine Affiliate-Links und keine Zahlungsfunktion. Sie können Fandex mit einer freiwilligen Spende über die auf der Support-Seite verlinkte Seite unterstützen; eine Spende kauft nichts und ändert nichts in der App. Die nachfolgenden Abschnitte sind Platzhalter für eine mögliche spätere Stufe, etwa eine einmalige werbefreie Freischaltung oder eine kostenpflichtige Stufe. Ein solches Merkmal existiert heute nicht; die Abschnitte werden erst wirksam, wenn ein solches Angebot tatsächlich eingeführt und hier bekannt gegeben wird.",
        {
          list: [
            "Zahlungs- und Abonnementbedingungen: Preisgestaltung, Abrechnungszyklus und der genutzte Zahlungsdienstleister würden hier festgelegt, sobald (falls) ein kostenpflichtiges Merkmal eingeführt wird.",
            "Widerrufsrecht für digitale Inhalte: nach deutschem Recht (§ 356 Abs. 5 BGB) kann das übliche 14-tägige Widerrufsrecht bei Online-Käufen für digitale Inhalte vorzeitig erlöschen, sobald Sie der sofortigen Bereitstellung ausdrücklich zugestimmt und zur Kenntnis genommen haben, dass Sie dadurch Ihr Widerrufsrecht verlieren. Sollte je ein kostenpflichtiges digitales Merkmal eingeführt werden, würden der genaue Zustimmungsablauf und die Mechanik des Verzichts hier beschrieben, nicht unterstellt.",
            "Preisänderungsklausel: wie weit im Voraus Sie über eine Preisänderung informiert würden und was mit einem bestehenden Abonnement geschieht.",
          ],
        },
      ],
    },
  ],
};

export default terms;
