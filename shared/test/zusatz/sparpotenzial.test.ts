/** ZU16–ZU18: Sparpotenzial aus den eigenen Daten (Teil 2, 2.13.4). */
import { describe, expect, it } from 'vitest';
import type { Bestand } from '../../src/bestand';
import { EINSTELLUNGEN_STANDARD, type Budget, type Eintrag, type Richtwerte } from '../../src/typen';
import { ausreisserMonate, eigenerDurchschnitt, sparhinweise, waehleHinweis, type Sparhinweis } from '../../src/zusatz/sparpotenzial';

const HEUTE = '2026-12-17'; // letzter voller Monat: 2026-11

let n = 0;
function e(datum: string, betrag_cent: number, kategorie_id = 'lebensmittel', haendler = 'Billa', extra: Partial<Eintrag> = {}): Eintrag {
  n += 1;
  return {
    id: `e${n}`, datum, betrag_cent, haendler, kategorie_id, bezahlt_von: 'A', teil_art: 'V', teil_a: 1, teil_b: 1,
    zahlungsart_id: 'konto', anlass: '', notiz: '', beleg_datei_id: '', quelle: 'hand', kein_duplikat: false,
    anteil_a_cent: 0, anteil_b_cent: 0, wiederkehrend_id: '', korrektur_zu: '', abrechnung_id: '', geloescht: false,
    erfasst_von: 'A', erfasst_am: '2026-01-01T08:00:00Z', geaendert_von: 'A', geaendert_am: '2026-01-01T08:00:00Z', version: 1, rev: 1,
    ...extra,
  } as Eintrag;
}

