/**
 * Zusatzfunktion „rueckblick“ (Teil 3, 3.13): Karte auf der Startseite, Rückblick-Seite je Monat
 * (Ziel des Links im Kalendertermin) und die Liste „Rückblicke“ unter Mehr. Welle 5, Agent 5C.
 * Die Seiten sind eigene Bündelteile; im ersten Laden liegt nur die kleine Karte.
 */
import type { Erweiterung } from '../index';
import { rueckblickKarte } from './karte';

export const rueckblick: Erweiterung = {
  id: 'rueckblick',
  aktiv: (einstellungen) => einstellungen.funktion_rueckblick === 'an',
  routen: [
    { pfad: '/rueckblick/:monat', seite: () => import('./seite').then((m) => m.default) },
    { pfad: '/rueckblicke', seite: () => import('./seite2').then((m) => m.default) },
  ],
  startKarten: [rueckblickKarte],
  mehrEintraege: [{ text: 'Rückblicke', symbol: 'kalender', pfad: '/rueckblicke' }],
};
