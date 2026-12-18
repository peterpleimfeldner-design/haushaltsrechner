/**
 * Hilfethemen (Teil 3, B8). Entwurf der Texte von Agent 3G; Schliff mit `klartext` (Lehrtexte) in Phase 4,
 * Abnahme durch Peter. `tour_schritt` ist die `id` des Schritts, bei dem „Zeig es mir“ die Tour startet.
 */
export interface HilfeThema {
  id: string;
  titel: string;
  absaetze: readonly string[];
  tour_schritt: string;
}

export const HILFE_THEMEN: readonly HilfeThema[] = [
  {
    id: 'beleg-eintragen',
    titel: 'Beleg eintragen',
    absaetze: [
      'Tippe unten in der Mitte auf das Plus. Es öffnet sich ein Blatt zum Eintragen.',
      'Tippe den Betrag wie auf einem Taschenrechner. Für 18,60 € tippst du 1, 8, Komma, 6, 0. Für glatte Beträge brauchst du kein Komma.',
      'Wähle dann Händler und Kategorie und tippe auf „Speichern“. Der Eintrag ist sofort im Buch.',
    ],
    tour_schritt: 'plus',
  },
  {
    id: 'beleg-fotografieren',
    titel: 'Beleg fotografieren',
    absaetze: [
      'Statt zu tippen kannst du den Beleg fotografieren. Die App liest Händler, Betrag und Datum aus.',
      'Was sie nicht sicher lesen konnte, markiert sie mit „Bitte prüfen“. Schau dir diese Felder an, bevor du speicherst.',
      'Halte den Beleg ganz ins Bild. Die Summe unten muss lesbar sein. Das Foto bleibt beim Eintrag gespeichert.',
    ],
    tour_schritt: 'foto',
  },
  {
    id: 'vorschlaege',
    titel: 'Vorschläge und Vorlagen',
    absaetze: [
      'Wenn du bei „Händler“ die ersten Buchstaben tippst, schlägt die App vor, was ihr schon eingetragen habt.',
      'Wählst du einen Vorschlag, setzt die App Kategorie, Aufteilung und Zahlungsart vom letzten Mal ein. Du kannst jeden Wert noch ändern.',
      'Was ihr oft kauft, steht ganz oben als Vorlage, zum Beispiel „Bäckerei 4,80 €“. Ein Tipp darauf füllt alles aus.',
    ],
    tour_schritt: 'haendler',
  },
  {
    id: 'aufteilen',
    titel: 'Aufteilen',
    absaetze: [
      'Bei jedem Eintrag legst du fest, wer welchen Anteil trägt: halbe-halbe, ein Drittel zu zwei Dritteln oder nur eine Person.',
      'Der Balken zeigt die Anteile in euren Farben, darunter stehen die Beträge in Euro.',
      'Mit „Eigener Wert“ gibst du einen Anteil in Prozent oder in Euro ein. Die App merkt sich, wie ihr in einer Kategorie zuletzt geteilt habt.',
    ],
    tour_schritt: 'teilung',
  },
  {
    id: 'bezahlt-mit',
    titel: 'Bezahlt mit (Pluxee, bar)',
    absaetze: [
      'Unter „Bezahlt mit“ wählst du, ob du vom Konto, bar oder mit einem Pluxee-Gutschein bezahlt hast.',
      'Für die Abrechnung zählt nur, wer bezahlt hat. Die Zahlungsart hilft euch beim Durchgehen des Kontos, weil Bar- und Pluxee-Zahlungen dort nicht stehen.',
      'In der Auswertung kannst du nach der Zahlungsart filtern, zum Beispiel nur Pluxee.',
    ],
    tour_schritt: 'zahlungsart',
  },
  {
    id: 'schon-erfasst',
    titel: 'Schon erfasst?',
    absaetze: [
      'Wenn ihr euer Konto durchgeht, öffnest du „Prüfen“ und tippst einen Betrag aus dem Konto ein.',
      'Die App zeigt sofort, ob es diesen Betrag schon gibt. Fehlt er, trägst du ihn mit einem Tipp nach.',
      'Mit „bis heute geprüft“ merkst du dir, wie weit du das Konto durchgegangen bist. Beim nächsten Mal fängst du dort an.',
    ],
    tour_schritt: 'betrag',
  },
  {
    id: 'doppelte',
    titel: 'Doppelte Einträge',
    absaetze: [
      'Manchmal tragen beide denselben Einkauf ein. Deshalb prüft die App beim Speichern, ob es den gleichen Betrag in der Woche davor oder danach schon gibt.',
      'Findet sie einen, zeigt sie ihn dir mit Händler, Datum und wer ihn eingetragen hat. Du entscheidest dann, ob du trotzdem speicherst.',
      'Ein doppelter Eintrag würde die Abrechnung verfälschen, weil derselbe Betrag zweimal zählt.',
    ],
    tour_schritt: 'duplikat',
  },
  {
    id: 'abrechnen',
    titel: 'Abrechnen',
    absaetze: [
      'Auf der Startseite siehst du jederzeit, wer gerade etwas bekommt und wer zahlt.',
      'In der Abrechnung steht, wer wem wie viel überweist. Mit „Abrechnung abschließen“ werden alle offenen Einträge bis zu diesem Tag erledigt.',
      'Danach lassen sich Betrag, Datum und Teilung dieser Einträge nicht mehr ändern. Frühere Abrechnungen bleiben zum Nachsehen gespeichert.',
      'Nach dem Abschluss wählt ihr: „Überwiesen“ stellt den Stand auf null. „In den nächsten Monat mitnehmen“ lässt den Betrag offen. Er zählt dann im Stand mit und kommt zur nächsten Abrechnung dazu.',
    ],
    tour_schritt: 'ergebnis',
  },
  {
    id: 'auswertung',
    titel: 'Auswertung und Filter',
    absaetze: [
      'In der Auswertung siehst du, wofür ihr Geld ausgebt. Oben wählst du den Zeitraum, zum Beispiel einen Monat oder ein Jahr.',
      'Mit „+ Filter“ schränkst du ein, etwa auf Lebensmittel oder auf Pluxee. Mit dem Stern speicherst du einen Filter für später.',
      'Darunter steht, ob ihr mehr oder weniger ausgebt als im Zeitraum davor. Tippe auf einen Balken oder eine Kategorie, um mehr zu sehen.',
    ],
    tour_schritt: 'filter',
  },
  {
    id: 'wiederkehrend',
    titel: 'Wiederkehrende Ausgaben',
    absaetze: [
      'Ausgaben, die jeden Monat gleich kommen, wie die Stromrechnung, legst du einmal unter „Mehr → Wiederkehrend“ an.',
      'Die App trägt sie am fälligen Tag selbst ein und sagt euch Bescheid. Sie zählen dann zum Stand auf der Startseite wie jeder andere Eintrag.',
      'Ändert sich der Betrag, änderst du die Vorlage. Schon eingetragene Monate bleiben, wie sie sind.',
    ],
    tour_schritt: 'saldo',
  },
  {
    id: 'ohne-netz',
    titel: 'Ohne Netz',
    absaetze: [
      'Du kannst auch ohne Netz eintragen, zum Beispiel im Keller eines Supermarkts. Oben steht dann „Kein Netz“.',
      'Deine Einträge bleiben am Handy und werden gesendet, sobald wieder Netz da ist. Bis dahin steht oben, wie viele noch warten.',
      'Fotos von Belegen werden erst mit Netz gelesen. Den Betrag kannst du vorher selbst eintippen.',
    ],
    tour_schritt: 'speichern',
  },
  {
    id: 'aussehen',
    titel: 'Aussehen',
    absaetze: [
      'Unter „Mehr → Darstellung“ wählst du eines von vier Aussehen und ob die App hell, dunkel oder wie das Handy erscheint.',
      'Die Wahl gilt nur für dieses Handy. Die andere Person sieht ihr eigenes Aussehen.',
      'Wenn dich Bewegungen stören, schaltest du sie dort aus.',
    ],
    tour_schritt: 'themen',
  },
  {
    id: 'zusatzfunktionen',
    titel: 'Budget, Anlässe, Rückblick',
    absaetze: [
      'Unter „Mehr → Zusatzfunktionen“ schaltet ihr weitere Hilfen ein oder aus, zum Beispiel ein Budget, Anlässe wie „Urlaub“ oder den Monatsrückblick.',
      'Die Schalter gelten für euch beide. Ausschalten blendet eine Funktion nur aus und löscht nichts.',
      'Was sie zeigen, findest du in der Auswertung und auf der Startseite.',
    ],
    tour_schritt: 'filter',
  },
  {
    id: 'anlaesse',
    titel: 'Anlässe (Urlaub, Feste)',
    absaetze: [
      'Ein Anlass fasst Einträge zusammen, die zusammengehören, zum Beispiel „Urlaub Kärnten 2026“: Hotel, Tanken und Restaurant stehen dann in einer Summe.',
      'Beim Eintragen findest du das Feld „Anlass“ unter „Mehr Angaben“. Hat ein Anlass ein Von und ein Bis, schlägt die App ihn bei neuen Einträgen in diesem Zeitraum vor.',
      'Unter „Mehr → Anlässe“ siehst du je Anlass die Summe, die Kategorien und wer bezahlt hat. In der Auswertung kannst du nach einem Anlass filtern.',
    ],
    tour_schritt: 'filter',
  },
  {
    id: 'erfolge',
    titel: 'Erfolge und Wunschliste',
    absaetze: [
      'Unter „Mehr → Erfolge“ seht ihr eure Serie: Sie wächst mit jedem Monat, den ihr pünktlich abschließt. Dazu kommen Abzeichen, zum Beispiel für 50 eingetragene Belege.',
      'Jede Person führt eine Wunschliste mit kleinen Wünschen, etwa „Ausschlafen am Sonntag“. Wer ein Abzeichen bekommt, wählt einen Wunsch von der eigenen Liste, und die andere Person erfüllt ihn.',
      'Ist der Wunsch erfüllt, tippt die beschenkte Person bei „Erfolge“ auf „Eingelöst“. Die Abzeichen und die Wünsche schaltet ihr unter „Mehr → Zusatzfunktionen“ ein oder aus.',
    ],
    tour_schritt: 'ergebnis',
  },
  {
    id: 'anmeldung',
    titel: 'Anmeldung und Sicherheit',
    absaetze: [
      'Du meldest dich einmal mit Google an. Danach bleibt dieses Handy 30 Tage angemeldet, und jede Benutzung verlängert das.',
      'Die Anmeldung bei Google selbst gilt nur eine Stunde. Deshalb merkt sich die App die Anmeldung selbst.',
      'Wer das entsperrte Handy hat, kann die App öffnen. Geht ein Handy verloren, tippt die andere Person auf „Auf allen Geräten abmelden“.',
    ],
    tour_schritt: 'willkommen',
  },
];

