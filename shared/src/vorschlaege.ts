/** Vorschlags-Engine (Teil 2, 2.7). Welle 1, Agent 1G. */
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Datum, Eintrag, Person, Vorbelegung } from './typen';

export type { Vorbelegung } from './typen';

export interface HaendlerVorschlag {
  haendler: string;
  punkte: number;
  vorbelegung: Vorbelegung;
}

export interface Schnellvorlage {
  schluessel: string;
  haendler: string;
  text: string;
  vorbelegung: Vorbelegung;
}

/** Trim, Leerzeichen zusammenfassen, klein, Umlaute und Akzente auf den Grundbuchstaben, ß → ss. */
export function normalisiere(_text: string): string {
  return nichtUmgesetzt('normalisiere');
}

/** Höchstens 5. */
export function haendlerVorschlaege(
  _eintraege: readonly Eintrag[],
  _anfang: string,
  _heute: Datum,
  _opt?: { kategorie_id?: string },
): HaendlerVorschlag[] {
  return nichtUmgesetzt('haendlerVorschlaege');
}

export function vorbelegungFuerHaendler(_eintraege: readonly Eintrag[], _haendler: string, _heute: Datum): Vorbelegung {
  return nichtUmgesetzt('vorbelegungFuerHaendler');
}

/** Höchstens 5. */
export function notizVorschlaege(
  _eintraege: readonly Eintrag[],
  _anfang: string,
  _heute: Datum,
  _opt?: { haendler?: string; kategorie_id?: string },
): string[] {
  return nichtUmgesetzt('notizVorschlaege');
}

/** Höchstens 5. */
export function anlassVorschlaege(_eintraege: readonly Eintrag[], _anfang: string, _heute: Datum): string[] {
  return nichtUmgesetzt('anlassVorschlaege');
}

/** Höchstens 3, in Cent. */
export function betragVorschlaege(
  _eintraege: readonly Eintrag[],
  _getippt: string,
  _heute: Datum,
  _opt?: { haendler?: string; kategorie_id?: string },
): number[] {
  return nichtUmgesetzt('betragVorschlaege');
}

/** Höchstens 4. */
export function schnellvorlagen(_eintraege: readonly Eintrag[], _person: Person, _heute: Datum): Schnellvorlage[] {
  return nichtUmgesetzt('schnellvorlagen');
}
