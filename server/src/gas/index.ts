/**
 * Dünne Adapter auf die Apps-Script-Globals (SpreadsheetApp, DriveApp, LockService, CacheService,
 * PropertiesService, UrlFetchApp, Utilities, CalendarApp, MailApp, ScriptApp). Welle 1, Agent 1E.
 * Hier steht nur die Schnittstelle, die `haupt.ts` braucht.
 */
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { Umgebung } from '../kern/umgebung';

/** Baut die Umgebung aus den Apps-Script-Globals. */
export function bauUmgebung(): Umgebung {
  return nichtUmgesetzt('bauUmgebung');
}

/**
 * Einmalige, wiederholbare Einrichtung: Ordner, Sheet, Blätter, Kopfzeilen, Textformate, Schutz,
 * Startwerte, Eigenschaften und genau ein täglicher Zeitauslöser für `taeglich` (Teil 1, 1.2, 1.3, 1.12).
 */
export function richteEin(): void {
  nichtUmgesetzt('richteEin');
}
