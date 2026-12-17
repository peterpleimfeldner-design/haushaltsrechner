/**
 * Tipps beim ersten Benutzen (Teil 3, 3.12). Welle 3, Agent 3G.
 * Bildschirme melden Ereignisse und entscheiden nicht selbst, ob ein Tipp erscheint.
 * Bis Welle 3 tut `melde` nichts, damit Bildschirme sie schon aufrufen können.
 */
export type TippEreignis =
  | 'erfassen_offen'
  | 'kategorie_gewaehlt'
  | 'schnellvorlagen_sichtbar'
  | 'vorschlag_gefuellt'
  | 'foto_getippt'
  | 'loeschen_getippt'
  | 'eintraege_offen'
  | 'pruefen_offen'
  | 'nachgetragen'
  | 'abrechnung_offen'
  | 'filter_aktiv'
  | 'auswertung_offen'
  | 'offline_band';

export function melde(_ereignis: TippEreignis): void {
  // Welle 3, Agent 3G.
}
