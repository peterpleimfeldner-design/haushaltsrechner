/**
 * Gemeinsame Datentypen für App und Server (Vertrag, Teil 1).
 * Nach Welle 0 ändert nur die Koordination diese Datei.
 *
 * Grundregeln (Teil 1, 1.1): Geld in ganzen Cent, Kalendertage als Text `JJJJ-MM-TT`,
 * Zeitpunkte als ISO-Text in UTC, Personen heißen `A` und `B`.
 */

// ───────────────────────── Grundtypen ─────────────────────────

/** `A` = erste E-Mail in `ERLAUBT` (Peter), `B` = zweite (Sabine). Namen kommen vom Server. */
export type Person = 'A' | 'B';

/** Kalendertag in Wien, `JJJJ-MM-TT`. */
export type Datum = string;

/** Monat, `JJJJ-MM`. */
export type Monat = string;

/** Zeitpunkt, ISO 8601 in UTC, z. B. `2026-12-17T09:12:33Z`. */
export type Zeitpunkt = string;

/** Ganze Cent. */
export type Cent = number;

/** `V` = Verhältnis (Teile), `B` = fester Betrag (Cent je Person). */
export type TeilArt = 'V' | 'B';

/** Herkunft eines Eintrags. */
export type Quelle = 'hand' | 'foto' | 'nachtrag' | 'wiederkehrend' | 'korrektur';

export const PERSONEN: readonly Person[] = ['A', 'B'] as const;

/** Die andere Person. */
export type Partner<P extends Person> = P extends 'A' ? 'B' : 'A';

/** Anzeigenamen der beiden Personen (aus der Skript-Eigenschaft `NAMEN`). */
export interface Namen {
  A: string;
  B: string;
}

// ───────────────────────── Einträge ─────────────────────────

/**
 * Die Felder, die der Client beim Speichern schickt (`eintrag_speichern`, Teil 1, 1.6).
 * Anteile, Versionen und Protokollfelder setzt der Server.
 */
export interface EintragEingabe {
  id: string;
  datum: Datum;
  /** ≠ 0, −9 999 999 … 9 999 999; negativ = Gutschrift oder Storno. */
  betrag_cent: Cent;
  /** ≤ 80 Zeichen, leer erlaubt. */
  haendler: string;
  kategorie_id: string;
  bezahlt_von: Person;
  teil_art: TeilArt;
  /** Bei `V`: Teile von A; bei `B`: Cent von A (ohne Vorzeichen). */
  teil_a: number;
  /** Bei `V`: Teile von B; bei `B`: Cent von B (ohne Vorzeichen). */
  teil_b: number;
  /** Fehlt das Feld, setzt der Server `konto`. */
  zahlungsart_id?: string;
  /** ≤ 40 Zeichen, leer = kein Anlass. */
  anlass: string;
  /** ≤ 200 Zeichen. */
  notiz: string;
  /** Drive-ID des Fotos, leer = kein Foto. */
  beleg_datei_id: string;
  quelle: Quelle;
  kein_duplikat: boolean;
}

/** Ein Eintrag, wie ihn der Server liefert (Blatt `Einträge`, alle Spalten außer `letzte_op_id`). */
export interface Eintrag extends Omit<EintragEingabe, 'zahlungsart_id'> {
  zahlungsart_id: string;
  /** Vom Server berechnet; `anteil_a_cent + anteil_b_cent = betrag_cent`. */
  anteil_a_cent: Cent;
  anteil_b_cent: Cent;
  /** Vorlage, aus der der Eintrag stammt; leer sonst. */
  wiederkehrend_id: string;
  /** ID des Eintrags, den dieser storniert oder ersetzt; leer sonst. */
  korrektur_zu: string;
  /** Leer = offen, sonst abgerechnet und gesperrt. */
  abrechnung_id: string;
  geloescht: boolean;
  erfasst_von: Person;
  erfasst_am: Zeitpunkt;
  geaendert_von: Person;
  geaendert_am: Zeitpunkt;
  /** Ab 1, jede Änderung erhöht sie (Konflikterkennung). */
  version: number;
  rev: number;
}

