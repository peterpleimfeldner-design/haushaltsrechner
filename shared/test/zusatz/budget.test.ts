/** ZU1–ZU4: Budget (Teil 2, 2.13.1). */
import { describe, expect, it } from 'vitest';
import type { Budget, Eintrag, Kategorie } from '../../src/typen';
import {
  budgetFuer,
  budgetStand,
  budgetUebersicht,
  budgetVerlauf,
  budgetSumme,
  waehlbareKategorien,
} from '../../src/zusatz/budget';

function b(kategorie_id: string, ab_monat: string, monat_cent: number): Budget {
  return { kategorie_id, ab_monat, monat_cent, geaendert_von: 'A', geaendert_am: '2026-01-01T08:00:00Z', rev: 1 };
}

let n = 0;
function e(datum: string, betrag_cent: number, kategorie_id = 'lebensmittel', extra: Partial<Eintrag> = {}): Eintrag {
  n += 1;
  return {
    id: `e${n}`, datum, betrag_cent, haendler: 'Billa', kategorie_id, bezahlt_von: 'A', teil_art: 'V', teil_a: 1, teil_b: 1,
    zahlungsart_id: 'konto', anlass: '', notiz: '', beleg_datei_id: '', quelle: 'hand', kein_duplikat: false,
    anteil_a_cent: 0, anteil_b_cent: 0, wiederkehrend_id: '', korrektur_zu: '', abrechnung_id: '', geloescht: false,
    erfasst_von: 'A', erfasst_am: '2026-01-01T08:00:00Z', geaendert_von: 'A', geaendert_am: '2026-01-01T08:00:00Z', version: 1, rev: 1,
    ...extra,
  } as Eintrag;
}

function k(id: string, name: string, reihenfolge: number): Kategorie {
  return { id, name, symbol: 'korb', reihenfolge, aktiv: true, geaendert_am: '2026-01-01T08:00:00Z', rev: 1 };
}

describe('ZU1 budgetFuer', () => {
  const budgets = [b('lebensmittel', '2026-06', 60000), b('lebensmittel', '2026-10', 65000), b('*', '2026-06', 150000), b('restaurant', '2026-09', 15000), b('restaurant', '2026-11', 0)];
  it('jüngste Zeile mit ab_monat ≤ Monat', () => {
    expect(budgetFuer(budgets, 'lebensmittel', '2026-06')).toBe(60000);
    expect(budgetFuer(budgets, 'lebensmittel', '2026-09')).toBe(60000);
    expect(budgetFuer(budgets, 'lebensmittel', '2026-10')).toBe(65000);
    expect(budgetFuer(budgets, 'lebensmittel', '2027-03')).toBe(65000);
  });
  it('vor der ersten Zeile, ohne Zeile und mit 0 → null', () => {
    expect(budgetFuer(budgets, 'lebensmittel', '2026-05')).toBeNull();
    expect(budgetFuer(budgets, 'tanken', '2026-12')).toBeNull();
    expect(budgetFuer(budgets, 'restaurant', '2026-10')).toBe(15000);
    expect(budgetFuer(budgets, 'restaurant', '2026-12')).toBeNull();
  });
  it('Gesamtbudget unter *', () => {
    expect(budgetFuer(budgets, '*', '2026-12')).toBe(150000);
  });
  it('Reihenfolge der Zeilen ist egal', () => {
    expect(budgetFuer([...budgets].reverse(), 'lebensmittel', '2026-11')).toBe(65000);
  });
});

describe('ZU2 budgetStand', () => {
  const budgets = [b('lebensmittel', '2026-09', 60000), b('*', '2026-09', 100000)];
  it('genau 80 % → achtzig', () => {
    const s = budgetStand([e('2026-09-03', 48000)], budgets, 'lebensmittel', '2026-09');
    expect(s).toEqual({ budget_cent: 60000, verbraucht_cent: 48000, rest_cent: 12000, promille: 800, stufe: 'achtzig' });
  });
  it('knapp unter 80 % → ok', () => {
    expect(budgetStand([e('2026-09-03', 47999)], budgets, 'lebensmittel', '2026-09').stufe).toBe('ok');
  });
  it('genau 100 % → voll, darüber auch', () => {
    expect(budgetStand([e('2026-09-03', 60000)], budgets, 'lebensmittel', '2026-09')).toMatchObject({ stufe: 'voll', rest_cent: 0, promille: 1000 });
    expect(budgetStand([e('2026-09-03', 61240)], budgets, 'lebensmittel', '2026-09')).toMatchObject({ stufe: 'voll', rest_cent: -1240, promille: 1020 });
    expect(budgetStand([e('2026-09-03', 59999)], budgets, 'lebensmittel', '2026-09').stufe).toBe('achtzig');
  });
  it('Gutschrift senkt den Verbrauch; gelöschte und andere Monate zählen nicht', () => {
    const liste = [e('2026-09-03', 50000), e('2026-09-10', -3000), e('2026-09-11', 9000, 'lebensmittel', { geloescht: true }), e('2026-10-01', 9000), e('2026-08-31', 9000)];
    const s = budgetStand(liste, budgets, 'lebensmittel', '2026-09');
    expect(s.verbraucht_cent).toBe(47000);
    expect(s.stufe).toBe('ok');
  });
  it('abgerechnete Einträge zählen mit', () => {
    expect(budgetStand([e('2026-09-03', 48000, 'lebensmittel', { abrechnung_id: 'AB1' })], budgets, 'lebensmittel', '2026-09').stufe).toBe('achtzig');
  });
  it('* zählt alle Kategorien', () => {
    const s = budgetStand([e('2026-09-03', 50000), e('2026-09-04', 30000, 'tanken')], budgets, '*', '2026-09');
    expect(s).toMatchObject({ verbraucht_cent: 80000, stufe: 'achtzig', promille: 800 });
  });
  it('ohne Budget: kein, aber Verbrauch steht da', () => {
    expect(budgetStand([e('2026-09-03', 1234, 'tanken')], budgets, 'tanken', '2026-09')).toEqual({
      budget_cent: null, verbraucht_cent: 1234, rest_cent: null, promille: null, stufe: 'kein',
    });
  });
  it('promille abgerundet', () => {
    expect(budgetStand([e('2026-09-03', 1)], [b('lebensmittel', '2026-09', 3)], 'lebensmittel', '2026-09').promille).toBe(333);
  });
});

