/**
 * Platzhalter für Funktionen, deren Signatur in Welle 0 feststeht,
 * deren Inhalt aber ein Agent einer späteren Welle baut.
 */
export class NichtUmgesetzt extends Error {
  constructor(funktion: string) {
    super(`Nicht umgesetzt: ${funktion}`);
    this.name = 'NichtUmgesetzt';
  }
}

/** Wirft immer. Rückgabetyp `never`, damit jede Signatur damit erfüllt ist. */
export function nichtUmgesetzt(funktion: string): never {
  throw new NichtUmgesetzt(funktion);
}
