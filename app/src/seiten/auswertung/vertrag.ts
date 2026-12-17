/**
 * Vertrag zwischen dem Rahmen der Auswertung (Agent 3D) und ihren Ansichten (Agent 3F, Erweiterungen).
 * Nach Welle 0 ändert ihn nur die Koordination.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import type { Eintrag, Filter, ZeitraumWahl } from '@haushalt/shared/typen';

export interface AnsichtProps {
  /** Alle Einträge (nicht vorgefiltert); Ansichten rechnen mit `statistik.ts`, die selbst filtert. */
  eintraege: readonly Eintrag[];
  bestand: Bestand;
  /** Der aktive Filter samt Zeitraum. */
  filter: Filter;
  /** Kalendertag in Wien. */
  heute: string;
  /** Ersetzt den Filter (z. B. Antippen einer Kategorie). */
  setzeFilter: (filter: Filter) => void;
  /** Setzt nur den Zeitraum (z. B. Antippen eines Monatsbalkens). */
  setzeZeitraum: (zeitraum: ZeitraumWahl) => void;
  /** Öffnet einen Eintrag (B3a). */
  oeffneEintrag: (id: string) => void;
}
