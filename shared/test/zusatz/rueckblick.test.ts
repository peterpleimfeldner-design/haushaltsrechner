/** ZU10 `rueckblick` und ZU11 `erinnerungsText` (Teil 2, 2.13.3; Teil 4). */
import { describe, expect, it } from 'vitest';
import { zeigeBetrag } from '../../src/geld';
import type { Eintrag, Kategorie, Pruefstand } from '../../src/typen';
import { erinnerungsText, monatsName, rueckblick, vormonat, type Rueckblick } from '../../src/zusatz/rueckblick';
import { eintrag } from '../hilfen/kontrollsatz';

const KAT: Kategorie[] = [];
const HEUTE = '2026-12-03';
const NAMEN = { A: 'Peter', B: 'Sabine' };
const URL = 'https://example.com/haushaltsrechner/';

let n = 0;
/** Ein Eintrag halbe-halbe, bezahlt von A. */
function e(datum: string, betrag_cent: number, kategorie_id = 'lebensmittel', teil: Partial<Eintrag> = {}): Eintrag {
  const b = Math.floor(betrag_cent / 2);
  return eintrag({ id: `e${++n}`, datum, betrag_cent, kategorie_id, anteil_a_cent: betrag_cent - b, anteil_b_cent: b, ...teil });
}

