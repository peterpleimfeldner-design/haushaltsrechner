/** Buchungslauf für wiederkehrende Ausgaben (Teil 1, 1.7). Welle 2, Agent 2A. */
import type { Datum, Person, Zeitpunkt } from '@haushalt/shared/typen';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { Tabellen } from './umgebung';

/** Bucht alle fälligen Einträge bis `heute` (höchstens 24 je Vorlage) und liefert ihre IDs. Nur unter der Sperre aufrufen. */
export function buchungslauf(_tabellen: Tabellen, _heute: Datum, _jetzt: Zeitpunkt, _person: Person): string[] {
  return nichtUmgesetzt('buchungslauf');
}
