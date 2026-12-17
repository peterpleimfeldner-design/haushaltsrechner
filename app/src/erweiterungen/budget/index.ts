/**
 * Zusatzfunktion „budget“: Rumpf aus Welle 0, zeigt nichts außer Platzhalter-Seiten. Gebaut von: Welle 5, Agent 5A.
 */
import type { Erweiterung } from '../index';

export const budget: Erweiterung = {
  id: 'budget',
  aktiv: (einstellungen) => einstellungen.funktion_budget === 'an',
  routen: [
    { pfad: '/budgets', seite: () => import('./seite').then((m) => m.default) },
  ],
};
