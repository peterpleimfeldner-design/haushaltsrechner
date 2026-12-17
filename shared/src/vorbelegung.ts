/** Vorbelegung je Kategorie, häufige Kategorien und Zahlungsarten (Teil 2, 2.7). Welle 1, Agent 1B. */
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Datum, Eintrag, Kategorie, TeilArt, Zahlungsart } from './typen';

export interface TeilungVorbelegung {
  teil_art: TeilArt;
  teil_a: number;
  teil_b: number;
}

/** Teilung des zuletzt erfassten Eintrags der Kategorie (ohne Korrekturen); fester Betrag oder keiner → `V 1:1`. */
export function vorbelegungFuerKategorie(_eintraege: readonly Eintrag[], _kategorie_id: string): TeilungVorbelegung {
  return nichtUmgesetzt('vorbelegungFuerKategorie');
}

/** Aktive Kategorien nach Zahl der Einträge der letzten 90 Tage, bei Gleichstand nach `reihenfolge`. */
export function haeufigeKategorien(_eintraege: readonly Eintrag[], _kategorien: readonly Kategorie[], _heute: Datum): Kategorie[] {
  return nichtUmgesetzt('haeufigeKategorien');
}

/** Aktive Zahlungsarten; `konto` zuerst, dann nach Zahl der letzten 90 Tage, dann `reihenfolge`. */
export function haeufigeZahlungsarten(
  _eintraege: readonly Eintrag[],
  _zahlungsarten: readonly Zahlungsart[],
  _heute: Datum,
): Zahlungsart[] {
  return nichtUmgesetzt('haeufigeZahlungsarten');
}
