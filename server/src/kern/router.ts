/**
 * Umschlag lesen, Sitzung prüfen, Aktion aufrufen, Fehler in JSON wandeln (Teil 1, 1.4). Welle 1, Agent 1F.
 * Wirft nie: Jede Ausnahme wird zu `{ ok: false, fehler: { code: 'SERVER' } }`.
 */
import type { AntwortUmschlag } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { Umgebung } from './umgebung';

/** Verarbeitet den Rumpf einer POST-Anfrage (Text mit JSON). */
export function verarbeiteAnfrage(_umgebung: Umgebung, _rohtext: string): AntwortUmschlag {
  return nichtUmgesetzt('verarbeiteAnfrage');
}
