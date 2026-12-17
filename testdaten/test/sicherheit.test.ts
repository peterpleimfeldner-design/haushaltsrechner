import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findeGeheimnisse } from '../src/pruefung';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');

function dateien(ordner: string): string[] {
  const aus: string[] = [];
  for (const name of readdirSync(ordner)) {
    if (name === 'node_modules' || name === 'belege-privat') continue;
    const pfad = join(ordner, name);
    if (statSync(pfad).isDirectory()) aus.push(...dateien(pfad));
    else aus.push(pfad);
  }
  return aus;
}

describe('Z3 für testdaten/', () => {
  // Die Beispiele werden zusammengesetzt, damit die Suche über das ganze Repo diese Datei nicht meldet.
  const fremd = ['jemand', '@', 'beispiel-anbieter', '.at'].join('');
  const schluessel = ['AI', 'za', 'SyA12345', '67890abc', 'defghijk', 'lmnopqrs'].join('');
  const blattId = ['1AbCdEfGh', 'IjKlMnOpQ', 'rStUvWxYz', '0123456789', 'abcd'].join('');

  it('findet die verbotenen Muster in Beispielen', () => {
    expect(findeGeheimnisse(`mail an ${fremd}`)).toHaveLength(1);
    expect(findeGeheimnisse('a@example.com und noreply@anthropic.com')).toHaveLength(0);
    expect(findeGeheimnisse(`schluessel ${schluessel}`)).not.toHaveLength(0);
    expect(findeGeheimnisse(`id ${blattId}`)).toHaveLength(1);
    expect(findeGeheimnisse('durchschnitt_je_eintrag_cent w-strom-2026-06-05')).toHaveLength(0);
  });

  it('keine E-Mail außer @example.com und noreply@, kein Google-Schlüssel, keine Sheet- oder Ordner-ID', () => {
    const befunde: string[] = [];
    for (const pfad of dateien(wurzel)) {
      for (const b of findeGeheimnisse(readFileSync(pfad, 'utf8'))) befunde.push(`${relative(wurzel, pfad)}: ${b}`);
    }
    expect(befunde).toEqual([]);
  });
});

describe('Unabhängigkeit von shared/', () => {
  it('Quelltext in testdaten/src importiert aus shared/ nur Typen', () => {
    for (const pfad of dateien(join(wurzel, 'src'))) {
      const text = readFileSync(pfad, 'utf8');
      const importe = text.match(/^\s*(import|export)[^;]*?from\s+['"][^'"]+['"]/gms) ?? [];
      for (const zeile of importe) {
        if (/['"](@haushalt\/shared|[./]*shared\/)/.test(zeile)) {
          expect(/^\s*(import|export)\s+type\s/.test(zeile), `${relative(wurzel, pfad)}: ${zeile.trim()}`).toBe(true);
        }
      }
      expect(/import\(\s*['"][^'"]*shared/.test(text), relative(wurzel, pfad)).toBe(false);
    }
  });
});
