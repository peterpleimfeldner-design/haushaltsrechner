/** Texte von B7 „Mehr“ (Teil 3, 3.8, 3.10 B7, 3.13), geprüft mit `klartext`. In der App heißt das Theme „Aussehen“. */
export const TEXT = {
  titel: 'Mehr',
  vorfuehrung: 'Das geht in der Vorführung nicht.',
  fehler: 'Das hat nicht geklappt. Bitte noch einmal versuchen.',
  ungueltig: 'Eine Angabe passt nicht. Bitte prüfen.',
  gespeichert: 'Gespeichert.',
  offlineGespeichert: 'Gespeichert. Die Änderung wird gesendet, sobald du Netz hast.',
  brauchtNetz: 'Dazu brauchst du Netz.',
  laedt: 'Wird geladen',

  // Übersicht
  kategorien: 'Kategorien',
  zahlungsarten: 'Zahlungsarten',
  wiederkehrend: 'Wiederkehrende Ausgaben',
  filter: 'Gespeicherte Filter',
  abrechnungen: 'Abrechnungen',
  export: 'Daten speichern',
  exportSatz: 'Als Excel oder CSV',
  nichtGesendet: 'Nicht gesendet',
  aussehen: 'Aussehen',
  aussehenSatz: 'Farben, hell oder dunkel, Bewegung',
  avatare: 'Avatare',
  zusatz: 'Zusatzfunktionen',
  zusatzSatz: 'Budget, Anlässe, Rückblick und mehr',
  hilfe: 'Hilfe',
  hilfeSatz: 'Tour, Hilfethemen, Tipps',
  beispieldaten: 'Beispieldaten ansehen',
  beispieldatenSatz: 'Alles mit erfundenen Daten ausprobieren. Eure Einträge bleiben unberührt.',
  ueber: 'Über die App',
  abmelden: 'Abmelden',
  ueberallAbmelden: 'Auf allen Geräten abmelden',

  // Abmelden
  abmeldenFrage: 'Abmelden?',
  abmeldenSatz: 'Die Daten auf diesem Handy werden gelöscht. Im Haushaltsbuch bei Google bleiben alle Einträge erhalten.',
  abmeldenWartet: (n: number) =>
    n === 1
      ? 'Eine Änderung ist noch nicht gesendet. Sie geht beim Abmelden verloren.'
      : `${n} Änderungen sind noch nicht gesendet. Sie gehen beim Abmelden verloren.`,
  ueberallFrage: 'Auf allen Geräten abmelden?',
  ueberallSatz:
    'Alle Handys werden abgemeldet, auch dieses. Danach meldet ihr euch neu mit Google an. Das hilft, wenn ein Handy verloren gegangen ist.',
  ueberallLaeuft: 'Alle Geräte werden abgemeldet.',
  ueberallFehler: 'Das Abmelden hat nicht geklappt. Bitte mit Netz noch einmal versuchen.',
  abbrechen: 'Abbrechen',

  // Kategorien und Zahlungsarten
  neueKategorie: 'Neue Kategorie',
  neueZahlungsart: 'Neue Zahlungsart',
  kategorienSatz: 'Die Reihenfolge gilt auch beim Erfassen. Abgeschaltete Kategorien bleiben an alten Einträgen stehen.',
  zahlungsartenSatz:
    'Trage hier ein, womit ihr bezahlt, zum Beispiel Gutscheine vom Arbeitgeber. In der Auswertung seht ihr dann, wie viel ihr womit bezahlt habt.',
  zahlungsartenFuss: 'Für die Abrechnung zählt nur, wer bezahlt hat. Die Zahlungsart ändert keinen Betrag.',
  bleibtAn: 'Lässt sich nicht abschalten.',
  abgeschaltetKategorie: 'Nicht mehr verwendet. Alte Einträge behalten sie.',
  abgeschaltetZahlungsart: 'Nicht mehr verwendet. Alte Einträge behalten sie.',
  eintraegeImJahr: (n: number) => (n === 1 ? 'Ein Eintrag in diesem Jahr' : `${n} Einträge in diesem Jahr`),
  verwenden: 'Verwenden',
  nachOben: 'Nach oben',
  nachUnten: 'Nach unten',
  name: 'Name',
  symbol: 'Symbol',
  speichern: 'Speichern',
  bearbeiten: 'Bearbeiten',
  nameLeer: 'Bitte einen Namen eintragen.',
  nameLang: 'Der Name darf höchstens 30 Zeichen haben.',
  nameDoppelt: 'Diesen Namen gibt es schon.',
  leerStamm: 'Noch nichts eingetragen.',

  // Wiederkehrend
  wiederkehrendLeer:
    'Trage Ausgaben ein, die regelmäßig gleich hoch sind, zum Beispiel den Strom. Die App trägt sie dann von selbst ein.',
  neueVorlage: 'Neue wiederkehrende Ausgabe',
  vorlageBearbeiten: 'Wiederkehrende Ausgabe',
  haendler: 'Wofür oder bei wem',
  betrag: 'Betrag',
  kategorie: 'Kategorie',
  bezahltVon: 'Bezahlt von',
  teilung: 'Aufteilung',
  wieOft: 'Wie oft',
  amTag: 'Am Tag',
  ab: 'Ab',
  bis: 'Bis (freiwillig)',
  bezahltMit: 'Bezahlt mit',
  aktiv: 'Eintragen',
  aktivSatz: 'Aus: Die App trägt diese Ausgabe nicht mehr ein.',
  pausiert: 'pausiert',
  betragFehlt: 'Bitte einen Betrag über 0 eintragen, zum Beispiel 89,00.',
  datumFehlt: 'Bitte ein Datum wählen.',
  bisVorAb: '„Bis“ liegt vor „Ab“.',
  haendlerFehlt: 'Bitte eintragen, wofür die Ausgabe ist.',

  // Filter
  filterLeer: 'Noch keine gespeicherten Filter. In der Auswertung tippst du auf den Stern, um einen Filter zu speichern.',
  umbenennen: 'Umbenennen',
  loeschen: 'Löschen',
  filterGeloescht: 'Filter gelöscht.',
  rueckgaengig: 'Rückgängig',

  // Nicht gesendet
  nichtGesendetLeer: 'Alles ist gesendet.',
  nichtGesendetSatz: 'Diese Änderungen hat das Haushaltsbuch nicht angenommen. Sie liegen nur auf diesem Handy.',
  nochmalSenden: 'Noch einmal senden',
  verwerfen: 'Verwerfen',
  meineFassung: 'Meine Fassung',
  andereFassung: 'Fassung des anderen',
  verworfen: 'Verworfen.',

  // Darstellung
  modus: 'Hell oder dunkel',
  modusHandy: 'Wie das Handy',
  modusHell: 'Hell',
  modusDunkel: 'Dunkel',
  bewegung: 'Bewegung reduzieren',
  bewegungSatz: 'Schaltet Übergänge, das Hochzählen und das Vibrieren ab.',
  bewegungHandy: 'Am Handy ist „Bewegung reduzieren“ eingeschaltet. Die App hält sich daran.',
  seilzug: 'Stand als Seilzug zeigen',
  seilzugSatz: 'Aus: Satz, Betrag und Anteile ohne Seilzug.',
  geraet: 'Alles hier gilt nur für dieses Handy.',

  // Avatare
  avatareSatz: 'Gilt auf allen Geräten. Ihr dürft beide Avatare ändern.',
  initialen: 'Initialen',

  // Zusatzfunktionen
  zusatzSatzLang: 'Gilt für euch beide. Ausschalten blendet nur aus, es wird nichts gelöscht.',
  richtwerteFehlen: 'Die Richtwerte liegen noch nicht vor.',
  erinnerungZeit: 'Tag und Uhrzeit',
  erinnerungTag: 'Am Tag des Monats',
  erinnerungUhr: 'Um',

  // Über
  fassung: 'Fassung',
  eintraegeAmHandy: 'Einträge auf diesem Handy',
  wartendAmHandy: 'Noch nicht gesendet',
  quelleVorfuehrung: 'Gerade läuft die Vorführung mit erfundenen Daten.',
  neuLaden: 'Alles neu laden',
  neuLadenSatz: 'Holt alle Einträge neu aus dem Haushaltsbuch. Das geht nur, wenn nichts mehr auf das Senden wartet.',
  neuLadenWartet: 'Erst senden, dann neu laden: Es wartet noch etwas.',
  neuGeladen: 'Alles ist neu geladen.',
  datenschutz: 'Eure Daten liegen in eurer eigenen Google-Tabelle. Die App gibt sie an niemanden weiter.',
} as const;

