/**
 * Vertrag zwischen der reinen Server-Logik (`kern/`) und der Außenwelt (Teil 1, 1.9 und 1.12).
 * `kern/` kennt keine Apps-Script-Globals, nur diese Schnittstelle. In Apps Script baut
 * `gas/` die Umgebung, in Tests `test/attrappen/` und im lokalen Server `dev/`.
 * Nach Welle 0 ändert nur die Koordination diese Datei.
 */
import type { Aktion, FehlerDetails, Fehlercode } from '@haushalt/shared/api';
import type { Datum, Person, Zeitpunkt } from '@haushalt/shared/typen';

// ───────────────────────── Blätter und Spalten ─────────────────────────

/** Alle Blätter im Sheet `Haushaltsbuch`. */
export const BLAETTER = [
  'Einträge',
  'Kategorien',
  'Zahlungsarten',
  'Filter',
  'Abrechnungen',
  'Prüfstand',
  'Wiederkehrend',
  'Einstellungen',
  'Kosten',
  'Meta',
  'Budgets',
  'Anlässe',
  'Abzeichen',
  'Wünsche',
] as const;

export type BlattName = (typeof BLAETTER)[number];

/**
 * Spalten je Blatt in der Reihenfolge, in der `einrichten()` sie anlegt (Teil 1, 1.2 und 1.12).
 * Der Adapter findet Spalten über den Namen, nicht über die Position; neue Spalten kommen ans Ende.
 */
export const SPALTEN: { readonly [B in BlattName]: readonly string[] } = {
  'Einträge': [
    'id', 'datum', 'betrag_cent', 'haendler', 'kategorie_id', 'bezahlt_von', 'teil_art', 'teil_a', 'teil_b',
    'anteil_a_cent', 'anteil_b_cent', 'notiz', 'beleg_datei_id', 'quelle', 'wiederkehrend_id', 'korrektur_zu',
    'kein_duplikat', 'abrechnung_id', 'geloescht', 'erfasst_von', 'erfasst_am', 'geaendert_von', 'geaendert_am',
    'version', 'rev', 'letzte_op_id', 'zahlungsart_id', 'anlass',
  ],
  Kategorien: ['id', 'name', 'symbol', 'reihenfolge', 'aktiv', 'geaendert_am', 'rev'],
  Zahlungsarten: ['id', 'name', 'symbol', 'reihenfolge', 'aktiv', 'geaendert_am', 'rev'],
  Filter: ['id', 'name', 'definition', 'ansicht', 'reihenfolge', 'geloescht', 'geaendert_von', 'geaendert_am', 'rev', 'letzte_op_id'],
  Abrechnungen: [
    'id', 'von_datum', 'bis_datum', 'anzahl', 'summe_cent', 'bezahlt_a_cent', 'bezahlt_b_cent', 'anteil_a_cent',
    'anteil_b_cent', 'saldo_cent', 'abgeschlossen_von', 'abgeschlossen_am', 'ausgeglichen_am', 'status', 'rev', 'letzte_op_id',
  ],
  'Prüfstand': ['person', 'geprueft_bis', 'geaendert_von', 'geaendert_am', 'rev'],
  Wiederkehrend: [
    'id', 'haendler', 'betrag_cent', 'kategorie_id', 'bezahlt_von', 'teil_art', 'teil_a', 'teil_b', 'zahlungsart_id',
    'intervall_monate', 'tag_im_monat', 'start_datum', 'ende_datum', 'naechste_faelligkeit', 'aktiv', 'notiz',
    'geaendert_von', 'geaendert_am', 'version', 'rev', 'letzte_op_id',
  ],
  Einstellungen: ['schluessel', 'wert', 'geaendert_von', 'geaendert_am', 'rev'],
  Kosten: ['zeit', 'person', 'modell', 'prompt_tokens', 'antwort_tokens', 'gesamt_tokens', 'dauer_ms', 'ergebnis', 'beleg_datei_id'],
  Meta: ['schluessel', 'wert'],
  Budgets: ['kategorie_id', 'ab_monat', 'monat_cent', 'geaendert_von', 'geaendert_am', 'rev', 'letzte_op_id'],
  'Anlässe': [
    'id', 'name', 'von_datum', 'bis_datum', 'vorschlagen', 'abgeschlossen', 'geloescht', 'geaendert_von', 'geaendert_am', 'rev', 'letzte_op_id',
  ],
  Abzeichen: [
    'id', 'abzeichen_id', 'empfaenger', 'team', 'erreicht_am', 'wunsch_text', 'status', 'eingeloest_am',
    'geaendert_von', 'geaendert_am', 'rev', 'letzte_op_id',
  ],
  'Wünsche': ['id', 'person', 'text', 'geloescht', 'geaendert_am', 'rev', 'letzte_op_id'],
};

