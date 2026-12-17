import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `beleg_holen` (Teil 1, 1.6 bzw. 1.12). */
export function belegHolen(_kontext: AktionsKontext, _daten: Anfrage['beleg_holen']): Antwort['beleg_holen'] {
  return nichtUmgesetzt('beleg_holen');
}