/** Zusatzfunktionen mit Satz (Teil 3, 3.13; Mockup „Zusatzfunktionen“). */
export const ZUSATZ_ZEILEN = [
  { schluessel: 'funktion_budget', name: 'Budget', satz: 'Ein Gesamtbudget und Budgets für einzelne Kategorien.' },
  { schluessel: 'funktion_anlaesse', name: 'Anlässe', satz: 'Ausgaben für Urlaub, Feste und Projekte zusammenfassen.' },
  { schluessel: 'funktion_rueckblick', name: 'Monatsrückblick', satz: 'Am Monatsanfang eine Übersicht über den letzten Monat.' },
  { schluessel: 'erinnerung_kalender', name: 'Erinnerung im Kalender', satz: '', unter: 'funktion_rueckblick' },
  { schluessel: 'funktion_fixkosten', name: 'Fixkosten', satz: 'Was die wiederkehrenden Ausgaben im Jahr ausmachen.' },
  { schluessel: 'funktion_sparpotenzial', name: 'Sparpotenzial', satz: 'Höchstens ein Hinweis im Monat, ab 6 Monaten Daten.' },
  { schluessel: 'richtwerte', name: 'Vergleich mit Haushalten in Österreich', satz: 'Richtwert-Linie in Verlauf und Kategorie.', unter: 'funktion_sparpotenzial' },
  { schluessel: 'funktion_erfolge', name: 'Erfolge', satz: 'Serie, gemeinsame Ziele und Abzeichen.' },
  {
    schluessel: 'funktion_belohnungen',
    name: 'Aufmerksamkeiten',
    satz: 'Wer ein Abzeichen bekommt, wählt einen Wunsch von der eigenen Liste. Der andere erfüllt ihn.',
    unter: 'funktion_erfolge',
  },
] as const;

/** „Am 3. des Monats um 18 Uhr, mit offenem Betrag.“ */
export function erinnerungSatz(tag: string, uhr: string): string {
  return `Am ${tag}. des Monats um ${uhr} Uhr, mit offenem Betrag.`;
}

/** Intervalle für wiederkehrende Ausgaben (Teil 3, B7). */
export const INTERVALL_NAMEN: Record<1 | 2 | 3 | 6 | 12, string> = {
  1: 'monatlich',
  2: 'alle 2 Monate',
  3: 'vierteljährlich',
  6: 'halbjährlich',
  12: 'jährlich',
};
