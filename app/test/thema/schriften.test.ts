/**
 * TH4 Schriften (Teil 3, 3.4): Jedes Theme setzt `--schrift-zahl` und `--schrift-text`, jede genannte
 * Schriftdatei liegt in der App, und die Zeichen `€ − ä ö ü ß` kommen aus den eigenen Schriften,
 * nicht aus einer Systemschrift. ⅓ und ⅔ hat keine der Schriften; sie werden als `1⁄3` mit
 * `diagonal-fractions` gesetzt, deshalb muss die Schrift den Bruchstrich ⁄ und das Merkmal `frac` haben.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODI, THEMEN, fassung, pfadRelativ } from './themen-css';
import { leseWoff2, type Schriftdatei } from './woff2';

const SCHRIFTEN_CSS = pfadRelativ('../../src/stil/schriften.css');
const TOKENS_CSS = pfadRelativ('../../src/stil/tokens.css');
const OBERGRENZE_LATIN = 150 * 1024;

interface Gesicht {
  familie: string;
  bereiche: [number, number][];
  dateien: string[];
}

function leseBereiche(text: string | undefined): [number, number][] {
  if (!text) return [[0, 0x10ffff]];
  return text.split(',').map((teil) => {
    const [von, bis] = teil.trim().replace(/^U\+/i, '').split('-');
    const a = parseInt(von ?? '', 16);
    return [a, bis ? parseInt(bis, 16) : a];
  });
}

function leseGesichter(): Gesicht[] {
  const css = readFileSync(SCHRIFTEN_CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((t) => {
    const rumpf = t[1] ?? '';
    const familie = /font-family:\s*['"]([^'"]+)['"]/.exec(rumpf)?.[1] ?? '';
    const dateien = [...rumpf.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((u) =>
      resolve(dirname(SCHRIFTEN_CSS), u[1] ?? ''),
    );
    return { familie, bereiche: leseBereiche(/unicode-range:\s*([^;]+)/.exec(rumpf)?.[1]), dateien };
  });
}

function familien(wert: string): string[] {
  return wert.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, ''));
}

const gesichter = leseGesichter();
const cache = new Map<string, Schriftdatei>();
function datei(pfad: string): Schriftdatei {
  let s = cache.get(pfad);
  if (!s) {
    s = leseWoff2(pfad);
    cache.set(pfad, s);
  }
  return s;
}

/** Wie der Browser: erste Familie der Liste, deren Gesicht das Zeichen abdeckt und enthält. */
function zeichnendeSchrift(stapel: string, zeichen: string): { familie: string; schrift: Schriftdatei } | null {
  const z = zeichen.codePointAt(0) ?? 0;
  for (const familie of familien(stapel)) {
    for (const g of gesichter.filter((x) => x.familie === familie)) {
      if (!g.bereiche.some(([a, b]) => z >= a && z <= b)) continue;
      const schrift = datei(g.dateien[0] ?? '');
      if (schrift.glyphe(z) !== 0) return { familie, schrift };
    }
  }
  return null;
}

describe('TH4 Schriften', () => {
  it('schriften.css hat @font-face-Regeln und wird über tokens.css geladen', () => {
    expect(gesichter.length).toBeGreaterThan(0);
    expect(readFileSync(TOKENS_CSS, 'utf8')).toMatch(/@import\s+['"]\.\/schriften\.css['"]/);
  });

  it('jede genannte Schriftdatei ist vorhanden, ist WOFF2 und stammt aus einem @fontsource-Paket', () => {
    for (const g of gesichter) {
      expect(g.dateien.length, g.familie).toBeGreaterThan(0);
      for (const pfad of g.dateien) {
        expect(existsSync(pfad), pfad).toBe(true);
        expect(pfad).toMatch(/@fontsource(-variable)?[\\/].+\.woff2$/);
      }
    }
  });

  it('kein Abruf bei Google Fonts oder anderen fremden Adressen', () => {
    const css = readFileSync(SCHRIFTEN_CSS, 'utf8');
    expect(css).not.toMatch(/https?:\/\//);
  });

  for (const thema of THEMEN) {
    describe(thema, () => {
      const werte = fassung(thema, MODI[0]);
      const stapel = { zahl: werte['--schrift-zahl'] ?? '', text: werte['--schrift-text'] ?? '' };

      it('setzt --schrift-zahl und --schrift-text mit eigener Schrift an erster Stelle', () => {
        for (const wert of Object.values(stapel)) {
          const erste = familien(wert)[0] ?? '';
          expect(gesichter.some((g) => g.familie === erste), `${erste} hat kein @font-face`).toBe(true);
        }
      });

      for (const art of ['zahl', 'text'] as const) {
        it.each([...'€−äöüßÄÖÜ0123456789,⁄'])(`${art}: „%s“ kommt aus einer eigenen Schrift`, (zeichen) => {
          expect(zeichnendeSchrift(stapel[art], zeichen)).not.toBeNull();
        });

        it(`${art}: Brüche gehen als 1⁄3 mit dem Merkmal frac`, () => {
          const s = zeichnendeSchrift(stapel[art], '⁄');
          const ziffer = zeichnendeSchrift(stapel[art], '1');
          expect(s?.familie).toBe(ziffer?.familie);
          expect(s?.schrift.merkmale.has('frac')).toBe(true);
        });
      }

      it('Beträge haben gleich breite Ziffern (tnum oder von Haus aus gleich breit)', () => {
        const schriften = new Set([...'0123456789'].map((z) => zeichnendeSchrift(stapel.zahl, z)?.schrift));
        expect(schriften.size).toBe(1);
        const schrift = [...schriften][0];
        expect(schrift).toBeDefined();
        if (!schrift) return;
        const breiten = new Set([...'0123456789'].map((z) => schrift.breite(schrift.glyphe(z.codePointAt(0) ?? 0))));
        expect(schrift.merkmale.has('tnum') || (breiten.size === 1 && !breiten.has(null))).toBe(true);
      });

      it(`Schriftdateien im Schnitt „latin“ zusammen höchstens 150 kB`, () => {
        const benutzt = new Set(
          [...familien(stapel.zahl), ...familien(stapel.text)].flatMap((f) =>
            gesichter.filter((g) => g.familie === f).flatMap((g) => g.dateien),
          ),
        );
        const latin = [...benutzt].filter((p) => /-latin-[^/\\]*$/.test(p) && !/latin-ext/.test(p));
        expect(latin.length).toBeGreaterThan(0);
        const summe = latin.reduce((s, p) => s + statSync(p).size, 0);
        expect(summe).toBeLessThanOrEqual(OBERGRENZE_LATIN);
      });
    });
  }

  it('Petrol: Fraunces hat die Achse SOFT, Schiefer: Archivo hat die Achse wdth bis 112 %', () => {
    const fraunces = gesichter.find((g) => g.familie === 'HR Fraunces');
    const archivo = gesichter.find((g) => g.familie === 'HR Archivo Breit');
    expect(fraunces && datei(fraunces.dateien[0] ?? '').achsen['SOFT']).toBeDefined();
    const wdth = archivo && datei(archivo.dateien[0] ?? '').achsen['wdth'];
    expect(wdth?.[1]).toBeGreaterThanOrEqual(112);
  });
});
