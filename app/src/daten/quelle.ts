/**
 * Vertrag „Datenquelle“ (Teil 1, 1.10). Die Bildschirme kennen weder IndexedDB noch den Server;
 * dahinter steht genau eine aktive Datenquelle: `echt` (Agent 2D) oder `vorfuehrung` (Agent 2G).
 * Nach Welle 0 ändert ihn nur die Koordination.
 */
import type { ReadonlySignal } from '@preact/signals';
import type { Anfrage, Antwort, Ergebnis, SchreibAktion } from '@haushalt/shared/api';
import type { Bestand } from '@haushalt/shared/bestand';

export type { Bestand } from '@haushalt/shared/bestand';

export type QuellenArt = 'echt' | 'vorfuehrung';

/** Eine Aktion in der Warteschlange (Teil 1, 1.10 „Warteschlange“). */
export interface WarteAktion {
  /** Zugleich Schlüssel. */
  op_id: string;
  aktion: SchreibAktion;
  /** Fertige Nutzlast (`Anfrage[aktion]`). */
  daten: unknown;
  /** z. B. `eintrag:<id>`, zum Zusammenfassen. */
  bezug: string;
  erstellt_am: string;
  versuche: number;
  zustand: 'wartet' | 'laeuft' | 'fehler';
  fehler?: { code: string; text: string };
}

export interface Datenquelle {
  art: QuellenArt;
  /** Ganzer Bestand (echt: aus IndexedDB; vorfuehrung: aus dem Arbeitsspeicher). */
  lade(): Promise<Bestand>;
  /**
   * Führt eine Schreibaktion aus. Echt: lokal anwenden und einreihen; vorfuehrung: mit der gemeinsamen Logik
   * im Speicher anwenden und so antworten, wie der Server antworten würde. Nicht unterstützte Aktionen
   * liefern `{ ok: false, code: 'VORFUEHRUNG' }`. Wirft nie.
   */
  fuehreAus<A extends SchreibAktion>(aktion: A, daten: Anfrage[A]): Promise<Ergebnis<Antwort[A]>>;
  /** Echt: `sync`; vorfuehrung: tut nichts. */
  gleicheAb(): Promise<void>;
  leseBeleg(bild: Blob, beleg_id: string): Promise<Antwort['beleg_auslesen']>;
  holeBeleg(beleg_datei_id: string): Promise<Blob | null>;
  /** Vorführung: immer leer. */
  wartende: ReadonlySignal<WarteAktion[]>;
  /** Kalendertag in Wien (`heuteWien(new Date())`). */
  heute(): string;
}

/** Aktionen, die die Vorführ-Quelle unterstützt (Teil 1, 1.10 und 1.12). */
export const VORFUEHRUNG_UNTERSTUETZT: readonly SchreibAktion[] = [
  'eintrag_speichern',
  'eintrag_loeschen',
  'eintrag_korrigieren',
  'kategorien_speichern',
  'zahlungsarten_speichern',
  'filter_speichern',
  'konto_geprueft_setzen',
  'abrechnung_abschliessen',
  'abrechnung_ausgeglichen',
  'abrechnung_zuruecknehmen',
  'einstellungen_speichern',
  'budget_speichern',
  'anlass_speichern',
];
