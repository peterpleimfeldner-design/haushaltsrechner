import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `wiederkehrend_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function wiederkehrendSpeichern(_kontext: AktionsKontext, _daten: Anfrage['wiederkehrend_speichern']): Antwort['wiederkehrend_speichern'] {
  return nichtUmgesetzt('wiederkehrend_speichern');
}
