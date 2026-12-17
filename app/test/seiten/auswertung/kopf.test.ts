/** U21 (Rechnung und Texte): Zeitraum blättern, Art wechseln, Vergleichs- und Trendsätze; Kopf-Zahlen FA–FH = erwartet.json. */
import { describe, expect, it } from 'vitest';
import { leererFilter } from '@haushalt/shared/filter';
import { vergleichsSatz } from '../../../src/ui';
import {
  artVon,
  blaettere,
  bezugVorjahr,
  bezugVorperiode,
  filterSchluessel,
  kopfZahlen,
  kriterienVon,
  nebenzeile,
  ohneKriterium,
  passenderFilter,
  trendSatz,
  vorGesperrt,
  vorschlagName,
  wechsleArt,
  zeitraumName,
} from '../../../src/seiten/auswertung/kopf';
import { geliefert, HEUTE, SOLL, testfilter } from './hilfe';

const bestand = geliefert();
const stamm = { kategorien: bestand.kategorien, zahlungsarten: bestand.zahlungsarten, namen: { A: 'Max', B: 'Anna' } };

describe('U21 Zeitraum', () => {
  it('Namen', () => {
    expect(zeitraumName({ art: 'monat', jahr: 2026, monat: 11 })).toBe('November 2026');
    expect(zeitraumName({ art: 'quartal', jahr: 2026, quartal: 3 })).toBe('3. Quartal 2026');
    expect(zeitraumName({ art: 'jahr', jahr: 2026 })).toBe('2026');
    expect(zeitraumName({ art: 'relativ', was: 'dieser_monat' })).toBe('Dieser Monat');
    expect(zeitraumName({ art: 'bereich', von: '2026-06-01', bis: '2026-11-30' })).toBe('01.06. bis 30.11.2026');
    expect(zeitraumName({ art: 'bereich', von: '2025-12-01', bis: '2026-01-31' })).toBe('01.12.2025 bis 31.01.2026');
  });

  it('blättert Monat, Quartal und Jahr über den Jahreswechsel', () => {
    expect(blaettere({ art: 'monat', jahr: 2026, monat: 1 }, -1, HEUTE)).toEqual({ art: 'monat', jahr: 2025, monat: 12 });
    expect(blaettere({ art: 'monat', jahr: 2025, monat: 12 }, 1, HEUTE)).toEqual({ art: 'monat', jahr: 2026, monat: 1 });
    expect(blaettere({ art: 'quartal', jahr: 2026, quartal: 1 }, -1, HEUTE)).toEqual({ art: 'quartal', jahr: 2025, quartal: 4 });
    expect(blaettere({ art: 'jahr', jahr: 2026 }, -1, HEUTE)).toEqual({ art: 'jahr', jahr: 2025 });
  });

  it('relative Zeiträume blättern ab ihrem Beginn', () => {
    expect(blaettere({ art: 'relativ', was: 'dieser_monat' }, -1, HEUTE)).toEqual({ art: 'monat', jahr: 2026, monat: 11 });
    expect(blaettere({ art: 'relativ', was: 'letztes_quartal' }, -1, HEUTE)).toEqual({ art: 'quartal', jahr: 2026, quartal: 2 });
    expect(blaettere({ art: 'relativ', was: 'dieses_jahr' }, -1, HEUTE)).toEqual({ art: 'jahr', jahr: 2025 });
  });

  it('nach vorn höchstens bis zum laufenden Zeitraum; eigene Bereiche blättern nicht', () => {
    expect(vorGesperrt({ art: 'monat', jahr: 2026, monat: 12 }, HEUTE)).toBe(true);
    expect(vorGesperrt({ art: 'monat', jahr: 2026, monat: 11 }, HEUTE)).toBe(false);
    expect(vorGesperrt({ art: 'quartal', jahr: 2026, quartal: 4 }, HEUTE)).toBe(true);
    expect(vorGesperrt({ art: 'relativ', was: 'dieser_monat' }, HEUTE)).toBe(true);
    expect(vorGesperrt({ art: 'bereich', von: '2026-01-01', bis: '2026-02-01' }, HEUTE)).toBe(true);
  });

  it('Art wechseln: Monat, Quartal, Jahr am Ende des Zeitraums; eigen = Bereich', () => {
    const q3 = { art: 'quartal', jahr: 2026, quartal: 3 } as const;
    expect(wechsleArt(q3, 'monat', HEUTE)).toEqual({ art: 'monat', jahr: 2026, monat: 9 });
    expect(wechsleArt(q3, 'jahr', HEUTE)).toEqual({ art: 'jahr', jahr: 2026 });
    expect(wechsleArt(q3, 'eigen', HEUTE)).toEqual({ art: 'bereich', von: '2026-07-01', bis: '2026-09-30' });
    expect(wechsleArt({ art: 'jahr', jahr: 2026 }, 'quartal', HEUTE)).toEqual({ art: 'quartal', jahr: 2026, quartal: 4 });
    expect(artVon({ art: 'relativ', was: 'letzte_12_monate' })).toBe('eigen');
    expect(artVon({ art: 'relativ', was: 'letzter_monat' })).toBe('monat');
  });
});