describe('ZU10 rueckblick', () => {
  it('Summe, Zahl, Vormonat und größte Kategorie', () => {
    const liste = [
      e('2026-10-05', 10000),
      e('2026-11-02', 30000, 'lebensmittel'),
      e('2026-11-03', 5000, 'restaurant'),
      e('2026-11-04', 2000, 'restaurant'),
      e('2026-11-30', -1000, 'lebensmittel'),
      e('2026-11-10', 99999, 'lebensmittel', { geloescht: true }),
      e('2026-12-01', 777),
    ];
    const r = rueckblick(liste, KAT, '2026-11', HEUTE);
    expect(r.monat).toBe('2026-11');
    expect(r.summe_cent).toBe(36000);
    expect(r.anzahl).toBe(4);
    expect(r.vormonat).toEqual({
      zeitraum: { von: '2026-10-01', bis: '2026-10-31' },
      summe_cent: 10000,
      veraenderung_cent: 26000,
      veraenderung_promille: 2600,
    });
    expect(r.groesste_kategorie).toEqual({ kategorie_id: 'lebensmittel', summe_cent: 29000 });
  });

  it('ohne Einträge im Vormonat gibt es keinen Vergleich; leerer Monat hat keine größte Kategorie', () => {
    const r = rueckblick([e('2026-11-02', 500)], KAT, '2026-11', HEUTE);
    expect(r.vormonat).toBeNull();
    const leer = rueckblick([e('2026-11-02', 500)], KAT, '2026-10', HEUTE);
    expect(leer.summe_cent).toBe(0);
    expect(leer.anzahl).toBe(0);
    expect(leer.groesste_kategorie).toBeNull();
    expect(leer.auffaellig).toEqual([]);
  });

  it('Gleichstand bei der größten Kategorie: kleinere ID zuerst', () => {
    const r = rueckblick([e('2026-11-02', 500, 'b'), e('2026-11-03', 500, 'a')], KAT, '2026-11', HEUTE);
    expect(r.groesste_kategorie).toEqual({ kategorie_id: 'a', summe_cent: 500 });
  });

  /** Drei Vormonate mit je `mittel` in Kategorie `k`, dazu `summe` im November. */
  function verlauf(k: string, mittel: number, summe: number): Eintrag[] {
    return [e('2026-08-10', mittel, k), e('2026-09-10', mittel, k), e('2026-10-10', mittel, k), e('2026-11-10', summe, k)];
  }

  it('kategorie_hoch genau an der Grenze 30 % (und mehr als 20 €)', () => {
    // Mittel 70,00 €, November 91,00 € → genau +30 % und +21,00 €.
    const r = rueckblick(verlauf('restaurant', 7000, 9100), KAT, '2026-11', HEUTE);
    expect(r.auffaellig).toEqual([{ art: 'kategorie_hoch', kategorie_id: 'restaurant', mehr_cent: 2100 }]);
    // 90,99 € → knapp unter 30 %.
    expect(rueckblick(verlauf('restaurant', 7000, 9099), KAT, '2026-11', HEUTE).auffaellig).toEqual([]);
  });

  it('kategorie_hoch genau an der Grenze 20,00 € (und mehr als 30 %)', () => {
    // Mittel 50,00 €, November 70,00 € → +40 % und genau +20,00 €.
    expect(rueckblick(verlauf('kino', 5000, 7000), KAT, '2026-11', HEUTE).auffaellig).toEqual([
      { art: 'kategorie_hoch', kategorie_id: 'kino', mehr_cent: 2000 },
    ]);
    expect(rueckblick(verlauf('kino', 5000, 6999), KAT, '2026-11', HEUTE).auffaellig).toEqual([]);
  });

  it('Mittel über drei Monate, auch wenn ein Monat leer ist; ohne Vorgeschichte nie „hoch“', () => {
    // 90,00 € in drei Monaten → Mittel 30,00 €; 60,00 € sind +100 % und +30,00 €.
    const liste = [e('2026-09-10', 9000, 'garten'), e('2026-11-10', 6000, 'garten'), e('2026-11-11', 50000, 'neu')];
    const r = rueckblick(liste, KAT, '2026-11', HEUTE);
    expect(r.auffaellig[0]).toEqual({ art: 'kategorie_hoch', kategorie_id: 'garten', mehr_cent: 3000 });
    expect(r.auffaellig.some((a) => a.kategorie_id === 'neu')).toBe(false);
  });

  it('nach mehr_cent sortiert, danach der größte Eintrag ab 100,00 €, höchstens 3', () => {
    const liste = [
      ...verlauf('a', 10000, 20000),
      ...verlauf('b', 10000, 30000),
      ...verlauf('c', 10000, 15000),
      e('2026-11-20', 10000, 'x'),
    ];
    const r = rueckblick(liste, KAT, '2026-11', HEUTE);
    expect(r.auffaellig.map((a) => a.kategorie_id ?? a.art)).toEqual(['b', 'a', 'c']);
    expect(r.auffaellig).toHaveLength(3);

    const a = verlauf('a', 10000, 20000);
    const zwei = rueckblick([...a, e('2026-11-20', 9999, 'x'), e('2026-11-21', 10000, 'y')], KAT, '2026-11', HEUTE);
    // Größter Eintrag des Monats ist der Novembereintrag der Kategorie a (200,00 €).
    expect(zwei.auffaellig).toEqual([
      { art: 'kategorie_hoch', kategorie_id: 'a', mehr_cent: 10000 },
      { art: 'groesster_eintrag', eintrag_id: a[3]!.id },
    ]);
  });

  it('größter Eintrag unter 100,00 € wird nicht genannt', () => {
    expect(rueckblick([e('2026-11-02', 9999)], KAT, '2026-11', HEUTE).auffaellig).toEqual([]);
    const r = rueckblick([e('2026-11-02', 10000, 'k', { id: 'gross' })], KAT, '2026-11', HEUTE);
    expect(r.auffaellig).toEqual([{ art: 'groesster_eintrag', eintrag_id: 'gross' }]);
  });

  it('offen: alle noch nicht abgerechneten Einträge bis heute, auch aus früheren Monaten', () => {
    const liste = [
      e('2026-09-01', 1000), // offen, B trägt 5,00
      e('2026-11-02', 2000), // offen, B trägt 10,00
      e('2026-11-03', 4000, 'k', { abrechnung_id: 'AB1' }),
      e('2026-11-04', 4000, 'k', { geloescht: true }),
      e('2026-12-02', 600, 'k', { bezahlt_von: 'B', anteil_a_cent: 300, anteil_b_cent: 300 }),
    ];
    const r = rueckblick(liste, KAT, '2026-11', HEUTE);
    expect(r.offen).toEqual({ anzahl: 3, saldo_cent: 500 + 1000 - 300 });
  });
});

function rb(teil: Partial<Rueckblick> = {}): Rueckblick {
  return {
    monat: '2026-11',
    summe_cent: 130413,
    anzahl: 61,
    vormonat: null,
    groesste_kategorie: null,
    auffaellig: [],
    offen: { anzahl: 14, saldo_cent: 8420 },
    ...teil,
  };
}

const PRUEF: Pruefstand[] = [
  { person: 'A', geprueft_bis: '2026-11-20', geaendert_von: 'A', geaendert_am: '', rev: 1 },
  { person: 'B', geprueft_bis: '2026-10-31', geaendert_von: 'B', geaendert_am: '', rev: 2 },
];

