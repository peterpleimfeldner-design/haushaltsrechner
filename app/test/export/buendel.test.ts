// @vitest-environment node
/**
 * Die Excel-Bibliothek wird erst beim Export geladen (Teil 4, 4.8: erstes Laden unter 140 kB).
 * Der Test baut den Export-Bereich mit Vite und prüft, dass die Bibliothek in einem eigenen
 * Bündelteil liegt, den der Einstieg nur dynamisch nachlädt.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type Rolldown } from 'vite';
import { describe, expect, it } from 'vitest';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const SRC = join(APP, 'src');

/** Kennzeichen, das nur im Code der Bibliothek steht (Inhalt jeder XLSX-Datei). */
const KENNZEICHEN = 'xl/worksheets/';

function alleDateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((n) => {
    const p = join(ordner, n);
    return statSync(p).isDirectory() ? alleDateien(p) : [p];
  });
}

describe('Excel-Bibliothek in eigenem Bündelteil', () => {
  it('keine Datei in app/src importiert sie statisch', () => {
    const statisch = /(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*['"]write-excel-file/;
    const treffer = alleDateien(SRC)
      .filter((p) => /\.(ts|tsx)$/.test(p))
      .filter((p) => statisch.test(readFileSync(p, 'utf8')));
    expect(treffer).toEqual([]);
  });

  it('Vite legt sie in einen getrennten, dynamisch geladenen Teil', async () => {
    const ergebnis = await build({
      configFile: false,
      root: APP,
      logLevel: 'silent',
      build: {
        write: false,
        minify: false,
        rolldownOptions: { input: join(SRC, 'export', 'index.ts'), preserveEntrySignatures: 'strict' },
      },
    });
    const ausgaben = (Array.isArray(ergebnis) ? ergebnis : [ergebnis]) as Rolldown.RolldownOutput[];
    const teile = ausgaben.flatMap((a) => a.output).filter((o): o is Rolldown.OutputChunk => o.type === 'chunk');
    const einstieg = teile.filter((t) => t.isEntry);
    const andere = teile.filter((t) => !t.isEntry);
    expect(einstieg).toHaveLength(1);
    expect(einstieg[0]!.code).not.toContain(KENNZEICHEN);
    expect(einstieg[0]!.imports.some((i) => andere.some((t) => t.fileName === i && t.code.includes(KENNZEICHEN)))).toBe(
      false,
    );
    const bibliothek = andere.filter((t) => t.code.includes(KENNZEICHEN));
    expect(bibliothek.length).toBeGreaterThan(0);
    expect(bibliothek.every((t) => t.isDynamicEntry || einstieg[0]!.dynamicImports.length > 0)).toBe(true);
  }, 120_000);
});
