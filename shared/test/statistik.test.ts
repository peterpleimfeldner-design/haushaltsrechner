/** Tests der Auswertung (Teil 4, T3–T13). Eigene kleine Daten, keine Dateien aus `testdaten/`. */
import { describe, expect, it } from 'vitest';
import { leererFilter } from '../src/filter';
import { kennzahlen, kreuztabelle, nachPerson, rangliste, trend, verlauf } from '../src/statistik';
import type { Eintrag, Filter, Person, ZeitraumWahl } from '../src/typen';

function e(id: string, datum: string, betrag_cent: number, mehr: Partial<Eintrag> = {}): Eintrag {
  const halb = Math.trunc(betrag_cent / 2);
  return {
    id,
    datum,
    betrag_cent,
    haendler: 'Billa',
    kategorie_id: 'lebensmittel',
    bezahlt_von: 'A',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    anlass: '',
    notiz: '',
    beleg_datei_id: '',
    quelle: 'hand',
    kein_duplikat: false,
    anteil_a_cent: betrag_cent - halb,
    anteil_b_cent: halb,
    wiederkehrend_id: '',
    korrektur_zu: '',
    abrechnung_id: '',
    geloescht: false,
    erfasst_von: 'A',
    erfasst_am: `${datum}T10:00:00Z`,
    geaendert_von: 'A',
    geaendert_am: `${datum}T10:00:00Z`,
    version: 1,
    rev: 1,
    ...mehr,
  };
}

const monat = (jahr: number, m: number): ZeitraumWahl => ({ art: 'monat', jahr, monat: m });
const f = (zeitraum: ZeitraumWahl, mehr: Partial<Filter> = {}): Filter => ({ ...leererFilter(zeitraum), ...mehr });
const HEUTE = '2026-12-01';

// Kleiner Satz für Kennzahlen, Rangliste und Personen.
const NOVEMBER = [
  e('n1', '2026-11-03', 5000),
  e('n2', '2026-11-10', 12000, { kategorie_id: 'restaurant', bezahlt_von: 'B', haendler: 'Gasthaus Zur Linde' }),
  e('n3', '2026-11-20', -2000),
  e('n4', '2026-11-25', 3001, { bezahlt_von: 'B' }),
  e('o1', '2026-10-05', 10000),
  e('weg', '2026-11-26', 99999, { geloescht: true }),
];

describe('Kennzahlen', () => {
  it('Summe, Anzahl, Durchschnitte, größte Kategorie und größter Eintrag', () => {
    const k = kennzahlen(NOVEMBER, f(monat(2026, 11)), HEUTE);
    expect(k.zeitraum).toEqual({ von: '2026-11-01', bis: '2026-11-30' });
    expect(k.summe_cent).toBe(18001);
    expect(k.anzahl).toBe(4);
    expect(k.monate).toBe(1);
    expect(k.durchschnitt_je_monat_cent).toBe(18001);
    expect(k.durchschnitt_je_eintrag_cent).toBe(4500);
    expect(k.groesste_kategorie).toEqual({ kategorie_id: 'restaurant', summe_cent: 12000 });
    expect(k.groesster_eintrag_id).toBe('n2');
  });

  it('Durchschnitt je Monat teilt durch die berührten Kalendermonate', () => {
    const k = kennzahlen(NOVEMBER, f({ art: 'quartal', jahr: 2026, quartal: 4 }), HEUTE);
    expect(k.monate).toBe(3);
    expect(k.summe_cent).toBe(28001);
    expect(k.durchschnitt_je_monat_cent).toBe(9334);
  });

  it('die Auswertung zählt gelöschte nie, auch wenn der Filter sie zeigen würde', () => {
    expect(kennzahlen(NOVEMBER, f(monat(2026, 11), { geloeschte_zeigen: true }), HEUTE).summe_cent).toBe(18001);
  });

  it('leere Auswahl: Nullen und null', () => {
    const k = kennzahlen(NOVEMBER, f(monat(2026, 11), { kategorien: ['garten'] }), HEUTE);
    expect(k.summe_cent).toBe(0);
    expect(k.anzahl).toBe(0);
    expect(k.durchschnitt_je_eintrag_cent).toBe(0);
    expect(k.groesste_kategorie).toBeNull();
    expect(k.groesster_eintrag_id).toBeNull();
  });
});

