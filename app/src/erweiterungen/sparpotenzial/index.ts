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
import { plusTage } from '@haushalt/shared/datum';
import type { Eintrag } from '@haushalt/shared/typen';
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

/**
 * So viele Tage Einträge braucht es, bevor Sparhinweise und Vergleich erscheinen (Peter, 18.12.2026: „in den ersten
 * zwei, drei Monaten nicht, auf zehn Eingaben sagt das noch nichts aus“).
 */
export const SPAR_MINDESTENS_TAGE = 90;

/** Ab diesem Tag gibt es genug Daten; `null` ohne Einträge. */
export function sparpotenzialAb(eintraege: readonly Eintrag[]): string | null {
  let erster: string | null = null;
  for (const e of eintraege) if (!e.geloescht && (erster === null || e.datum < erster)) erster = e.datum;
  return erster === null ? null : plusTage(erster, SPAR_MINDESTENS_TAGE);
}

function genugDaten(p: AnsichtProps): boolean {
  const ab = sparpotenzialAb(p.bestand.eintraege);
  return ab !== null && p.heute >= ab;
}

/** Hülle der Karte: zeigt nichts, bis ihr Bündelteil da ist. */
function SparKarteHuelle(p: AnsichtProps) {
  if (!genugDaten(p)) return null;
  const m = karteModul.value;
  if (!m) {
    void ladeKarte();
    return null;
  }
  return h(m.SparKarte, p);
}

/** Hülle der Ansicht „Vergleich“. */
function VergleichHuelle(p: AnsichtProps) {
  if (!genugDaten(p)) {
    const ab = sparpotenzialAb(p.bestand.eintraege);
    const tag = ab ? `${Number(ab.slice(8, 10))}.${Number(ab.slice(5, 7))}.${ab.slice(0, 4)}` : null;
    return h(
      'p',
      { class: 'nebentext', role: 'status' },
      tag
        ? `Der Vergleich braucht Einträge aus etwa drei Monaten. Ab ${tag} sagt er etwas aus.`
        : 'Der Vergleich braucht Einträge aus etwa drei Monaten.',
    );
  }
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
