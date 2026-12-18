/**
 * U1 Kontrast- und Farbtest (Teil 3, 3.9) für alle vier Themes, hell und dunkel.
 * Schlägt er fehl, wird der Farbwert angepasst, nie die Schwelle.
 */
import { describe, expect, it } from 'vitest';
import { FARB_TOKENS, MODI, THEMEN, fassung, type Fassung } from './thema/themen-css';

type Rgb = [number, number, number];

function hexZuRgb(wert: string): Rgb {
  const hex = wert.trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) throw new Error(`Kein sechsstelliger Farbwert: ${wert}`);
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
}

function linear(k: number): number {
  return k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4;
}

function leuchtdichte([r, g, b]: Rgb): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function kontrast(vorne: Rgb, hinten: Rgb): number {
  const [h, d] = [leuchtdichte(vorne), leuchtdichte(hinten)].sort((x, y) => y - x) as [number, number];
  return (h + 0.05) / (d + 0.05);
}

/** Simulation nach Machado, Oliveira, Fernandes 2009, Stärke 1,0, im linearen RGB. */
const MACHADO = {
  normal: null,
  protanopie: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopie: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
} as const;

function oklab(rgb: Rgb, matrix: readonly (readonly number[])[] | null): Rgb {
  let lin = rgb.map(linear) as Rgb;
  if (matrix) {
    lin = matrix.map((zeile) =>
      Math.min(1, Math.max(0, (zeile[0] ?? 0) * lin[0] + (zeile[1] ?? 0) * lin[1] + (zeile[2] ?? 0) * lin[2])),
    ) as Rgb;
  }
  const [r, g, b] = lin;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function abstand(x: Rgb, y: Rgb, matrix: readonly (readonly number[])[] | null): number {
  const a = oklab(x, matrix);
  const b = oklab(y, matrix);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function farbton([r, g, b]: Rgb): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/** `color-mix(in srgb, A P%, B)`: Mischung der kodierten sRGB-Werte. */
function mische(a: Rgb, b: Rgb, anteil: number): Rgb {
  return a.map((k, i) => k * anteil + (b[i] ?? 0) * (1 - anteil)) as Rgb;
}

const TEXT_PAARE: [string, string][] = [
  ['--tinte', '--grund'],
  ['--tinte', '--flaeche'],
  ['--tinte', '--flaeche-2'],
  ['--tinte-2', '--grund'],
  ['--tinte-2', '--flaeche'],
  ['--a-text', '--grund'],
  ['--a-text', '--flaeche'],
  ['--a-text', '--a-zart'],
  ['--b-text', '--grund'],
  ['--b-text', '--flaeche'],
  ['--b-text', '--b-zart'],
  ['--auf-a', '--a'],
  ['--auf-b', '--b'],
  ['--warnung-text', '--warnung-fl'],
  ['--fehler', '--grund'],
  ['--fehler', '--flaeche'],
  ['--gut', '--grund'],
  ['--gut', '--flaeche'],
  ['--flaeche', '--tinte'],
];

const FLAECHEN_PAARE: [string, string][] = [
  ['--a', '--flaeche'],
  ['--a', '--grund'],
  ['--b', '--flaeche'],
  ['--b', '--grund'],
];

function farbe(f: Fassung, token: string): Rgb {
  const wert = f[token];
  if (!wert) throw new Error(`Token ${token} fehlt`);
  return hexZuRgb(wert);
}

describe('U1 Kontrast- und Farbtest', () => {
  for (const thema of THEMEN) {
    for (const modus of MODI) {
      describe(`${thema} ${modus}`, () => {
        const f = fassung(thema, modus);

        it('alle Farb-Tokens sind sechsstellige Farbwerte', () => {
          for (const token of FARB_TOKENS) expect(() => farbe(f, token), token).not.toThrow();
        });

        it.each(TEXT_PAARE)('%s auf %s erreicht 4,5 : 1', (vorne, hinten) => {
          expect(kontrast(farbe(f, vorne), farbe(f, hinten))).toBeGreaterThanOrEqual(4.5);
        });

        it.each(FLAECHEN_PAARE)('%s auf %s erreicht 3 : 1', (vorne, hinten) => {
          expect(kontrast(farbe(f, vorne), farbe(f, hinten))).toBeGreaterThanOrEqual(3);
        });

        it.each(Object.entries(MACHADO))('Personen unterscheidbar (%s): OKLab-Abstand ≥ 0,12', (_name, matrix) => {
          expect(abstand(farbe(f, '--a'), farbe(f, '--b'), matrix)).toBeGreaterThanOrEqual(0.12);
        });

        it('A ist kühl (170° bis 280°), B ist warm (15° bis 60°)', () => {
          const ha = farbton(farbe(f, '--a'));
          const hb = farbton(farbe(f, '--b'));
          expect(ha).toBeGreaterThanOrEqual(170);
          expect(ha).toBeLessThanOrEqual(280);
          expect(hb).toBeGreaterThanOrEqual(15);
          expect(hb).toBeLessThanOrEqual(60);
        });

        it('--stufe-1 (88 % Tinte) auf --flaeche erreicht 3 : 1', () => {
          const stufe1 = mische(farbe(f, '--tinte'), farbe(f, '--flaeche'), 0.88);
          expect(kontrast(stufe1, farbe(f, '--flaeche'))).toBeGreaterThanOrEqual(3);
        });
      });
    }
  }

  it('Rechnung stimmt: Schwarz auf Weiß ist 21 : 1', () => {
    expect(kontrast([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 5);
  });

  it('Kobalt: Linien erreichen 3 : 1 gegen die Fläche', () => {
    for (const modus of MODI) {
      const f = fassung('kobalt', modus);
      expect(kontrast(farbe(f, '--linie'), farbe(f, '--flaeche'))).toBeGreaterThanOrEqual(3);
    }
  });
});

const KATEGORIE_TOKENS = Array.from({ length: 12 }, (_, i) => `--kat-${i + 1}`);

describe('Farben je Kategorie', () => {
  for (const thema of THEMEN) {
    for (const modus of MODI) {
      const f = fassung(thema, modus);

      it(`${thema} ${modus}: jede Kategorie-Farbe erreicht 3 : 1 gegen Grund und Fläche`, () => {
        for (const token of KATEGORIE_TOKENS) {
          for (const flaeche of ['--grund', '--flaeche']) {
            expect(kontrast(farbe(f, token), farbe(f, flaeche)), `${token} auf ${flaeche}`).toBeGreaterThanOrEqual(3);
          }
        }
      });

      it(`${thema} ${modus}: je zwei Kategorie-Farben sind unterscheidbar (OKLab-Abstand ≥ 0,05)`, () => {
        for (let i = 0; i < KATEGORIE_TOKENS.length; i++) {
          for (let j = i + 1; j < KATEGORIE_TOKENS.length; j++) {
            const [x, y] = [KATEGORIE_TOKENS[i]!, KATEGORIE_TOKENS[j]!];
            expect(abstand(farbe(f, x), farbe(f, y), null), `${x} / ${y}`).toBeGreaterThanOrEqual(0.05);
          }
        }
      });
    }
  }
});