describe('T3 leere Monate, Quartale und Jahre erscheinen mit 0', () => {
  const daten = [e('m', '2026-03-15', 1000)];
  it('Monate', () => {
    const v = verlauf(daten, f({ art: 'jahr', jahr: 2026 }), HEUTE, 'monat');
    expect(v).toHaveLength(12);
    expect(v.map((s) => s.summe_cent)).toEqual([0, 0, 1000, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(v[0]).toMatchObject({ schluessel: '2026-01', anzahl: 0, anteil_a_cent: 0, bezahlt_b_cent: 0 });
  });
  it('Quartale', () => {
    const v = verlauf(daten, f({ art: 'jahr', jahr: 2026 }), HEUTE, 'quartal');
    expect(v.map((s) => [s.schluessel, s.summe_cent])).toEqual([
      ['2026-Q1', 1000],
      ['2026-Q2', 0],
      ['2026-Q3', 0],
      ['2026-Q4', 0],
    ]);
  });
  it('Jahre', () => {
    const v = verlauf(daten, f({ art: 'bereich', von: '2024-01-01', bis: '2026-12-31' }), HEUTE, 'jahr');
    expect(v.map((s) => [s.schluessel, s.summe_cent])).toEqual([
      ['2024', 0],
      ['2025', 0],
      ['2026', 1000],
    ]);
  });
});

describe('T4 Vergleich mit Vorperiode und Vorjahr', () => {
  it('Zeitraum ohne jeden Eintrag → null', () => {
    const k = kennzahlen(NOVEMBER, f(monat(2026, 11)), HEUTE);
    expect(k.vorjahr).toBeNull();
  });
  it('gültiger Vergleich mit Promille', () => {
    const k = kennzahlen(NOVEMBER, f(monat(2026, 11)), HEUTE);
    expect(k.vorperiode).toEqual({
      zeitraum: { von: '2026-10-01', bis: '2026-10-31' },
      summe_cent: 10000,
      veraenderung_cent: 8001,
      veraenderung_promille: 800, // 8001 × 1000 / 10000 = 800,1
    });
    const nurLebensmittel = kennzahlen(NOVEMBER, f(monat(2026, 11), { kategorien: ['lebensmittel'] }), HEUTE);
    expect(nurLebensmittel.vorperiode?.veraenderung_cent).toBe(-3999);
    expect(nurLebensmittel.vorperiode?.veraenderung_promille).toBe(-400);
  });
  it('Einträge vorhanden, aber keiner passt zum Filter → Summe 0, gültig, Promille null', () => {
    const k = kennzahlen(NOVEMBER, f(monat(2026, 11), { kategorien: ['restaurant'] }), HEUTE);
    expect(k.vorperiode).toEqual({
      zeitraum: { von: '2026-10-01', bis: '2026-10-31' },
      summe_cent: 0,
      veraenderung_cent: 12000,
      veraenderung_promille: null,
    });
  });
  it('Vergleichssumme negativ → Promille null', () => {
    const daten = [e('a', '2026-10-05', -500), e('b', '2026-11-05', 1000)];
    const k = kennzahlen(daten, f(monat(2026, 11)), HEUTE);
    expect(k.vorperiode).toMatchObject({ summe_cent: -500, veraenderung_cent: 1500, veraenderung_promille: null });
  });
  it('ein gelöschter Eintrag macht den Vergleich nicht gültig', () => {
    const daten = [e('a', '2026-10-05', 500, { geloescht: true }), e('b', '2026-11-05', 1000)];
    expect(kennzahlen(daten, f(monat(2026, 11)), HEUTE).vorperiode).toBeNull();
  });
});

describe('T5 der 29.02. als Grenze', () => {
  const daten = [
    e('a', '2028-02-29', 1000),
    e('b', '2028-03-01', 7000),
    e('c', '2027-02-28', 400),
    e('d', '2027-03-01', 9000),
    e('e', '2028-01-31', 300),
  ];
  it('Februar 2028 enthält den 29.02.; Vorjahr endet am 28.02.2027; Vorperiode ist der Januar', () => {
    const k = kennzahlen(daten, f(monat(2028, 2)), '2028-03-15');
    expect(k.summe_cent).toBe(1000);
    expect(k.vorjahr).toMatchObject({ zeitraum: { von: '2027-02-01', bis: '2027-02-28' }, summe_cent: 400 });
    expect(k.vorperiode).toMatchObject({ zeitraum: { von: '2028-01-01', bis: '2028-01-31' }, summe_cent: 300 });
  });
});

describe('T6 Gutschriften senken die Summe', () => {
  it('Betrag und Gutschrift', () => {
    const daten = [e('a', '2026-11-05', 5000), e('g', '2026-11-06', -2000)];
    const k = kennzahlen(daten, f(monat(2026, 11)), HEUTE);
    expect(k.summe_cent).toBe(3000);
    expect(k.anzahl).toBe(2);
    expect(rangliste(daten, f(monat(2026, 11)), HEUTE, 'kategorie')[0]?.summe_cent).toBe(3000);
  });
});

describe('T7 Zeitraum über den Jahreswechsel', () => {
  const daten = [
    e('a', '2026-12-20', 1000),
    e('b', '2027-01-10', 2000),
    e('c', '2027-01-20', 4000),
    e('va', '2025-12-24', 500),
    e('vb', '2026-01-02', 700),
  ];
  it('Verlauf mit Vorjahr je Schritt', () => {
    const v = verlauf(daten, f({ art: 'bereich', von: '2026-12-15', bis: '2027-01-15' }), '2027-01-31', 'monat');
    expect(v.map((s) => [s.schluessel, s.von, s.bis, s.summe_cent, s.vorjahr_summe_cent])).toEqual([
      ['2026-12', '2026-12-15', '2026-12-31', 1000, 500],
      ['2027-01', '2027-01-01', '2027-01-15', 2000, 700],
    ]);
  });
  it('Vorjahr null, wenn dort gar kein Eintrag liegt', () => {
    const v = verlauf([e('a', '2026-12-20', 1000)], f(monat(2026, 12)), '2026-12-31', 'monat');
    expect(v[0]?.vorjahr_summe_cent).toBeNull();
  });
});

describe('Verlauf: Anteile und Zahler je Schritt', () => {
  it('anteil_* und bezahlt_* je Monat', () => {
    const v = verlauf(NOVEMBER, f(monat(2026, 11)), HEUTE, 'monat');
    expect(v[0]).toMatchObject({
      summe_cent: 18001,
      anzahl: 4,
      anteil_a_cent: 9001,
      anteil_b_cent: 9000,
      bezahlt_a_cent: 3000,
      bezahlt_b_cent: 15001,
    });
  });
});

describe('T8 kreuztabelle', () => {
  const daten = [
    e('k1', '2026-01-05', 700, { kategorie_id: 'k1' }),
    e('k2', '2026-02-05', 600, { kategorie_id: 'k2' }),
    e('k3', '2026-03-05', 500, { kategorie_id: 'k3' }),
    e('k4', '2026-01-06', 400, { kategorie_id: 'k4' }),
    e('k5', '2026-02-06', 300, { kategorie_id: 'k5' }),
    e('k6', '2026-03-06', 200, { kategorie_id: 'k6' }),
    e('k7', '2026-01-07', 100, { kategorie_id: 'k7' }),
  ];
  const q1 = f({ art: 'quartal', jahr: 2026, quartal: 1 });

  it('höchstens 5 Gruppen plus „Übrige“, Zeilen- und Spaltensummen', () => {
    const t = kreuztabelle(daten, q1, HEUTE, 'monat', 'kategorie');
    expect(t.spalten).toEqual([
      { schluessel: '2026-01', von: '2026-01-01', bis: '2026-01-31', summe_cent: 1200 },
      { schluessel: '2026-02', von: '2026-02-01', bis: '2026-02-28', summe_cent: 900 },
      { schluessel: '2026-03', von: '2026-03-01', bis: '2026-03-31', summe_cent: 700 },
    ]);
    expect(t.zeilen).toEqual([
      { gruppe: 'k1', werte_cent: [700, 0, 0], summe_cent: 700 },
      { gruppe: 'k2', werte_cent: [0, 600, 0], summe_cent: 600 },
      { gruppe: 'k3', werte_cent: [0, 0, 500], summe_cent: 500 },
      { gruppe: 'k4', werte_cent: [400, 0, 0], summe_cent: 400 },
      { gruppe: 'k5', werte_cent: [0, 300, 0], summe_cent: 300 },
    ]);
    expect(t.uebrige).toEqual({ werte_cent: [100, 0, 200], summe_cent: 300, anzahl_gruppen: 2 });
    expect(t.summe_cent).toBe(2800);
  });

  it('ohne überzählige Gruppen ist „Übrige“ null', () => {
    const t = kreuztabelle(daten, q1, HEUTE, 'quartal', 'kategorie', 7);
    expect(t.zeilen).toHaveLength(7);
    expect(t.uebrige).toBeNull();
  });

  it('Gruppe „ohne Händler“ heißt ""; Schreibweisen werden zusammengeführt', () => {
    const h = [
      e('a', '2026-01-05', 500, { haendler: '' }),
      e('b', '2026-01-06', 300, { haendler: 'gärtnerei öhlinger' }),
      e('c', '2026-02-06', 200, { haendler: 'Gärtnerei Öhlinger' }),
    ];
    const t = kreuztabelle(h, q1, HEUTE, 'monat', 'haendler');
    // Gleichstand der Summen: nach Gruppe aufsteigend, "" steht vorne.
    expect(t.zeilen).toEqual([
      { gruppe: '', werte_cent: [500, 0, 0], summe_cent: 500 },
      { gruppe: 'Gärtnerei Öhlinger', werte_cent: [300, 200, 0], summe_cent: 500 },
    ]);
  });
});

describe('T9 rangliste', () => {
  it('nach Händler führt Schreibweisen zusammen (s30), angezeigt in der jüngeren', () => {
    const daten = [
      e('s16', '2026-06-06', 4320, { haendler: 'Gärtnerei Öhlinger' }),
      e('s30', '2026-06-02', 1200, { haendler: 'gärtnerei öhlinger' }),
      e('x', '2026-06-03', 1000, { haendler: 'Billa' }),
    ];
    const r = rangliste(daten, f(monat(2026, 6)), HEUTE, 'haendler');
    expect(r.map((z) => [z.gruppe, z.summe_cent, z.anzahl])).toEqual([
      ['Gärtnerei Öhlinger', 5520, 2],
      ['Billa', 1000, 1],
    ]);
  });
  it('nach Zahlungsart enthält die abgeschaltete (s28)', () => {
    const daten = [e('s28', '2026-06-03', 5000, { zahlungsart_id: 'za-lagerhaus' }), e('s29', '2026-06-04', 650)];
    const r = rangliste(daten, f(monat(2026, 6)), HEUTE, 'zahlungsart');
    expect(r.map((z) => [z.gruppe, z.summe_cent])).toEqual([
      ['za-lagerhaus', 5000],
      ['konto', 650],
    ]);
  });
  it('nach Anlass (s26) quer über Kategorien; ohne Anlass ist ""', () => {
    const anlass = 'Urlaub Kärnten 2026';
    const daten = [
      e('s13', '2026-08-08', 136800, { kategorie_id: 'urlaub', anlass }),
      e('s26b', '2026-08-05', 7120, { kategorie_id: 'tanken', anlass }),
      e('s26c', '2026-08-09', 6450, { kategorie_id: 'restaurant', anlass }),
      e('s26d', '2026-08-10', 2330, { kategorie_id: 'lebensmittel', anlass: 'urlaub kärnten 2026' }),
      e('x', '2026-08-11', 999),
    ];
    const r = rangliste(daten, f(monat(2026, 8)), HEUTE, 'anlass');
    expect(r.map((z) => [z.gruppe, z.summe_cent, z.anzahl])).toEqual([
      ['urlaub kärnten 2026', 152700, 4],
      ['', 999, 1],
    ]);
  });
  it('Promille, Durchschnitte, Vergleich je Gruppe', () => {
    const r = rangliste(NOVEMBER, f(monat(2026, 11)), HEUTE, 'kategorie');
    expect(r).toEqual([
      {
        gruppe: 'restaurant',
        summe_cent: 12000,
        anzahl: 1,
        promille: 666,
        durchschnitt_je_eintrag_cent: 12000,
        durchschnitt_je_monat_cent: 12000,
        vorperiode_cent: 0,
        vorjahr_cent: null,
      },
      {
        gruppe: 'lebensmittel',
        summe_cent: 6001,
        anzahl: 3,
        promille: 333,
        durchschnitt_je_eintrag_cent: 2000,
        durchschnitt_je_monat_cent: 6001,
        vorperiode_cent: 10000,
        vorjahr_cent: null,
      },
    ]);
  });
  it('Gleichstand nach Gruppe sortiert; hoechstens kürzt; nach Person', () => {
    const daten = [e('b', '2026-11-01', 100, { kategorie_id: 'b' }), e('a', '2026-11-02', 100, { kategorie_id: 'a' }), e('c', '2026-11-03', 50, { kategorie_id: 'c' })];
    expect(rangliste(daten, f(monat(2026, 11)), HEUTE, 'kategorie').map((z) => z.gruppe)).toEqual(['a', 'b', 'c']);
    expect(rangliste(daten, f(monat(2026, 11)), HEUTE, 'kategorie', 2).map((z) => z.gruppe)).toEqual(['a', 'b']);
    expect(rangliste(NOVEMBER, f(monat(2026, 11)), HEUTE, 'person_bezahlt').map((z) => [z.gruppe, z.summe_cent])).toEqual([
      ['B', 15001],
      ['A', 3000],
    ]);
  });
  it('Promille 0 bei Summe ≤ 0', () => {
    const daten = [e('a', '2026-11-01', 1000, { kategorie_id: 'a' }), e('b', '2026-11-02', -300, { kategorie_id: 'b' })];
    expect(rangliste(daten, f(monat(2026, 11)), HEUTE, 'kategorie').map((z) => z.promille)).toEqual([1000, 0]);
    expect(rangliste([e('g', '2026-11-02', -300)], f(monat(2026, 11)), HEUTE, 'kategorie')[0]?.promille).toBe(0);
  });
});

describe('nachPerson', () => {
  it('bezahlt und getragen', () => {
    expect(nachPerson(NOVEMBER, f(monat(2026, 11)), HEUTE)).toEqual({ bezahlt: { a: 3000, b: 15001 }, getragen: { a: 9001, b: 9000 } });
  });
});

describe('T10 trend', () => {
  // heute 17.12.2026: neu = September bis November, alt = Juni bis August.
  const heute = '2026-12-17';
  function reihe(alt: number, neu: number, mehr: Partial<Eintrag> = {}, start = 6): Eintrag[] {
    const liste: Eintrag[] = [];
    for (let m = start; m <= 11; m++) {
      liste.push(e(`t${m}-${mehr.kategorie_id ?? 'l'}`, `2026-${String(m).padStart(2, '0')}-01`, m <= 8 ? alt : neu, mehr));
    }
    return liste;
  }
  const leer = f(monat(2026, 12));

  it('mehr', () => {
    expect(trend(reihe(1000, 1100), leer, heute)).toEqual({
      richtung: 'mehr',
      mittel_neu_cent: 1100,
      mittel_alt_cent: 1000,
      veraenderung_cent: 100,
      veraenderung_promille: 100,
      neu: { von: '2026-09-01', bis: '2026-11-30' },
      alt: { von: '2026-06-01', bis: '2026-08-31' },
    });
  });
  it('weniger', () => {
    expect(trend(reihe(1000, 900), leer, heute)).toMatchObject({ richtung: 'weniger', veraenderung_cent: -100, veraenderung_promille: -100 });
  });
  it('gleich unter 5 %, genau 5 % ist schon „mehr“', () => {
    expect(trend(reihe(1000, 1040), leer, heute)?.richtung).toBe('gleich');
    expect(trend(reihe(1000, 1050), leer, heute)?.richtung).toBe('mehr');
    expect(trend(reihe(1000, 951), leer, heute)?.richtung).toBe('gleich');
    expect(trend(reihe(1000, 950), leer, heute)?.richtung).toBe('weniger');
  });
  it('beide Mittel 0 → gleich, Promille null', () => {
    const t = trend(reihe(1000, 1000), f(monat(2026, 12), { kategorien: ['garten'] }), heute);
    expect(t).toMatchObject({ richtung: 'gleich', mittel_neu_cent: 0, mittel_alt_cent: 0, veraenderung_promille: null });
  });
  it('null bei weniger als sechs vollen Monaten (frühester Eintrag nach dem 01.06.)', () => {
    const daten = reihe(1000, 1100);
    expect(trend(daten.map((x) => (x.datum === '2026-06-01' ? { ...x, datum: '2026-06-02' } : x)), leer, heute)).toBeNull();
    expect(trend([], leer, heute)).toBeNull();
    // Ein gelöschter früher Eintrag zählt nicht als Datengrundlage.
    const nurGeloescht = [e('alt', '2026-01-01', 5, { geloescht: true }), ...reihe(1000, 1100, {}, 7)];
    expect(trend(nurGeloescht, leer, heute)).toBeNull();
  });
  it('der Filter wirkt, der Zeitraum des Filters nicht; der früheste Eintrag zählt ohne Filter', () => {
    const daten = [...reihe(1000, 1100, { kategorie_id: 'lebensmittel' }), ...reihe(5000, 2000, { kategorie_id: 'garten' }, 9), e('frueh', '2020-01-01', 1, { kategorie_id: 'x' })];
    const lebensmittel = trend(daten, f({ art: 'jahr', jahr: 2020 }, { kategorien: ['lebensmittel'] }), heute);
    expect(lebensmittel).toMatchObject({ richtung: 'mehr', mittel_neu_cent: 1100, mittel_alt_cent: 1000 });
    const garten = trend(daten, f(monat(2026, 12), { kategorien: ['garten'] }), heute);
    expect(garten).toMatchObject({ richtung: 'mehr', mittel_neu_cent: 2000, mittel_alt_cent: 0, veraenderung_promille: null });
  });
  it('Mittel werden kaufmännisch gerundet', () => {
    const daten = [e('a', '2026-06-01', 1000), e('b', '2026-09-01', 1001), e('c', '2026-10-01', 1001)];
    // neu: 2002 / 3 = 667,33 → 667; alt: 1000 / 3 = 333,33 → 333
    expect(trend(daten, leer, heute)).toMatchObject({ mittel_neu_cent: 667, mittel_alt_cent: 333, veraenderung_cent: 334, veraenderung_promille: 1002 });
  });
});

describe('T11 gleitendes Mittel', () => {
  it('null bei den ersten zwei Schritten, danach Mittel aus drei', () => {
    const daten = [e('a', '2026-01-10', 1000), e('b', '2026-02-10', 2000), e('c', '2026-03-10', 3000), e('d', '2026-04-10', 4001)];
    const v = verlauf(daten, f({ art: 'bereich', von: '2026-01-01', bis: '2026-04-30' }), HEUTE, 'monat');
    expect(v.map((s) => s.gleitend_cent)).toEqual([null, null, 2000, 3000]);
  });
});

describe('T12 Zahlungsart im Kontrollsatz (Teil 2, 2.4)', () => {
  type Zeile = [string, string, number, Person, string, number, number, Partial<Eintrag>?];
  const zeilen: Zeile[] = [
    ['K1', 'Billa', 2345, 'A', 'konto', 1173, 1172],
    ['K2', 'Spar', 1000, 'B', 'pluxee', 333, 667],
    ['K3', 'Hofer', 1001, 'A', 'pluxee', 334, 667],
    ['K4', 'dm', 1999, 'B', 'konto', 1332, 667],
    ['K5', 'Apotheke', 1290, 'B', 'konto', 0, 1290],
    ['K6', 'OMV', 6437, 'A', 'konto', 0, 6437],
    ['K7', 'Bauhaus', 14900, 'A', 'konto', 4470, 10430],
    ['K8', 'Gasthaus', 8750, 'B', 'bar', 5000, 3750],
    ['K9', 'Bauhaus (Rückgabe)', -2501, 'A', 'konto', -1251, -1250],
    ['K10', 'Billa', 500, 'A', 'konto', 250, 250, { geloescht: true }],
    ['K11', 'Energie AG', 8900, 'A', 'konto', 4450, 4450, { abrechnung_id: 'ab-alt' }],
    ['K12', 'Trafik', 1, 'B', 'bar', 0, 1],
  ];
  const kontrollsatz = zeilen.map(([id, haendler, betrag, zahler, za, a, b, mehr], i) =>
    e(id, `2026-11-${String(i + 1).padStart(2, '0')}`, betrag, {
      haendler,
      bezahlt_von: zahler,
      zahlungsart_id: za,
      anteil_a_cent: a,
      anteil_b_cent: b,
      ...mehr,
    }),
  );
  const alles = f({ art: 'relativ', was: 'alles' });

  it('Summen je Zahlungsart: 33 370 / 2 001 / 8 751, zusammen 44 122', () => {
    const r = rangliste(kontrollsatz, alles, HEUTE, 'zahlungsart');
    expect(r.map((z) => [z.gruppe, z.summe_cent, z.anzahl])).toEqual([
      ['konto', 33370, 7],
      ['bar', 8751, 2],
      ['pluxee', 2001, 2],
    ]);
    expect(kennzahlen(kontrollsatz, alles, HEUTE).summe_cent).toBe(44122);
  });
  it('mit Pluxee bezahlt: von A 1 001, von B 1 000', () => {
    expect(nachPerson(kontrollsatz, { ...alles, zahlungsarten: ['pluxee'] }, HEUTE).bezahlt).toEqual({ a: 1001, b: 1000 });
  });
  it('nur offene: 35 222', () => {
    expect(kennzahlen(kontrollsatz, { ...alles, status: 'offen' }, HEUTE).summe_cent).toBe(35222);
  });
});

describe('T13 Leistung', () => {
  it('kennzahlen + verlauf + rangliste auf 5 000 Einträgen unter 30 ms', () => {
    let s = 12345;
    const zufall = (n: number) => {
      s = (s * 1103515245 + 12345) % 2147483648;
      return s % n;
    };
    const haendler = ['Billa', 'Spar', 'Hofer', 'Gärtnerei Öhlinger', 'OMV', 'dm', 'BIPA', 'Gasthaus Zur Linde', 'Bauhaus', 'Lagerhaus'];
    const kategorien = ['lebensmittel', 'drogerie', 'garten', 'tanken', 'restaurant', 'haushalt'];
    const daten: Eintrag[] = [];
    for (let i = 0; i < 5000; i++) {
      const jahr = 2025 + zufall(2);
      const datum = `${jahr}-${String(1 + zufall(12)).padStart(2, '0')}-${String(1 + zufall(28)).padStart(2, '0')}`;
      daten.push(
        e(`p${i}`, datum, 100 + zufall(20000), {
          haendler: haendler[zufall(haendler.length)] ?? '',
          kategorie_id: kategorien[zufall(kategorien.length)] ?? '',
          notiz: zufall(3) === 0 ? 'Geburtstag Oma' : '',
        }),
      );
    }
    const filter = f({ art: 'jahr', jahr: 2026 });
    const lauf = () => {
      kennzahlen(daten, filter, '2026-12-17');
      verlauf(daten, filter, '2026-12-17', 'monat');
      rangliste(daten, filter, '2026-12-17', 'haendler');
    };
    for (let i = 0; i < 5; i++) lauf();
    const laeufe = 20;
    const start = Date.now();
    for (let i = 0; i < laeufe; i++) lauf();
    const mittel = (Date.now() - start) / laeufe;
    expect(mittel).toBeLessThan((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI ? 90 : 30);
  });
});
