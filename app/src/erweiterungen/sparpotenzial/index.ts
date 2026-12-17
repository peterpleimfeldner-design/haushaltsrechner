/**
 * Zusatzfunktion „sparpotenzial“: Rumpf aus Welle 0, zeigt nichts außer Platzhalter-Seiten. Gebaut von: Welle 5, Agent 5E.
 */
import type { Erweiterung } from '../index';

export const sparpotenzial: Erweiterung = {
  id: 'sparpotenzial',
  aktiv: (einstellungen) => einstellungen.funktion_sparpotenzial === 'an',
};
