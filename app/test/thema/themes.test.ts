/**
 * TH1 Vollständigkeit der Theme-Dateien und TH5 kein Farbwert außerhalb von `stil/themes/`.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { THEMEN as THEMEN_IDS } from '../../src/einstellungen/typen';
import { FARB_TOKENS, MODI, SCHRIFT_TOKENS, SRC_ORDNER, THEMEN, THEMEN_ORDNER, bloecke, fassung, themaCss } from './themen-css';

const ERWARTET = [...FARB_TOKENS, ...SCHRIFT_TOKENS].sort();

describe('TH1 Theme-Dateien sind vollständig', () => {
  it('es gibt genau die vier Theme-Dateien der Einstellungen', () => {
    const dateien = readdirSync(THEMEN_ORDNER).filter((d) => d.endsWith('.css')).sort();
    expect(dateien).toEqual([...THEMEN_IDS].map((t) => `${t}.css`).sort());
    expect([...THEMEN].sort()).toEqual([...THEMEN_IDS].sort());
  });

  for (const thema of THEMEN) {
    for (const modus of MODI) {
      it(`${thema} ${modus} setzt genau die Tokens aus 3.3 und 3.4`, () => {
        expect(Object.keys(fassung(thema, modus)).sort()).toEqual(ERWARTET);
      });
    }

    it(`${thema}: Schriften sind in hell und dunkel gleich`, () => {
      for (const token of SCHRIFT_TOKENS) {
        expect(fassung(thema, 'hell')[token]).toBe(fassung(thema, 'dunkel')[token]);
      }
    });

    it(`${thema}: keine weiteren Blöcke außer hell und dunkel`, () => {
      const selektoren = bloecke(themaCss(thema)).map((b) => b.selektor);
      expect(selektoren).toHaveLength(2);
    });
  }

  it('ein fehlendes oder fremdes Token fällt auf (Probe des Prüfers)', () => {
    const probe = bloecke("[data-thema='x'][data-modus='hell'] { --grund: #fff; --fremd: #000; }")[0];
    expect(Object.keys(probe?.werte ?? {}).sort()).not.toEqual(ERWARTET);
  });
});

/** Dateien mit gezeichnetem Beispielbon dürfen eigene Farben haben (Teil 4, TH5). */
const AUSNAHMEN = [/beispielbon/i];

function alleDateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((name) => {
    const pfad = join(ordner, name);
    return statSync(pfad).isDirectory() ? alleDateien(pfad) : [pfad];
  });
}

const FARBWERT = /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?)\(/gi;

function farbwerteIn(text: string): string[] {
  return [...text.matchAll(FARBWERT)].map((t) => t[0]);
}

describe('TH5 kein Farbwert außerhalb von stil/themes/', () => {
  it('der Suchausdruck erkennt #rgb, #rrggbb, rgb( und hsl(, aber keine Routen und Entitäten', () => {
    expect(farbwerteIn("color: #fff; b: #1a2B3c; c: rgb(1,2,3); d: hsl(1 2% 3%); e: rgba(0,0,0,.5)")).toHaveLength(5);
    expect(farbwerteIn("location.hash = '#/hilfe'; '&#8364;' id='#app'")).toHaveLength(0);
  });

  it('in app/src steht kein Farbwert außerhalb der Theme-Dateien', () => {
    const funde: string[] = [];
    for (const datei of alleDateien(SRC_ORDNER)) {
      const rel = relative(SRC_ORDNER, datei).split(sep).join('/');
      if (rel.startsWith('stil/themes/')) continue;
      if (AUSNAHMEN.some((m) => m.test(rel))) continue;
      if (!/\.(ts|tsx|css|js|mjs|svg|html)$/.test(rel)) continue;
      for (const wert of farbwerteIn(readFileSync(datei, 'utf8'))) funde.push(`${rel}: ${wert}`);
    }
    expect(funde).toEqual([]);
  });
});
