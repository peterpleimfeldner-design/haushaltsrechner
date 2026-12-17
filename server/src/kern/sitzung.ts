/** Sitzungstoken ausstellen und prüfen (Teil 1, 1.5). Welle 1, Agent 1F. */
import type { Person } from '@haushalt/shared/typen';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { Umgebung } from './umgebung';

/** Laufzeit 30 Tage; Erneuerung, wenn weniger als 15 Tage übrig sind. */
export const SITZUNG_TAGE = 30;
export const ERNEUERN_UNTER_TAGEN = 15;

export interface SitzungsNutzlast {
  /** Person. */
  p: Person;
  /** Ablauf als Unix-Sekunden. */
  x: number;
  /** Generation (`SITZUNG_GEN`). */
  g: number;
}

export interface GepruefteSitzung {
  person: Person;
  /** Neues Token, wenn die Restlaufzeit unter 15 Tagen lag; sonst `null`. */
  erneuert: string | null;
}

export function stelleSitzungAus(_umgebung: Umgebung, _person: Person): { sitzung: string; gueltig_bis: Date } {
  return nichtUmgesetzt('stelleSitzungAus');
}

/** Wirft `AktionsFehler('NICHT_ANGEMELDET')` bei ungültiger, abgelaufener oder alter Sitzung. */
export function pruefeSitzung(_umgebung: Umgebung, _sitzung: string): GepruefteSitzung {
  return nichtUmgesetzt('pruefeSitzung');
}
