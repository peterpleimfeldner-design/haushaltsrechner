import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `zahlungsarten_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function zahlungsartenSpeichern(_kontext: AktionsKontext, _daten: Anfrage['zahlungsarten_speichern']): Antwort['zahlungsarten_speichern'] {
  return nichtUmgesetzt('zahlungsarten_speichern');
}
