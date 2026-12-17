/**
 * Letzter Stand der Auswertung am Gerät (`einstellungen.auswertung`): Filter samt Zeitraum und Ansicht.
 * Beim ersten Öffnen: dieser Monat, Überblick. Welle 3, Agent 3D.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import type { Filter } from '@haushalt/shared/typen';
import { aendereEinstellungen, leseEinstellungen } from '../../einstellungen';
import * as z from '../../zustand';
import { filterAusDefinition, startFilter } from './kopf';

export interface AuswertungsStand {
  filter: Filter;
  ansicht: string;
}

export function ladeStand(): AuswertungsStand {
  const a = leseEinstellungen().auswertung;
  const filter = a.filter ? filterAusDefinition(JSON.stringify(a.filter)) : null;
  return { filter: filter ?? startFilter(), ansicht: a.ansicht || 'ueberblick' };
}

export function merkeStand(stand: AuswertungsStand): void {
  aendereEinstellungen((e) => ({ ...e, auswertung: { ansicht: stand.ansicht, filter: { ...stand.filter, geloeschte_zeigen: false } } }));
}

/** Der Bestand aus dem Zustand (für Ansichten, Karten und Export). */
export function bestandAusZustand(): Bestand {
  return {
    eintraege: z.eintraege.value,
    kategorien: z.kategorien.value,
    zahlungsarten: z.zahlungsarten.value,
    filter: z.alleFilter.value,
    abrechnungen: z.abrechnungen.value,
    pruefstand: z.pruefstand.value,
    wiederkehrend: z.wiederkehrend.value,
    einstellungen: z.gemeinsameEinstellungen.value,
    budgets: z.budgets.value,
    anlaesse: z.anlaesse.value,
    abzeichen: z.abzeichen.value,
    wuensche: z.wuensche.value,
    namen: z.namen.value,
    person: z.person.value,
  };
}
