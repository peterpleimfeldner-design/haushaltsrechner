/** Geführte Tour (Teil 3, 3.11). Welle 3, Agent 3G. Bildschirme nutzen nur `starte` und `ANKER`. */
import { signal } from '@preact/signals';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';

export { ANKER } from './anker';

/** Wahr, solange die Tour läuft. */
export const laeuft = signal(false);

/** Startet die Tour im Vorführmodus, wahlweise bei einem bestimmten Schritt (`id` aus `schritte.ts`). */
export function starte(_ab_schritt?: string): Promise<void> {
  return nichtUmgesetzt('starte');
}

/** Beendet die Tour und die Vorführung; die eigenen Daten kommen zurück. */
export function beende(): Promise<void> {
  return nichtUmgesetzt('beende');
}
