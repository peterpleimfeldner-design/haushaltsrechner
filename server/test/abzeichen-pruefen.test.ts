/** ZU32 `abzeichen_pruefen`: legt fehlende Zeilen an, Wiederholung legt nichts an, nie ein nicht erreichtes Abzeichen. */
import { describe, expect, it } from 'vitest';
import { abzeichenPruefen } from '../src/kern/aktionen/abzeichen_pruefen';
import { sync } from '../src/kern/aktionen/sync';
import type { TestUmgebung } from './attrappen/index';
import { eintraegeVon, setzeSchalter } from './abzeichen-hilfen';
import { eintragZeile, fehlerVon, kontext, rev, schnappschuss, umgebungMitStart } from './hilfen-2b';

const pruefe = (u: TestUmgebung, op_id = 'op-1', person: 'A' | 'B' = 'A') => abzeichenPruefen(kontext(u, 'abzeichen_pruefen', person), { op_id });

describe('ZU32 abzeichen_pruefen', () => {
  it('legt für ein erreichtes persönliches Abzeichen genau eine Zeile an (Status wunsch_fehlt)', () => {
    const u = umgebungMitStart({ 'Einträge': eintraegeVon('A', 50) });
    const vorher = rev(u);
    const r = pruefe(u);
    expect(r.rev).toBe(vorher + 1);
    expect(r.neu).toEqual([
      {
        id: 'eintraege_50-A', abzeichen_id: 'eintraege_50', empfaenger: 'A', team: false, erreicht_am: '2026-11-03', wunsch_text: '',
        status: 'wunsch_fehlt', eingeloest_am: '', geaendert_von: 'A', geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1,
      },
    ]);
    expect(u.tabellen.lies('Abzeichen').map((z) => z.id)).toEqual(['eintraege_50-A']);
    expect(u.tabellen.lies('Abzeichen')[0]!.letzte_op_id).toBe('op-1');
  });

  it('Team-Ziel ergibt zwei Zeilen; ein zweiter Aufruf legt nichts an und schreibt nichts', () => {
    const u = umgebungMitStart({
      'Einträge': [eintragZeile('x', '2026-11-03', 1000, 'A', { abrechnung_id: 'AB9' })],
      Abrechnungen: [{ id: 'AB9', von_datum: '2026-11-03', bis_datum: '2026-11-30', status: 'abgeschlossen', abgeschlossen_am: '2026-12-01T07:00:00Z', abgeschlossen_von: 'B', rev: 1 }],
    });
    expect(pruefe(u).neu.map((z) => z.id)).toEqual(['erster_abschluss-A', 'erster_abschluss-B']);
    const vorher = schnappschuss(u);
    const r2 = pruefe(u, 'op-2', 'B');
    expect(r2.neu).toEqual([]);
    expect(r2.rev).toBe(rev(u));
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('ein nicht erreichtes Abzeichen entsteht nie (49 Einträge, App behauptet 50)', () => {
    const u = umgebungMitStart({ 'Einträge': eintraegeVon('A', 49) });
    const vorher = schnappschuss(u);
    expect(pruefe(u).neu).toEqual([]);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('bei ausgeschalteten Belohnungen Status ohne', () => {
    const u = umgebungMitStart({ 'Einträge': eintraegeVon('B', 1, { beleg_datei_id: 'datei-1' }) });
    setzeSchalter(u, 'funktion_belohnungen', 'aus');
    expect(pruefe(u).neu).toMatchObject([{ id: 'erstes_foto-B', status: 'ohne' }]);
  });

  it('bei ausgeschalteten Erfolgen entsteht nichts', () => {
    const u = umgebungMitStart({ 'Einträge': eintraegeVon('A', 50) });
    setzeSchalter(u, 'funktion_erfolge', 'aus');
    expect(pruefe(u).neu).toEqual([]);
    expect(u.tabellen.lies('Abzeichen')).toEqual([]);
  });

  it('gleiche op_id liefert dieselbe Antwort ohne zu schreiben', () => {
    const u = umgebungMitStart({ 'Einträge': eintraegeVon('A', 50) });
    const r1 = pruefe(u);
    const vorher = schnappschuss(u);
    expect(pruefe(u)).toEqual(r1);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('ohne op_id → UNGUELTIG; sync liefert die neuen Zeilen ohne letzte_op_id', () => {
    const u = umgebungMitStart({ 'Einträge': eintraegeVon('A', 50) });
    expect(fehlerVon(() => abzeichenPruefen(kontext(u, 'abzeichen_pruefen'), {} as never)).code).toBe('UNGUELTIG');
    pruefe(u);
    const s = sync(kontext(u, 'sync', 'B'), { seit_rev: 0 });
    expect(s.abzeichen).toHaveLength(1);
    expect(s.abzeichen[0]).not.toHaveProperty('letzte_op_id');
  });
});