describe('ZU3 budgetVerlauf', () => {
  it('Beispiel aus Teil 2, 2.13.1', () => {
    const liste = [e('2026-08-10', 30000), e('2026-09-10', 48000), e('2026-10-02', 61240)];
    const v = budgetVerlauf(liste, [b('lebensmittel', '2026-09', 60000)], 'lebensmittel', { von: '2026-08-01', bis: '2026-10-31' });
    expect(v).toEqual([
      { monat: '2026-08', budget_cent: null, verbraucht_cent: 30000, differenz_cent: null },
      { monat: '2026-09', budget_cent: 60000, verbraucht_cent: 48000, differenz_cent: -12000 },
      { monat: '2026-10', budget_cent: 60000, verbraucht_cent: 61240, differenz_cent: 1240 },
    ]);
  });
  it('Stufe in der Linie, wenn das Budget geändert wurde', () => {
    const budgets = [b('lebensmittel', '2026-06', 60000), b('lebensmittel', '2026-10', 65000)];
    const v = budgetVerlauf([], budgets, 'lebensmittel', { von: '2026-08-01', bis: '2026-11-30' });
    expect(v.map((m) => m.budget_cent)).toEqual([60000, 60000, 65000, 65000]);
    expect(v.map((m) => m.differenz_cent)).toEqual([-60000, -60000, -65000, -65000]);
  });
  it('jeder Monat des Zeitraums, auch angeschnittene, mit ganzem Monat', () => {
    const v = budgetVerlauf([e('2026-11-02', 100)], [], 'lebensmittel', { von: '2026-11-15', bis: '2027-01-03' });
    expect(v.map((m) => m.monat)).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(v[0]!.verbraucht_cent).toBe(100);
  });
});

describe('budgetUebersicht und budgetSumme', () => {
  const kats = [k('lebensmittel', 'Lebensmittel', 1), k('restaurant', 'Restaurant', 2), k('tanken', 'Tanken', 3)];
  const budgets = [b('restaurant', '2026-09', 15000), b('lebensmittel', '2026-09', 60000), b('*', '2026-09', 100000), b('tanken', '2026-09', 0)];
  it('* zuerst, dann Kategorien mit Budget in ihrer Reihenfolge', () => {
    const u = budgetUebersicht([e('2026-09-01', 500)], budgets, kats, '2026-09');
    expect(u.map((x) => x.schluessel)).toEqual(['*', 'lebensmittel', 'restaurant']);
    expect(u[1]!.stand.verbraucht_cent).toBe(500);
  });
  it('ohne Gesamtbudget fehlt *', () => {
    expect(budgetUebersicht([], [b('lebensmittel', '2026-09', 60000)], kats, '2026-09').map((x) => x.schluessel)).toEqual(['lebensmittel']);
  });
  it('Summe der Kategorie-Budgets', () => {
    expect(budgetSumme(budgets, '2026-09')).toBe(75000);
    expect(budgetSumme(budgets, '2026-08')).toBe(0);
  });
});

describe('ZU4 waehlbareKategorien', () => {
  it('nur Kategorien mit mindestens einem nicht gelöschten Eintrag, in Reihenfolge', () => {
    const kats = [k('tanken', 'Tanken', 3), k('lebensmittel', 'Lebensmittel', 1), k('restaurant', 'Restaurant', 2), k('drogerie', 'Drogerie', 4)];
    const liste = [e('2026-09-01', 100, 'tanken'), e('2026-09-01', 100, 'lebensmittel'), e('2026-09-01', 100, 'restaurant', { geloescht: true })];
    expect(waehlbareKategorien(liste, kats).map((x) => x.id)).toEqual(['lebensmittel', 'tanken']);
  });
});
