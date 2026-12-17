/** Auswertung (Teil 2, 2.10.3). Welle 1, Agent 1H. Alle Funktionen rufen `wendeFilterAn` selbst auf. */
import type { Schritt } from './filter';
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Datum, Eintrag, Filter, Zeitraum } from './typen';

export type { Schritt } from './filter';

export type Gruppe = 'kategorie' | 'zahlungsart' | 'haendler' | 'anlass' | 'person_bezahlt';

/** `null`, wenn im Vergleichszeitraum überhaupt kein Eintrag liegt. */
export interface Vergleich {
  zeitraum: Zeitraum;
  summe_cent: number;
  /** Dieser Zeitraum minus Vergleich. */
  veraenderung_cent: number;
  /** `null`, wenn `summe_cent` des Vergleichs ≤ 0. */
  veraenderung_promille: number | null;
}

export interface Kennzahlen {
  zeitraum: Zeitraum;
  summe_cent: number;
  anzahl: number;
  /** Kalendermonate, die der Zeitraum berührt. */
  monate: number;
  durchschnitt_je_monat_cent: number;
  durchschnitt_je_eintrag_cent: number;
  vorperiode: Vergleich | null;
  vorjahr: Vergleich | null;
  groesste_kategorie: { kategorie_id: string; summe_cent: number } | null;
  groesster_eintrag_id: string | null;
}

export interface VerlaufSchritt {
  schluessel: string;
  von: Datum;
  bis: Datum;
  summe_cent: number;
  anzahl: number;
  anteil_a_cent: number;
  anteil_b_cent: number;
  bezahlt_a_cent: number;
  bezahlt_b_cent: number;
  vorjahr_summe_cent: number | null;
  gleitend_cent: number | null;
}

export interface Kreuztabelle {
  spalten: { schluessel: string; von: Datum; bis: Datum; summe_cent: number }[];
  zeilen: { gruppe: string; werte_cent: number[]; summe_cent: number }[];
  uebrige: { werte_cent: number[]; summe_cent: number; anzahl_gruppen: number } | null;
  summe_cent: number;
}

export interface RanglistenZeile {
  /** ID bzw. Händler oder Anlass in der zuletzt verwendeten Schreibweise; `""` = ohne Angabe. */
  gruppe: string;
  summe_cent: number;
  anzahl: number;
  promille: number;
  durchschnitt_je_eintrag_cent: number;
  durchschnitt_je_monat_cent: number;
  vorperiode_cent: number | null;
  vorjahr_cent: number | null;
}

export interface NachPerson {
  bezahlt: { a: number; b: number };
  getragen: { a: number; b: number };
}

export interface Trend {
  richtung: 'mehr' | 'weniger' | 'gleich';
  mittel_neu_cent: number;
  mittel_alt_cent: number;
  veraenderung_cent: number;
  veraenderung_promille: number | null;
  neu: Zeitraum;
  alt: Zeitraum;
}

export function kennzahlen(_eintraege: readonly Eintrag[], _filter: Filter, _heute: Datum): Kennzahlen {
  return nichtUmgesetzt('kennzahlen');
}

export function verlauf(_eintraege: readonly Eintrag[], _filter: Filter, _heute: Datum, _schritt: Schritt): VerlaufSchritt[] {
  return nichtUmgesetzt('verlauf');
}

export function kreuztabelle(
  _eintraege: readonly Eintrag[],
  _filter: Filter,
  _heute: Datum,
  _schritt: Schritt,
  _gruppe: Gruppe,
  _hoechstens = 5,
): Kreuztabelle {
  return nichtUmgesetzt('kreuztabelle');
}

export function rangliste(
  _eintraege: readonly Eintrag[],
  _filter: Filter,
  _heute: Datum,
  _gruppe: Gruppe,
  _hoechstens?: number,
): RanglistenZeile[] {
  return nichtUmgesetzt('rangliste');
}

export function nachPerson(_eintraege: readonly Eintrag[], _filter: Filter, _heute: Datum): NachPerson {
  return nichtUmgesetzt('nachPerson');
}

export function trend(_eintraege: readonly Eintrag[], _filter: Filter, _heute: Datum): Trend | null {
  return nichtUmgesetzt('trend');
}