/** Schlüssel im Blatt `Meta`. Merker der Erinnerung: `erinnerung_<JJJJ-MM>`, Fehler: `erinnerung_fehler`. */
export const META = {
  schema_version: 'schema_version',
  rev: 'rev',
  wiederkehrend_lauf: 'wiederkehrend_lauf',
  erinnerung_fehler: 'erinnerung_fehler',
} as const;

/** Skript-Eigenschaften (Teil 1, 1.3). */
export const EIGENSCHAFTEN = [
  'ERLAUBT',
  'NAMEN',
  'GOOGLE_CLIENT_ID',
  'GEMINI_KEY',
  'GEMINI_MODELL',
  'SHEET_ID',
  'ORDNER_ID',
  'SITZUNG_GEHEIMNIS',
  'SITZUNG_GEN',
  'APP_URL',
] as const;
export type EigenschaftName = (typeof EIGENSCHAFTEN)[number];

// ───────────────────────── Zellen und Zeilen ─────────────────────────

/** Ein roher Zellwert, wie Sheets ihn liefert (auch `Date`, wenn Sheets Text umgewandelt hat). */
export type Zellwert = string | number | boolean | Date | null;

/** Eine Zeile als Objekt; Schlüssel = Spaltenname. */
export type Zeile = Record<string, Zellwert>;

// ───────────────────────── Teile der Umgebung ─────────────────────────

/**
 * Zugriff auf die Blätter. Zeilennummern zählen ab 1 für die erste Datenzeile
 * (die Kopfzeile zählt nicht): Zeile `n` ist `lies(blatt)[n - 1]`.
 */
export interface Tabellen {
  /** Alle Datenzeilen als Objekte. */
  lies(blatt: BlattName): Zeile[];
  /** Hängt Zeilen unten an. Fehlende Spalten bleiben leer. */
  haengeAn(blatt: BlattName, zeilen: Zeile[]): void;
  /** Überschreibt die ganze Zeile `zeilenNr`. */
  schreibe(blatt: BlattName, zeilenNr: number, zeile: Zeile): void;
  /** Schreibt eine Spalte für mehrere Zeilen in einem Zug (Schlüssel = Zeilennummer). */
  schreibeSpalte(blatt: BlattName, spalte: string, werte: Map<number, Zellwert>): void;
  /** Ausstehende Schreibvorgänge abschließen (`SpreadsheetApp.flush()`). */
  spuele(): void;
}

export interface Ablage {
  /** Legt eine Datei in `ordnerPfad` (unter `ORDNER_ID`, fehlende Ordner werden angelegt) und liefert ihre ID. */
  lege(ordnerPfad: string[], name: string, mime: string, base64: string): string;
  /** ID einer vorhandenen Datei oder `null`. */
  finde(ordnerPfad: string[], name: string): string | null;
  /** Inhalt einer Datei unter `ORDNER_ID/Belege`, sonst `null`. */
  hole(dateiId: string): { mime: string; base64: string } | null;
}

export interface Sperre {
  /** Führt `arbeit` unter der Skript-Sperre aus (Wartezeit 8 s). Wirft `AktionsFehler('BELEGT')`, wenn sie nicht frei wird. */
  mit<T>(arbeit: () => T): T;
}