describe('ZU11 erinnerungsText', () => {
  it('Titel, Teile in fester Reihenfolge und Link (Beispiel aus Teil 2, 2.13.3)', () => {
    const t = erinnerungsText('2026-11', rb(), PRUEF, NAMEN, URL)!;
    expect(t.titel).toBe('Haushaltsrechner: November abschließen?');
    expect(t.link).toBe('https://example.com/haushaltsrechner/#/rueckblick/2026-11');
    expect(t.text.split('\n\n')).toEqual([
      `Sabine schuldet Peter ${zeigeBetrag(8420)}.`,
      `Im November habt ihr ${zeigeBetrag(130413)} ausgegeben (61 Einträge).`,
      'Konto geprüft bis: Peter 20.11., Sabine 31.10.',
      'Bitte geht eure Konten ab diesem Datum durch, tragt fehlende Belege nach und schließt dann ab.',
      'https://example.com/haushaltsrechner/#/rueckblick/2026-11',
    ]);
  });

  it('Saldo in die andere Richtung und „Ihr seid quitt“ bei 0', () => {
    expect(erinnerungsText('2026-11', rb({ offen: { anzahl: 2, saldo_cent: -8420 } }), PRUEF, NAMEN, URL)!.text).toMatch(
      new RegExp(`^Peter schuldet Sabine ${zeigeBetrag(8420)}\\.`),
    );
    expect(erinnerungsText('2026-11', rb({ offen: { anzahl: 2, saldo_cent: 0 } }), PRUEF, NAMEN, URL)!.text).toMatch(/^Ihr seid quitt\.\n/);
  });

  it('„noch nie“ ohne Merker, auch wenn eine Zeile fehlt; Jahr nur, wenn es ein anderes ist', () => {
    const pruef: Pruefstand[] = [{ person: 'B', geprueft_bis: '', geaendert_von: '', geaendert_am: '', rev: 0 }];
    expect(erinnerungsText('2026-11', rb(), pruef, NAMEN, URL)!.text).toContain('Konto geprüft bis: Peter noch nie, Sabine noch nie.');
    const alt: Pruefstand[] = [{ ...PRUEF[0]!, geprueft_bis: '2025-12-31' }, PRUEF[1]!];
    expect(erinnerungsText('2026-11', rb(), alt, NAMEN, URL)!.text).toContain('Konto geprüft bis: Peter 31.12.2025, Sabine 31.10.');
  });

  it('ein Eintrag im Monat, kein Eintrag im Monat', () => {
    expect(erinnerungsText('2026-11', rb({ anzahl: 1, summe_cent: 500 }), PRUEF, NAMEN, URL)!.text).toContain(
      `Im November habt ihr ${zeigeBetrag(500)} ausgegeben (1 Eintrag).`,
    );
    expect(erinnerungsText('2026-11', rb({ anzahl: 0, summe_cent: 0 }), PRUEF, NAMEN, URL)!.text).toContain(
      'Im November habt ihr keine Ausgaben eingetragen.',
    );
  });

  it('null ohne offene Einträge', () => {
    expect(erinnerungsText('2026-11', rb({ offen: { anzahl: 0, saldo_cent: 0 } }), PRUEF, NAMEN, URL)).toBeNull();
  });

  it('sagt nichts über fehlende Belege außer der Aufforderung', () => {
    const t = erinnerungsText('2026-11', rb(), PRUEF, NAMEN, URL)!;
    const ohneAufforderung = t.text.replace('Bitte geht eure Konten ab diesem Datum durch, tragt fehlende Belege nach und schließt dann ab.', '');
    expect(ohneAufforderung).not.toMatch(/fehl|Beleg/i);
    // Keine Händler oder Einträge im Termin (Datenschutz).
    expect(t.text).not.toMatch(/Billa|Hofer/);
  });

  it('Link ohne Schrägstrich am Ende und mit altem Anker', () => {
    expect(erinnerungsText('2026-11', rb(), PRUEF, NAMEN, 'https://example.com/app')!.link).toBe('https://example.com/app/#/rueckblick/2026-11');
    expect(erinnerungsText('2026-11', rb(), PRUEF, NAMEN, 'https://example.com/app/#/start')!.link).toBe('https://example.com/app/#/rueckblick/2026-11');
  });

  it('Januar über den Jahreswechsel', () => {
    expect(erinnerungsText('2026-12', rb({ monat: '2026-12' }), PRUEF, NAMEN, URL)!.titel).toBe('Haushaltsrechner: Dezember abschließen?');
  });
});

describe('Hilfen', () => {
  it('monatsName und vormonat', () => {
    expect(monatsName('2026-01')).toBe('Januar');
    expect(monatsName('2026-03')).toBe('März');
    expect(vormonat('2026-01')).toBe('2025-12');
    expect(vormonat('2026-12')).toBe('2026-11');
  });
});
