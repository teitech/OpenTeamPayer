/**
 * Inhalte der Seite „Anleitung“. Bei jeder Änderung an Funktionen oder Abläufen der App hier mitpflegen
 * (und GUIDE_UPDATED anpassen), damit die Anleitung aktuell bleibt.
 * staff = nur für Admin und Kassenwart sichtbar.
 */
export const GUIDE_UPDATED = "2026-12-22";

/** Abschnitte für die Rolle, ohne ausgeschaltete Module. */
export function visibleGuide(staff: boolean, features: Record<Feature, boolean>): GuideSection[] {
  const on = (f?: Feature) => !f || features[f];
  return GUIDE.filter((s) => (staff || !s.staff) && on(s.feature))
    .map((s) => ({ ...s, items: s.items.filter((i) => on(i.feature)) }))
    .filter((s) => s.items.length > 0);
}

import type { Feature } from "./settings";

export type GuideItem = { title: string; text: string[]; keywords?: string; feature?: Feature };
export type GuideSection = { id: string; title: string; icon: string; staff?: boolean; feature?: Feature; items: GuideItem[] };

export const GUIDE: GuideSection[] = [
  {
    id: "start", title: "Erste Schritte", icon: "🚀",
    items: [
      { title: "Anmelden", keywords: "login einloggen passwort vorläufig willkommen", text: [
        "Du meldest dich mit deiner E-Mail-Adresse und deinem Passwort an. Dein Konto legt Admin oder Kassenwart an, selbst registrieren kann man sich nicht.",
        "Zum Start bekommst du eine Willkommens-Mail mit einem vorläufigen Passwort. Es gilt 7 Tage. Beim ersten Anmelden legst du ein eigenes Passwort mit mindestens 12 Zeichen fest. Am einfachsten ist ein kurzer Satz aus mehreren Wörtern, Sonderzeichen sind nicht nötig. Eine Anzeige zeigt dir beim Tippen, ob es stark genug ist. Namen, deine E-Mail-Adresse, „OpenTeamPayer“ und häufige Passwörter werden abgelehnt.",
      ] },
      { title: "Passwort vergessen", keywords: "reset zurücksetzen link", text: [
        "Auf der Anmeldeseite auf „Passwort vergessen?“ tippen und die E-Mail-Adresse eingeben. Du bekommst einen Link, der eine Stunde gültig ist und nur einmal funktioniert. Nach 5 Fehlversuchen beim Anmelden ist für 15 Minuten Pause.",
        "Alternativ können Admin oder Kassenwart dein Passwort zurücksetzen. Du bekommst dann ein neues vorläufiges Passwort per Mail.",
      ] },
      { title: "Zwei-Faktor-Anmeldung", keywords: "2fa zwei faktor authenticator app code handy sicherheit wiederherstellungscode totp", text: [
        "Mit der Zwei-Faktor-Anmeldung brauchst du beim Anmelden zusätzlich zum Passwort einen 6-stelligen Code aus einer App auf deinem Handy (z. B. Google Authenticator, Microsoft Authenticator, Aegis oder 1Password). Für Teammitglieder ist sie freiwillig, für Admin und Kassenwart Pflicht.",
        "Einschalten: „Mein Konto“ → „Zwei-Faktor-Anmeldung“ → „Einrichtung starten“, den QR-Code mit der App scannen und den Code eingeben. Danach bekommst du 10 Wiederherstellungscodes. Bewahre sie sicher auf: Jeder funktioniert einmal, falls das Handy nicht zur Hand ist.",
        "Handy verloren und keine Codes mehr? Dann kann ein Admin die Zwei-Faktor-Anmeldung für dich zurücksetzen. Du richtest sie danach neu ein.",
      ] },
      { title: "Angemeldete Geräte", keywords: "sitzung abmelden überall gerät handy fremd", text: [
        "Unter „Mein Konto“ siehst du, auf welchen Geräten du angemeldet bist, und kannst einzelne oder alle anderen abmelden. Nach einem Passwortwechsel sind alle anderen Geräte automatisch abgemeldet.",
        "Bei wichtigen Änderungen an deinem Konto (Passwort, Zwei-Faktor-Anmeldung, E-Mail-Adresse) bekommst du zur Sicherheit eine Mail.",
      ] },
      { title: "Menü und Navigation", keywords: "menü navigation seitenleiste leiste unten mehr abmelden handy", text: [
        "Am Computer steht das Menü links, am Handy unten. Der Bereich, in dem du gerade bist, ist farbig markiert. Admin und Kassenwart finden ihre Funktionen unter „Verwaltung“. Diese Anleitung findest du im Menü unter „Anleitung“, am Handy unter „Mehr“.",
        "Am Handy liegen die wichtigsten Punkte direkt in der Leiste, alles andere (auch Design und Abmelden) unter „Mehr“.",
      ] },
      { title: "Helles oder dunkles Design", keywords: "dark mode hell dunkel theme farbe", text: [
        "Oben rechts schaltest du mit dem Knopf „Design“ zwischen dunkel, hell und der Einstellung deines Geräts um.",
      ] },
      { title: "Rollen", keywords: "admin kassenwart teammitglied rechte", text: [
        "Teammitglied: sieht das eigene Konto, den Kassenstand, die Ausgaben, die Termine und das Team.",
        "Kassenwart: verwaltet zusätzlich Mitglieder, Buchungen, Kasse, Zahlungsmodelle, Termine und Mail-Vorlagen.",
        "Admin: darf alles, was der Kassenwart darf, und vergibt außerdem die Rollen, ändert die Einstellungen und sieht das Protokoll.",
      ] },
    ],
  },
  {
    id: "uebersicht", title: "Übersicht", icon: "🏠",
    items: [
      { title: "Was zeigt die Übersicht?", keywords: "startseite dashboard kassenstand verzug", text: [
        "Die nächsten Termine mit deiner Antwort, den Kassenstand der Teamkasse, dein eigenes Konto mit der nächsten Fälligkeit, den Kassenverlauf als Diagramm, die Ausgaben der Kasse und deine letzten Buchungen.",
        "Der Kassenstand ist das Bargeld in der Kasse. Offene Beträge der Mitglieder zählen nicht dazu.",
      ] },
      { title: "Ausgaben der Kasse", keywords: "ausgabenliste einkauf rechnung wofür", text: [
        "Die Liste zeigt, wofür Geld ausgegeben wurde, ohne Namen. Auch Rechnungen, die einem Mitglied gutgeschrieben wurden, stehen dort.",
      ] },
      { title: "Bekanntmachung", feature: "messages", keywords: "hinweis info banner", text: [
        "Wenn Admin oder Kassenwart einen Hinweis für alle hinterlegt haben, steht er oben auf der Übersicht, bis er abläuft oder entfernt wird.",
      ] },
    ],
  },
  {
    id: "konto", title: "Mein Konto und Zahlungen", icon: "💶",
    items: [
      { title: "Wie lese ich mein Konto?", keywords: "offen guthaben ausgeglichen plus minus saldo", text: [
        "„offen“ heißt, du musst noch zahlen. „Guthaben“ heißt, du hast mehr gezahlt oder gutgeschrieben bekommen, als fällig war. „ausgeglichen“ heißt, es ist nichts offen.",
        "In der Buchungsliste gilt: Plus = noch zu zahlen, Minus = bezahlt oder gutgeschrieben. Guthaben wird mit der nächsten Forderung verrechnet.",
      ] },
      { title: "Wie zahle ich?", keywords: "bar bezahlen einzahlen bestätigt quittung", text: [
        "Du zahlst bar an den Kassenwart (oder Admin). Er bestätigt den Eingang in der App. Du bekommst eine Mail, und in deinem Konto steht „Bestätigt am … durch …“.",
        "Teilzahlungen und Mehrzahlungen sind möglich.",
      ] },
      { title: "Fälligkeit und Erinnerungen", keywords: "fällig beitrag monatlich vierteljährlich halbjährlich jährlich pausiert mail verzug mahnung", text: [
        "Dein Beitrag richtet sich nach deinem Zahlungsmodell und deiner Fälligkeit (monatlich, vierteljährlich, halbjährlich, jährlich oder pausiert). Am Fälligkeitstag bucht die App die Forderung automatisch und schickt dir eine Mail.",
        "Wer nach der Kulanzzeit (standardmäßig 7 Tage, der Admin kann sie in den Einstellungen ändern) noch nicht gezahlt hat, gilt als in Verzug und bekommt etwa wöchentlich eine Erinnerung. Bei „pausiert“ gibt es keine Forderungen und keine Erinnerungen.",
      ] },
      { title: "Rechnung einreichen", keywords: "beleg einkauf gutschrift erstattung auslagen", text: [
        "Hast du etwas für das Team aus eigener Tasche bezahlt, gib die Rechnung dem Kassenwart. Er schreibt dir den Betrag gut. Dein offener Betrag sinkt, oder du bekommst Guthaben.",
        "Der Kassenwart kann dir den Betrag auch sofort bar erstatten. Dann bleibt dein Konto unverändert.",
      ] },
      { title: "Buchungsliste", keywords: "historie filter ältere storno storniert", text: [
        "Zuerst siehst du die neuesten Buchungen. Mit „Ältere Buchungen anzeigen“ klappst du den Rest auf. Über die Filterknöpfe zeigst du nur Zahlungen, Forderungen oder Gutschriften.",
        "Buchungen werden nie gelöscht. Eine falsche Buchung wird storniert und bleibt durchgestrichen mit Begründung sichtbar.",
      ] },
      { title: "E-Mail-Adresse oder Passwort ändern", keywords: "mailadresse ändern bestätigen", text: [
        "Unter „Mein Konto“ änderst du dein Passwort und deine E-Mail-Adresse. Für eine neue Adresse gibst du zur Sicherheit dein aktuelles Passwort ein. Du bekommst dann eine Mail an die neue Adresse. Erst wenn du den Link öffnest und „Jetzt bestätigen“ klickst, gilt sie. An die alte Adresse geht zur Sicherheit ein Hinweis, auch wenn Admin oder Kassenwart die Adresse ändern. Beim Ändern des Passworts gibst du dein bisheriges Passwort ein; danach bist du auf allen anderen Geräten abgemeldet.",
        "Name und Geschlecht ändert ein Admin für dich.",
      ] },
    ],
  },
  {
    id: "termine", title: "Termine", icon: "📅", feature: "events",
    items: [
      { title: "Zu- oder absagen", keywords: "anmelden frühstück komme brötchen anzahl kommentar", text: [
        "Auf der Seite „Termine“ wählst du bei jedem Termin „Ich komme“ oder „Ich komme nicht“. Bei einer Zusage gibst du die Anzahl an, standardmäßig „Brötchen“ (die Bezeichnung und die Höchstzahl stellt der Admin ein, die Abfrage kann auch ganz ausgeschaltet sein). Ein kurzer Kommentar ist möglich.",
        "Alle sehen, wer zugesagt, abgesagt oder noch nicht geantwortet hat. Die Antworten werden einen Tag nach dem Termin gelöscht, es bleibt nur die Zahl.",
      ] },
      { title: "Anmeldeschluss", keywords: "frist zu spät gesperrt deadline ändern", text: [
        "Hat ein Termin einen Anmeldeschluss, kannst du deine Antwort nur bis dahin ändern. Danach tragen Admin oder Kassenwart dich auf Wunsch ein, oder sie verlängern den Anmeldeschluss für diesen Termin.",
      ] },
      { title: "Einkäufer", keywords: "einkauf einkaufen übernehmen brötchen holen", text: [
        "Im Bereich „Einkauf“ trägst du dich als Einkäufer ein oder wieder aus. Fehlt noch ein Einkäufer, weist die Übersicht darauf hin.",
        "Als Einkäufer siehst du auf der Übersicht, wie viele Zusagen und Portionen (z. B. Brötchen) gebraucht werden.",
      ] },
      { title: "Erinnerung und Absage", keywords: "erinnerungsmail abschalten fällt aus feiertag", text: [
        "Am Morgen des Vortags bekommst du eine Mail, wenn du noch nicht geantwortet hast. Das schaltest du unter „Mein Konto“ ab.",
        "Fällt ein Termin aus, steht der Grund am Termin. Wer zugesagt hatte oder einkaufen wollte, bekommt eine Mail.",
      ] },
    ],
  },
  {
    id: "ranking", title: "Ranking", icon: "☕", feature: "ranking",
    items: [
      { title: "Wie bekomme ich Punkte?", keywords: "punkte kaffeetassen einkauf bonus gewinner belohnung", text: [
        "Für jeden Einkauf zu einem Termin gibt es 1 Punkt. Wer erst am Vortag oder am Tag selbst als Erster einspringt, bekommt 2 Punkte.",
        "Ein Einkauf zählt erst, wenn ihn eine andere Person (Admin oder Kassenwart) bestätigt hat. Am Jahresende halten Admin oder Kassenwart die ersten drei als Gewinner fest, das neue Jahr beginnt bei 0.",
      ] },
    ],
  },
  {
    id: "team", title: "Team und Nachricht", icon: "👥",
    items: [
      { title: "Teamliste", keywords: "mitglieder verzug symbol icon datenschutz", text: [
        "Du siehst Name, E-Mail und Rolle aller Mitglieder. Ein Symbol zeigt, wer in Zahlungsverzug ist. Beträge oder Tage anderer Mitglieder siehst du nicht.",
      ] },
      { title: "Nachricht senden", feature: "messages", keywords: "kontakt fehler idee beschwerde mail admin", text: [
        "Unter „Nachricht“ schreibst du an Admin und/oder Kassenwart, zum Beispiel einen Fehler, eine Idee oder eine Korrektur. Auf Wunsch geht eine Kopie an dich. Pro Stunde sind 5 Nachrichten möglich.",
      ] },
    ],
  },
  {
    id: "buchen", title: "Buchen (Admin/Kassenwart)", icon: "🧾", staff: true,
    items: [
      { title: "Grundregeln", keywords: "vier augen storno kassenstand bargeld", text: [
        "Gebucht wird auf der Seite des Mitglieds (Mitglieder → Name antippen). Im Kopf stehen Kontostand und nächste Fälligkeit.",
        "Vier-Augen-Prinzip: Buchungen auf dem eigenen Konto macht immer eine andere Person.",
        "Der Kassenstand zeigt das Bargeld in der Kasse. Er ändert sich nur, wenn wirklich Bargeld hinein- oder hinausgeht.",
      ] },
      { title: "Zahlungseingang bestätigen", keywords: "bar erhalten einzahlung zahlung", text: [
        "Für bar erhaltenes Geld. Der offene Betrag ist vorbelegt und lässt sich ändern. Das Konto des Mitglieds sinkt, der Kassenstand steigt. Das Mitglied bekommt eine Quittungs-Mail (vorangekreuzt, lässt sich abwählen).",
      ] },
      { title: "Rechnung gutschreiben", keywords: "gutschrift beleg einkauf auslagen sofort bar erstatten", text: [
        "Für eine Rechnung, die das Mitglied aus eigener Tasche bezahlt hat. Das Konto des Mitglieds sinkt, der Kassenstand bleibt unverändert. Die Rechnung erscheint in der Ausgabenliste. Eigene Rechnungen schreibt dir ein anderer Admin oder Kassenwart gut.",
        "Mit dem Haken „sofort bar erstatten“ gibst du dem Mitglied das Geld gleich aus der Kasse: Das Konto bleibt unverändert, der Kassenstand sinkt. Nur dann geht optional eine Quittungs-Mail raus.",
      ] },
      { title: "Auszahlung und Vorschuss", feature: "payout", keywords: "auszahlen guthaben leihe leihen rückzahlung 100", text: [
        "Auszahlung: zahlt vorhandenes Guthaben bar aus. Das Konto wird belastet, der Kassenstand sinkt. Eine Quittungs-Mail an das Mitglied ist vorangekreuzt und lässt sich abwählen.",
        "Vorschuss (Leihe): darf das Guthaben übersteigen, höchstens 100 € pro Buchung, mit Rückzahlungsdatum (vorbelegt: 14 Tage). Bis zum Rückzahlungsdatum plus Kulanzzeit gilt das Mitglied nicht als in Verzug.",
        "Die Bemerkung ist für alle in der Ausgabenliste sichtbar, bitte ohne Namen schreiben.",
      ] },
      { title: "Belasten", keywords: "belastung schulden altlast forderung manuell", text: [
        "Erhöht nur den offenen Betrag des Mitglieds, zum Beispiel für Altschulden oder eine Sammelbestellung. Der Kassenstand ändert sich erst, wenn gezahlt wird.",
      ] },
      { title: "Stornieren", keywords: "storno fehler rückgängig korrigieren falsch gebucht", text: [
        "In der Buchungsliste des Mitglieds bei der Buchung „Stornieren“ wählen und eine Begründung angeben. Eine dazugehörige Kassenbuchung wird automatisch mit zurückgenommen. Danach buchst du richtig neu.",
      ] },
      { title: "Kasse", keywords: "kassenbuch anfangsbestand spende einkauf kassensturz", text: [
        "Unter „Kasse“ buchst du Einzahlungen und Ausgaben ohne Mitglied, zum Beispiel Anfangsbestand, Einkauf oder Spende. Die Bemerkung ist Pflicht. Beim Kassensturz muss das gezählte Bargeld zum Kassenstand passen.",
      ] },
    ],
  },
  {
    id: "verwalten", title: "Verwalten (Admin/Kassenwart)", icon: "⚙️", staff: true,
    items: [
      { title: "Einstellungen (nur Admin)", keywords: "portionen brötchen anzahl bezeichnung module ein ausschalten footer fußzeile kulanztage 2fa pflicht ranking termine nachricht auszahlung", text: [
        "Unter „Einstellungen“ schaltest du Module ein oder aus: Termine & Einkauf, Ranking, Nachricht & Bekanntmachung, Auszahlung & Vorschuss. Ausgeschaltete Module verschwinden aus Menü, Seiten und Anleitung, die Daten bleiben erhalten. Das Ranking geht nur zusammen mit den Terminen.",
        "Außerdem stellst du dort ein, ob die Zwei-Faktor-Anmeldung für Admin und Kassenwart Pflicht ist, wie viele Kulanztage nach der Fälligkeit gelten und welcher Text unten auf jeder Seite steht. Dort wählst du auch das Bundesland: Termine an einem gesetzlichen Feiertag werden markiert.",
        "Unter „Portionen bei Terminen“ legst du fest, ob bei der Zusage eine Anzahl abgefragt wird (z. B. Brötchen), wie das heißt (z. B. „Stück Kuchen“), welche Zahl vorgewählt ist und was das Maximum pro Person ist. Ausgeschaltet gibt es nur „Ich komme“ oder „Ich komme nicht“.",
      ] },
      { title: "Protokoll (nur Admin)", keywords: "protokoll audit log nachvollziehen wer hat rolle storno", text: [
        "Unter „Protokoll“ steht, wer wann Mitglieder angelegt, Rollen geändert, Passwörter oder die Zwei-Faktor-Anmeldung zurückgesetzt oder Buchungen storniert hat. Die Einträge lassen sich nicht ändern oder löschen.",
      ] },
      { title: "Zwei-Faktor-Anmeldung zurücksetzen (nur Admin)", keywords: "2fa handy verloren zurücksetzen code", text: [
        "Auf der Mitgliedsseite unter „Zugang“ steht, ob die Zwei-Faktor-Anmeldung an ist. Ein Admin kann sie für eine andere Person zurücksetzen, z. B. bei verlorenem Handy, nie für sich selbst. Die Person wird abgemeldet und per Mail informiert.",
      ] },
      { title: "Mitglied anlegen und ändern", keywords: "neu anlegen stammdaten zahlungsmodell fälligkeit startdatum rolle", text: [
        "Unter „Mitglieder“ legst du ein Mitglied mit Name, E-Mail, Geschlecht, Zahlungsmodell und Fälligkeit an. Es bekommt eine Willkommens-Mail mit vorläufigem Passwort.",
        "Auf der Mitgliedsseite änderst du unter „Stammdaten & Zahlungsmodell“ Modell und Fälligkeit. Rollen vergibt nur ein Admin.",
      ] },
      { title: "Passwort eines Mitglieds zurücksetzen", keywords: "reset zurücksetzen vorläufiges passwort vergessen mail neu", text: [
        "Auf der Mitgliedsseite unter „Zugang“ auf „Passwort zurücksetzen“ klicken. Das Mitglied bekommt per Mail ein neues vorläufiges Passwort (7 Tage gültig), das alte gilt sofort nicht mehr.",
        "Nach dem Klick erscheint eine grüne Bestätigung mit Uhrzeit. Solange das Mitglied noch kein eigenes Passwort festgelegt hat, steht dort außerdem, wann das vorläufige Passwort verschickt wurde. Innerhalb von 2 Minuten lässt sich nicht noch einmal auslösen, damit nicht versehentlich mehrere Passwörter verschickt werden.",
      ] },
      { title: "Mitglied entfernen", keywords: "löschen deaktivieren anonymisieren dsgvo austritt", text: [
        "Unter „Zugang“ auf der Mitgliedsseite. Ohne Buchungen wird das Mitglied gelöscht, sonst deaktiviert: Login und Mails enden, die Buchungen bleiben für das Kassenbuch. Ein Admin kann Name und E-Mail danach anonymisieren.",
      ] },
      { title: "Zahlungsmodelle", keywords: "meister azubi praktikant beitrag preis sonderpreis", text: [
        "Ein Modell hat einen Monatsbeitrag. Der fällige Betrag ist Monatsbeitrag × Monate der Fälligkeit, oder ein Sonderpreis pro Zahlung. Änderungen gelten nur für künftige Fälligkeiten. Ein Modell lässt sich nur löschen, wenn ihm niemand zugeordnet ist.",
      ] },
      { title: "Termine verwalten", feature: "events", keywords: "termin anlegen wiederkehrend serie absagen anmeldeschluss ändern verlängern", text: [
        "Unter Termine → „Termine verwalten“ legst du einzelne oder wöchentlich wiederkehrende Termine an, mit Uhrzeit, Notiz und Standard-Anmeldeschluss in Stunden vor Beginn.",
        "Anmeldeschluss nachträglich ändern: auf der Seite „Termine“ beim Termin unter „Anmeldeschluss ändern“. Das geht auch, wenn der Schluss schon vorbei ist (0 oder leer = offen bis zum Beginn). Es wird keine Mail verschickt.",
        "Für ein anderes Mitglied eintragen und Termin absagen geht ebenfalls direkt beim Termin.",
      ] },
      { title: "Rundmail an alle", keywords: "rundmail massenmail alle mitglieder anschreiben ankündigung neue adresse domain umzug", text: [
        "Unter „Rundmail“ schreibst du einmal Betreff und Text, und die App schickt die Mail an alle aktiven Mitglieder, zum Beispiel bei einer neuen Adresse der App. Jede Person bekommt sie einzeln mit persönlicher Anrede, niemand sieht die Adressen der anderen. Antworten gehen an dich.",
        "Du siehst vorab eine Vorschau. Gesendet wird erst, wenn du den Haken setzt, dass die Mail jetzt an alle gehen soll. Das lässt sich nicht zurücknehmen. Platzhalter sind {Vorname}, {Nachname} und {Absender}, die Anrede und der Gruß mit deinem Namen kommen automatisch dazu.",
        "Der Admin erreicht alle aktiven Mitglieder, der Kassenwart alle aktiven Teammitglieder und sich selbst. Nach einer Rundmail ist 10 Minuten Pause, damit nichts doppelt ankommt. Jede Rundmail steht im Protokoll, ohne Text und Namen.",
      ] },
      { title: "Mail-Vorlagen und Mails senden", keywords: "vorlage platzhalter erinnerung zahlungserinnerung", text: [
        "Unter „Mail-Vorlagen“ legst du Texte mit Platzhaltern an (zum Beispiel Anrede, Vorname, offener Betrag). Auf der Mitgliedsseite sendest du sie unter „Mail an … senden“ mit Vorschau.",
      ] },
      { title: "Bekanntmachung", feature: "messages", keywords: "hinweis alle ablaufdatum", text: [
        "Unter „Bekanntmachung“ hinterlegst du einen Hinweis für alle mit Ablaufdatum. Er erscheint oben auf der Übersicht und lässt sich jederzeit entfernen.",
      ] },
      { title: "Ranking pflegen", feature: "ranking", keywords: "einkauf bestätigen punkte korrigieren jahr abschließen belohnung", text: [
        "Im Ranking bestätigst du Einkäufe anderer, trägst die Belohnung ein, korrigierst Punkte (mit Begründung) und schließt das Jahr ab. Das dürfen Admin und Kassenwart. Eigene Punkte oder Einkäufe ändert und bestätigt immer eine andere Person.",
      ] },
    ],
  },
];
