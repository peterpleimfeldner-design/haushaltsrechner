/**
 * Vertrag der Server-Schnittstelle (Teil 1, 1.4 bis 1.8 und 1.12).
 * Eine Adresse, Umschlag `{ v, aktion, sitzung, daten }`, 22 Aktionen.
 * Nach Welle 0 ändert nur die Koordination diese Datei.
 */
import type {
  Abrechnung,
  AbzeichenZeile,
  Anlass,
  AnlassEingabe,
  Budget,
  BudgetEingabe,
  Datum,
  Eintrag,
  EintragEingabe,
  Einstellungen,
  EinstellungSchluessel,
  GespeicherterFilter,
  GespeicherterFilterEingabe,
  Kategorie,
  KategorieEingabe,
  Namen,
  Person,
  Pruefstand,
  Vorlage,
  VorlageEingabe,
  Wunsch,
  WunschEingabe,
  Zahlungsart,
  ZahlungsartEingabe,
  Zeitpunkt,
} from './typen';

export const API_VERSION = 1;

// ───────────────────────── Aktionen ─────────────────────────

/** Die 17 Aktionen des Grundumfangs. */
export const GRUND_AKTIONEN = [
  'anmelden',
  'sync',
  'eintrag_speichern',
  'eintrag_loeschen',
  'eintrag_korrigieren',
  'beleg_auslesen',
  'beleg_holen',
  'kategorien_speichern',
  'zahlungsarten_speichern',
  'filter_speichern',
  'einstellungen_speichern',
  'konto_geprueft_setzen',
  'wiederkehrend_speichern',
  'abrechnung_abschliessen',
  'abrechnung_ausgeglichen',
  'abrechnung_zuruecknehmen',
  'abmelden_ueberall',
] as const;

/** Die 5 Aktionen der Zusatzfunktionen. */
export const ZUSATZ_AKTIONEN = ['budget_speichern', 'anlass_speichern', 'abzeichen_pruefen', 'wunsch_speichern', 'belohnung_speichern'] as const;

/** Alle 22 Aktionen. */
export const AKTIONEN = [...GRUND_AKTIONEN, ...ZUSATZ_AKTIONEN] as const;

export type Aktion = (typeof AKTIONEN)[number];

/** Aktionen, die nur lesen. Alle anderen schreiben (Sperre, `op_id`, Warteschlange). */
export const LESE_AKTIONEN = ['anmelden', 'sync', 'beleg_holen'] as const;
export type LeseAktion = (typeof LESE_AKTIONEN)[number];

/** Schreibende Aktionen: laufen unter Sperre, tragen eine `op_id` (außer `beleg_auslesen`, das über `beleg_id` wiederholbar ist). */
export type SchreibAktion = Exclude<Aktion, LeseAktion>;
export const SCHREIB_AKTIONEN = AKTIONEN.filter((a): a is SchreibAktion => !(LESE_AKTIONEN as readonly string[]).includes(a));

/** Aktionen ohne gültige Sitzung. */
export const OHNE_SITZUNG: readonly Aktion[] = ['anmelden'];

// ───────────────────────── Fehler ─────────────────────────

/** Die elf Fehlercodes des Servers (Teil 1, 1.4). */
export const FEHLERCODES = [
  'NICHT_ANGEMELDET',
  'NICHT_ERLAUBT',
  'UNGUELTIG',
  'KONFLIKT',
  'GESPERRT',
  'NICHT_GEFUNDEN',
  'BELEGT',
  'ABWEICHUNG',
  'ZU_GROSS',
  'API_VERSION',
  'SERVER',
] as const;
export type Fehlercode = (typeof FEHLERCODES)[number];

/** Zusätzliche Codes, die nur der Client erzeugt. */
export type ClientFehlercode = 'NETZ' | 'VORFUEHRUNG';

/** Ein Grund in `details.felder` bei `UNGUELTIG` (siehe `validierung.ts`). */
export interface FeldFehler {
  feld: string;
  grund: string;
}

