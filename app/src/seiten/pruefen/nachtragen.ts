/**
 * Übergabe „Nachtragen“ von Prüfen (B4) an Erfassen (B2).
 *
 * Prüfen öffnet `#/erfassen?betrag=6437&datum=2026-12-15&quelle=nachtrag&zurueck=pruefen`.
 * Der Router (Vertrag) liest die Abfrage nicht; Erfassen liest sie mit `leseNachtragen(location.hash)`
 * und setzt Betrag, Datum und `quelle = nachtrag` (Einbindung in Welle 4, Bericht 3C).
 */
import { istGueltigesDatum } from '@haushalt/shared/datum';

export interface Nachtragen {
  betrag_cent: number;
  datum: string;
  quelle: 'nachtrag';
  /** Wohin Erfassen nach dem Speichern zurückkehrt. */
  zurueck: '/pruefen';
}

export function nachtragenHash(betrag_cent: number, datum: string): string {
  const q = new URLSearchParams({ betrag: String(betrag_cent), datum, quelle: 'nachtrag', zurueck: 'pruefen' });
  return `#/erfassen?${q.toString()}`;
}

/** Liest die Übergabe aus einem Hash; `null`, wenn keine (gültige) da ist. */
export function leseNachtragen(hash: string): Nachtragen | null {
  const frage = hash.indexOf('?');
  if (frage < 0) return null;
  const q = new URLSearchParams(hash.slice(frage + 1));
  if (q.get('quelle') !== 'nachtrag') return null;
  const betrag = Number(q.get('betrag'));
  const datum = q.get('datum') ?? '';
  if (!Number.isInteger(betrag) || betrag <= 0 || !istGueltigesDatum(datum)) return null;
  return { betrag_cent: betrag, datum, quelle: 'nachtrag', zurueck: '/pruefen' };
}
