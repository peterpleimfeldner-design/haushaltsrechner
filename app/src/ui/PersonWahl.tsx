/**
 * `PersonWahl` (Teil 3, 3.7): zwei große Hälften „Peter“ / „Sabine“ in ihrer Farbe.
 * Gewählt = Füllung in der Personenfarbe, Text in `--auf-a` / `--auf-b`, dazu ein Häkchen
 * (Farbe trägt nie allein die Bedeutung).
 */
import type { Namen, Person } from '@haushalt/shared/typen';
import { Symbol } from './Symbol';
import { pfeilNavigation } from './tastatur';

export interface PersonWahlProps {
  namen: Namen;
  gewaehlt: Person | null;
  onWahl: (p: Person) => void;
  /** z. B. „Bezahlt von“. */
  beschriftung: string;
}

export function PersonWahl({ namen, gewaehlt, onWahl, beschriftung }: PersonWahlProps) {
  return (
    <div class="personwahl-block">
      <span class="feld-titel" aria-hidden="true">
        {beschriftung}
      </span>
      <div role="group" aria-label={beschriftung} class="personwahl" onKeyDown={pfeilNavigation}>
        {(['A', 'B'] as const).map((p) => {
          const ist = gewaehlt === p;
          return (
            <button
              key={p}
              type="button"
              class="personwahl-haelfte"
              data-person={p}
              data-wahl=""
              aria-pressed={ist ? 'true' : 'false'}
              onClick={() => onWahl(p)}
            >
              {ist ? <Symbol name="haekchen" groesse={20} /> : null}
              {namen[p]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
