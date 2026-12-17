import { AKTIONEN, OHNE_SITZUNG, SCHREIB_AKTIONEN } from '@haushalt/shared/api';
import { describe, expect, it } from 'vitest';
import { AKTIONS_TABELLE, istAktion } from '../src/kern/aktionen/index';

describe('Vertrag: jede Aktion aus api.ts hat einen Eintrag in aktionen/index.ts', () => {
  it('es sind genau 22 Aktionen', () => {
    expect(AKTIONEN).toHaveLength(22);
    expect(new Set(AKTIONEN).size).toBe(22);
  });

  it.each([...AKTIONEN])('%s ist eine Funktion in der Tabelle', (aktion) => {
    expect(typeof AKTIONS_TABELLE[aktion]).toBe('function');
  });

  it('die Tabelle enthält keine Aktion, die api.ts nicht kennt', () => {
    expect(Object.keys(AKTIONS_TABELLE).sort()).toEqual([...AKTIONEN].sort());
  });

  it('istAktion erkennt genau die bekannten Aktionen', () => {
    expect(istAktion('sync')).toBe(true);
    expect(istAktion('toString')).toBe(false);
    expect(istAktion('__proto__')).toBe(false);
    expect(istAktion(42)).toBe(false);
  });

  it('nur anmelden kommt ohne Sitzung aus; lesende Aktionen sind nicht schreibend', () => {
    expect(OHNE_SITZUNG).toEqual(['anmelden']);
    expect(SCHREIB_AKTIONEN).not.toContain('sync');
    expect(SCHREIB_AKTIONEN).not.toContain('anmelden');
    expect(SCHREIB_AKTIONEN).not.toContain('beleg_holen');
    expect(SCHREIB_AKTIONEN).toHaveLength(19);
  });
});
