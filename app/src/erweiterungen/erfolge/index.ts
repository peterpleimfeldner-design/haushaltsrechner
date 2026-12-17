/**
 * Zusatzfunktion „erfolge“ (Teil 3, 3.13): Serie, Abzeichen, Team-Ziele, Wunschlisten, Aufmerksamkeiten und
 * die kleine Feier beim Abschließen. Welle 5, Agent 5D.
 *
 * Diese Datei liegt im ersten Laden und bleibt deshalb klein: Logik (`logik.ts`), Seiten und Feier sind eigene
 * Bündelteile, geladen erst bei eingeschaltetem Schalter. In der Vorführung ist die Funktion ausgeblendet
 * (Teil 1, 1.12). Schalter „Aufmerksamkeiten“ aus: keine Wunschliste unter Mehr.
 */
import { signal } from '@preact/signals';
import { h } from 'preact';
import { istVorfuehrung } from '../../daten/sperre';
import { gemeinsameEinstellungen } from '../../zustand/index';
import type { Erweiterung } from '../index';

type Logik = typeof import('./logik');
type FeierModul = typeof import('./feier');

const logik = signal<Logik | null>(null);
const feierModul = signal<FeierModul | null>(null);
let logikLaedt: Promise<Logik> | null = null;
let feierLaedt: Promise<FeierModul> | null = null;

/** Lädt den Bündelteil mit der Logik (einmal). */
export function ladeLogik(): Promise<Logik> {
  logikLaedt ??= import('./logik').then((m) => {
    logik.value = m;
    return m;
  });
  return logikLaedt;
}

function ladeFeier(): Promise<FeierModul> {
  feierLaedt ??= import('./feier').then((m) => {
    feierModul.value = m;
    return m;
  });
  return feierLaedt;
}

/** Hülle der Feier auf der Seite „Abgeschlossen“: zeigt sie, sobald ihr Bündelteil da ist. */
function FeierHuelle(p: { abrechnung_id: string }) {
  const m = feierModul.value;
  if (!m) {
    void ladeFeier();
    return null;
  }
  return h(m.Feier, p);
}

const ERFOLGE = { text: 'Erfolge', symbol: 'stern', pfad: '/erfolge' };
const WUNSCHLISTE = { text: 'Wunschliste', symbol: 'geschenk', pfad: '/wunschliste' };

export const erfolge: Erweiterung = {
  id: 'erfolge',
  aktiv: (einstellungen) => {
    const an = einstellungen.funktion_erfolge === 'an' && !istVorfuehrung();
    if (an) void ladeLogik();
    return an;
  },
  routen: [
    { pfad: '/erfolge', seite: () => import('./seite').then((m) => m.default) },
    { pfad: '/wunschliste', seite: () => import('./seite2').then((m) => m.default) },
  ],
  get mehrEintraege() {
    return gemeinsameEinstellungen.value.funktion_belohnungen === 'an' ? [ERFOLGE, WUNSCHLISTE] : [ERFOLGE];
  },
  startKarten: [(bestand, heute) => logik.value?.startKarte(bestand, heute) ?? null],
  nachAbschluss: FeierHuelle,
};
