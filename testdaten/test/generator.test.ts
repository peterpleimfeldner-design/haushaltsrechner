import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DATEINAMEN, erzeugeDateien } from '../src/generator';

const ordner = join(dirname(fileURLToPath(import.meta.url)), '..', 'erzeugt');

// Neu schreiben: `TESTDATEN_SCHREIBEN=1 npx vitest run --project testdaten`
const schreiben = process.env['TESTDATEN_SCHREIBEN'] === '1';

describe('Generator', () => {
  it('ist wiederholbar: zwei Läufe ergeben dieselben Dateien', () => {
    const erster = erzeugeDateien();
    const zweiter = erzeugeDateien();
    expect(Object.keys(erster).sort()).toEqual([...DATEINAMEN].sort());
    expect(zweiter).toEqual(erster);
  });

  it('die eingecheckten Dateien entsprechen genau einem neuen Lauf', () => {
    const dateien = erzeugeDateien();
    if (schreiben) {
      mkdirSync(ordner, { recursive: true });
      for (const [name, text] of Object.entries(dateien)) writeFileSync(join(ordner, name), text, 'utf8');
    }
    for (const [name, text] of Object.entries(dateien)) {
      const vorhanden = readFileSync(join(ordner, name), 'utf8').replace(/\r\n/g, '\n');
      expect(vorhanden, name).toBe(text);
    }
  });

  it('jede Datei ist gültiges JSON und endet mit einem Zeilenumbruch', () => {
    for (const [name, text] of Object.entries(erzeugeDateien())) {
      expect(() => JSON.parse(text), name).not.toThrow();
      expect(text.endsWith('\n'), name).toBe(true);
    }
  });
});
