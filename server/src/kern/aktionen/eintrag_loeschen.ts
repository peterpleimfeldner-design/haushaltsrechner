import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `eintrag_loeschen` (Teil 1, 1.6 bzw. 1.12). */
export function eintragLoeschen(_kontext: AktionsKontext, _daten: Anfrage['eintrag_loeschen']): Antwort['eintrag_loeschen'] {
  return nichtUmgesetzt('eintrag_loeschen');
}
