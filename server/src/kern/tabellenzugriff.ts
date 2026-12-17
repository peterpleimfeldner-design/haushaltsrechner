/**
 * Zeilen ↔ Objekte, Formelschutz, Normalisierung beim Lesen, `rev`-Zähler (Teil 1, 1.1). Welle 1, Agent 1E.
 */
import type { Eintrag } from '@haushalt/shared/typen';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { BlattName, Tabellen, Zeile, Zellwert } from './umgebung';

/** Text mit `=`, `+`, `-` oder `@` am Anfang bekommt ein `'` vorangestellt. */
export function schuetzeText(_text: string): string {
  return nichtUmgesetzt('schuetzeText');
}

/** Entfernt den Formelschutz und wandelt `Date` in `JJJJ-MM-TT` (Wien). */
export function leseZelle(_wert: Zellwert, _spalte: string): Zellwert {
  return nichtUmgesetzt('leseZelle');
}

/** Erhöht `Meta.rev` um 1 und liefert den neuen Wert. Nur unter der Sperre aufrufen. */
export function naechsteRev(_tabellen: Tabellen): number {
  return nichtUmgesetzt('naechsteRev');
}

/** Aktueller Wert von `Meta.rev`. */
export function aktuelleRev(_tabellen: Tabellen): number {
  return nichtUmgesetzt('aktuelleRev');
}

export function zeileZuEintrag(_zeile: Zeile): Eintrag & { letzte_op_id: string } {
  return nichtUmgesetzt('zeileZuEintrag');
}

export function eintragZuZeile(_eintrag: Eintrag & { letzte_op_id: string }): Zeile {
  return nichtUmgesetzt('eintragZuZeile');
}

/** Liest ein Blatt mit Normalisierung (Formelschutz entfernt, Datum als Text, Cent-Spalten ganzzahlig). */
export function liesBlatt(_tabellen: Tabellen, _blatt: BlattName): Zeile[] {
  return nichtUmgesetzt('liesBlatt');
}