/** Felder, die an einem abgerechneten Eintrag noch änderbar sind (Teil 1, 1.6). */
export const AENDERBAR_NACH_ABRECHNUNG = ['haendler', 'kategorie_id', 'notiz', 'zahlungsart_id', 'anlass', 'beleg_datei_id'] as const;

// ───────────────────────── Stammdaten ─────────────────────────

export interface Kategorie {
  id: string;
  /** ≤ 30 Zeichen, eindeutig unter den aktiven (ohne Groß/Klein). */
  name: string;
  /** Name eines Symbols aus der festen Symbolliste. */
  symbol: string;
  reihenfolge: number;
  aktiv: boolean;
  geaendert_am: Zeitpunkt;
  rev: number;
}

/** Was der Client bei `kategorien_speichern` schickt. */
export type KategorieEingabe = Pick<Kategorie, 'id' | 'name' | 'symbol' | 'reihenfolge' | 'aktiv'>;

export interface Zahlungsart {
  id: string;
  name: string;
  symbol: string;
  reihenfolge: number;
  aktiv: boolean;
  geaendert_am: Zeitpunkt;
  rev: number;
}

export type ZahlungsartEingabe = Pick<Zahlungsart, 'id' | 'name' | 'symbol' | 'reihenfolge' | 'aktiv'>;

/** Feste IDs der Startlisten. */
export const KATEGORIE_SONSTIGES = 'sonstiges';
export const ZAHLUNGSART_KONTO = 'konto';

/** Startliste der Kategorien (Teil 1, 1.2): ID, Name, Symbol. */
export const START_KATEGORIEN: readonly { id: string; name: string; symbol: string }[] = [
  { id: 'lebensmittel', name: 'Lebensmittel', symbol: 'korb' },
  { id: 'drogerie', name: 'Drogerie', symbol: 'flasche' },
  { id: 'apotheke', name: 'Apotheke', symbol: 'kreuz' },
  { id: 'garten', name: 'Garten', symbol: 'blatt' },
  { id: 'haushalt', name: 'Haushalt', symbol: 'haus' },
  { id: 'strom', name: 'Strom/Energie', symbol: 'blitz' },
  { id: 'tanken', name: 'Tanken', symbol: 'zapfsaeule' },
  { id: 'restaurant', name: 'Restaurant', symbol: 'besteck' },
  { id: 'urlaub', name: 'Hotel/Urlaub', symbol: 'koffer' },
  { id: 'geschenke', name: 'Geschenke', symbol: 'geschenk' },
  { id: 'sonstiges', name: 'Sonstiges', symbol: 'punkt' },
];

/** Startliste der Zahlungsarten (Teil 1, 1.2). */
export const START_ZAHLUNGSARTEN: readonly { id: string; name: string; symbol: string }[] = [
  { id: 'konto', name: 'Konto/Karte', symbol: 'karte' },
  { id: 'bar', name: 'Bar', symbol: 'muenzen' },
  { id: 'pluxee', name: 'Pluxee-Gutschein', symbol: 'gutschein' },
];

// ───────────────────────── Zeitraum und Filter ─────────────────────────

/** Ein Zeitraum, beide Tage eingeschlossen (Teil 2, 2.10.1). */
export interface Zeitraum {
  von: Datum;
  bis: Datum;
}

export type RelativerZeitraum =
  | 'dieser_monat'
  | 'letzter_monat'
  | 'dieses_quartal'
  | 'letztes_quartal'
  | 'dieses_jahr'
  | 'letztes_jahr'
  | 'letzte_3_monate'
  | 'letzte_12_monate'
  | 'alles';

export type ZeitraumWahl =
  | { art: 'monat'; jahr: number; monat: number }
  | { art: 'quartal'; jahr: number; quartal: 1 | 2 | 3 | 4 }
  | { art: 'jahr'; jahr: number }
  | { art: 'bereich'; von: Datum; bis: Datum }
  | { art: 'relativ'; was: RelativerZeitraum };

