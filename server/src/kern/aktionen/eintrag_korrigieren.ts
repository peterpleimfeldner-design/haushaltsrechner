import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `eintrag_korrigieren` (Teil 1, 1.6 bzw. 1.12). */
export function eintragKorrigieren(_kontext: AktionsKontext, _daten: Anfrage['eintrag_korrigieren']): Antwort['eintrag_korrigieren'] {
  return nichtUmgesetzt('eintrag_korrigieren');
}
