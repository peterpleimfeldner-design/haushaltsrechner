/**
 * Einstellungen am Gerät (Teil 1, 1.10): ein Eintrag `hr.einstellungen` in `localStorage`, nicht im Sheet.
 * Bleibt beim Abmelden erhalten. Lesen und Schreiben baut Welle 1, Agent 1I (`einstellungen/index.ts`).
 */
import type { Filter } from '@haushalt/shared/typen';

export const EINSTELLUNGEN_SCHLUESSEL = 'hr.einstellungen';

/** Eine spätere größere Änderung der App kann die Zahl erhöhen und die Tour einmal neu anbieten. */
export const TOUR_VERSION = 1;

export type ThemaId = 'enzian' | 'petrol' | 'schiefer' | 'kobalt';
export type Modus = 'system' | 'hell' | 'dunkel';

export const THEMEN: readonly ThemaId[] = ['enzian', 'petrol', 'schiefer', 'kobalt'];

export interface Einstellungen {
  v: 1;
  thema: ThemaId;
  modus: Modus;
  /** `prefers-reduced-motion` gilt zusätzlich immer. */
  bewegung_reduzieren: boolean;
  /** `gesehen_version: null` = Tour lief auf diesem Gerät noch nie. */
  tour: { gesehen_version: number | null; am: string | null };
  /** IDs der schon gezeigten Tipps. */
  tipps: { aus: boolean; gesehen: string[] };
  zusatz: {
    rueckblick_gesehen: string[];
    sparhinweis_weg: { schluessel: string; monat: string }[];
    budget_gezeigt: string[];
    abzeichen_gemeldet: string[];
    stand_als_seilzug: boolean;
  };
  /** Zuletzt benutzter, nicht gespeicherter Filter der Auswertung. */
  auswertung: { ansicht: string; filter: Filter | null };
}

export const STANDARD_EINSTELLUNGEN: Einstellungen = {
  v: 1,
  thema: 'enzian',
  modus: 'system',
  bewegung_reduzieren: false,
  tour: { gesehen_version: null, am: null },
  tipps: { aus: false, gesehen: [] },
  zusatz: { rueckblick_gesehen: [], sparhinweis_weg: [], budget_gezeigt: [], abzeichen_gemeldet: [], stand_als_seilzug: true },
  auswertung: { ansicht: 'ueberblick', filter: null },
};
