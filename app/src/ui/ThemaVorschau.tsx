/**
 * `ThemaVorschau` (Teil 3, 3.7): kleine Vorschau eines Themes – Satz, Betrag und Teilungsbalken in
 * dessen Farben und Schrift. Die Vorschau trägt `data-thema` und `data-modus` selbst, damit die
 * Theme-Dateien ihre Tokens dort setzen. Gewählt: Rand `--tinte` und Häkchen.
 */
import type { Namen } from '@haushalt/shared/typen';
import type { ThemaId } from '../einstellungen/typen';
import { Symbol } from './Symbol';
import { Teilungsbalken } from './Teilungsbalken';

export interface ThemaVorschauProps {
  thema: ThemaId;
  /** Anzeigename, z. B. „Enzian und Marille“. */
  name: string;
  /** Wirksamer Modus, in dem die Vorschau gezeigt wird. */
  modus: 'hell' | 'dunkel';
  gewaehlt: boolean;
  namen: Namen;
  onWahl: (thema: ThemaId) => void;
}

export function ThemaVorschau({ thema, name, modus, gewaehlt, namen, onWahl }: ThemaVorschauProps) {
  return (
    <button type="button" class="themavorschau" aria-pressed={gewaehlt ? 'true' : 'false'} aria-label={name} onClick={() => onWahl(thema)}>
      <span class="themavorschau-flaeche" data-thema={thema} data-modus={modus} aria-hidden="true">
        <span class="themavorschau-satz">Du bekommst</span>
        <span class="themavorschau-betrag">107,91&nbsp;€</span>
        <Teilungsbalken a_cent={2} b_cent={1} namen={namen} groesse="zeile" />
      </span>
      <span class="themavorschau-name" aria-hidden="true">
        {gewaehlt ? <Symbol name="haekchen" groesse={18} /> : null}
        {name}
      </span>
    </button>
  );
}
