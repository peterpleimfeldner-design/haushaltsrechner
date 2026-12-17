/**
 * Die zehn eigenen Avatar-Zeichen (Teil 3, 3.15), übernommen aus dem abgenommenen Mockup N14.
 *
 * Zeichenregeln: Raster 48 × 48, nur gefüllte Flächen (kein Strich), höchstens drei Formen,
 * Mindestdicke 3 Einheiten, erkennbar bei 24 px. Jedes Zeichen nimmt die Farbe über
 * `currentColor`; den Kreis in der Personenfarbe zeichnet der Baustein `Avatar` darunter.
 */
import type { AvatarKennung } from '@haushalt/shared/typen';
import type { ComponentChildren, FunctionComponent } from 'preact';

type Zeichenkennung = Exclude<AvatarKennung, 'initialen'>;

/** Gemeinsamer Rahmen: SVG im Raster 48, Farbe über `currentColor`, für Vorleseprogramme stumm. */
function Raster({ children }: { children: ComponentChildren }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width="100%"
      height="100%"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function Enzianbluete() {
  return (
    <Raster>
      <path d="M14 13l5 4 5-6 5 6 5-4-3 14c-1 4-4 6-7 6s-6-2-7-6z" />
      <rect x="22.5" y="32" width="3" height="8" rx="1.5" />
    </Raster>
  );
}

export function Marille() {
  return (
    <Raster>
      <path d="M24 18c6-2 12 2 12 9 0 6-5 11-12 11s-12-5-12-11c0-7 6-11 12-9z" />
      <path d="M24 17c1-5 5-8 11-8-1 5-5 8-11 8z" />
    </Raster>
  );
}

export function Berg() {
  return (
    <Raster>
      <path d="M7 36 19 15l6 10 4-6 12 17z" />
    </Raster>
  );
}

export function Welle() {
  return (
    <Raster>
      <path d="M8 19c4-5 8-5 12 0s8 5 12 0c3-3 5-4 8-3v5c-3-1-5 0-8 3-4 5-8 5-12 0s-8-5-12 0z" />
      <path d="M8 29c4-5 8-5 12 0s8 5 12 0c3-3 5-4 8-3v5c-3-1-5 0-8 3-4 5-8 5-12 0s-8-5-12 0z" />
    </Raster>
  );
}

export function Tanne() {
  return (
    <Raster>
      <path d="M24 7l10 13h-5l8 11H11l8-11h-5z" />
      <rect x="21.5" y="31" width="5" height="8" />
    </Raster>
  );
}

export function Sonne() {
  return (
    <Raster>
      <circle cx="24" cy="24" r="8" />
      <path d="M36.5 25.6L43.5 24.0L36.5 22.4ZM31.7 34.0L37.8 37.8L34.0 31.7ZM22.4 36.5L24.0 43.5L25.6 36.5ZM14.0 31.7L10.2 37.8L16.3 34.0ZM11.5 22.4L4.5 24.0L11.5 25.6ZM16.3 14.0L10.2 10.2L14.0 16.3ZM25.6 11.5L24.0 4.5L22.4 11.5ZM34.0 16.3L37.8 10.2L31.7 14.0Z" />
    </Raster>
  );
}

export function Mond() {
  return (
    <Raster>
      <path d="M28 9a15 15 0 1 0 12 22A12 12 0 0 1 28 9z" />
    </Raster>
  );
}

export function Vogel() {
  return (
    <Raster>
      <path d="M8 22c5-3 10-2 14 2 2-7 8-11 15-10l3 1-4 3c1 9-6 16-15 16-6 0-11-4-13-12z" />
    </Raster>
  );
}

export function Haus() {
  return (
    <Raster>
      <path d="M9 24 24 11l15 13v14H29v-9h-10v9H9z" />
    </Raster>
  );
}

export function Blatt() {
  return (
    <Raster>
      <path d="M11 37c-1-14 8-25 27-26 0 19-11 28-25 27z" />
      <path d="M9 41l5-7 2 2-5 7z" />
    </Raster>
  );
}

/** Kennung → Zeichen. Die Kennungen stehen im Vertrag (`AVATARE` in `shared/src/typen.ts`). */
export const AVATAR_ZEICHEN: Record<Zeichenkennung, FunctionComponent> = {
  enzian: Enzianbluete,
  marille: Marille,
  berg: Berg,
  welle: Welle,
  tanne: Tanne,
  sonne: Sonne,
  mond: Mond,
  vogel: Vogel,
  haus: Haus,
  blatt: Blatt,
};

/** Kennung → Name für die Auswahl (Mehr → Darstellung). */
export const AVATAR_NAMEN: Record<Zeichenkennung, string> = {
  enzian: 'Enzianblüte',
  marille: 'Marille',
  berg: 'Berg',
  welle: 'Welle',
  tanne: 'Tanne',
  sonne: 'Sonne',
  mond: 'Mond',
  vogel: 'Vogel',
  haus: 'Haus',
  blatt: 'Blatt',
};
