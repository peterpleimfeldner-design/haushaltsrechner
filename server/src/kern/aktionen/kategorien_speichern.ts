import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `kategorien_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function kategorienSpeichern(_kontext: AktionsKontext, _daten: Anfrage['kategorien_speichern']): Antwort['kategorien_speichern'] {
  return nichtUmgesetzt('kategorien_speichern');
}
