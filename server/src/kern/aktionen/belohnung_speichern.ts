import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `belohnung_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function belohnungSpeichern(_kontext: AktionsKontext, _daten: Anfrage['belohnung_speichern']): Antwort['belohnung_speichern'] {
  return nichtUmgesetzt('belohnung_speichern');
}
