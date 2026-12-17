/**
 * CSV-Export (Teil 1, 1.10): Semikolon, CRLF, UTF-8 mit BOM, Dezimalkomma, Datum `TT.MM.JJJJ`,
 * Formelschutz. Keine Summenzeile; die Summe der Betragsspalte entspricht der Summe in der App.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import type { Eintrag, Namen, Zeitraum } from '@haushalt/shared/typen';
import { betragText, datumText, eintraegeIm, exportZeilen, schuetzeFormel, spalten, type ExportZeile } from './zeilen';

const BOM = '﻿';
const ZEILENENDE = '\r\n';

/** Spaltenköpfe mit den Namen der beiden Personen. */
export const SPALTEN_CSV = (namen: Namen): string[] => spalten(namen);

/** Ein Feld; Anführungszeichen, wenn Semikolon, Anführungszeichen oder Zeilenumbruch vorkommen. */
function feld(text: string): string {
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Freier Text: erst Formelschutz, dann Feld. */
const text = (wert: string): string => feld(schuetzeFormel(wert));

function zeile(z: ExportZeile): string {
  return [
    datumText(z.datum),
    text(z.haendler),
    text(z.kategorie),
    betragText(z.betrag_cent),
    text(z.bezahlt_von),
    text(z.zahlungsart),
    text(z.teilung),
    betragText(z.anteil_a_cent),
    betragText(z.anteil_b_cent),
    text(z.anlass),
    text(z.notiz),
    z.abgerechnet === '' ? '' : datumText(z.abgerechnet),
    text(z.erfasst_von),
    z.erfasst_am ? `${datumText(z.erfasst_am.datum)} ${z.erfasst_am.zeit}` : '',
  ].join(';');
}

/** Genau die übergebene, schon gefilterte Liste in der gezeigten Reihenfolge. */
export function csvFuerEintraege(eintraege: readonly Eintrag[], bestand: Bestand): string {
  const kopf = spalten(bestand.namen).map(text).join(';');
  const zeilen = exportZeilen(eintraege, bestand).map(zeile);
  return BOM + [kopf, ...zeilen].map((z) => z + ZEILENENDE).join('');
}

/** Alle nicht gelöschten Einträge im Zeitraum, offen und abgerechnet, nach Datum. */
export function csvFuerZeitraum(bestand: Bestand, zeitraum: Zeitraum): string {
  return csvFuerEintraege(eintraegeIm(bestand, zeitraum), bestand);
}

/** CSV-Text als Datei für „Teilen“ oder Download. */
export function csvAlsBlob(csv: string): Blob {
  return new Blob([csv], { type: 'text/csv;charset=utf-8' });
}
