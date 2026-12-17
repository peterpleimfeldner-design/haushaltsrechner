/**
 * Zusatzfunktion „erfolge“: Rumpf aus Welle 0, zeigt nichts außer Platzhalter-Seiten. Gebaut von: Welle 5, Agent 5D.
 */
import type { Erweiterung } from '../index';

export const erfolge: Erweiterung = {
  id: 'erfolge',
  aktiv: (einstellungen) => einstellungen.funktion_erfolge === 'an',
  routen: [
    { pfad: '/erfolge', seite: () => import('./seite').then((m) => m.default) },
    { pfad: '/wunschliste', seite: () => import('./seite2').then((m) => m.default) },
  ],
};
