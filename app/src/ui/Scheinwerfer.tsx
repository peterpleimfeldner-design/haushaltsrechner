/**
 * `Scheinwerfer` (Teil 3, 3.7): dunkelt alles außer einem Ziel ab (Ausschnitt mit 12 px Rundung),
 * nur für die Tour. Wechselt das Ziel, gleitet der Ausschnitt in `--dauer-kurz` (M4); ohne Bewegung
 * springt er. Stumm für Vorleseprogramme – den Text trägt die Sprechblase.
 */
import type { Rechteck } from './Sprechblase';

/** Luft um das Ziel. */
const RAND = 8;

export interface ScheinwerferProps {
  /** Ohne Ziel: alles abgedunkelt. */
  ziel: Rechteck | null;
}

export function Scheinwerfer({ ziel }: ScheinwerferProps) {
  return (
    <div class="scheinwerfer" aria-hidden="true" data-ziel={ziel ? 'ja' : 'nein'}>
      {ziel ? (
        <span
          class="scheinwerfer-loch"
          style={{
            top: `${Math.round(ziel.y - RAND)}px`,
            left: `${Math.round(ziel.x - RAND)}px`,
            width: `${Math.round(ziel.breite + 2 * RAND)}px`,
            height: `${Math.round(ziel.hoehe + 2 * RAND)}px`,
          }}
        />
      ) : null}
    </div>
  );
}
