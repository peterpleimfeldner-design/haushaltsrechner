/**
 * Aufteilung eines Betrags auf A und B (Teil 2, 2.2). Wer bezahlt hat, trägt den Rest-Cent.
 * Welle 1, Agent 1A.
 */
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

/** Höchstbetrag ohne Vorzeichen (Grenze des Datenmodells). */
const HOECHSTBETRAG = 9_999_999;
/** Höchstwert eines Teils im Verhältnis. */
const HOECHSTTEIL = 10_000;

/** Macht aus `-0` eine `0`, damit Vergleiche und JSON sauber bleiben. */
const ohneMinusNull = (x: number): number => (x === 0 ? 0 : x);

/**
 * Anteile in ganzen Cent; `a + b = betrag_cent`. Wirft bei verletzter Bedingung.
 *
 * Wer bezahlt hat, trägt den Rest-Cent: Der Anteil der anderen Person wird dem Betrag nach
 * abgerundet (Teil 2, 2.2). Rechnet nur mit ganzen Zahlen.
 */
export function berechneAnteile(
  betrag_cent: number,
  bezahlt_von: Person,
  teil_art: TeilArt,
  teil_a: number,
  teil_b: number,
): Anteile {
  if (!Number.isInteger(betrag_cent) || betrag_cent === 0 || Math.abs(betrag_cent) > HOECHSTBETRAG) {
    throw new RangeError(`Betrag ungültig: ${betrag_cent}`);
  }
  if (bezahlt_von !== 'A' && bezahlt_von !== 'B') {
    throw new RangeError(`Teilung: unbekannte Person ${String(bezahlt_von)}`);
  }
  const v = betrag_cent < 0 ? -1 : 1;
  const m = Math.abs(betrag_cent);

  if (teil_art === 'B') {
    if (!Number.isInteger(teil_a) || !Number.isInteger(teil_b) || teil_a < 0 || teil_b < 0 || teil_a + teil_b !== m) {
      throw new RangeError(`Teilung mit festem Betrag: ${teil_a} + ${teil_b} ≠ ${m}`);
    }
    return { a: ohneMinusNull(v * teil_a), b: ohneMinusNull(v * teil_b) };
  }

  if (teil_art !== 'V') throw new RangeError(`Teilung: unbekannte Art ${String(teil_art)}`);
  const gueltigerTeil = (t: number) => Number.isInteger(t) && t >= 0 && t <= HOECHSTTEIL;
  if (!gueltigerTeil(teil_a) || !gueltigerTeil(teil_b) || teil_a + teil_b < 1) {
    throw new RangeError(`Teilung im Verhältnis ungültig: ${teil_a}:${teil_b}`);
  }
  // Teile der Person, die NICHT bezahlt hat. m × n ≤ 9 999 999 × 10 000 < 2^53, also exakt.
  const n = bezahlt_von === 'A' ? teil_b : teil_a;
  const zaehler = m * n;
  const nenner = teil_a + teil_b;
  const q = (zaehler - (zaehler % nenner)) / nenner; // ganzzahlig abgerundet, ohne Kommazahl
  const andere = ohneMinusNull(v * q);
  const zahler = ohneMinusNull(betrag_cent - v * q);
  return bezahlt_von === 'A' ? { a: zahler, b: andere } : { a: andere, b: zahler };
}
