/**
 * Richtwerte für Haushalte in Österreich (Teil 2, 2.13.5). Welle 5, Agent 5E.
 * Die Zahlen werden nicht erfunden: Bis Peter die aus der Quelle gelesene Tabelle bestätigt, bleibt `werte: null`.
 */
import { nichtUmgesetzt } from '../nicht-umgesetzt';
import type { Monat, Richtwerte, Zeitraum } from '../typen';

export type { Richtwerte } from '../typen';

export const RICHTWERTE: Richtwerte = {
  quelle: 'Statistik Austria, Konsumerhebung',
  erhebung: '',
  url: '',
  abgerufen_am: '',
  haushalt: '',
  preisbasis_jahr: 0,
  werte: null,
  vpi: [],
};

/** `schluessel` = Kategorie-ID oder `*`. */
export function richtwertFuer(_r: Richtwerte, _schluessel: string, _jahr: number): number | null {
  return nichtUmgesetzt('richtwertFuer');
}

export function richtwertVerlauf(_r: Richtwerte, _schluessel: string, _zeitraum: Zeitraum): { monat: Monat; richtwert_cent: number | null }[] {
  return nichtUmgesetzt('richtwertVerlauf');
}

export function vergleichbareKategorien(_r: Richtwerte): string[] {
  return nichtUmgesetzt('vergleichbareKategorien');
}
