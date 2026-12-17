/** Erfolge, Team-Ziele und Belohnungen (Teil 2, 2.13.6). Welle 5, Agent 5D. */
import type { Bestand } from '../bestand';
import { nichtUmgesetzt } from '../nicht-umgesetzt';
import type { Abrechnung, AbzeichenId, AbzeichenZeile, Datum, Eintrag, Monat, Person, Wunsch } from '../typen';

export interface Serie {
  laenge: number;
  seit_monat: Monat | null;
  laufender_monat_offen: boolean;
}

export interface ErreichtesAbzeichen {
  abzeichen_id: AbzeichenId;
  empfaenger: Person;
  team: boolean;
  erreicht_am: Datum;
}

export interface Fortschritt {
  abzeichen_id: AbzeichenId;
  team: boolean;
  person?: Person;
  ziel: number;
  ist_a: number;
  ist_b: number;
  erreicht: boolean;
}

export function istPuenktlich(_abrechnungen: readonly Abrechnung[], _eintraege: readonly Eintrag[], _monat: Monat): boolean {
  return nichtUmgesetzt('istPuenktlich');
}

export function serie(_abrechnungen: readonly Abrechnung[], _eintraege: readonly Eintrag[], _heute: Datum): Serie {
  return nichtUmgesetzt('serie');
}

/** Persönliches Abzeichen: eine Zeile; Team-Ziel: zwei (A und B). */
export function abzeichen(_bestand: Bestand, _heute: Datum): ErreichtesAbzeichen[] {
  return nichtUmgesetzt('abzeichen');
}

export function fortschritt(_bestand: Bestand, _heute: Datum): Fortschritt[] {
  return nichtUmgesetzt('fortschritt');
}

/** Aktive Wünsche der Person, die nicht in einer offenen Belohnung stecken; sind alle vergeben, wieder alle aktiven. */
export function ziehbareWuensche(_wuensche: readonly Wunsch[], _abzeichen_zeilen: readonly AbzeichenZeile[], _person: Person): Wunsch[] {
  return nichtUmgesetzt('ziehbareWuensche');
}
