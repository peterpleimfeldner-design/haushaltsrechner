/** Betragssuche „Schon erfasst?“ (Teil 2, 2.6). Welle 1, Agent 1B. */
import { tageZwischen } from './datum';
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

const TOLERANZ_CENT = 100;
const TAGE_ZURUECK = 60;
const TAGE_VORAUS = 7;

/** Treffer ±100 Cent, 60 Tage vor bis 7 Tage nach `bezug_datum`; sortiert (Teil 2, 2.6). */
export function sucheBetrag(eintraege: readonly Eintrag[], betrag_cent: number, bezug_datum: Datum): Treffer[] {
  const gesucht = Math.abs(betrag_cent);
  const treffer: Treffer[] = [];
  for (const e of eintraege) {
    if (e.geloescht) continue;
    const differenz = Math.abs(Math.abs(e.betrag_cent) - gesucht);
    if (differenz > TOLERANZ_CENT) continue;
    const tage = tageZwischen(bezug_datum, e.datum);
    if (tage < -TAGE_ZURUECK || tage > TAGE_VORAUS) continue;
    treffer.push({ eintrag: e, genau: differenz === 0, differenz_cent: differenz, tage_abstand: Math.abs(tage) });
  }
  return treffer.sort(
    (a, b) =>
      a.differenz_cent - b.differenz_cent ||
      a.tage_abstand - b.tage_abstand ||
      (a.eintrag.erfasst_am < b.eintrag.erfasst_am ? 1 : a.eintrag.erfasst_am > b.eintrag.erfasst_am ? -1 : 0),
  );
}
