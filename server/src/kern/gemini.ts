/** Anfrage an Gemini bauen und Antwort prüfen (Teil 1, 1.8). Welle 2, Agent 2C. */
import type { BelegVorschlag, KiFehler } from '@haushalt/shared/api';
import type { Datum, Kategorie } from '@haushalt/shared/typen';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { NetzOptionen, Umgebung } from './umgebung';

export interface GeminiErgebnis {
  vorschlag: BelegVorschlag | null;
  ki_fehler: KiFehler | null;
  tokens: { prompt: number; antwort: number; gesamt: number } | null;
  dauer_ms: number;
}

export function baueAnfrage(
  _modell: string,
  _schluessel: string,
  _mime: string,
  _bild_base64: string,
  _kategorien: readonly Kategorie[],
): { url: string; optionen: NetzOptionen } {
  return nichtUmgesetzt('baueAnfrage');
}

/** Reine Prüfung des Ergebnisses (Teil 1, 1.8). */
export function pruefeKiErgebnis(_roh: unknown, _kategorien: readonly Kategorie[], _heute: Datum): { vorschlag: BelegVorschlag | null; ki_fehler: KiFehler | null } {
  return nichtUmgesetzt('pruefeKiErgebnis');
}

export function leseBelegAus(
  _umgebung: Umgebung,
  _mime: string,
  _bild_base64: string,
  _kategorien: readonly Kategorie[],
  _heute: Datum,
): GeminiErgebnis {
  return nichtUmgesetzt('leseBelegAus');
}
