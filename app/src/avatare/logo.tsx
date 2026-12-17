/**
 * Baustein `Logo` (Teil 3, 3.15): das App-Zeichen „die geteilte Münze“ für Anmelden,
 * Willkommen und „Über“. Ein Kreis mit schräger Lücke (8°), links Person A, rechts Person B.
 *
 * Die Form ist dieselbe wie in `app/logo/logo.svg` (ein Test vergleicht beide). In der App
 * nimmt das Zeichen die Farben `--a` und `--b` des aktiven Themes; das App-Symbol am
 * Startbildschirm bleibt fest in Enzian und Marille.
 */

/** Pfade der zwei Münzhälften im Raster 100 (Münzkreis Radius 28 um 50/50). */
export const LOGO_PFADE = {
  links: 'M56.61 22.79A28 28 0 1 0 48.85 77.98Z',
  rechts: 'M59.86 23.79A28 28 0 0 1 52.25 77.91Z',
} as const;

/** Ausschnitt ohne Grund: genau der Münzkreis. */
export const LOGO_VIEWBOX = '22 22 56 56';

export interface LogoEigenschaften {
  /** Kantenlänge in Pixeln, Standard 48. */
  groesse?: number;
  /** Name für Vorleseprogramme. */
  titel?: string;
  /** Steht der Name schon sichtbar daneben, ist das Zeichen nur Schmuck. */
  schmuck?: boolean;
}

export function Logo({ groesse = 48, titel = 'Haushaltsrechner', schmuck = false }: LogoEigenschaften) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={LOGO_VIEWBOX}
      width={groesse}
      height={groesse}
      focusable="false"
      class="logo"
      role={schmuck ? undefined : 'img'}
      aria-label={schmuck ? undefined : titel}
      aria-hidden={schmuck ? true : undefined}
    >
      <path d={LOGO_PFADE.links} fill="var(--a)" />
      <path d={LOGO_PFADE.rechts} fill="var(--b)" />
    </svg>
  );
}
