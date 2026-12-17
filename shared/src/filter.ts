/** Filter-Engine und Zeiträume (Teil 2, 2.10.1 und 2.10.2). Welle 1, Agent 1H. */
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type { Datum, Eintrag, Filter, Kategorie, Namen, Zahlungsart, Zeitraum, ZeitraumWahl } from './typen';

export type { Filter, Zeitraum, ZeitraumWahl, RelativerZeitraum } from './typen';

export type Schritt = 'monat' | 'quartal' | 'jahr';

export interface ZeitSchritt {
  /** `"2026-11"`, `"2026-Q4"` oder `"2026"`. */
  schluessel: string;
  von: Datum;
  bis: Datum;
}

/** `fruehestes` = frühestes Belegdatum (für `alles`), sonst heute. */
export function loeseZeitraum(_wahl: ZeitraumWahl, _heute: Datum, _fruehestes?: Datum): Zeitraum {
  return nichtUmgesetzt('loeseZeitraum');
}

/** Der gleich lange Zeitraum unmittelbar davor. */
export function vorperiode(_z: Zeitraum): Zeitraum {
  return nichtUmgesetzt('vorperiode');
}

/** Derselbe Zeitraum ein Jahr früher; 29.02. wird 28.02. */
export function vorjahr(_z: Zeitraum): Zeitraum {
  return nichtUmgesetzt('vorjahr');
}

/** Teilt den Zeitraum in Schritte; Ränder beschnitten, leere Schritte erscheinen. */
export function schritte(_z: Zeitraum, _schritt: Schritt): ZeitSchritt[] {
  return nichtUmgesetzt('schritte');
}

export function leererFilter(_zeitraum: ZeitraumWahl): Filter {
  return nichtUmgesetzt('leererFilter');
}

/** Wählt Einträge aus; Reihenfolge bleibt; `zeitraum` ersetzt den Zeitraum des Filters. */
export function wendeFilterAn(_eintraege: readonly Eintrag[], _filter: Filter, _heute: Datum, _zeitraum?: Zeitraum): Eintrag[] {
  return nichtUmgesetzt('wendeFilterAn');
}

/** Nur der Zeitraum ist gesetzt. */
export function istLeer(_filter: Filter): boolean {
  return nichtUmgesetzt('istLeer');
}

/** Liest ein beliebiges JSON-Objekt als Filter; `null`, wenn der Zeitraum unlesbar ist. */
export function pruefeFilter(_wert: unknown): Filter | null {
  return nichtUmgesetzt('pruefeFilter');
}

/** z. B. „Lebensmittel, Pluxee, 01.01. bis 17.12.2026“. */
export function beschreibeFilter(
  _filter: Filter,
  _kategorien: readonly Kategorie[],
  _zahlungsarten: readonly Zahlungsart[],
  _namen: Namen,
  _heute: Datum,
): string {
  return nichtUmgesetzt('beschreibeFilter');
}
