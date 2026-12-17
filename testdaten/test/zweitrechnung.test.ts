import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Eintrag, Filter } from '@haushalt/shared/typen';
import { alsGeliefert, erzeugeDaten } from '../src/generator';
import {
  abrechnung,
  betragssuche,
  moeglicheDoppelte,
  anteile,
  filtere,
  kennzahlen,
  loeseZeitraum,
  nachPerson,
  normalisiere,
  rangliste,
  saldoBeitrag,
  standAnzeige,
  vorjahr,
  vorperiode,
  verlauf,
  zahlungsartSummen,
} from '../src/zweitrechnung';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const kontroll = JSON.parse(readFileSync(join(wurzel, 'kontrollsatz.json'), 'utf8')) as {
  stichtag: string;
  eintraege: Eintrag[];
  soll_je_eintrag: { id: string; anteil_a_cent: number; anteil_b_cent: number; saldo_beitrag: number | null; zaehlt: boolean }[];
  soll_abrechnung: Record<string, unknown>;
  soll_stand: { auslenkung_promille: number; A: { richtung: string; betrag_cent: number }; B: { richtung: string; betrag_cent: number } };
  soll_zahlungsart: {
    konto: { ids: string[]; summe_cent: number };
    pluxee: { ids: string[]; summe_cent: number };
    bar: { ids: string[]; summe_cent: number };
    summe_cent: number;
    pluxee_bezahlt_a_cent: number;
    pluxee_bezahlt_b_cent: number;
  };
};
const testfilter = JSON.parse(readFileSync(join(wurzel, 'testfilter.json'), 'utf8')) as {
  heute: string;
  filter: Record<string, { filter: Filter; soll: Record<string, unknown> }>;
};
const HEUTE = '2026-12-01';
const eintraege = alsGeliefert(erzeugeDaten().eintraege);
const nachId = new Map(eintraege.map((e) => [e.id, e]));

function tf(k: string): Filter {
  const f = testfilter.filter[k];
  if (!f) throw new Error(k);
  return f.filter;
}
function ids(f: Filter): string[] {
  return filtere(eintraege, f, HEUTE).map((e) => e.id);
}

describe('Zweite Rechnung: Kontrollsatz (Teil 2, 2.4)', () => {
  it('Anteile und Saldo-Beiträge Zeile für Zeile', () => {
    for (const s of kontroll.soll_je_eintrag) {
      const e = kontroll.eintraege.find((x) => x.id === s.id)!;
      const { a, b } = anteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
      expect([a, b], s.id).toEqual([s.anteil_a_cent, s.anteil_b_cent]);
      expect([e.anteil_a_cent, e.anteil_b_cent], s.id).toEqual([s.anteil_a_cent, s.anteil_b_cent]);
      if (s.saldo_beitrag !== null) expect(saldoBeitrag({ ...e, anteil_a_cent: a, anteil_b_cent: b }), s.id).toBe(s.saldo_beitrag);
    }
  });

  it('Abrechnung über alle offenen Einträge', () => {
    expect(abrechnung(kontroll.eintraege, kontroll.stichtag)).toEqual(kontroll.soll_abrechnung);
  });

  it('Stand für die Startseite: 306 ‰, A bekommt, B zahlt 107,91 €', () => {
    const z = abrechnung(kontroll.eintraege, kontroll.stichtag);
    expect(standAnzeige(z, 'A')).toEqual({ ...kontroll.soll_stand.A, auslenkung_promille: 306 });
    expect(standAnzeige(z, 'B')).toEqual({ ...kontroll.soll_stand.B, auslenkung_promille: 306 });
  });

  it('Summen je Zahlungsart: 33 370 / 2 001 / 8 751', () => {
    const z = zahlungsartSummen(kontroll.eintraege, { von: '2000-01-01', bis: '2099-12-31' });
    expect(z['konto']?.summe_cent).toBe(kontroll.soll_zahlungsart.konto.summe_cent);
    expect(z['pluxee']?.summe_cent).toBe(kontroll.soll_zahlungsart.pluxee.summe_cent);
    expect(z['bar']?.summe_cent).toBe(kontroll.soll_zahlungsart.bar.summe_cent);
    expect(z['konto']?.ids).toEqual(kontroll.soll_zahlungsart.konto.ids);
    expect(z['pluxee']?.bezahlt_a_cent).toBe(kontroll.soll_zahlungsart.pluxee_bezahlt_a_cent);
    expect(z['pluxee']?.bezahlt_b_cent).toBe(kontroll.soll_zahlungsart.pluxee_bezahlt_b_cent);
    const gesamt = Object.values(z).reduce((s, x) => s + x.summe_cent, 0);
    expect(gesamt).toBe(kontroll.soll_zahlungsart.summe_cent);
  });

  it('die Zahlungsart ändert die Abrechnung nicht', () => {
    const getauscht = kontroll.eintraege.map((e, i) => ({ ...e, zahlungsart_id: ['bar', 'pluxee', 'konto'][i % 3]! }));
    expect(abrechnung(getauscht, kontroll.stichtag)).toEqual(abrechnung(kontroll.eintraege, kontroll.stichtag));
  });
});

