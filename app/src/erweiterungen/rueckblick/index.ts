/**
 * Zusatzfunktion „rueckblick“: Rumpf aus Welle 0, zeigt nichts außer Platzhalter-Seiten. Gebaut von: Welle 5, Agent 5C.
 */
import type { Erweiterung } from '../index';

export const rueckblick: Erweiterung = {
  id: 'rueckblick',
  aktiv: (einstellungen) => einstellungen.funktion_rueckblick === 'an',
  routen: [
    { pfad: '/rueckblick/:monat', seite: () => import('./seite').then((m) => m.default) },
    { pfad: '/rueckblicke', seite: () => import('./seite2').then((m) => m.default) },
  ],
};