/** Filter der Einträge-Liste und der Auswertung (Teil 2, 2.10.2). */
export interface Filter {
  zeitraum: ZeitraumWahl;
  /** IDs; leer = alle. */
  kategorien: string[];
  /** `null` = beide. */
  bezahlt_von: Person | null;
  zahlungsarten: string[];
  /** Vergleich über `normalisiere()`. */
  haendler: string[];
  anlaesse: string[];
  /** Freitext, leer = kein Kriterium. */
  text: string;
  status: 'alle' | 'offen' | 'abgerechnet';
  /** Vergleich mit dem Betrag ohne Vorzeichen. */
  betrag_von_cent: Cent | null;
  betrag_bis_cent: Cent | null;
  erfasst_von: Person | null;
  nur_mit_foto: boolean;
  /** Nur für die Einträge-Liste; die Auswertung setzt immer `false`. */
  geloeschte_zeigen: boolean;
}

/** Ansichten der Auswertung (B6). */
export type AuswertungsAnsicht = 'ueberblick' | 'kategorien' | 'verlauf' | 'haendler' | 'liste';

/** Gespeicherter Filter (Blatt `Filter`). `definition` ist JSON des Typs `Filter`. */
export interface GespeicherterFilter {
  id: string;
  /** ≤ 40 Zeichen. */
  name: string;
  /** ≤ 2000 Zeichen JSON. */
  definition: string;
  /** Ansicht der Auswertung; auch IDs von Ansichten der Erweiterungen möglich. */
  ansicht: AuswertungsAnsicht | string;
  reihenfolge: number;
  geloescht: boolean;
  geaendert_von: Person;
  geaendert_am: Zeitpunkt;
  rev: number;
}

export type GespeicherterFilterEingabe = Pick<GespeicherterFilter, 'id' | 'name' | 'definition' | 'ansicht' | 'reihenfolge' | 'geloescht'>;

// ───────────────────────── Vorschläge ─────────────────────────

/** Vorbelegung aus der Gewohnheit (Teil 2, 2.7). `null` = keine Aussage. */
export interface Vorbelegung {
  kategorie_id: string | null;
  teil_art: TeilArt | null;
  teil_a: number | null;
  teil_b: number | null;
  zahlungsart_id: string | null;
  /** Nur wenn „oft derselbe Betrag“ gilt. */
  betrag_cent: Cent | null;
}

// ───────────────────────── Abrechnung und Prüfstand ─────────────────────────

export type AbrechnungsStatus = 'abgeschlossen' | 'zurueckgenommen';

export interface Abrechnung {
  id: string;
  /** Frühestes Belegdatum der enthaltenen Einträge (nur Anzeige). */
  von_datum: Datum;
  /** Stichtag. */
  bis_datum: Datum;
  anzahl: number;
  summe_cent: Cent;
  bezahlt_a_cent: Cent;
  bezahlt_b_cent: Cent;
  anteil_a_cent: Cent;
  anteil_b_cent: Cent;
  /** > 0: B schuldet A. < 0: A schuldet B. */
  saldo_cent: Cent;
  abgeschlossen_von: Person;
  abgeschlossen_am: Zeitpunkt;
  /** Leer = noch nicht ausgeglichen. */
  ausgeglichen_am: Datum | '';
  status: AbrechnungsStatus;
  rev: number;
}

/** Merker „Konto geprüft bis“ (Blatt `Prüfstand`, genau zwei Zeilen). */
export interface Pruefstand {
  person: Person;
  /** Leer = noch nie. */
  geprueft_bis: Datum | '';
  geaendert_von: Person | '';
  geaendert_am: Zeitpunkt | '';
  rev: number;
}

// ───────────────────────── Wiederkehrend ─────────────────────────

export type Intervall = 1 | 2 | 3 | 6 | 12;