export interface FehlerDetails {
  /** Bei `UNGUELTIG`. */
  felder?: FeldFehler[];
  /** Bei `KONFLIKT`: aktueller Stand des Servers. */
  aktuell?: unknown;
  /** Bei `ABWEICHUNG`: die Zahlen des Servers. */
  anzahl?: number;
  summe_cent?: number;
  saldo_cent?: number;
  [weiteres: string]: unknown;
}

/** Fehlergründe der Belegauslesung (kein Fehler der Aktion, Teil 1, 1.6). */
export type KiFehler = 'KEIN_BELEG' | 'ZEITUEBERSCHREITUNG' | 'KONTINGENT' | 'ANTWORT_UNLESBAR' | 'KEIN_SCHLUESSEL';

// ───────────────────────── Umschlag ─────────────────────────

export interface AnfrageUmschlag<A extends Aktion = Aktion> {
  v: number;
  aktion: A;
  /** Leer bei `anmelden`. */
  sitzung: string;
  daten: Anfrage[A];
}

export type AntwortUmschlag<A extends Aktion = Aktion> =
  | { ok: true; daten: Antwort[A]; server_zeit: Zeitpunkt; sitzung_neu?: string }
  | { ok: false; fehler: { code: Fehlercode; text: string; details?: FehlerDetails } };

/** Ergebnis im Client (API-Client, Datenquelle). Wirft nie. */
export type Ergebnis<T> =
  | { ok: true; daten: T }
  | { ok: false; code: Fehlercode | ClientFehlercode; text?: string; details?: FehlerDetails };

// ───────────────────────── Nutzlasten je Aktion ─────────────────────────

interface MitOpId {
  /** UUID vom Client; dieselbe `op_id` ein zweites Mal liefert dieselbe Antwort, ohne erneut zu schreiben. */
  op_id: string;
}

/** Vorschlag der Belegauslesung. Fehlende Felder waren nicht lesbar. */
export interface BelegVorschlag {
  haendler?: string;
  datum?: Datum;
  betrag_cent?: number;
  kategorie_id?: string;
  /** Felder, die die App als „Bitte prüfen“ markiert. */
  unsicher: ('haendler' | 'datum' | 'betrag_cent' | 'kategorie_id')[];
}

/** Antwort von `sync` (Teil 1, 1.6 und 1.12). */
export interface SyncAntwort {
  rev: number;
  /** `true`: Client ersetzt seine Kopie vollständig. */
  voll: boolean;
  eintraege: Eintrag[];
  kategorien: Kategorie[];
  zahlungsarten: Zahlungsart[];
  /** Auch gelöschte (mit `geloescht: true`). */
  filter: GespeicherterFilter[];
  abrechnungen: Abrechnung[];
  pruefstand: Pruefstand[];
  wiederkehrend: Vorlage[];
  /** Heute automatisch gebuchte wiederkehrende Einträge (IDs). */
  neu_gebucht: string[];
  /** Immer vollständig (alle Schlüssel). */
  einstellungen: Einstellungen;
  budgets: Budget[];
  anlaesse: Anlass[];
  abzeichen: AbzeichenZeile[];
  wuensche: Wunsch[];
}

