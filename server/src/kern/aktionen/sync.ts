import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `sync` (Teil 1, 1.6 bzw. 1.12). */
export function sync(_kontext: AktionsKontext, _daten: Anfrage['sync']): Antwort['sync'] {
  return nichtUmgesetzt('sync');
}
