/**
 * Exporte der Auswertung und der Seite „Daten speichern“ (B6 „Export“, Teil 1, 1.10). Welle 3, Agent 3D.
 * Auch für die Ansicht „Liste“ (3F): `speichereListeAlsCsv`.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { fruehestesDatum, loeseZeitraum, wendeFilterAn } from '@haushalt/shared/filter';
import type { Datum, Eintrag, Filter, Zeitraum } from '@haushalt/shared/typen';
import { csvAlsBlob, csvFuerEintraege, csvFuerZeitraum, dateinameZeitraum, excelFuerZeitraum, gibAus, type Ausgabe } from '../../export';
import { nachDatum } from '../../export/zeilen';

/** Aufgelöster Zeitraum des Filters („alles“ beginnt beim frühesten Eintrag). */
export function zeitraumVon(bestand: Bestand, filter: Filter, heute: Datum): Zeitraum {
  return loeseZeitraum(filter.zeitraum, heute, fruehestesDatum(bestand.eintraege));
}

/** Genau die gefilterten, nicht gelöschten Einträge, nach Datum. */
export function gefilterteEintraege(bestand: Bestand, filter: Filter, heute: Datum): Eintrag[] {
  const f: Filter = { ...filter, geloeschte_zeigen: false };
  return nachDatum(wendeFilterAn(bestand.eintraege, f, heute, zeitraumVon(bestand, f, heute)));
}

/** „Liste als CSV speichern“: `Haushalt_gefiltert_<von>_bis_<bis>.csv`. */
export function speichereListeAlsCsv(bestand: Bestand, filter: Filter, heute: Datum): Promise<Ausgabe> {
  const liste = gefilterteEintraege(bestand, filter, heute);
  const name = dateinameZeitraum(zeitraumVon(bestand, filter, heute), 'csv', true);
  return gibAus(csvAlsBlob(csvFuerEintraege(liste, bestand)), name);
}

/** „Zeitraum als CSV speichern“: alle Einträge des Zeitraums, ohne die übrigen Kriterien. */
export function speichereZeitraumAlsCsv(bestand: Bestand, zeitraum: Zeitraum): Promise<Ausgabe> {
  return gibAus(csvAlsBlob(csvFuerZeitraum(bestand, zeitraum)), dateinameZeitraum(zeitraum, 'csv'));
}

/** „Zeitraum als Excel speichern“ (lädt die Excel-Bibliothek erst jetzt). */
export async function speichereZeitraumAlsExcel(bestand: Bestand, zeitraum: Zeitraum): Promise<Ausgabe> {
  return gibAus(await excelFuerZeitraum(bestand, zeitraum), dateinameZeitraum(zeitraum, 'xlsx'));
}

/** Text nach dem Speichern oder bei einem Fehler. */
export function ausgabeText(a: Ausgabe | 'fehler'): string | null {
  if (a === 'heruntergeladen') return 'Gespeichert. Die Datei liegt bei deinen Downloads.';
  if (a === 'geteilt') return 'Gespeichert.';
  if (a === 'fehler') return 'Die Datei wurde nicht gespeichert. Bitte versuche es noch einmal.';
  return null;
}
