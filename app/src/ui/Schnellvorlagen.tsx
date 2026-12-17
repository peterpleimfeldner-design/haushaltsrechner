/**
 * `Schnellvorlagen` (Teil 3, 3.7): Zeile mit bis zu 4 Chips ganz oben im Erfassen-Blatt, z. B.
 * „Billa“ oder „Bäckerei 4,80 €“. Den Text liefert die Vorschlags-Engine (`Schnellvorlage.text`).
 * Fehlt, solange es keine Vorlage gibt.
 */
import { pfeilNavigation } from './tastatur';

export const HOECHSTENS_VORLAGEN = 4;

export interface SchnellvorlagenProps<T extends { schluessel: string; text: string }> {
  vorlagen: readonly T[];
  onWahl: (vorlage: T) => void;
  'data-tour'?: string;
}

export function Schnellvorlagen<T extends { schluessel: string; text: string }>({ vorlagen, onWahl, 'data-tour': tour }: SchnellvorlagenProps<T>) {
  if (vorlagen.length === 0) return null;
  return (
    <div class="schnellvorlagen auswahl" data-anordnung="wischen" role="group" aria-label="Schnellvorlagen" data-tour={tour} onKeyDown={pfeilNavigation}>
      {vorlagen.slice(0, HOECHSTENS_VORLAGEN).map((v) => (
        <button key={v.schluessel} type="button" class="chip chip-rand" data-wahl="" onClick={() => onWahl(v)}>
          {v.text}
        </button>
      ))}
    </div>
  );
}
