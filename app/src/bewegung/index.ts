/**
 * Einzige Stelle für Bewegung und Haptik (Teil 3, 3.5). Kein Bildschirm ruft `startViewTransition`
 * oder `vibrate` direkt auf (Test BW5). Welle 1, Agent 1I.
 */
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';

/** Falsch bei `prefers-reduced-motion` oder der Einstellung „Bewegung reduzieren“. */
export function bewegungErlaubt(): boolean {
  return nichtUmgesetzt('bewegungErlaubt');
}

/** Läuft von `von` nach `bis` (M3) und ruft `schritt` je Bild; ohne Bewegung sofort mit dem Endwert. Liefert eine Abbruchfunktion. */
export function zaehleHoch(_von: number, _bis: number, _schritt: (wert: number) => void, _dauer_ms?: number): () => void {
  return nichtUmgesetzt('zaehleHoch');
}

/** Führt `aenderung` genau einmal aus, mit View Transition, wenn vorhanden und erlaubt (M4). */
export function uebergang(_aenderung: () => void): Promise<void> {
  return nichtUmgesetzt('uebergang');
}

/** Kurzes Vibrieren (M5): `speichern` = 12 ms, `abschliessen` = [12, 60, 12]. */
export function haptik(_art: 'speichern' | 'abschliessen'): void {
  nichtUmgesetzt('haptik');
}
