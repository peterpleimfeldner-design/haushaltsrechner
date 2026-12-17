import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `wunsch_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function wunschSpeichern(_kontext: AktionsKontext, _daten: Anfrage['wunsch_speichern']): Antwort['wunsch_speichern'] {
  return nichtUmgesetzt('wunsch_speichern');
}
