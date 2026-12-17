/** Sparpotenzial aus den eigenen Daten (Teil 2, 2.13.4). Welle 5, Agent 5E. */
import type { Bestand } from '../bestand';
import { nichtUmgesetzt } from '../nicht-umgesetzt';
import type { Datum, Eintrag, Monat, Richtwerte, Zeitraum } from '../typen';

export interface Sparhinweis {
  /** z. B. `"ausreisser:restaurant"`. */
  schluessel: string;
  art: 'ausreisser' | 'trend' | 'haendler' | 'richtwert' | 'budget';
  kategorie_id: string;
  je_monat_cent: number;
  daten: Record<string, number | string>;
}

/** Letzte 12 volle Monate, mindestens 6; sonst `null`. */
export function eigenerDurchschnitt(
  _eintraege: readonly Eintrag[],
  _kategorie_id: string,
  _heute: Datum,
): { mittel_cent: number; monate: number } | null {
  return nichtUmgesetzt('eigenerDurchschnitt');
}

export function ausreisserMonate(
  _eintraege: readonly Eintrag[],
  _kategorie_id: string,
  _zeitraum: Zeitraum,
): { monat: Monat; summe_cent: number; mittel_cent: number }[] {
  return nichtUmgesetzt('ausreisserMonate');
}

/** Alle Kandidaten, sortiert nach `je_monat_cent` absteigend. */
export function sparhinweise(_eintraege: readonly Eintrag[], _bestand: Bestand, _richtwerte: Richtwerte, _heute: Datum): Sparhinweis[] {
  return nichtUmgesetzt('sparhinweise');
}

/** Höchstens einer je Monat. */
export function waehleHinweis(
  _kandidaten: readonly Sparhinweis[],
  _weggeklickt: readonly { schluessel: string; monat: Monat }[],
  _monat: Monat,
): Sparhinweis | null {
  return nichtUmgesetzt('waehleHinweis');
}
