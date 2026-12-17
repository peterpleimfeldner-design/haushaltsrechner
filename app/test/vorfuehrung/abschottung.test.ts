/**
 * Abschottung der Vorführung im Quelltext:
 * - `vorfuehrung/` importiert nichts aus `app/src/api` und nichts aus `app/src/daten/db` (Umsetzungsplan, 2G).
 * - Z7: Der Bündelteil `vorfuehrung` wird erst bei `starteVorfuehrung()` geladen. Vom Einstieg `haupt.tsx` aus
 *   führt kein statischer Import nach `vorfuehrung/`; außerhalb des Ordners gibt es nur `import()`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../src');
const VORF = join(SRC, 'vorfuehrung');

function alleDateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((name) => {
    const pfad = join(ordner, name);
    return statSync(pfad).isDirectory() ? alleDateien(pfad) : [pfad];
  });
}

const QUELLTEXT = /\.(ts|tsx)$/;

/** Statische Importe und Weitergaben ohne `import type`/`export type`. */
const STATISCH = /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm;
/** Alle Importe, auch `import type` und `import()`. */
const ALLE = /(?:from\s*|import\s*\(\s*|^\s*import\s*)['"]([^'"]+)['"]/gm;

function statischeImporte(text: string): string[] {
  return [...text.matchAll(STATISCH)].map((t) => t[1]!);
}

function alleImporte(text: string): string[] {
  return [...text.matchAll(ALLE)].map((t) => t[1]!);
}

function loese(von: string, spezifizierer: string): string | null {
  if (!spezifizierer.startsWith('.')) return null;
  const basis = resolve(dirname(von), spezifizierer);
  for (const kandidat of [basis, `${basis}.ts`, `${basis}.tsx`, join(basis, 'index.ts'), join(basis, 'index.tsx')]) {
    if (existsSync(kandidat) && statSync(kandidat).isFile()) return kandidat;
  }
  return null;
}

const rel = (pfad: string) => relative(SRC, pfad).split(sep).join('/');

// Liest alle Quelltexte von der Platte; unter voller Testlast dauert das länger als die üblichen 5 s.
describe('Abschottung der Vorführung', { timeout: 60_000 }, () => {
  it('der Suchausdruck unterscheidet statische Importe, Typ-Importe und import()', () => {
    const probe = [
      "import { a } from './x';",
      "import type { B } from './y';",
      "import './z.css';",
      "export { c } from './w';",
      "const m = await import('./dyn');",
      'import {\n  d,\n  e,\n} from "./mehrzeilig";',
    ].join('\n');
    expect(statischeImporte(probe)).toEqual(['./x', './z.css', './w', './mehrzeilig']);
    expect(alleImporte(probe)).toEqual(['./x', './y', './z.css', './w', './dyn', './mehrzeilig']);
  });

  it('vorfuehrung/ gibt es, und kein Import zielt auf app/src/api oder app/src/daten/db', () => {
    const dateien = alleDateien(VORF).filter((d) => QUELLTEXT.test(d));
    expect(dateien.length).toBeGreaterThan(0);
    const funde: string[] = [];
    for (const datei of dateien) {
      for (const s of alleImporte(readFileSync(datei, 'utf8'))) {
        const ziel = loese(datei, s) ?? resolve(dirname(datei), s);
        const r = rel(ziel);
        if (r === 'api' || r.startsWith('api/') || /^daten\/db(\.|\/|$)/.test(r)) funde.push(`${rel(datei)} → ${s}`);
      }
    }
    expect(funde).toEqual([]);
  });

  it('Z7: von haupt.tsx führt kein statischer Import nach vorfuehrung/', () => {
    const gesehen = new Set<string>();
    const offen = [join(SRC, 'haupt.tsx')];
    while (offen.length > 0) {
      const datei = offen.pop()!;
      if (gesehen.has(datei)) continue;
      gesehen.add(datei);
      if (!QUELLTEXT.test(datei)) continue;
      for (const s of statischeImporte(readFileSync(datei, 'utf8'))) {
        const ziel = loese(datei, s);
        if (ziel) offen.push(ziel);
      }
    }
    expect(gesehen.size).toBeGreaterThan(3);
    expect([...gesehen].map(rel).filter((r) => r.startsWith('vorfuehrung/'))).toEqual([]);
  });

  it('Z7: außerhalb von vorfuehrung/ wird der Ordner nur mit import() oder als Typ eingebunden', () => {
    const funde: string[] = [];
    for (const datei of alleDateien(SRC).filter((d) => QUELLTEXT.test(d) && !d.startsWith(VORF + sep))) {
      for (const s of statischeImporte(readFileSync(datei, 'utf8'))) {
        const ziel = loese(datei, s);
        if (ziel && ziel.startsWith(VORF + sep)) funde.push(`${rel(datei)} → ${s}`);
      }
    }
    expect(funde).toEqual([]);
  });
});
