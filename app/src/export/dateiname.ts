/** Dateinamen der Exporte (Teil 1, 1.10). Zeitraum mit ISO-Datum, damit Dateien sauber sortieren. */
import type { Datum, Zeitraum } from '@haushalt/shared/typen';

export type Endung = 'csv' | 'xlsx';

/** `Haushalt_2026-06-01_bis_2026-11-30.xlsx` bzw. `Haushalt_gefiltert_…csv`. */
export function dateinameZeitraum(zeitraum: Zeitraum, endung: Endung, gefiltert = false): string {
  return `Haushalt_${gefiltert ? 'gefiltert_' : ''}${zeitraum.von}_bis_${zeitraum.bis}.${endung}`;
}

/** `Abrechnung_bis_2026-11-30.xlsx`. */
export function dateinameAbrechnung(stichtag: Datum, endung: Endung = 'xlsx'): string {
  return `Abrechnung_bis_${stichtag}.${endung}`;
}
