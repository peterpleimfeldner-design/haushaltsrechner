/**
 * Zusatzfunktion „sparpotenzial“ (Teil 3, 3.13): Karte „Sparpotenzial“ unter den Kennzahlen der Auswertung
 * und Ansicht „Vergleich“ mit eigenem Durchschnitt und, bei eingeschaltetem Vergleich mit Haushalten in
 * Österreich, der Referenzlinie „Richtwert“. Nie auf der Startseite, nie beim Erfassen. Welle 5, Agent 5E.
 *
 * Diese Datei steckt im ersten Laden und bleibt deshalb klein: Karte und Ansicht (samt Rechenlogik und
 * Richtwert-Tabelle) sind eigene Bündelteile und werden erst geladen, wenn die Auswertung sie zeigt.
 */
import { signal } from '@preact/signals';
import { h } from 'preact';
import type { AnsichtProps, Erweiterung } from '../index';

type KarteModul = typeof import('./karte');
type VergleichModul = typeof import('./vergleich');

const karteModul = signal<KarteModul | null>(null);
const vergleichModul = signal<VergleichModul | null>(null);
let karteLaedt: Promise<KarteModul> | null = null;
let vergleichLaedt: Promise<VergleichModul> | null = null;

/** Lädt den Bündelteil der Karte (einmal). */
export function ladeKarte(): Promise<KarteModul> {
  karteLaedt ??= import('./karte').then((m) => {
    karteModul.value = m;
    return m;
  });
  return karteLaedt;
}

/** Lädt den Bündelteil der Ansicht „Vergleich“ (einmal). */
export function ladeVergleich(): Promise<VergleichModul> {
  vergleichLaedt ??= import('./vergleich').then((m) => {
    vergleichModul.value = m;
    return m;
  });
  return vergleichLaedt;
}

/** Hülle der Karte: zeigt nichts, bis ihr Bündelteil da ist. */
function SparKarteHuelle(p: AnsichtProps) {
  const m = karteModul.value;
  if (!m) {
    void ladeKarte();
    return null;
  }
  return h(m.SparKarte, p);
}

/** Hülle der Ansicht „Vergleich“. */
function VergleichHuelle(p: AnsichtProps) {
  const m = vergleichModul.value;
  if (!m) {
    void ladeVergleich();
    return h('p', { class: 'nebentext', role: 'status' }, 'Vergleich wird geladen …');
  }
  return h(m.VergleichAnsicht, p);
}

export const sparpotenzial: Erweiterung = {
  id: 'sparpotenzial',
  aktiv: (einstellungen) => einstellungen.funktion_sparpotenzial === 'an',
  auswertungKarten: [SparKarteHuelle],
  auswertungAnsichten: [{ id: 'vergleich', name: 'Vergleich', ansicht: VergleichHuelle }],
};
