import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `einstellungen_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function einstellungenSpeichern(_kontext: AktionsKontext, _daten: Anfrage['einstellungen_speichern']): Antwort['einstellungen_speichern'] {
  return nichtUmgesetzt('einstellungen_speichern');
}
