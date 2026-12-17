/**
 * Aktion `anmelden`: ID-Token einmal über `tokeninfo` prüfen und ein Sitzungstoken ausstellen (Teil 1, 1.5).
 * Welle 1, Agent 1F.
 */
import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from './umgebung';

export function anmelden(_kontext: AktionsKontext, _daten: Anfrage['anmelden']): Antwort['anmelden'] {
  return nichtUmgesetzt('anmelden');
}
