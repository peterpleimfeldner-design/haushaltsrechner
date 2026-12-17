/** ZU5 Server `budget_speichern`: anlegen, ändern ab Monat, unbekannte Kategorie, Wiederholung. */
import type { BudgetEingabe } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { budgetSpeichern } from '../src/kern/aktionen/budget_speichern';
import type { TestUmgebung } from './attrappen/index';
import { fehlerVon, kontext, rev, schnappschuss, umgebungMitStart } from './hilfen-2b';

const speichere = (u: TestUmgebung, budgets: BudgetEingabe[], op_id = 'op-b', person: 'A' | 'B' = 'A') =>
  budgetSpeichern(kontext(u, 'budget_speichern', person), { op_id, budgets });

describe('ZU5 budget_speichern', () => {
  it('legt Gesamtbudget und Kategorie-Budget an, rev steigt um genau 1', () => {
    const u = umgebungMitStart();
    const vorher = rev(u);
    const a = speichere(u, [
      { kategorie_id: '*', ab_monat: '2026-12', monat_cent: 150000 },
      { kategorie_id: 'lebensmittel', ab_monat: '2026-12', monat_cent: 60000 },
    ]);
    expect(a.rev).toBe(vorher + 1);
    expect(a.budgets).toEqual([
      { kategorie_id: '*', ab_monat: '2026-12', monat_cent: 150000, geaendert_von: 'A', geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1 },
      { kategorie_id: 'lebensmittel', ab_monat: '2026-12', monat_cent: 60000, geaendert_von: 'A', geaendert_am: '2026-12-01T08:00:00Z', rev: vorher + 1 },
    ]);
    const zeilen = u.tabellen.lies('Budgets');
    expect(zeilen).toHaveLength(2);
    expect(zeilen[0]).toMatchObject({ kategorie_id: '*', letzte_op_id: 'op-b' });
  });

  it('ändern im selben Monat überschreibt, ab einem späteren Monat kommt eine Zeile dazu', () => {
    const u = umgebungMitStart();
    speichere(u, [{ kategorie_id: 'lebensmittel', ab_monat: '2026-10', monat_cent: 60000 }], 'op-1');
    speichere(u, [{ kategorie_id: 'lebensmittel', ab_monat: '2026-10', monat_cent: 62000 }], 'op-2', 'B');
    const a = speichere(u, [{ kategorie_id: 'lebensmittel', ab_monat: '2026-12', monat_cent: 65000 }], 'op-3');
    const zeilen = u.tabellen.lies('Budgets');
    expect(zeilen).toHaveLength(2);
    expect(zeilen[0]).toMatchObject({ ab_monat: '2026-10', monat_cent: 62000, geaendert_von: 'B' });
    expect(zeilen[1]).toMatchObject({ ab_monat: '2026-12', monat_cent: 65000 });
    expect(a.budgets).toHaveLength(1);
    expect(a.budgets[0]).toMatchObject({ ab_monat: '2026-12', monat_cent: 65000 });
  });

  it('0 ist erlaubt (kein Budget mehr)', () => {
    const u = umgebungMitStart();
    const a = speichere(u, [{ kategorie_id: 'lebensmittel', ab_monat: '2026-12', monat_cent: 0 }]);
    expect(a.budgets[0]!.monat_cent).toBe(0);
  });

  it('unbekannte Kategorie → UNGUELTIG, nichts geschrieben', () => {
    const u = umgebungMitStart();
    const vorher = schnappschuss(u);
    const f = fehlerVon(() => speichere(u, [{ kategorie_id: 'gibtsnicht', ab_monat: '2026-12', monat_cent: 100 }]));
    expect(f.code).toBe('UNGUELTIG');
    expect(f.details?.felder).toEqual([{ feld: 'budgets[0].kategorie_id', grund: 'unbekannt' }]);
    expect(schnappschuss(u)).toBe(vorher);
  });

  it('ungültige Werte → UNGUELTIG mit allen Feldern', () => {
    const u = umgebungMitStart();
    const f = fehlerVon(() =>
      speichere(u, [
        { kategorie_id: '', ab_monat: '2026-13', monat_cent: -1 },
        { kategorie_id: '*', ab_monat: '2026-12', monat_cent: 1.5 },
        { kategorie_id: '*', ab_monat: '2026-11', monat_cent: 100 },
        { kategorie_id: '*', ab_monat: '2026-11', monat_cent: 200 },
      ]),
    );
    expect(f.code).toBe('UNGUELTIG');
    expect(f.details?.felder).toEqual([
      { feld: 'budgets[0].kategorie_id', grund: 'fehlt' },
      { feld: 'budgets[0].ab_monat', grund: 'format' },
      { feld: 'budgets[0].monat_cent', grund: 'zahl' },
      { feld: 'budgets[1].monat_cent', grund: 'zahl' },
      { feld: 'budgets[3]', grund: 'doppelt' },
    ]);
  });

  it('leere Liste und fehlende op_id → UNGUELTIG', () => {
    const u = umgebungMitStart();
    expect(fehlerVon(() => speichere(u, [])).code).toBe('UNGUELTIG');
    expect(fehlerVon(() => budgetSpeichern(kontext(u, 'budget_speichern'), { op_id: '', budgets: [] })).code).toBe('UNGUELTIG');
  });

  it('Wiederholung mit gleicher op_id schreibt nicht doppelt, auch ohne Zwischenspeicher', () => {
    const u = umgebungMitStart();
    const eingabe = [{ kategorie_id: 'lebensmittel', ab_monat: '2026-12', monat_cent: 60000 }];
    const a = speichere(u, eingabe, 'op-w');
    const nachEins = schnappschuss(u);
    expect(speichere(u, eingabe, 'op-w')).toEqual(a);
    expect(schnappschuss(u)).toBe(nachEins);
    // Zwischenspeicher leer (nach sechs Stunden): die Spalte letzte_op_id hält.
    u.uhr.vorwaerts(7 * 3600 * 1000);
    const b = speichere(u, eingabe, 'op-w');
    expect(b.rev).toBe(a.rev);
    expect(u.tabellen.lies('Budgets')).toHaveLength(1);
  });

  it('ohne Anmeldung → NICHT_ANGEMELDET', () => {
    const u = umgebungMitStart();
    const k = { ...kontext(u, 'budget_speichern'), person: null as unknown as 'A' };
    expect(fehlerVon(() => budgetSpeichern(k, { op_id: 'x', budgets: [] })).code).toBe('NICHT_ANGEMELDET');
  });
});
