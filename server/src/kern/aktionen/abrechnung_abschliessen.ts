import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `abrechnung_abschliessen` (Teil 1, 1.6 bzw. 1.12). */
export function abrechnungAbschliessen(_kontext: AktionsKontext, _daten: Anfrage['abrechnung_abschliessen']): Antwort['abrechnung_abschliessen'] {
  return nichtUmgesetzt('abrechnung_abschliessen');
}
