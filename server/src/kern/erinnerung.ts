/**
 * Erinnerung zum Monatsrückblick als Kalendertermin (Teil 1, 1.12). Welle 5, Agent 5C.
 * Wird täglich von `taeglich()` aufgerufen. Wirft nie; Fehler landen in `Meta.erinnerung_fehler`.
 */
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { Umgebung } from './umgebung';

export type ErinnerungsErgebnis =
  | { art: 'aus' }
  | { art: 'nicht_heute' }
  | { art: 'schon_erledigt' }
  | { art: 'nichts_offen' }
  | { art: 'termin'; termin_id: string }
  | { art: 'email' };

export function fuehreErinnerungAus(_umgebung: Umgebung): ErinnerungsErgebnis {
  return nichtUmgesetzt('fuehreErinnerungAus');
}
