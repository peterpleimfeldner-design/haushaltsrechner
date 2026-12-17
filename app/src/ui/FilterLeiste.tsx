/**
 * `FilterLeiste` (Teil 3, 3.7): aktive Kriterien als entfernbare Chips, dahinter „+ Filter“ und der
 * Stern zum Speichern. Zustände: leer (nur „+ Filter“), mit Kriterien, gespeichert (Stern gefüllt).
 */
import { Symbol } from './Symbol';

export interface FilterKriterium {
  /** Feld des Filters, z. B. `zahlungsarten`. */
  schluessel: string;
  /** Kurzer Text, z. B. „Bar, Pluxee“ (aus `beschreibeFilter`). */
  text: string;
}

export interface FilterLeisteProps {
  kriterien: readonly FilterKriterium[];
  onEntfernen: (schluessel: string) => void;
  /** Öffnet das `FilterBlatt`. */
  onFilter: () => void;
  gespeichert: boolean;
  onSpeichern: () => void;
  'data-tour'?: string;
}

export function FilterLeiste({ kriterien, onEntfernen, onFilter, gespeichert, onSpeichern, 'data-tour': tour }: FilterLeisteProps) {
  return (
    <div class="filterleiste" data-tour={tour} data-zustand={kriterien.length === 0 ? 'leer' : gespeichert ? 'gespeichert' : 'mit-kriterien'}>
      <div class="filterleiste-chips">
        {kriterien.map((k) => (
          <span key={k.schluessel} class="chip chip-aktiv">
            {k.text}
            <button type="button" class="chip-weg" aria-label={`Filter „${k.text}“ entfernen`} onClick={() => onEntfernen(k.schluessel)}>
              <Symbol name="schliessen" groesse={16} />
            </button>
          </span>
        ))}
        <button type="button" class="chip chip-rand" aria-label="Filter hinzufügen" onClick={onFilter}>
          <Symbol name="plus" groesse={16} />
          Filter
        </button>
      </div>
      {kriterien.length > 0 ? (
        <button
          type="button"
          class="filterleiste-stern"
          aria-label="Filter speichern"
          aria-pressed={gespeichert ? 'true' : 'false'}
          data-gefuellt={gespeichert ? 'ja' : 'nein'}
          onClick={onSpeichern}
        >
          <Symbol name="stern" />
        </button>
      ) : null}
    </div>
  );
}
