import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `abrechnung_ausgeglichen` (Teil 1, 1.6 bzw. 1.12). */
export function abrechnungAusgeglichen(_kontext: AktionsKontext, _daten: Anfrage['abrechnung_ausgeglichen']): Antwort['abrechnung_ausgeglichen'] {
  return nichtUmgesetzt('abrechnung_ausgeglichen');
}
