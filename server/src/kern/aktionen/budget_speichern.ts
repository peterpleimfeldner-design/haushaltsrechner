import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { AktionsKontext } from '../umgebung';

/** Aktion `budget_speichern` (Teil 1, 1.6 bzw. 1.12). */
export function budgetSpeichern(_kontext: AktionsKontext, _daten: Anfrage['budget_speichern']): Antwort['budget_speichern'] {
  return nichtUmgesetzt('budget_speichern');
}
