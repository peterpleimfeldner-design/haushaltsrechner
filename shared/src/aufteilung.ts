/**
 * Aufteilung eines Betrags auf A und B (Teil 2, 2.2). Wer bezahlt hat, trägt den Rest-Cent.
 * Welle 1, Agent 1A.
 */
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Person, TeilArt } from './typen';

export interface Anteile {
  a: number;
  b: number;
}

/** Ein Schnellknopf der Teilung. `text` nennt in der Oberfläche immer die Namen (`{A}`, `{B}` werden ersetzt). */
export interface Schnellwahl {
  schluessel: string;
  teil_art: TeilArt;
  teil_a: number;
  teil_b: number;
  text: string;
}

/** Schnellknöpfe: Halbe-halbe, ⅓ A, ⅔ A, nur A, nur B (Teil 2, 2.2). */
export const schnellwahl: readonly Schnellwahl[] = [
  { schluessel: '1:1', teil_art: 'V', teil_a: 1, teil_b: 1, text: 'Halbe-halbe' },
  { schluessel: '1:2', teil_art: 'V', teil_a: 1, teil_b: 2, text: '⅓ {A}, ⅔ {B}' },
  { schluessel: '2:1', teil_art: 'V', teil_a: 2, teil_b: 1, text: '⅔ {A}, ⅓ {B}' },
  { schluessel: '1:0', teil_art: 'V', teil_a: 1, teil_b: 0, text: 'nur {A}' },
  { schluessel: '0:1', teil_art: 'V', teil_a: 0, teil_b: 1, text: 'nur {B}' },
];

/** Anteile in ganzen Cent; `a + b = betrag_cent`. Wirft bei verletzter Bedingung. */
export function berechneAnteile(
  _betrag_cent: number,
  _bezahlt_von: Person,
  _teil_art: TeilArt,
  _teil_a: number,
  _teil_b: number,
): Anteile {
  return nichtUmgesetzt('berechneAnteile');
}
