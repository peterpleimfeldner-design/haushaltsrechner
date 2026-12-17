/** Kleine Helfer der Rückblick-Seiten (eigener Bündelteil mit den Seiten). Welle 5, Agent 5C. */
import { heuteWien, istGueltigesDatum } from '@haushalt/shared/datum';
import { monatsName } from '@haushalt/shared/zusatz/rueckblick';
import { quelle } from '../../zustand/index';

/** Kalendertag der aktiven Quelle (Vorführung und Tests stellen ihn fest), sonst heute in Wien. */
export function heute(): string {
  return quelle.value?.heute() ?? heuteWien(new Date());
}

export function istMonat(text: string | undefined): text is string {
  return typeof text === 'string' && /^\d{4}-\d{2}$/.test(text) && istGueltigesDatum(`${text}-01`);
}

/** „November“, mit Jahr, wenn es nicht das Jahr von heute ist. */
export function monatTitel(monat: string, heuteDatum: string): string {
  const name = monatsName(monat);
  return monat.slice(0, 4) === heuteDatum.slice(0, 4) ? name : `${name} ${monat.slice(0, 4)}`;
}
