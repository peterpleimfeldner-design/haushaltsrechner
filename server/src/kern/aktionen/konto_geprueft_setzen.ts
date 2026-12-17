import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `konto_geprueft_setzen` (Teil 1, 1.6 bzw. 1.12). */
export function kontoGeprueftSetzen(_kontext: AktionsKontext, _daten: Anfrage['konto_geprueft_setzen']): Antwort['konto_geprueft_setzen'] {
  return nichtUmgesetzt('konto_geprueft_setzen');
}
