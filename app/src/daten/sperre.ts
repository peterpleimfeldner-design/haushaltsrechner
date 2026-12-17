/**
 * Abschottung im Vorführmodus (Teil 1, 1.10): Solange die Vorführ-Quelle aktiv ist, verweigern
 * API-Client, Datenbank und Warteschlange jeden Zugriff nach außen bzw. jeden Schreibzugriff.
 * Das Signal liegt hier (und nicht in `zustand/`), damit `api/` und `daten/` nicht vom Zustand abhängen.
 * Es steht nirgends gespeichert: Nach einem Neustart ist immer `echt` aktiv (TU12).
 */
import { signal } from '@preact/signals';
import { konfig } from '../konfig';
import type { QuellenArt } from './quelle';

/** Welche Datenquelle gerade aktiv ist. */
export const quellenArt = signal<QuellenArt>('echt');

export function istVorfuehrung(): boolean {
  return quellenArt.value === 'vorfuehrung';
}

/**
 * Prüft vor einem Schreibzugriff. Im Vorführmodus: Fehler im Entwicklungsmodus (und in Tests),
 * stilles Nein (`false`) im Betrieb.
 */
export function darfSchreiben(wo: string): boolean {
  if (!istVorfuehrung()) return true;
  if (konfig.entwicklung) throw new Error(`Schreibzugriff im Vorführmodus verweigert: ${wo}`);
  return false;
}
