import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `filter_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function filterSpeichern(_kontext: AktionsKontext, _daten: Anfrage['filter_speichern']): Antwort['filter_speichern'] {
  return nichtUmgesetzt('filter_speichern');
}