describe('Zweite Rechnung: Rest-Cent', () => {
  it('wer bezahlt hat, trägt den Rest-Cent; Gutschriften runden zum Betrag hin ab', () => {
    expect(anteile(10000, 'A', 'V', 1, 2)).toEqual({ a: 3334, b: 6666 });
    expect(anteile(2500, 'A', 'V', 1, 2)).toEqual({ a: 834, b: 1666 });
    expect(anteile(-2501, 'A', 'V', 1, 1)).toEqual({ a: -1251, b: -1250 });
    expect(anteile(1, 'B', 'V', 1, 1)).toEqual({ a: 0, b: 1 });
    expect(anteile(8750, 'B', 'B', 5000, 3750)).toEqual({ a: 5000, b: 3750 });
    expect(anteile(9999999, 'B', 'V', 10000, 1)).toEqual({ a: 9998999, b: 1000 });
  });
});

describe('Zweite Rechnung: Sonderfälle', () => {
  function beitrag(id: string): number {
    return saldoBeitrag(nachId.get(id)!);
  }
  it('Saldo-Beiträge aus Teil 4', () => {
    expect(beitrag('s01')).toBe(6666);
    expect(beitrag('s02')).toBe(0);
    expect(beitrag('s03')).toBe(2735);
    expect(beitrag('s10s') + beitrag('s10n')).toBe(-500);
    expect(beitrag('s11')).toBe(-1250);
    expect(beitrag('s12')).toBe(-5000);
    expect(beitrag('s21')).toBe(-1920);
    expect(beitrag('s22')).toBe(1666);
    expect(beitrag('s23')).toBe(490);
  });

  it('s13 hat die Anteile 68 400 / 68 400', () => {
    expect([nachId.get('s13')!.anteil_a_cent, nachId.get('s13')!.anteil_b_cent]).toEqual([68400, 68400]);
  });

  it('normalisiert Umlaute, ß und Groß/Klein', () => {
    expect(normalisiere('  Gärtnerei   ÖHLINGER ')).toBe('gartnerei ohlinger');
    expect(normalisiere('Straße Café')).toBe('strasse cafe');
  });

  it('s30: zwei Schreibweisen sind ein Händler, angezeigt in der jüngeren Schreibweise', () => {
    const f: Filter = { ...tf('FA'), haendler: [] };
    const r = rangliste(eintraege, f, HEUTE, 'haendler').find((x) => normalisiere(x.gruppe) === 'gartnerei ohlinger');
    expect(r).toMatchObject({ gruppe: 'Gärtnerei Öhlinger', summe_cent: 5520, anzahl: 2 });
  });

  it('s28: die abgeschaltete Zahlungsart erscheint in der Rangliste', () => {
    const r = rangliste(eintraege, tf('FA'), HEUTE, 'zahlungsart').map((x) => x.gruppe);
    expect(r).toContain('za-lagerhaus');
    expect(r).not.toContain('');
  });
});

describe('Zweite Rechnung: Zeiträume (Teil 2, 2.10.1)', () => {
  const tabelle: [string, string, string, string, string, string][] = [
    ['2026-11-01', '2026-11-30', '2026-10-01', '2026-10-31', '2025-11-01', '2025-11-30'],
    ['2026-07-01', '2026-09-30', '2026-04-01', '2026-06-30', '2025-07-01', '2025-09-30'],
    ['2026-01-01', '2026-12-31', '2025-01-01', '2025-12-31', '2025-01-01', '2025-12-31'],
    ['2026-12-01', '2026-12-17', '2026-11-01', '2026-11-17', '2025-12-01', '2025-12-17'],
    ['2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28', '2025-03-01', '2025-03-31'],
    ['2026-11-10', '2026-11-20', '2026-10-30', '2026-11-09', '2025-11-10', '2025-11-20'],
    ['2028-02-01', '2028-02-29', '2028-01-01', '2028-01-31', '2027-02-01', '2027-02-28'],
  ];
  it.each(tabelle)('%s bis %s', (von, bis, pv, pb, jv, jb) => {
    expect(vorperiode({ von, bis })).toEqual({ von: pv, bis: pb });
    expect(vorjahr({ von, bis })).toEqual({ von: jv, bis: jb });
  });

  it('relative Angaben am 01.12.2026', () => {
    expect(loeseZeitraum({ art: 'relativ', was: 'dieses_jahr' }, HEUTE)).toEqual({ von: '2026-01-01', bis: '2026-12-01' });
    expect(loeseZeitraum({ art: 'relativ', was: 'letzte_3_monate' }, HEUTE)).toEqual({ von: '2026-09-01', bis: '2026-11-30' });
    expect(loeseZeitraum({ art: 'relativ', was: 'letzte_12_monate' }, HEUTE)).toEqual({ von: '2025-12-01', bis: '2026-11-30' });
    expect(loeseZeitraum({ art: 'relativ', was: 'letztes_quartal' }, HEUTE)).toEqual({ von: '2026-07-01', bis: '2026-09-30' });
    expect(loeseZeitraum({ art: 'relativ', was: 'alles' }, HEUTE, '2025-06-01')).toEqual({ von: '2025-06-01', bis: '2026-12-01' });
  });
});