/** Was der Client bei `wiederkehrend_speichern` schickt. */
export interface VorlageEingabe {
  id: string;
  haendler: string;
  /** > 0. */
  betrag_cent: Cent;
  kategorie_id: string;
  bezahlt_von: Person;
  teil_art: TeilArt;
  teil_a: number;
  teil_b: number;
  zahlungsart_id?: string;
  intervall_monate: Intervall;
  /** 1–31; 29–31 fallen in kurzen Monaten auf den letzten Tag. */
  tag_im_monat: number;
  start_datum: Datum;
  /** Leer = ohne Ende. */
  ende_datum: Datum | '';
  aktiv: boolean;
  notiz: string;
}

/** Vorlage für wiederkehrende Ausgaben (Blatt `Wiederkehrend`). */
export interface Vorlage extends Omit<VorlageEingabe, 'zahlungsart_id'> {
  zahlungsart_id: string;
  /** Vom Server gepflegt; leer = keine Fälligkeit mehr. */
  naechste_faelligkeit: Datum | '';
  geaendert_von: Person;
  geaendert_am: Zeitpunkt;
  version: number;
  rev: number;
}

// ───────────────────────── Einstellungen (Blatt, für beide) ─────────────────────────

/** Avatar-Kennungen (Teil 3, 3.15). Unbekannte Kennung → Initialen. */
export const AVATARE = ['enzian', 'marille', 'berg', 'welle', 'tanne', 'sonne', 'mond', 'vogel', 'haus', 'blatt'] as const;
export type AvatarKennung = 'initialen' | (typeof AVATARE)[number];

/** Gemeinsame Schalter im Blatt `Einstellungen` (Teil 1, 1.12) mit Standardwerten. */
export const EINSTELLUNGEN_STANDARD = {
  funktion_budget: 'aus',
  funktion_anlaesse: 'an',
  funktion_rueckblick: 'an',
  funktion_fixkosten: 'an',
  funktion_sparpotenzial: 'an',
  richtwerte: 'aus',
  erinnerung_kalender: 'an',
  erinnerung_tag: '3',
  erinnerung_uhrzeit: '18',
  haushalt_personen: '2',
  funktion_erfolge: 'an',
  funktion_belohnungen: 'an',
  avatar_A: 'initialen',
  avatar_B: 'initialen',
} as const satisfies Record<string, string>;

export type EinstellungSchluessel = keyof typeof EINSTELLUNGEN_STANDARD;

/**
 * Erlaubte Werte je Schlüssel (für die Prüfung in `einstellungen_speichern`).
 * Zahlen stehen als Text, wie im Blatt.
 */
export const EINSTELLUNGEN_WERTE: { readonly [S in EinstellungSchluessel]: readonly string[] } = {
  funktion_budget: ['an', 'aus'],
  funktion_anlaesse: ['an', 'aus'],
  funktion_rueckblick: ['an', 'aus'],
  funktion_fixkosten: ['an', 'aus'],
  funktion_sparpotenzial: ['an', 'aus'],
  richtwerte: ['an', 'aus'],
  erinnerung_kalender: ['an', 'aus'],
  erinnerung_tag: ['1', '2', '3', '4', '5', '6', '7'],
  erinnerung_uhrzeit: Array.from({ length: 24 }, (_, i) => String(i)),
  haushalt_personen: ['1', '2', '3', '4', '5', '6'],
  funktion_erfolge: ['an', 'aus'],
  funktion_belohnungen: ['an', 'aus'],
  avatar_A: ['initialen', ...AVATARE],
  avatar_B: ['initialen', ...AVATARE],
};

/** Gemeinsame Einstellungen als Objekt (so liefert sie `sync`). */
export type Einstellungen = { [S in EinstellungSchluessel]: string };

// ───────────────────────── Zusatzfunktionen ─────────────────────────

/** Schlüssel für das Gesamtbudget über alle Ausgaben. */
export const BUDGET_GESAMT = '*';