describe('U21 Sätze', () => {
  it('Bezüge', () => {
    expect(bezugVorperiode({ art: 'quartal', jahr: 2026, quartal: 3 })).toBe('im Quartal davor');
    expect(bezugVorperiode({ art: 'relativ', was: 'dieser_monat' })).toBe('im Monat davor');
    expect(bezugVorperiode({ art: 'relativ', was: 'letzte_3_monate' })).toBe('in den 3 Monaten davor');
    expect(bezugVorjahr({ von: '2026-07-01', bis: '2026-09-30' })).toBe('im selben Zeitraum 2025');
  });

  it('Vergleich mehr, weniger, gleich, kein Vergleich (Texte aus 3.8)', () => {
    const satz = (d: number | null, p: number | null, bezug: string) =>
      vergleichsSatz({ veraenderung_cent: d, veraenderung_promille: p, bezug }).replace(/ /g, ' ');
    expect(satz(21205, 57, 'im Quartal davor')).toBe('212,05 € mehr als im Quartal davor (+5,7 %)');
    expect(satz(-8010, -20, 'im Monat davor')).toBe('80,10 € weniger als im Monat davor (−2,0 %)');
    expect(satz(0, 0, 'im Jahr davor')).toBe('Gleich viel wie im Jahr davor');
    expect(satz(null, null, 'x')).toBe('Für diesen Zeitraum gibt es noch keine Einträge zum Vergleichen.');
  });

  it('Trend mehr, weniger, gleich, nicht möglich (Texte aus 3.8)', () => {
    const t = (richtung: 'mehr' | 'weniger' | 'gleich', neu: number, alt: number) =>
      trendSatz({ richtung, mittel_neu_cent: neu, mittel_alt_cent: alt, veraenderung_cent: 0, veraenderung_promille: 0, neu: { von: '', bis: '' }, alt: { von: '', bis: '' } }).replace(/ /g, ' ');
    expect(t('mehr', 130413, 122840)).toBe('Ihr gebt zuletzt mehr aus: im Schnitt 1.304,13 € im Monat, davor 1.228,40 €.');
    expect(t('weniger', 118000, 130413)).toBe('Ihr gebt zuletzt weniger aus: im Schnitt 1.180,00 € im Monat, davor 1.304,13 €.');
    expect(t('gleich', 130413, 130000)).toBe('Eure Ausgaben sind zuletzt etwa gleich geblieben: im Schnitt 1.304,13 € im Monat.');
    expect(trendSatz(null)).toBe('Für eine Aussage zum Trend braucht es Einträge aus sechs vollen Monaten.');
  });

  it('Trend ohne genug Einträge: kein Trend', () => {
    const wenige = bestand.eintraege.filter((e) => e.datum >= '2026-08-01');
    expect(kopfZahlen(wenige, testfilter('FA'), HEUTE).trend).toBeNull();
  });
});

