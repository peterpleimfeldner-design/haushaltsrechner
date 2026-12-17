/** Betragssuche „Schon erfasst?“ (Teil 2, 2.6). Welle 1, Agent 1B. */
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Datum, Eintrag } from './typen';

export interface Treffer {
  eintrag: Eintrag;
  /** Differenz 0. */
  genau: boolean;
  /** | |eintrag| − |gesucht| | in Cent. */
  differenz_cent: number;
  /** |tageZwischen(bezug_datum, eintrag.datum)| */
  tage_abstand: number;
}

/** Treffer ±100 Cent, 60 Tage vor bis 7 Tage nach `bezug_datum`; sortiert (Teil 2, 2.6). */
export function sucheBetrag(_eintraege: readonly Eintrag[], _betrag_cent: number, _bezug_datum: Datum): Treffer[] {
  return nichtUmgesetzt('sucheBetrag');
}
