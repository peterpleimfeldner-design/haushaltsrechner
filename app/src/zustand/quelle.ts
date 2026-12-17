/**
 * Umschalten der Datenquelle (Teil 1, 1.10). Welle 2, Agent 2D.
 * `starteVorfuehrung()` lädt `vorfuehrung/` per `import()` und ersetzt den Inhalt aller Signale;
 * `beendeVorfuehrung()` verwirft den Bestand im Speicher und lädt die echte Quelle neu.
 */
import { signal } from '@preact/signals';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { QuellenArt } from '../daten/quelle';

/** Welche Datenquelle gerade aktiv ist. Nach einem Neustart immer `echt`. */
export const quellenArt = signal<QuellenArt>('echt');

export function starteVorfuehrung(): Promise<void> {
  return nichtUmgesetzt('starteVorfuehrung');
}

export function beendeVorfuehrung(): Promise<void> {
  return nichtUmgesetzt('beendeVorfuehrung');
}
