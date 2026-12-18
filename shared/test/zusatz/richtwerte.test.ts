/** ZU21–ZU23: Richtwerte für Haushalte in Österreich (Teil 2, 2.13.5). */
import { describe, expect, it } from 'vitest';
import { START_KATEGORIEN, type Richtwerte } from '../../src/typen';
import {
  RICHTWERTE,
  RICHTWERTE_ALLE_HAUSHALTE,
  RICHTWERTE_BESTAETIGT,
  RICHTWERTE_ZWEI_PERSONEN,
  richtwertFuer,
  richtwertVerlauf,
  vergleichbareKategorien,
} from '../../src/zusatz/richtwerte';

/** ERFUNDENE Zahlen, nur für diesen Test. Sie stammen aus keiner Quelle. */
const ERFUNDEN: Richtwerte = {
  quelle: 'Testtabelle (erfunden)',
  erhebung: '2024',
  url: 'https://example.invalid/test',
  abgerufen_am: '2026-12-17',
  haushalt: 'Testhaushalt',
  preisbasis_jahr: 2024,
  werte: [
    { kategorie_id: 'lebensmittel', bezeichnung_quelle: 'Test 01', monat_cent: 50000 },
    { kategorie_id: 'restaurant', bezeichnung_quelle: 'Test 11', monat_cent: 20001 },
  ],
  vpi: [
    { jahr: 2023, index: 95.5 },
    { jahr: 2024, index: 100 },
    { jahr: 2025, index: 110 },
  ],
};

describe('ZU21 ohne bestätigte Werte', () => {
  const leer: Richtwerte = { ...ERFUNDEN, werte: null };
  it('richtwertFuer liefert null, keine Linie, keine Kategorien', () => {
    expect(richtwertFuer(leer, 'lebensmittel', 2025)).toBeNull();
    expect(richtwertFuer(leer, '*', 2025)).toBeNull();
    expect(richtwertVerlauf(leer, '*', { von: '2025-11-01', bis: '2026-01-31' }).every((m) => m.richtwert_cent === null)).toBe(true);
    expect(vergleichbareKategorien(leer)).toEqual([]);
  });
  it('die App-Tabelle: 2 Personen, Lücken aus allen Haushalten (Peter, 18.12.2026)', () => {
    expect(RICHTWERTE_BESTAETIGT).toBe(true);
    const werte = RICHTWERTE.werte ?? [];
    expect(werte.map((w) => w.kategorie_id).sort()).toEqual(['apotheke', 'drogerie', 'lebensmittel', 'restaurant', 'strom', 'tanken', 'urlaub']);
    for (const z of RICHTWERTE_ZWEI_PERSONEN.werte ?? []) expect(werte).toContainEqual(z);
    expect(werte.find((w) => w.kategorie_id === 'restaurant')).toMatchObject({ monat_cent: 23500, bezeichnung_quelle: '1111 Restaurant, Café (alle Haushalte)' });
    expect(werte.find((w) => w.kategorie_id === 'lebensmittel')?.monat_cent).toBe(50500);
    expect(RICHTWERTE.quelle).toBe('Statistik Austria, Konsumerhebung');
  });
});

describe('ZU22 Rechnen mit einer Testtabelle (erfundene Zahlen)', () => {
  it('Preisbasisjahr: Wert unverändert', () => {
    expect(richtwertFuer(ERFUNDEN, 'lebensmittel', 2024)).toBe(50000);
  });
  it('Umrechnung mit dem Index, kaufmännisch gerundet', () => {
    expect(richtwertFuer(ERFUNDEN, 'lebensmittel', 2025)).toBe(55000);
    expect(richtwertFuer(ERFUNDEN, 'restaurant', 2025)).toBe(22001); // 20001 · 1,1 = 22001,1
    expect(richtwertFuer(ERFUNDEN, 'lebensmittel', 2023)).toBe(47750);
  });
  it('fehlendes Jahr → jüngster Index', () => {
    expect(richtwertFuer(ERFUNDEN, 'lebensmittel', 2027)).toBe(55000);
  });
  it('Kategorie ohne Richtwert → null', () => {
    expect(richtwertFuer(ERFUNDEN, 'garten', 2025)).toBeNull();
  });
  it('Gesamt nur über die vergleichbaren Kategorien', () => {
    expect(vergleichbareKategorien(ERFUNDEN)).toEqual(['lebensmittel', 'restaurant']);
    expect(richtwertFuer(ERFUNDEN, '*', 2024)).toBe(70001);
    expect(richtwertFuer(ERFUNDEN, '*', 2025)).toBe(77001);
  });
  it('Verlauf: ein Wert je Monat, Jahreswechsel beachtet', () => {
    expect(richtwertVerlauf(ERFUNDEN, 'lebensmittel', { von: '2024-12-05', bis: '2025-01-10' })).toEqual([
      { monat: '2024-12', richtwert_cent: 50000 },
      { monat: '2025-01', richtwert_cent: 55000 },
    ]);
    expect(richtwertVerlauf(ERFUNDEN, 'garten', { von: '2025-01-01', bis: '2025-01-31' })).toEqual([{ monat: '2025-01', richtwert_cent: null }]);
  });
  it('ohne Index: keine Umrechnung', () => {
    expect(richtwertFuer({ ...ERFUNDEN, vpi: [] }, 'lebensmittel', 2030)).toBe(50000);
  });
});

describe('ZU23 Herkunft der gelesenen Tabellen', () => {
  const START_IDS = new Set(START_KATEGORIEN.map((k) => k.id));
  for (const [name, r] of [
    ['Zweipersonenhaushalte', RICHTWERTE_ZWEI_PERSONEN],
    ['alle Haushalte', RICHTWERTE_ALLE_HAUSHALTE],
  ] as const) {
    describe(name, () => {
      it('Quelle, Adresse, Erhebung, Abrufdatum und Bezug sind ausgefüllt', () => {
        expect(r.werte).not.toBeNull();
        expect(r.quelle).toMatch(/^Statistik Austria, Konsumerhebung/);
        expect(r.url).toMatch(/^https:\/\/www\.statistik\.at\//);
        expect(r.erhebung).not.toBe('');
        expect(r.abgerufen_am).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(r.haushalt).not.toBe('');
      });
      it('jede Zeile hat eine Bezeichnung aus der Quelle und einen positiven Betrag', () => {
        for (const w of r.werte!) {
          expect(w.bezeichnung_quelle.trim()).not.toBe('');
          expect(Number.isInteger(w.monat_cent) && w.monat_cent > 0).toBe(true);
        }
      });
      it('nur Start-Kategorien, jede höchstens einmal, ohne Garten, Haushalt, Geschenke, Sonstiges', () => {
        const ids = r.werte!.map((w) => w.kategorie_id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const id of ids) expect(START_IDS.has(id)).toBe(true);
        for (const ohne of ['garten', 'haushalt', 'geschenke', 'sonstiges']) expect(ids).not.toContain(ohne);
      });
      it('Index des Preisbasisjahrs liegt vor', () => {
        expect(r.vpi.some((v) => v.jahr === r.preisbasis_jahr)).toBe(true);
      });
    });
  }
  it('Werte wie in der Quelle (Stichprobe)', () => {
    expect(richtwertFuer(RICHTWERTE_ZWEI_PERSONEN, 'lebensmittel', RICHTWERTE_ZWEI_PERSONEN.preisbasis_jahr)).toBe(50500);
    expect(richtwertFuer(RICHTWERTE_ALLE_HAUSHALTE, 'restaurant', RICHTWERTE_ALLE_HAUSHALTE.preisbasis_jahr)).toBe(23500);
  });
});