describe('Kopf-Zahlen = erwartet.json (FA bis FH)', () => {
  for (const kuerzel of ['FA', 'FB', 'FC', 'FD', 'FE', 'FF', 'FG', 'FH']) {
    it(kuerzel, () => {
      const soll = SOLL.testfilter[kuerzel]!.kennzahlen;
      const k = kopfZahlen(bestand.eintraege, testfilter(kuerzel), HEUTE);
      expect(k.kennzahlen.summe_cent).toBe(soll.summe_cent);
      expect(k.kennzahlen.anzahl).toBe(soll.anzahl);
      expect(k.kennzahlen.durchschnitt_je_monat_cent).toBe(soll.durchschnitt_je_monat_cent);
      expect(k.kennzahlen.zeitraum).toEqual(soll.zeitraum);
      expect(k.kennzahlen.vorperiode).toEqual(soll.vorperiode);
      expect(k.kennzahlen.vorjahr).toEqual(soll.vorjahr);
      // Vergleichszeilen tragen genau diese Werte.
      for (const v of k.vergleiche) expect([soll.vorperiode, soll.vorjahr]).toContainEqual(v.vergleich);
      expect(k.keinVergleich).toBe(soll.vorperiode === null || soll.vorjahr === null);
    });
  }

  it('Trend für den leeren Filter und für Lebensmittel', () => {
    expect(kopfZahlen(bestand.eintraege, testfilter('FA'), HEUTE).trend).toEqual(SOLL.trend.leer);
    const lm = { ...leererFilter({ art: 'jahr', jahr: 2026 }), kategorien: ['lebensmittel'] };
    expect(kopfZahlen(bestand.eintraege, lm, HEUTE).trend).toEqual(SOLL.trend.lebensmittel);
  });

  it('beim Jahr eine Vergleichszeile (Vorperiode = Vorjahr), beim Quartal zwei', () => {
    expect(kopfZahlen(bestand.eintraege, testfilter('FA'), HEUTE).vergleiche).toHaveLength(1);
    expect(kopfZahlen(bestand.eintraege, testfilter('FB'), HEUTE).vergleiche.map((v) => v.bezug)).toEqual([
      'im Quartal davor',
      'im selben Zeitraum 2025',
    ]);
  });

  it('Nebenzeile: Durchschnitt je Monat und Zahl der Einträge', () => {
    const k = kopfZahlen(bestand.eintraege, testfilter('FA'), HEUTE).kennzahlen;
    expect(nebenzeile(k).replace(/ /g, ' ')).toBe('1.673,14 € im Monat, 276 Einträge');
  });
});

describe('Filterleiste und gespeicherte Filter', () => {
  it('Kriterien als Chips, Entfernen eines Kriteriums', () => {
    const f = { ...testfilter('FG') };
    const k = kriterienVon(f, stamm);
    expect(k.map((x) => x.schluessel)).toEqual(['haendler', 'betrag']);
    expect(k[1]!.text.replace(/ /g, ' ')).toBe('20,00 € bis 50,00 €');
    const ohne = ohneKriterium(f, 'betrag');
    expect(ohne.betrag_von_cent).toBeNull();
    expect(ohne.betrag_bis_cent).toBeNull();
    expect(ohneKriterium(f, 'haendler').haendler).toEqual([]);
  });

  it('abgeschaltete Kategorie bleibt sichtbar und ist markiert', () => {
    const kat = stamm.kategorien.map((k) => (k.id === 'lebensmittel' ? { ...k, aktiv: false } : k));
    expect(kriterienVon(testfilter('FB'), { ...stamm, kategorien: kat })[0]!.text).toMatch(/\(abgeschaltet\)$/);
  });

  it('Name ist mit der Beschreibung vorbelegt, höchstens 40 Zeichen', () => {
    const f = { ...leererFilter({ art: 'relativ', was: 'dieses_jahr' }), kategorien: ['lebensmittel'], zahlungsarten: ['pluxee'] };
    expect(vorschlagName({ ...f, zahlungsarten: [] }, stamm)).toBe('Lebensmittel, dieses Jahr');
    expect(vorschlagName(f, stamm)).toBe('Lebensmittel, Pluxee-Gutschein, dieses…');
    const lang = { ...f, text: 'ein sehr langer Suchtext für die Notiz' };
    expect(vorschlagName(lang, stamm).length).toBeLessThanOrEqual(40);
  });

  it('passender gespeicherter Filter unabhängig von der Reihenfolge der Felder', () => {
    const f = testfilter('FB');
    const umgestellt = JSON.stringify({ kategorien: f.kategorien, zeitraum: f.zeitraum });
    expect(passenderFilter([{ id: 'x', definition: umgestellt }], f)).toBe('x');
    expect(passenderFilter([{ id: 'x', definition: umgestellt }], { ...f, text: 'a' })).toBeNull();
    expect(filterSchluessel(f)).toBe(filterSchluessel(structuredClone(f)));
  });
});
