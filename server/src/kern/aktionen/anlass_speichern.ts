import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `anlass_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function anlassSpeichern(_kontext: AktionsKontext, _daten: Anfrage['anlass_speichern']): Antwort['anlass_speichern'] {
  return nichtUmgesetzt('anlass_speichern');
}
