/** Duplikate (Teil 2, 2.5). Welle 1, Agent 1B. */
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Eintrag, EintragEingabe } from './typen';

/** Kandidat für die Suche: ein gespeicherter Eintrag oder ein Entwurf vor dem Speichern. */
export type DuplikatKandidat = Pick<EintragEingabe, 'id' | 'datum' | 'betrag_cent'> & { korrektur_zu?: string };

/** Andere, nicht gelöschte Einträge mit gleichem Betrag und Datum ±7 Tage; sortiert nach Abstand, dann `erfasst_am` absteigend. */
export function findeDuplikate(_kandidat: DuplikatKandidat, _eintraege: readonly Eintrag[]): Eintrag[] {
  return nichtUmgesetzt('findeDuplikate');
}

/** Paare für „Vielleicht doppelt“: der später erfasste hat `kein_duplikat = false`; jedes Paar einmal. */
export function moeglicheDoppelte(_eintraege: readonly Eintrag[]): [Eintrag, Eintrag][] {
  return nichtUmgesetzt('moeglicheDoppelte');
}
