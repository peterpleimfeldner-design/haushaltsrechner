/**
 * Zusatzfunktion „fixkosten“: Rumpf aus Welle 0, zeigt nichts außer Platzhalter-Seiten. Gebaut von: Welle 5, Agent 5C.
 */
import type { Erweiterung } from '../index';

export const fixkosten: Erweiterung = {
  id: 'fixkosten',
  aktiv: (einstellungen) => einstellungen.funktion_fixkosten === 'an',
  routen: [
    { pfad: '/fixkosten', seite: () => import('./seite').then((m) => m.default) },
  ],
};