/** Budget je Monat (Blatt `Budgets`). Schlüssel ist `kategorie_id` + `ab_monat`. */
export interface Budget {
  /** ID einer Kategorie oder `*` für das Gesamtbudget. */
  kategorie_id: string;
  ab_monat: Monat;
  /** 0 = kein Budget. */
  monat_cent: Cent;
  geaendert_von: Person;
  geaendert_am: Zeitpunkt;
  rev: number;
}

export type BudgetEingabe = Pick<Budget, 'kategorie_id' | 'ab_monat' | 'monat_cent'>;

/** Anlass (Blatt `Anlässe`). Einträge verweisen über den Text in `anlass`. */
export interface Anlass {
  id: string;
  /** ≤ 40 Zeichen, eindeutig ohne Groß/Klein. */
  name: string;
  von_datum: Datum | '';
  bis_datum: Datum | '';
  vorschlagen: boolean;
  abgeschlossen: boolean;
  geloescht: boolean;
  geaendert_von: Person;
  geaendert_am: Zeitpunkt;
  rev: number;
}

export type AnlassEingabe = Pick<Anlass, 'id' | 'name' | 'von_datum' | 'bis_datum' | 'vorschlagen' | 'abgeschlossen' | 'geloescht'>;

/** Kennungen der Abzeichen und Team-Ziele (Teil 2, 2.13.6). */
export type PersoenlichesAbzeichen = 'erstes_foto' | 'eintraege_50' | 'eintraege_250' | 'nachtrag_10';
export type TeamZiel = 'erster_abschluss' | 'serie_3' | 'serie_6' | 'fotos_50' | 'konten_geprueft' | 'budget_gesamt';
export type AbzeichenId = PersoenlichesAbzeichen | TeamZiel;

export const PERSOENLICHE_ABZEICHEN: readonly PersoenlichesAbzeichen[] = ['erstes_foto', 'eintraege_50', 'eintraege_250', 'nachtrag_10'];
export const TEAM_ZIELE: readonly TeamZiel[] = ['erster_abschluss', 'serie_3', 'serie_6', 'fotos_50', 'konten_geprueft', 'budget_gesamt'];

export type BelohnungsStatus = 'wunsch_fehlt' | 'offen' | 'eingeloest' | 'ohne';

/** Eine Zeile im Blatt `Abzeichen` (je Abzeichen und Empfänger). */
export interface AbzeichenZeile {
  /** `<abzeichen_id>-<empfaenger>`, z. B. `serie_3-B`. */
  id: string;
  abzeichen_id: AbzeichenId;
  /** Wer die Aufmerksamkeit bekommt (der Partner schenkt). */
  empfaenger: Person;
  team: boolean;
  erreicht_am: Datum;
  /** ≤ 60 Zeichen, leer = noch kein Wunsch. */
  wunsch_text: string;
  status: BelohnungsStatus;
  eingeloest_am: Datum | '';
  geaendert_von: Person;
  geaendert_am: Zeitpunkt;
  rev: number;
}

/** Wunsch auf der eigenen Wunschliste (Blatt `Wünsche`). */
export interface Wunsch {
  id: string;
  /** Wem die Liste gehört. */
  person: Person;
  /** ≤ 60 Zeichen. */
  text: string;
  geloescht: boolean;
  geaendert_am: Zeitpunkt;
  rev: number;
}

export type WunschEingabe = Pick<Wunsch, 'id' | 'person' | 'text' | 'geloescht'>;

/** Feste Tabelle der Richtwerte (Teil 2, 2.13.5). `werte: null` = noch nicht geprüft. */
export interface Richtwerte {
  quelle: string;
  erhebung: string;
  url: string;
  abgerufen_am: Datum | '';
  haushalt: string;
  preisbasis_jahr: number;
  werte: { kategorie_id: string; bezeichnung_quelle: string; monat_cent: Cent }[] | null;
  vpi: { jahr: number; index: number }[];
}