/** Anfragen je Aktion (Feld `daten` im Umschlag). */
export interface Anfrage {
  anmelden: { id_token: string };
  sync: { seit_rev: number };
  eintrag_speichern: MitOpId & {
    /** `null` = neu anlegen; Zahl = Version, auf der die Änderung beruht. */
    basis_version: number | null;
    eintrag: EintragEingabe;
  };
  eintrag_loeschen: MitOpId & { id: string; basis_version: number; geloescht: boolean };
  eintrag_korrigieren: MitOpId & {
    original_id: string;
    /** Neue UUID für die Gegenbuchung. */
    storno_id: string;
    /** `null` = nur stornieren. */
    neu: EintragEingabe | null;
  };
  beleg_auslesen: {
    beleg_id: string;
    mime: 'image/jpeg' | 'image/png' | 'image/webp';
    /** Höchstens 3 000 000 Zeichen. */
    bild_base64: string;
    auslesen: boolean;
  };
  beleg_holen: { beleg_datei_id: string };
  kategorien_speichern: MitOpId & { kategorien: KategorieEingabe[] };
  zahlungsarten_speichern: MitOpId & { zahlungsarten: ZahlungsartEingabe[] };
  filter_speichern: MitOpId & { filter: GespeicherterFilterEingabe };
  einstellungen_speichern: MitOpId & { werte: Partial<Record<EinstellungSchluessel, string>> };
  konto_geprueft_setzen: MitOpId & { person: Person; geprueft_bis: Datum | '' };
  wiederkehrend_speichern: MitOpId & { basis_version: number | null; vorlage: VorlageEingabe };
  abrechnung_abschliessen: MitOpId & {
    id: string;
    bis_datum: Datum;
    erwartet: { anzahl: number; summe_cent: number; saldo_cent: number };
  };
  abrechnung_ausgeglichen: MitOpId & { id: string; ausgeglichen_am: Datum | '' };
  abrechnung_zuruecknehmen: MitOpId & { id: string };
  abmelden_ueberall: MitOpId;
  budget_speichern: MitOpId & { budgets: BudgetEingabe[] };
  anlass_speichern: MitOpId & { anlass: AnlassEingabe; alter_name?: string };
  abzeichen_pruefen: MitOpId;
  wunsch_speichern: MitOpId & { wunsch: WunschEingabe };
  belohnung_speichern: MitOpId & { id: string } & (
      | { schritt: 'wunsch'; wunsch_id: string | 'zufall' }
      | { schritt: 'eingeloest' }
    );
}

/** Antworten je Aktion (Feld `daten` im Umschlag bei `ok: true`). */
export interface Antwort {
  anmelden: { sitzung: string; person: Person; namen: Namen; gueltig_bis: Zeitpunkt };
  sync: SyncAntwort;
  eintrag_speichern: { eintrag: Eintrag; moegliche_duplikate: string[]; rev: number };
  eintrag_loeschen: { eintrag: Eintrag; rev: number };
  eintrag_korrigieren: { storno: Eintrag; neu: Eintrag | null; rev: number };
  beleg_auslesen: { beleg_datei_id: string; vorschlag: BelegVorschlag | null; ki_fehler: KiFehler | null };
  beleg_holen: { mime: string; bild_base64: string };
  kategorien_speichern: { kategorien: Kategorie[]; rev: number };
  zahlungsarten_speichern: { zahlungsarten: Zahlungsart[]; rev: number };
  filter_speichern: { filter: GespeicherterFilter; rev: number };
  einstellungen_speichern: { einstellungen: Einstellungen; rev: number };
  konto_geprueft_setzen: { pruefstand: Pruefstand[]; rev: number };
  wiederkehrend_speichern: { vorlage: Vorlage; gebucht: Eintrag[]; rev: number };
  abrechnung_abschliessen: { abrechnung: Abrechnung; rev: number };
  abrechnung_ausgeglichen: { abrechnung: Abrechnung; rev: number };
  abrechnung_zuruecknehmen: { abrechnung: Abrechnung; rev: number };
  abmelden_ueberall: { rev: number };
  budget_speichern: { budgets: Budget[]; rev: number };
  anlass_speichern: { anlass: Anlass; geaenderte_eintraege: number; rev: number };
  abzeichen_pruefen: { neu: AbzeichenZeile[]; rev: number };
  wunsch_speichern: { wunsch: Wunsch; rev: number };
  belohnung_speichern: { abzeichen: AbzeichenZeile; rev: number };
}

/** Antwort von `doGet` (Erreichbarkeitsprüfung). */
export interface ErreichbarAntwort {
  ok: true;
  api_version: number;
}

// Prüfung zur Übersetzungszeit: Anfrage und Antwort decken genau alle Aktionen ab.
type GenauAlle<T> = Exclude<keyof T, Aktion> extends never ? (Exclude<Aktion, keyof T> extends never ? true : false) : false;
export const _anfrageVollstaendig: GenauAlle<Anfrage> = true;
export const _antwortVollstaendig: GenauAlle<Antwort> = true;
