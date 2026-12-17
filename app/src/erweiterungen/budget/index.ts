/**
 * Zusatzfunktion „budget“ (Teil 3, 3.13): Gesamtbudget und Budgets je Kategorie, sanfte Hinweise auf der
 * Startseite und im Erfassen-Blatt, Seite „Budgets“ unter Mehr und Ansicht „Budget“ in der Auswertung.
 * Welle 5, Agent 5A.
 *
 * Diese Datei bleibt klein, weil sie im ersten Laden steckt: Hinweise (`logik.ts`), Seite und Ansicht sind
 * eigene Bündelteile. Die Logik wird erst geladen, wenn der Schalter an ist; bis dahin liefern die
 * Andockstellen nichts. Ein Signal sorgt dafür, dass Start und Erfassen nach dem Laden neu zeichnen.
 */
import { signal } from '@preact/signals';
import { h } from 'preact';
import type { AnsichtProps, Erweiterung } from '../index';

type Logik = typeof import('./logik');
type AnsichtModul = typeof import('./ansicht');

const logik = signal<Logik | null>(null);
const ansichtModul = signal<AnsichtModul | null>(null);
let logikLaedt: Promise<Logik> | null = null;
let ansichtLaedt: Promise<AnsichtModul> | null = null;

/** Lädt den Bündelteil mit den Hinweisen (einmal). */
export function ladeLogik(): Promise<Logik> {
  logikLaedt ??= import('./logik').then((m) => {
    logik.value = m;
    return m;
  });
  return logikLaedt;
}

/** Lädt den Bündelteil der Ansicht „Budget“ (einmal). */
export function ladeAnsicht(): Promise<AnsichtModul> {
  ansichtLaedt ??= import('./ansicht').then((m) => {
    ansichtModul.value = m;
    return m;
  });
  return ansichtLaedt;
}

/** Hülle der Ansicht: zeigt die echte Ansicht, sobald ihr Bündelteil da ist. */
function BudgetAnsichtHuelle(p: AnsichtProps) {
  const m = ansichtModul.value;
  if (!m) {
    void ladeAnsicht();
    return h('p', { class: 'nebentext', role: 'status' }, 'Budget wird geladen …');
  }
  return h(m.BudgetAnsicht, p);
}

export const budget: Erweiterung = {
  id: 'budget',
  aktiv: (einstellungen) => {
    const an = einstellungen.funktion_budget === 'an';
    if (an) void ladeLogik();
    return an;
  },
  routen: [{ pfad: '/budgets', seite: () => import('./seite').then((m) => m.default) }],
  mehrEintraege: [{ text: 'Budgets', symbol: 'muenzen', pfad: '/budgets' }],
  startKarten: [(bestand, heute) => logik.value?.startKarte(bestand, heute) ?? null],
  erfassenHinweis: (entwurf, bestand, heute) => logik.value?.budgetHinweis(entwurf, bestand, heute) ?? null,
  auswertungAnsichten: [{ id: 'budget', name: 'Budget', ansicht: BudgetAnsichtHuelle }],
};
