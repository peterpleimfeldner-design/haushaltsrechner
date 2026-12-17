/** Monatsrückblick und Text der Erinnerung (Teil 2, 2.13.3). Welle 5, Agent 5C. */
import { nichtUmgesetzt } from '../nicht-umgesetzt';
import type { Vergleich } from '../statistik';
import type { Datum, Eintrag, Kategorie, Monat, Namen, Pruefstand } from '../typen';

export interface Auffaelligkeit {
  art: 'kategorie_hoch' | 'groesster_eintrag';
  kategorie_id?: string;
  eintrag_id?: string;
  mehr_cent?: number;
}

export interface Rueckblick {
  monat: Monat;
  summe_cent: number;
  anzahl: number;
  vormonat: Vergleich | null;
  groesste_kategorie: { kategorie_id: string; summe_cent: number } | null;
  /** Höchstens 3. */
  auffaellig: Auffaelligkeit[];
  /** Alle noch nicht abgerechneten Einträge (ohne Datumsgrenze). */
  offen: { anzahl: number; saldo_cent: number };
}

export interface ErinnerungsText {
  titel: string;
  text: string;
  link: string;
}

/** `heute` begrenzt die offenen Einträge (Stichtag der Abrechnung). */
export function rueckblick(_eintraege: readonly Eintrag[], _kategorien: readonly Kategorie[], _monat: Monat, _heute: Datum): Rueckblick {
  return nichtUmgesetzt('rueckblick');
}

/** `null`, wenn `offen.anzahl = 0`. */
export function erinnerungsText(
  _monat: Monat,
  _rueckblick: Rueckblick,
  _pruefstand: readonly Pruefstand[],
  _namen: Namen,
  _app_url: string,
): ErinnerungsText | null {
  return nichtUmgesetzt('erinnerungsText');
}
