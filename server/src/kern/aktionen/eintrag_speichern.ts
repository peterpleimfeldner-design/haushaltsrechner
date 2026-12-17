import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `eintrag_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function eintragSpeichern(_kontext: AktionsKontext, _daten: Anfrage['eintrag_speichern']): Antwort['eintrag_speichern'] {
  return nichtUmgesetzt('eintrag_speichern');
}
