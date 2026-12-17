/**
 * Saldo, Abrechnung und Live-Anzeige des Stands (Teil 2, 2.3). Welle 1, Agent 1A.
 */
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Datum, Eintrag, Person } from './typen';

export interface AbrechnungsZahlen {
  ids: string[];
  anzahl: number;
  /** Frühestes Datum, `null` wenn leer. */
  von_datum: Datum | null;
  summe_cent: number;
  bezahlt_a_cent: number;
  bezahlt_b_cent: number;
  anteil_a_cent: number;
  anteil_b_cent: number;
  /** > 0: B schuldet A. < 0: A schuldet B. */
  saldo_cent: number;
}

export interface StandAnzeige {
  richtung: 'bekommt' | 'zahlt' | 'quitt';
  /** |saldo_cent| */
  betrag_cent: number;
  /** −1000 … 1000; > 0: A liegt vorne (A bekommt Geld). Unabhängig von der Person. */
  auslenkung_promille: number;
}

/** Bezahlt von A → `+anteil_b_cent`; bezahlt von B → `−anteil_a_cent`. */
export function saldoBeitrag(_eintrag: Eintrag): number {
  return nichtUmgesetzt('saldoBeitrag');
}

/** Offen: nicht gelöscht und ohne `abrechnung_id`. */
export function offeneEintraege(_eintraege: readonly Eintrag[]): Eintrag[] {
  return nichtUmgesetzt('offeneEintraege');
}

/** Alle offenen Einträge mit `datum ≤ bis_datum`; prüft die drei Gleichungen und wirft bei Verletzung. */
export function berechneAbrechnung(_eintraege: readonly Eintrag[], _bis_datum: Datum): AbrechnungsZahlen {
  return nichtUmgesetzt('berechneAbrechnung');
}

/** Stand aus Sicht von `person` für die Startseite. */
export function standAnzeige(_zahlen: AbrechnungsZahlen, _person: Person): StandAnzeige {
  return nichtUmgesetzt('standAnzeige');
}