export interface Zwischenspeicher {
  hole(schluessel: string): string | null;
  setze(schluessel: string, wert: string, sekunden: number): void;
}

export interface Eigenschaften {
  hole(name: EigenschaftName | string): string | null;
  setze(name: EigenschaftName | string, wert: string): void;
}

export interface NetzOptionen {
  methode: 'get' | 'post';
  kopfzeilen?: Record<string, string>;
  inhaltstyp?: string;
  nutzlast?: string;
}

export interface NetzAntwort {
  status: number;
  text: string;
}

export interface Netz {
  /** Wirft nie bei HTTP-Fehlern (`muteHttpExceptions: true`), nur bei Netzausfall. */
  rufe(url: string, optionen: NetzOptionen): NetzAntwort;
}

export interface Uhr {
  jetzt(): Date;
}

export interface Krypto {
  /** HMAC-SHA256, Ergebnis base64url ohne Auffüllung. */
  hmacSha256(geheimnis: string, text: string): string;
  /** SHA-256, Ergebnis base64url ohne Auffüllung. */
  sha256(text: string): string;
  /** `bytes` zufällige Bytes als Base64. */
  zufallBase64(bytes: number): string;
  /** Zufällige ganze Zahl in `[0, grenze)` (z. B. Wunsch ziehen). */
  zufallZahl(grenze: number): number;
}

/** Ein Termin im Kalender (Erinnerung zum Monatsrückblick, Teil 1, 1.12). */
export interface Termin {
  titel: string;
  beschreibung: string;
  beginn: Date;
  ende: Date;
  /** E-Mail-Adressen der Gäste (die zweite Adresse aus `ERLAUBT`, falls vorhanden). */
  gaeste: string[];
  einladungen_senden: boolean;
  /** Hinweis vor Beginn in Minuten, `null` = keiner. */
  erinnerung_minuten: number | null;
  /** Merkmal `haushaltsrechner=rueckblick-<JJJJ-MM>`; wird über `setTag` gesetzt. */
  kennung: string;
}

export interface Kalender {
  /** Legt den Termin in Peters Hauptkalender an und liefert seine ID. Wirft bei Fehlern. */
  legeTermin(termin: Termin): string;
  /** ID eines Termins mit dieser Kennung oder `null`. */
  findeTermin(kennung: string): string | null;
}

export interface Post {
  sende(an: string[], betreff: string, text: string): void;
}

/** Alles, was `kern/` von außen braucht. */
export interface Umgebung {
  tabellen: Tabellen;
  ablage: Ablage;
  sperre: Sperre;
  zwischenspeicher: Zwischenspeicher;
  eigenschaften: Eigenschaften;
  netz: Netz;
  uhr: Uhr;
  krypto: Krypto;
  kalender: Kalender;
  post: Post;
}

// ───────────────────────── Aktionen ─────────────────────────

/** Fehler einer Aktion. Der Router wandelt ihn in `{ ok: false, fehler }`; alles andere wird `SERVER`. */
export class AktionsFehler extends Error {
  readonly code: Fehlercode;
  readonly details: FehlerDetails | undefined;

  constructor(code: Fehlercode, text: string, details?: FehlerDetails) {
    super(text);
    this.name = 'AktionsFehler';
    this.code = code;
    this.details = details;
  }
}

/** Was eine Aktion außer ihren Daten bekommt. Der Router baut den Kontext nach der Sitzungsprüfung. */
export interface AktionsKontext {
  umgebung: Umgebung;
  aktion: Aktion;
  /** Angemeldete Person; bei `anmelden` noch `null`. */
  person: Person | null;
  /** Zeitpunkt der Anfrage (einmal von `uhr.jetzt()` gelesen). */
  jetzt: Date;
  /** `jetzt` als ISO-Text in UTC. */
  jetzt_text: Zeitpunkt;
  /** Kalendertag in Wien zu `jetzt`. */
  heute: Datum;
}