/** Thema zu jedem Bildschirm (für „?“). Längster passender Pfad gewinnt. */
const THEMA_JE_PFAD: readonly [string, string][] = [
  ['/erfassen', 'beleg-eintragen'],
  ['/eintrag', 'beleg-eintragen'],
  ['/eintraege', 'doppelte'],
  ['/pruefen', 'schon-erfasst'],
  ['/abrechnung', 'abrechnen'],
  ['/auswertung', 'auswertung'],
  ['/export', 'auswertung'],
  ['/mehr/darstellung', 'aussehen'],
  ['/mehr/wiederkehrend', 'wiederkehrend'],
  ['/mehr/zusatzfunktionen', 'zusatzfunktionen'],
  ['/anlaesse', 'anlaesse'],
  ['/anlass', 'anlaesse'],
  ['/erfolge', 'erfolge'],
  ['/wunschliste', 'erfolge'],
  ['/budgets', 'zusatzfunktionen'],
  ['/rueckblicke', 'zusatzfunktionen'],
  ['/rueckblick', 'zusatzfunktionen'],
  ['/fixkosten', 'wiederkehrend'],
  ['/mehr', 'zusatzfunktionen'],
  ['/anmelden', 'anmeldung'],
  ['/', 'abrechnen'],
];

/** Ältere Verweise der Bildschirme (`#/hilfe/erfassen`, `#/hilfe/export`) zeigen auf das passende Thema. */
const THEMA_ALIAS: Readonly<Record<string, string>> = {
  erfassen: 'beleg-eintragen',
  eintrag: 'beleg-eintragen',
  export: 'auswertung',
  pruefen: 'schon-erfasst',
  abrechnung: 'abrechnen',
};

export function findeThema(id: string): HilfeThema | undefined {
  const echt = THEMA_ALIAS[id] ?? id;
  return HILFE_THEMEN.find((t) => t.id === echt);
}

/** Hilfethema für den Bildschirm `pfad`. */
export function themaFuerPfad(pfad: string): HilfeThema {
  const treffer = THEMA_JE_PFAD.filter(([p]) => p === '/' ? pfad === '/' : pfad === p || pfad.startsWith(`${p}/`)).sort((a, b) => b[0].length - a[0].length)[0];
  return findeThema(treffer?.[1] ?? 'beleg-eintragen')!;
}