describe('Zweite Rechnung: Testfilter', () => {
  it('FA, FB, FC, FD, FF, FG: Zeitraum, Vorperiode und Vorjahr wie in testfilter.json', () => {
    for (const k of ['FA', 'FB', 'FC', 'FD', 'FF', 'FG']) {
      const soll = testfilter.filter[k]!.soll as { zeitraum: unknown; vorperiode?: unknown; vorjahr?: unknown };
      const z = loeseZeitraum(tf(k).zeitraum, HEUTE);
      expect(z, k).toEqual(soll.zeitraum);
      if (soll.vorperiode) expect(vorperiode(z), k).toEqual(soll.vorperiode);
      if (soll.vorjahr) expect(vorjahr(z), k).toEqual(soll.vorjahr);
    }
  });

  it('FE: genau s13, s26b, s26c, s26d mit Summe 152 700', () => {
    expect(ids(tf('FE')).sort()).toEqual(['s13', 's26b', 's26c', 's26d']);
    expect(kennzahlen(eintraege, tf('FE'), HEUTE).summe_cent).toBe(152700);
    expect(rangliste(eintraege, tf('FE'), HEUTE, 'kategorie').length).toBe(4);
  });

  it('FF: genau s27a bis s27c mit Summe 17 490', () => {
    expect(ids(tf('FF')).sort()).toEqual(['s27a', 's27b', 's27c']);
    expect(kennzahlen(eintraege, tf('FF'), HEUTE).summe_cent).toBe(17490);
  });

  it('Freitext: „oma essen“ findet nur s27c, „OMA“ alle drei', () => {
    expect(ids({ ...tf('FF'), text: 'oma essen' })).toEqual(['s27c']);
    expect(ids({ ...tf('FF'), text: 'OMA' }).sort()).toEqual(['s27a', 's27b', 's27c']);
  });

  it('FC enthält s21 und s22, FD enthält s12 und s13', () => {
    expect(ids(tf('FC'))).toEqual(expect.arrayContaining(['s21', 's22']));
    expect(ids(tf('FD'))).toEqual(expect.arrayContaining(['s12', 's13']));
  });

  it('FG enthält s04a, s04b, s21, aber nicht s09', () => {
    const g = ids(tf('FG'));
    expect(g).toEqual(expect.arrayContaining(['s04a', 's04b', 's21']));
    expect(g).not.toContain('s09');
  });

  it('FH: Summe gleich der offenen Abrechnung zum 31.12.2026', () => {
    expect(kennzahlen(eintraege, tf('FH'), HEUTE).summe_cent).toBe(abrechnung(eintraege, '2026-12-31').summe_cent);
  });

  it('Prüfsummen: Verlauf, Rangliste und Personen ergeben die Summe der Kennzahlen', () => {
    for (const k of Object.keys(testfilter.filter)) {
      const f = tf(k);
      const summe = kennzahlen(eintraege, f, HEUTE).summe_cent;
      expect(filtere(eintraege, f, HEUTE).reduce((s, e) => s + e.betrag_cent, 0), k).toBe(summe);
      for (const schritt of ['monat', 'quartal', 'jahr'] as const) {
        expect(verlauf(eintraege, f, HEUTE, schritt).reduce((s, x) => s + x.summe_cent, 0), `${k} ${schritt}`).toBe(summe);
      }
      for (const g of ['kategorie', 'zahlungsart', 'haendler', 'anlass', 'person_bezahlt'] as const) {
        expect(rangliste(eintraege, f, HEUTE, g).reduce((s, x) => s + x.summe_cent, 0), `${k} ${g}`).toBe(summe);
      }
      const p = nachPerson(eintraege, f, HEUTE);
      expect(p.bezahlt.a + p.bezahlt.b, k).toBe(summe);
      expect(p.getragen.a + p.getragen.b, k).toBe(summe);
    }
  });
});

describe('Zweite Rechnung: Suchen auf den Testdaten', () => {
  it('„Schon erfasst?“ 64,37 am 28.11.: s17a genau, s17b ähnlich, s17c nicht', () => {
    const t = betragssuche(eintraege, 6437, '2026-11-28');
    expect(t.map((x) => x.id)).toEqual(['s17a', 's17b']);
    expect(t[0]!.genau).toBe(true);
  });

  it('„Schon erfasst?“ 77,77 am 28.11. findet nichts (E6)', () => {
    expect(betragssuche(eintraege, 7777, '2026-11-28')).toEqual([]);
  });

  it('„Vielleicht doppelt“ enthält s04, aber weder s05 noch s06', () => {
    const paare = moeglicheDoppelte(eintraege).map((p) => p.join('+'));
    expect(paare).toContain('s04a+s04b');
    expect(paare.some((p) => p.includes('s05') || p.includes('s06'))).toBe(false);
  });
});
