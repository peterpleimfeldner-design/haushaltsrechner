/** BW5 Kein direkter Aufruf von `startViewTransition` oder `vibrate` außerhalb von `app/src/bewegung/`. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SRC_ORDNER } from '../thema/themen-css';

const AUFRUF = /\b(?:startViewTransition|vibrate)\s*(?:\?\.\s*)?\(/g;

function ohneKommentare(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function alleDateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((name) => {
    const pfad = join(ordner, name);
    return statSync(pfad).isDirectory() ? alleDateien(pfad) : [pfad];
  });
}

describe('BW5 Bewegung nur über app/src/bewegung/', () => {
  it('der Suchausdruck erkennt Aufrufe, aber keine Erwähnung im Kommentar', () => {
    expect(ohneKommentare('document.startViewTransition(() => x)').match(AUFRUF)).toHaveLength(1);
    expect(ohneKommentare('navigator.vibrate?.(12)').match(AUFRUF)).toHaveLength(1);
    expect(ohneKommentare('// ruft nie vibrate(12) auf').match(AUFRUF)).toBeNull();
  });

  it('außerhalb von bewegung/ ruft niemand startViewTransition oder vibrate auf', () => {
    const funde: string[] = [];
    for (const datei of alleDateien(SRC_ORDNER)) {
      const rel = relative(SRC_ORDNER, datei).split(sep).join('/');
      if (rel.startsWith('bewegung/') || !/\.(ts|tsx|js|mjs)$/.test(rel)) continue;
      const treffer = ohneKommentare(readFileSync(datei, 'utf8')).match(AUFRUF);
      if (treffer) funde.push(`${rel}: ${treffer.join(', ')}`);
    }
    expect(funde).toEqual([]);
  });
});
