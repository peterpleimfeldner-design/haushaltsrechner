/**
 * Zusatzfunktion „anlaesse“: Rumpf aus Welle 0, zeigt nichts außer Platzhalter-Seiten. Gebaut von: Welle 5, Agent 5B.
 */
import type { Erweiterung } from '../index';

export const anlaesse: Erweiterung = {
  id: 'anlaesse',
  aktiv: (einstellungen) => einstellungen.funktion_anlaesse === 'an',
  routen: [
    { pfad: '/anlaesse', seite: () => import('./seite').then((m) => m.default) },
    { pfad: '/anlass/:id', seite: () => import('./seite2').then((m) => m.default) },
  ],
};
