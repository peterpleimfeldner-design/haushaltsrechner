/**
 * Zusatzfunktion „Anlässe“ (Teil 3, 3.13; Welle 5, Agent 5B): Übersicht unter „Mehr“, Seite je Anlass mit
 * Bearbeiten, Vorbelegung des Anlasses im Erfassen-Blatt, wenn das Datum im Zeitraum liegt.
 * Die Seiten sind eigene Bündelteile; im ersten Laden liegt nur die kleine Vorbelegung.
 */
import type { Erweiterung } from '../index';
import { anlassHinweis, anlassVorbelegung } from './vorbelegung';

export const anlaesse: Erweiterung = {
  id: 'anlaesse',
  aktiv: (einstellungen) => einstellungen.funktion_anlaesse === 'an',
  routen: [
    { pfad: '/anlaesse', seite: () => import('./seite').then((m) => m.default) },
    { pfad: '/anlass/:id', seite: () => import('./seite2').then((m) => m.default) },
  ],
  mehrEintraege: [{ text: 'Anlässe', symbol: 'koffer', pfad: '/anlaesse' }],
  erfassenVorbelegung: anlassVorbelegung,
  erfassenHinweis: (entwurf, bestand) => anlassHinweis(entwurf, bestand),
};
