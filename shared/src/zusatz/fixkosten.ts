/** Fixkosten (Teil 2, 2.13.2). Welle 5, Agent 5C. */
import { nichtUmgesetzt } from '../nicht-umgesetzt';
import type { Datum, Vorlage } from '../typen';

export interface FixkostenZeile {
  vorlage_id: string;
  haendler: string;
  kategorie_id: string;
  monat_cent: number;
  jahr_cent: number;
  /** Anteile je Person aus `berechneAnteile` auf `jahr_cent`. */
  jahr_a_cent: number;
  jahr_b_cent: number;
  naechste_faelligkeit: Datum | '';
}

export interface Fixkosten {
  zeilen: FixkostenZeile[];
  summe_monat_cent: number;
  summe_jahr_cent: number;
  jahr_a_cent: number;
  jahr_b_cent: number;
}

export function fixkosten(_vorlagen: readonly Vorlage[], _heute: Datum): Fixkosten {
  return nichtUmgesetzt('fixkosten');
}
