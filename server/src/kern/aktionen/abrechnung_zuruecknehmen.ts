import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `abrechnung_zuruecknehmen` (Teil 1, 1.6 bzw. 1.12). */
export function abrechnungZuruecknehmen(_kontext: AktionsKontext, _daten: Anfrage['abrechnung_zuruecknehmen']): Antwort['abrechnung_zuruecknehmen'] {
  return nichtUmgesetzt('abrechnung_zuruecknehmen');
}