/** Monat `JJJJ-MM` plus `k` Monate. */
function plus(monat: string, k: number): string {
  const i = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1 + k;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** Je Monat genau `summe` Cent, aufgeteilt auf `anzahl` Einträge (Rest auf den ersten). */
function monat(m: string, summe: number, kategorie = 'lebensmittel', anzahl = 3, haendler = 'Billa'): Eintrag[] {
  const teil = Math.floor(summe / anzahl);
  return Array.from({ length: anzahl }, (_, i) => e(`${m}-${String(5 + i).padStart(2, '0')}`, i === 0 ? summe - teil * (anzahl - 1) : teil, kategorie, haendler));
}

/** Gleiche Summe in den Monaten `von` … 2026-11. */
function reihe(von: string, summe: number, kategorie = 'lebensmittel', anzahl = 3): Eintrag[] {
  const liste: Eintrag[] = [];
  for (let m = von; m <= '2026-11'; m = plus(m, 1)) liste.push(...monat(m, summe, kategorie, anzahl));
  return liste;
}

function bestand(teil: Partial<Bestand> = {}, einstellungen: Partial<Record<keyof typeof EINSTELLUNGEN_STANDARD, string>> = {}): Bestand {
  return {
    eintraege: [], kategorien: [], zahlungsarten: [], filter: [], abrechnungen: [], pruefstand: [], wiederkehrend: [],
    einstellungen: { ...EINSTELLUNGEN_STANDARD, ...einstellungen }, budgets: [], anlaesse: [], abzeichen: [], wuensche: [],
    namen: { A: 'Peter', B: 'Sabine' }, person: 'A', ...teil,
  } as Bestand;
}

const KEINE: Richtwerte = { quelle: '', erhebung: '', url: '', abgerufen_am: '', haushalt: '', preisbasis_jahr: 0, werte: null, vpi: [] };
/** ERFUNDENE Richtwerte, nur für diesen Test. */
const TEST_RW: Richtwerte = {
  quelle: 'Testtabelle (erfunden)', erhebung: '2024', url: 'https://example.invalid', abgerufen_am: '2026-12-17', haushalt: 'Test',
  preisbasis_jahr: 2024, werte: [{ kategorie_id: 'restaurant', bezeichnung_quelle: 'Test', monat_cent: 15000 }], vpi: [{ jahr: 2024, index: 100 }],
};

const art = (liste: Sparhinweis[], a: Sparhinweis['art']) => liste.filter((h) => h.art === a);

describe('eigenerDurchschnitt', () => {
  it('letzte 12 volle Monate, laufender Monat zählt nicht', () => {
    const ein = [...reihe('2025-06', 10000), ...monat('2026-12', 99999)];
    expect(eigenerDurchschnitt(ein, 'lebensmittel', HEUTE)).toEqual({ mittel_cent: 10000, monate: 12 });
  });
  it('ab dem ersten Datenmonat, mindestens 6', () => {
    expect(eigenerDurchschnitt(reihe('2026-06', 10000), 'lebensmittel', HEUTE)).toEqual({ mittel_cent: 10000, monate: 6 });
    expect(eigenerDurchschnitt(reihe('2026-07', 10000), 'lebensmittel', HEUTE)).toBeNull();
  });
  it('`*` über alle Kategorien, gelöschte zählen nicht, Gutschriften senken', () => {
    const ein = [...reihe('2026-06', 10000), ...reihe('2026-06', 5000, 'restaurant'), e('2026-11-20', 6000, 'restaurant'), e('2026-11-21', -6000, 'restaurant'), e('2026-10-01', 90000, 'restaurant', 'X', { geloescht: true })];
    expect(eigenerDurchschnitt(ein, '*', HEUTE)).toEqual({ mittel_cent: 15000, monate: 6 });
  });
});

describe('ausreisserMonate', () => {
  it('Monate mindestens 30 % und 30 € über dem Mittel der 6 Monate davor', () => {
    // November doppelt belegt: 14000 + 18200 = 32200.
    const ein = [...reihe('2026-01', 14000), ...monat('2026-11', 18200)];
    const liste = ausreisserMonate(ein, 'lebensmittel', { von: '2026-07-01', bis: '2026-11-30' });
    expect(liste).toEqual([{ monat: '2026-11', summe_cent: 32200, mittel_cent: 14000 }]);
  });
});

describe('ZU16 Mindestmengen', () => {
  it('5 Monate Daten → nichts, auch bei großem Ausreißer', () => {
    const ein = [...reihe('2026-07', 10000), ...monat('2026-11', 90000)];
    expect(sparhinweise(ein, bestand(), KEINE, HEUTE)).toEqual([]);
  });
  it('11 Einträge in der Kategorie (6 Monate) → nichts; 12 → Hinweis', () => {
    const basis = [...reihe('2026-01', 10000, 'restaurant', 1)];
    const elf = [...basis, ...monat('2026-11', 9000, 'restaurant', 5)]; // 2026-06…11: 6 + 5 = 11 Einträge
    expect(art(sparhinweise(elf, bestand(), KEINE, HEUTE), 'ausreisser')).toEqual([]);
    const zwoelf = [...basis, ...monat('2026-11', 9000, 'restaurant', 6)];
    expect(art(sparhinweise(zwoelf, bestand(), KEINE, HEUTE), 'ausreisser')).toHaveLength(1);
  });
  it('4 Einkäufe beim Händler → kein Händlervergleich; 5 → Vergleich', () => {
    const bipa = Array.from({ length: 6 }, (_, i) => e(`2026-0${i + 1}-20`, 2000, 'drogerie', 'BIPA'));
    const dm = (k: number) => Array.from({ length: k }, (_, i) => e(`2026-0${i + 1}-21`, 3100, 'drogerie', 'dm'));
    const fuellung = reihe('2026-06', 6000, 'drogerie', 2).map((x) => ({ ...x, haendler: '' }));
    const ohne = sparhinweise([...bipa, ...dm(4), ...fuellung], bestand(), KEINE, HEUTE);
    expect(art(ohne, 'haendler')).toEqual([]);
    const mit = sparhinweise([...bipa, ...dm(5), ...fuellung], bestand(), KEINE, HEUTE);
    expect(art(mit, 'haendler')).toHaveLength(1);
  });
});

describe('ZU17 Schwellen je Art', () => {
  describe('ausreisser (30 % und 30 €)', () => {
    const mit = (nov: number, mittel = 14000) => sparhinweise([...reihe('2026-05', mittel).filter((x) => !x.datum.startsWith('2026-11')), ...monat('2026-11', nov)], bestand(), KEINE, HEUTE);
    it('140 € → 182 € ist ein Ausreißer, 181,99 € nicht', () => {
      const h = art(mit(18200), 'ausreisser');
      expect(h).toHaveLength(1);
      expect(h[0]).toMatchObject({ schluessel: 'ausreisser:lebensmittel', kategorie_id: 'lebensmittel', je_monat_cent: 700 });
      expect(h[0]!.daten).toMatchObject({ monat: '2026-11', summe_cent: 18200, mittel_cent: 14000, mehr_cent: 4200 });
      expect(art(mit(18199), 'ausreisser')).toEqual([]);
    });
    it('kleine Kategorie: 50 € → 80 € ja, 79,99 € nicht (mindestens 30 €)', () => {
      expect(art(mit(8000, 5000), 'ausreisser')).toHaveLength(1);
      expect(art(mit(7999, 5000), 'ausreisser')).toEqual([]);
    });
  });

  describe('trend (15 % und 30 € je Monat)', () => {
    const mit = (neu: number) =>
      sparhinweise([...reihe('2026-03', 56000).filter((x) => x.datum < '2026-09'), ...['2026-09', '2026-10', '2026-11'].flatMap((m) => monat(m, neu))], bestand(), KEINE, HEUTE);
    it('560 € → 644 € steigt, 643,99 € nicht', () => {
      const h = art(mit(64400), 'trend');
      expect(h).toHaveLength(1);
      expect(h[0]).toMatchObject({ schluessel: 'trend:lebensmittel', je_monat_cent: 8400 });
      expect(h[0]!.daten).toMatchObject({ neu_cent: 64400, alt_cent: 56000 });
      expect(art(mit(64399), 'trend')).toEqual([]);
    });
  });

  describe('haendler (25 % und 5 € je Einkauf)', () => {
    const mit = (hoch: number) =>
      sparhinweise(
        [
          ...Array.from({ length: 6 }, (_, i) => e(`${plus('2026-06', i)}-10`, 2000, 'drogerie', 'BIPA')),
          ...Array.from({ length: 6 }, (_, i) => e(`${plus('2026-06', i)}-11`, hoch, 'drogerie', i % 3 ? 'dm' : ' DM ')),
        ],
        bestand(),
        KEINE,
        HEUTE,
      );
    it('20 € gegen 25 € ja, 24,99 € nicht', () => {
      const h = art(mit(2500), 'haendler');
      expect(h).toHaveLength(1);
      expect(h[0]).toMatchObject({ schluessel: 'haendler:drogerie', je_monat_cent: 250 }); // 5 € · 6 Einkäufe / 12
      expect(h[0]!.daten).toMatchObject({ haendler_hoch: 'dm', schnitt_hoch_cent: 2500, haendler_tief: 'BIPA', schnitt_tief_cent: 2000, einkaeufe_hoch: 6 });
      expect(art(mit(2499), 'haendler')).toEqual([]);
    });
  });

  describe('richtwert (20 % über dem Richtwert, nur eingeschaltet)', () => {
    const daten = (mittel: number) => reihe('2026-01', mittel, 'restaurant', 3);
    it('150 € Richtwert: 180 € ja, 179,99 € nicht', () => {
      const an = bestand({}, { richtwerte: 'an' });
      const h = art(sparhinweise(daten(18000), an, TEST_RW, HEUTE), 'richtwert');
      expect(h).toHaveLength(1);
      expect(h[0]).toMatchObject({ schluessel: 'richtwert:restaurant', je_monat_cent: 3000 });
      expect(h[0]!.daten).toMatchObject({ mittel_cent: 18000, richtwert_cent: 15000 });
      expect(art(sparhinweise(daten(17999), an, TEST_RW, HEUTE), 'richtwert')).toEqual([]);
    });
    it('Schalter aus oder keine Werte → nie', () => {
      expect(art(sparhinweise(daten(30000), bestand(), TEST_RW, HEUTE), 'richtwert')).toEqual([]);
      expect(art(sparhinweise(daten(30000), bestand({}, { richtwerte: 'an' }), KEINE, HEUTE), 'richtwert')).toEqual([]);
    });
  });

  describe('budget (in 3 der letzten 6 Monate darüber, nur eingeschaltet)', () => {
    const budgets: Budget[] = [{ kategorie_id: 'lebensmittel', ab_monat: '2026-01', monat_cent: 60000, geaendert_von: 'A', geaendert_am: '', rev: 1 }];
    const daten = (ueber: number) => [
      ...reihe('2026-01', 55000).filter((x) => x.datum < '2026-06'),
      ...['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].flatMap((m, i) => monat(m, i < ueber ? 63000 : 55000)),
    ];
    it('3 Monate darüber → Hinweis mit mittlerem Überschreiten; 2 → nichts', () => {
      const h = art(sparhinweise(daten(3), bestand({ budgets }, { funktion_budget: 'an' }), KEINE, HEUTE), 'budget');
      expect(h).toHaveLength(1);
      expect(h[0]).toMatchObject({ schluessel: 'budget:lebensmittel', je_monat_cent: 3000 });
      expect(h[0]!.daten).toMatchObject({ monate_darueber: 3, monate: 6 });
      expect(art(sparhinweise(daten(2), bestand({ budgets }, { funktion_budget: 'an' }), KEINE, HEUTE), 'budget')).toEqual([]);
    });
    it('Budget ausgeschaltet → nie', () => {
      expect(art(sparhinweise(daten(6), bestand({ budgets }), KEINE, HEUTE), 'budget')).toEqual([]);
    });
  });

  it('Kandidaten sind nach je_monat_cent absteigend sortiert', () => {
    const ein = [...reihe('2026-01', 14000).filter((x) => !x.datum.startsWith('2026-11')), ...monat('2026-11', 30000), ...reihe('2026-01', 10000, 'restaurant').filter((x) => !x.datum.startsWith('2026-11')), ...monat('2026-11', 15000, 'restaurant')];
    const liste = sparhinweise(ein, bestand(), KEINE, HEUTE);
    expect(liste.length).toBeGreaterThan(1);
    for (let i = 1; i < liste.length; i++) expect(liste[i - 1]!.je_monat_cent).toBeGreaterThanOrEqual(liste[i]!.je_monat_cent);
  });
});

describe('ZU18 waehleHinweis', () => {
  const h = (schluessel: string, je_monat_cent: number): Sparhinweis => ({ schluessel, art: 'ausreisser', kategorie_id: 'x', je_monat_cent, daten: {} });
  it('höchstens einer: der größte', () => {
    expect(waehleHinweis([h('a', 2000), h('b', 5000)], [], '2026-12')?.schluessel).toBe('b');
  });
  it('unter 10,00 € je Monat keiner', () => {
    expect(waehleHinweis([h('a', 999)], [], '2026-12')).toBeNull();
    expect(waehleHinweis([h('a', 1000)], [], '2026-12')?.schluessel).toBe('a');
    expect(waehleHinweis([], [], '2026-12')).toBeNull();
  });
  it('weggeklickt → 3 Monate Ruhe für diesen Hinweis', () => {
    const weg = [{ schluessel: 'b', monat: '2026-10' }];
    expect(waehleHinweis([h('a', 2000), h('b', 5000)], weg, '2026-11')?.schluessel).toBe('a');
    expect(waehleHinweis([h('a', 2000), h('b', 5000)], weg, '2026-12')?.schluessel).toBe('a');
    expect(waehleHinweis([h('a', 2000), h('b', 5000)], weg, '2027-01')?.schluessel).toBe('b');
  });
  it('nach dem Wegklicken in diesem Monat kommt kein neuer', () => {
    expect(waehleHinweis([h('a', 2000), h('b', 5000)], [{ schluessel: 'b', monat: '2026-12' }], '2026-12')).toBeNull();
  });
});
