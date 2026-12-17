// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const LOGO = join(APP, 'logo');
const PUBLIC = join(APP, 'public');
const SKRIPT = join(APP, 'skripte', 'symbole.mjs');

/** Alle Dateien, die `npm run symbole` erzeugt, mit Kantenlänge (Teil 3, 3.15). */
const ERWARTET: Record<string, number> = {
  'icons/192.png': 192,
  'icons/512.png': 512,
  'icons/maskable-192.png': 192,
  'icons/maskable-512.png': 512,
  'icons/mono-192.png': 192,
  'icons/apple-touch-180.png': 180,
  'icons/favicon-32.png': 32,
  'icons/favicon-16.png': 16,
  'icons/kurzbefehl-eintrag-96.png': 96,
  'icons/kurzbefehl-beleg-96.png': 96,
  'icons/kurzbefehl-suche-96.png': 96,
};

/** Breite und Höhe aus dem IHDR-Block einer PNG-Datei. */
function pngMasse(datei: string): { breite: number; hoehe: number } {
  const b = readFileSync(datei);
  expect(b.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(b.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { breite: b.readUInt32BE(16), hoehe: b.readUInt32BE(20) };
}

/** Alle SVG-Quellen des App-Zeichens. */
function svgQuellen(): string[] {
  return [
    ...readdirSync(LOGO)
      .filter((d) => d.endsWith('.svg'))
      .map((d) => join(LOGO, d)),
    join(PUBLIC, 'favicon.svg'),
  ];
}

describe('LG1 Bauschritt „npm run symbole“', () => {
  it('jede Datei ist vorhanden und hat die richtigen Maße', () => {
    for (const [datei, kante] of Object.entries(ERWARTET)) {
      const pfad = join(PUBLIC, datei);
      expect(existsSync(pfad), datei).toBe(true);
      expect(pngMasse(pfad), datei).toEqual({ breite: kante, hoehe: kante });
    }
  });

  it('favicon.svg ist eine Kopie der Quelle', () => {
    expect(readFileSync(join(PUBLIC, 'favicon.svg'), 'utf8')).toBe(readFileSync(join(LOGO, 'favicon.svg'), 'utf8'));
  });

  it('ein neuer Lauf ergibt dieselben Dateien', () => {
    const ziel = mkdtempSync(join(tmpdir(), 'symbole-'));
    try {
      execFileSync(process.execPath, [SKRIPT, '--ziel', ziel], { stdio: 'pipe' });
      const neu = readdirSync(join(ziel, 'icons')).sort();
      expect(neu).toEqual(
        Object.keys(ERWARTET)
          .map((d) => d.replace('icons/', ''))
          .sort(),
      );
      for (const datei of [...Object.keys(ERWARTET), 'favicon.svg']) {
        expect(readFileSync(join(ziel, datei)).equals(readFileSync(join(PUBLIC, datei))), datei).toBe(true);
      }
    } finally {
      rmSync(ziel, { recursive: true, force: true });
    }
  }, 60_000);
});

/** Punkte und Bogenradien aus einer Pfadangabe mit absoluten Befehlen M, L, A, Z. */
function pfadGeometrie(d: string): { punkte: [number, number][]; radien: number[] } {
  const punkte: [number, number][] = [];
  const radien: number[] = [];
  const befehle = d.match(/[MLAZ][^MLAZ]*/g) ?? [];
  for (const b of befehle) {
    const art = b[0];
    const z = (b.slice(1).match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (art === 'M' || art === 'L') {
      for (let i = 0; i + 1 < z.length; i += 2) punkte.push([z[i]!, z[i + 1]!]);
    } else if (art === 'A') {
      for (let i = 0; i + 6 < z.length; i += 7) {
        radien.push(z[i]!, z[i + 1]!);
        punkte.push([z[i + 5]!, z[i + 6]!]);
      }
    }
  }
  expect(d).not.toMatch(/[a-y]/); // nur absolute Befehle, damit die Prüfung stimmt
  return { punkte, radien };
}

describe('LG3 maskierbares Symbol', () => {
  const svg = readFileSync(join(LOGO, 'symbol-maskable.svg'), 'utf8');

  it('der Grund füllt die ganze Fläche', () => {
    expect(svg).toMatch(/viewBox="0 0 100 100"/);
    expect(svg).toMatch(/<rect x="0" y="0" width="100" height="100" fill="#18202B"\/>/);
    expect(svg).not.toMatch(/<rect[^>]*\brx=/);
  });

  it('der Münzkreis hat 56 % der Kantenlänge und liegt ganz in der sicheren Zone', () => {
    const pfade = [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]!);
    expect(pfade).toHaveLength(2);
    let groessterAbstand = 0;
    for (const d of pfade) {
      const { punkte, radien } = pfadGeometrie(d);
      expect(punkte.length).toBeGreaterThanOrEqual(2);
      for (const r of radien) expect(r).toBeCloseTo(28, 5);
      for (const [x, y] of punkte) {
        const abstand = Math.hypot(x - 50, y - 50);
        // Bogenenden liegen auf dem Münzkreis; sichere Zone: Kreis mit 80 % Durchmesser = Radius 40.
        expect(abstand).toBeLessThanOrEqual(40);
        groessterAbstand = Math.max(groessterAbstand, abstand);
      }
    }
    expect(groessterAbstand).toBeCloseTo(28, 1);
  });

  it('Enzian links, Marille rechts', () => {
    const farben = [...svg.matchAll(/<path d="[^"]+" fill="(#[0-9A-F]{6})"/g)].map((m) => m[1]);
    expect(farben).toEqual(['#2B59C3', '#D96F1E']);
  });
});

describe('LG4 saubere SVG-Quellen', () => {
  it('es gibt alle Quellen aus Teil 3, 3.15', () => {
    for (const name of ['logo.svg', 'symbol.svg', 'symbol-maskable.svg', 'symbol-mono.svg', 'favicon.svg']) {
      expect(existsSync(join(LOGO, name)), name).toBe(true);
    }
  });

  for (const datei of svgQuellen()) {
    it(`${datei.slice(APP.length + 1)} enthält keinen Text, keinen Verlauf und keine fremden Verweise`, () => {
      const svg = readFileSync(datei, 'utf8');
      expect(svg.trimStart().startsWith('<svg')).toBe(true);
      expect(svg).toMatch(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
      expect(svg).not.toMatch(/<(text|tspan|textPath|image|use|style|script|foreignObject|filter)\b/i);
      expect(svg).not.toMatch(/Gradient/i);
      expect(svg).not.toMatch(/href|url\(|@import|http:\/\/(?!www\.w3\.org\/2000\/svg")|https:/i);
      expect(svg).not.toMatch(/€|&#8364;|&euro;/);
    });
  }

  it('das einfarbige Symbol hat nur eine Farbe und keinen Grund', () => {
    const svg = readFileSync(join(LOGO, 'symbol-mono.svg'), 'utf8');
    const farben = new Set([...svg.matchAll(/fill="([^"]+)"/g)].map((m) => m[1]));
    expect([...farben]).toEqual(['#FFFFFF']);
    expect(svg).not.toMatch(/<rect/);
  });
});
