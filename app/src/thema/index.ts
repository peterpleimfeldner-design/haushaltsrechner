/**
 * Theme und Modus anwenden (Teil 3, 3.3): `data-thema`, `data-modus` und `data-bewegung` am `<html>`,
 * Meta-Tag `theme-color`, Schriften des aktiven Themes laden. Welle 1, Agent 1I.
 */
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { Modus, ThemaId } from '../einstellungen/typen';

/** Löst „Wie das Handy“ auf und folgt Änderungen von `prefers-color-scheme`. */
export function wendeThemaAn(_thema: ThemaId, _modus: Modus): void {
  nichtUmgesetzt('wendeThemaAn');
}

/** Wirksamer Modus nach Auflösung von `system`. */
export function wirksamerModus(_modus: Modus): 'hell' | 'dunkel' {
  return nichtUmgesetzt('wirksamerModus');
}
