/**
 * Führt die Python-Tests für server/setup_schluessel.py aus (test_setup_schluessel.py):
 * Schlüssel nie in der Ausgabe, sauberer Abbruch ohne Schlüssel. Ohne Python 3 wird übersprungen.
 */
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HIER = dirname(fileURLToPath(import.meta.url));

function findePython(): string | null {
  for (const befehl of ['python3', 'python']) {
    const lauf = spawnSync(befehl, ['--version'], { encoding: 'utf8' });
    if (lauf.status === 0 && /Python 3/.test(`${lauf.stdout}${lauf.stderr}`)) return befehl;
  }
  return null;
}

const python = findePython();

describe.skipIf(!python)('setup_schluessel.py', () => {
  it('Python-Tests laufen grün', () => {
    const lauf = spawnSync(python!, ['-m', 'unittest', '-v', 'test_setup_schluessel'], {
      cwd: HIER,
      encoding: 'utf8',
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' },
      timeout: 120_000,
    });
    const ausgabe = `${lauf.stdout}${lauf.stderr}`;
    expect(lauf.status, ausgabe).toBe(0);
    expect(ausgabe).toMatch(/Ran \d+ tests/);
    expect(ausgabe).toMatch(/\nOK/);
  }, 130_000);
});
