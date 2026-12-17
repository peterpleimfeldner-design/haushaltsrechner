import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `abmelden_ueberall` (Teil 1, 1.6 bzw. 1.12). */
export function abmeldenUeberall(_kontext: AktionsKontext, _daten: Anfrage['abmelden_ueberall']): Antwort['abmelden_ueberall'] {
  return nichtUmgesetzt('abmelden_ueberall');
}
