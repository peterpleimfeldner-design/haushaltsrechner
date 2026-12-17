/** ZU25–ZU28: Erfolge, Team-Ziele und Belohnungen (Teil 2, 2.13.6). */
import { describe, expect, it } from 'vitest';
import type { Bestand } from '../../src/bestand';
import abrechnungenRoh from '../../../testdaten/erzeugt/abrechnungen.json';
import eintraegeRoh from '../../../testdaten/erzeugt/eintraege.json';
import { EINSTELLUNGEN_STANDARD, type Abrechnung, type AbzeichenZeile, type Budget, type Eintrag, type Einstellungen, type Person, type Pruefstand, type Wunsch } from '../../src/typen';
import { abzeichen, fortschritt, istPuenktlich, serie, ziehbareWuensche } from '../../src/zusatz/erfolge';

let n = 0;
function e(datum: string, extra: Partial<Eintrag> = {}): Eintrag {
  n += 1;
  return {
    id: `e${n}`, datum, betrag_cent: 1000, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A', teil_art: 'V', teil_a: 1, teil_b: 1,
    zahlungsart_id: 'konto', anlass: '', notiz: '', beleg_datei_id: '', quelle: 'hand', kein_duplikat: false,
    anteil_a_cent: 500, anteil_b_cent: 500, wiederkehrend_id: '', korrektur_zu: '', abrechnung_id: '', geloescht: false,
    erfasst_von: 'A', erfasst_am: `${datum}T10:00:00Z`, geaendert_von: 'A', geaendert_am: `${datum}T10:00:00Z`, version: 1, rev: 1,
    ...extra,
  };
}

function ab(id: string, bis_datum: string, abgeschlossen_am: string, status: Abrechnung['status'] = 'abgeschlossen'): Abrechnung {
  return {
    id, von_datum: '2026-01-01', bis_datum, anzahl: 1, summe_cent: 0, bezahlt_a_cent: 0, bezahlt_b_cent: 0, anteil_a_cent: 0, anteil_b_cent: 0,
    saldo_cent: 0, abgeschlossen_von: 'A', abgeschlossen_am, ausgeglichen_am: '', status, rev: 1,
  };
}

function bestand(teil: Partial<Bestand> = {}): Bestand {
  return {
    eintraege: [], kategorien: [], zahlungsarten: [], filter: [], abrechnungen: [], pruefstand: [], wiederkehrend: [],
    einstellungen: { ...EINSTELLUNGEN_STANDARD } as Einstellungen, budgets: [], anlaesse: [], abzeichen: [], wuensche: [],
    namen: { A: 'Peter', B: 'Sabine' }, person: 'A', ...teil,
  };
}

/** `anzahl` Einträge von `person`, ab `start` je ein Tag weiter. */
function viele(anzahl: number, person: Person, extra: Partial<Eintrag> = {}, start = '2026-01-01'): Eintrag[] {
  const liste: Eintrag[] = [];
  const t0 = Date.parse(`${start}T00:00:00Z`);
  for (let i = 0; i < anzahl; i++) {
    const d = new Date(t0 + i * 86_400_000).toISOString().slice(0, 10);
    liste.push(e(d, { erfasst_von: person, bezahlt_von: person, ...extra }));
  }
  return liste;
}

const ids = (liste: { abzeichen_id: string; empfaenger: Person }[]) => liste.map((x) => `${x.abzeichen_id}-${x.empfaenger}`).sort();

describe('ZU25 istPuenktlich', () => {
  const eint = [e('2026-11-05')];
  it('Abschluss am 10. des Folgemonats ist pünktlich, am 11. nicht', () => {
    expect(istPuenktlich([ab('X', '2026-11-30', '2026-12-10T20:00:00Z')], eint, '2026-11')).toBe(true);
    expect(istPuenktlich([ab('X', '2026-11-30', '2026-12-11T08:00:00Z')], eint, '2026-11')).toBe(false);
  });
  it('rechnet den Abschluss als Kalendertag in Wien (23:30 UTC am 10. ist schon der 11.)', () => {
    expect(istPuenktlich([ab('X', '2026-11-30', '2026-12-10T23:30:00Z')], eint, '2026-11')).toBe(false);
  });
  it('zurückgenommene Abrechnung zählt nicht', () => {
    expect(istPuenktlich([ab('X', '2026-11-30', '2026-12-02T08:00:00Z', 'zurueckgenommen')], eint, '2026-11')).toBe(false);
  });
  it('Stichtag vor dem Monatsletzten deckt den Monat nicht', () => {
    expect(istPuenktlich([ab('X', '2026-11-29', '2026-12-02T08:00:00Z')], eint, '2026-11')).toBe(false);
  });
  it('Monat ohne Einträge (gelöschte zählen nicht) ist pünktlich', () => {
    expect(istPuenktlich([], [], '2026-11')).toBe(true);
    expect(istPuenktlich([], [e('2026-11-03', { geloescht: true })], '2026-11')).toBe(true);
  });
});

describe('ZU26 serie', () => {
  const abr = abrechnungenRoh as unknown as Abrechnung[];
  const eint = eintraegeRoh as unknown as Eintrag[];
  it('Beispiel aus Teil 2: am 01.12.2026 Serie 0, November läuft noch', () => {
    expect(serie(abr, eint, '2026-12-01')).toEqual({ laenge: 0, seit_monat: null, laufender_monat_offen: true });
  });
  it('nach dem Abschluss am 05.12. bis 30.11. ist nur der November pünktlich → Serie 1', () => {
    const neu = [...abr, ab('AB2', '2026-11-30', '2026-12-05T18:00:00Z')];
    expect(serie(neu, eint, '2026-12-05')).toEqual({ laenge: 1, seit_monat: '2026-11', laufender_monat_offen: false });
  });
  it('nach der Frist ohne Abschluss unterbricht der Monat', () => {
    expect(serie(abr, eint, '2026-12-11').laenge).toBe(0);
    expect(serie(abr, eint, '2026-12-11').laufender_monat_offen).toBe(false);
  });
  it('zählt pünktliche Monate in Folge; der laufende Monat unterbricht nicht', () => {
    const eintr = [e('2026-08-03'), e('2026-09-03'), e('2026-10-03'), e('2026-11-03')];
    const abrs = [
      ab('a8', '2026-08-31', '2026-09-04T08:00:00Z'),
      ab('a9', '2026-09-30', '2026-10-04T08:00:00Z'),
      ab('a10', '2026-10-31', '2026-11-04T08:00:00Z'),
    ];
    expect(serie(abrs, eintr, '2026-12-03')).toEqual({ laenge: 3, seit_monat: '2026-08', laufender_monat_offen: true });
  });
  it('Monate ohne Einträge unterbrechen nicht und zählen nicht mit', () => {
    const eintr = [e('2026-08-03'), e('2026-10-03')];
    const abrs = [ab('a8', '2026-08-31', '2026-09-04T08:00:00Z'), ab('a10', '2026-10-31', '2026-11-04T08:00:00Z')];
    expect(serie(abrs, eintr, '2026-11-20')).toEqual({ laenge: 2, seit_monat: '2026-08', laufender_monat_offen: false });
  });
  it('ohne Einträge gibt es keine Serie', () => {
    expect(serie([], [], '2026-12-20')).toEqual({ laenge: 0, seit_monat: null, laufender_monat_offen: false });
  });
});

describe('ZU27 abzeichen', () => {
  const H = '2026-12-01';
  it('erstes_foto: kein Foto nein, ein eigenes Foto ja (persönlich, eine Zeile)', () => {
    expect(abzeichen(bestand({ eintraege: [e('2026-11-02')] }), H)).toEqual([]);
    const b = bestand({ eintraege: [e('2026-11-02', { erfasst_von: 'B', beleg_datei_id: 'd1' })] });
    expect(abzeichen(b, H)).toEqual([{ abzeichen_id: 'erstes_foto', empfaenger: 'B', team: false, erreicht_am: '2026-11-02' }]);
  });
  it('eintraege_50: 49 nein, 50 ja; zählt nach erfasst_von; erreicht_am = Tag des 50.', () => {
    expect(ids(abzeichen(bestand({ eintraege: viele(49, 'A') }), H))).toEqual([]);
    const liste = [...viele(49, 'A'), ...viele(30, 'B'), e('2026-03-01', { erfasst_von: 'A', bezahlt_von: 'B', erfasst_am: '2026-03-01T22:30:00Z' })];
    const r = abzeichen(bestand({ eintraege: liste }), H);
    expect(r).toEqual([{ abzeichen_id: 'eintraege_50', empfaenger: 'A', team: false, erreicht_am: '2026-03-01' }]);
  });
  it('gelöschte, wiederkehrende und Korrektur-Einträge zählen nicht', () => {
    const liste = [...viele(47, 'A'), e('2026-05-01', { geloescht: true }), e('2026-05-02', { quelle: 'wiederkehrend' }), e('2026-05-03', { quelle: 'korrektur' })];
    expect(ids(abzeichen(bestand({ eintraege: liste }), H))).toEqual([]);
  });
  it('eintraege_250: 249 nein, 250 ja', () => {
    expect(ids(abzeichen(bestand({ eintraege: viele(249, 'B') }), H))).toEqual(['eintraege_50-B']);
    expect(ids(abzeichen(bestand({ eintraege: viele(250, 'B') }), H))).toEqual(['eintraege_250-B', 'eintraege_50-B']);
  });
  it('nachtrag_10: 9 nein, 10 ja', () => {
    expect(ids(abzeichen(bestand({ eintraege: viele(9, 'A', { quelle: 'nachtrag' }) }), H))).toEqual([]);
    expect(ids(abzeichen(bestand({ eintraege: viele(10, 'A', { quelle: 'nachtrag' }) }), H))).toEqual(['nachtrag_10-A']);
  });
  it('erster_abschluss: Team-Ziel ergibt zwei Zeilen; zurückgenommen zählt nicht', () => {
    expect(abzeichen(bestand({ abrechnungen: [ab('X', '2026-11-30', '2026-12-01T08:00:00Z', 'zurueckgenommen')] }), H)).toEqual([]);
    expect(abzeichen(bestand({ abrechnungen: [ab('X', '2026-11-30', '2026-11-30T23:30:00Z')] }), H)).toEqual([
      { abzeichen_id: 'erster_abschluss', empfaenger: 'A', team: true, erreicht_am: '2026-12-01' },
      { abzeichen_id: 'erster_abschluss', empfaenger: 'B', team: true, erreicht_am: '2026-12-01' },
    ]);
  });
  it('serie_3 und serie_6: knapp nicht und erreicht; erreicht_am = Abschluss des dritten Monats', () => {
    const monate = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'];
    const eintr = monate.map((m) => e(`${m}-10`));
    const abrs = monate.map((m, i) => {
      const folge = i === monate.length - 1 ? '2026-09' : monate[i + 1]!;
      return ab(`a${m}`, `${m}-${m === '2026-04' || m === '2026-06' ? '30' : '31'}`, `${folge}-05T08:00:00Z`);
    });
    const zwei = abzeichen(bestand({ eintraege: eintr.slice(0, 2), abrechnungen: abrs.slice(0, 2) }), '2026-12-01');
    expect(ids(zwei)).toEqual(['erster_abschluss-A', 'erster_abschluss-B']);
    const drei = abzeichen(bestand({ eintraege: eintr.slice(0, 3), abrechnungen: abrs.slice(0, 3) }), '2026-12-01');
    expect(drei.filter((x) => x.abzeichen_id === 'serie_3')).toEqual([
      { abzeichen_id: 'serie_3', empfaenger: 'A', team: true, erreicht_am: '2026-06-05' },
      { abzeichen_id: 'serie_3', empfaenger: 'B', team: true, erreicht_am: '2026-06-05' },
    ]);
    const fuenf = abzeichen(bestand({ eintraege: eintr.slice(0, 5), abrechnungen: abrs.slice(0, 5) }), '2026-12-01');
    expect(fuenf.some((x) => x.abzeichen_id === 'serie_6')).toBe(false);
    const sechs = abzeichen(bestand({ eintraege: eintr, abrechnungen: abrs }), '2026-12-01');
    expect(sechs.find((x) => x.abzeichen_id === 'serie_6')?.erreicht_am).toBe('2026-09-05');
  });
  it('fotos_50 verlangt 50 gemeinsam und mindestens 10 je Person', () => {
    const foto = { beleg_datei_id: 'd' };
    const ungleich = [...viele(41, 'A', foto), ...viele(9, 'B', foto, '2026-08-01')];
    expect(ids(abzeichen(bestand({ eintraege: ungleich }), H)).filter((x) => x.startsWith('fotos_50'))).toEqual([]);
    const knapp = [...viele(39, 'A', foto), ...viele(10, 'B', foto, '2026-08-01')];
    expect(ids(abzeichen(bestand({ eintraege: knapp }), H)).filter((x) => x.startsWith('fotos_50'))).toEqual([]);
    const genug = [...viele(40, 'A', foto), ...viele(10, 'B', foto, '2026-08-01')];
    const r = abzeichen(bestand({ eintraege: genug }), H).filter((x) => x.abzeichen_id === 'fotos_50');
    expect(r.map((x) => [x.empfaenger, x.erreicht_am])).toEqual([['A', '2026-08-10'], ['B', '2026-08-10']]);
  });
  it('konten_geprueft nur zwischen dem 1. und 10., beide bis Monatsende des Vormonats', () => {
    const pruef = (a: string, b: string): Pruefstand[] => [
      { person: 'A', geprueft_bis: a, geaendert_von: 'A', geaendert_am: '', rev: 1 },
      { person: 'B', geprueft_bis: b, geaendert_von: 'B', geaendert_am: '', rev: 1 },
    ];
    const team = (b: Bestand, h: string) => abzeichen(b, h).filter((x) => x.abzeichen_id === 'konten_geprueft');
    expect(team(bestand({ pruefstand: pruef('2026-11-30', '2026-11-29') }), '2026-12-05')).toEqual([]);
    expect(team(bestand({ pruefstand: pruef('2026-11-30', '2026-11-30') }), '2026-12-11')).toEqual([]);
    expect(team(bestand({ pruefstand: pruef('2026-11-30', '2026-12-02') }), '2026-12-10').map((x) => [x.empfaenger, x.erreicht_am])).toEqual([
      ['A', '2026-12-10'],
      ['B', '2026-12-10'],
    ]);
  });
  it('konten_geprueft bleibt erreicht, wenn es schon Zeilen gibt (auch nach dem 10.)', () => {
    const zeile = (p: Person): AbzeichenZeile => ({
      id: `konten_geprueft-${p}`, abzeichen_id: 'konten_geprueft', empfaenger: p, team: true, erreicht_am: '2026-11-04',
      wunsch_text: '', status: 'wunsch_fehlt', eingeloest_am: '', geaendert_von: 'A', geaendert_am: '', rev: 1,
    });
    const r = abzeichen(bestand({ abzeichen: [zeile('A'), zeile('B')] }), '2026-12-20');
    expect(r.filter((x) => x.abzeichen_id === 'konten_geprueft').map((x) => x.erreicht_am)).toEqual(['2026-11-04', '2026-11-04']);
  });
  it('budget_gesamt nur bei eingeschaltetem Budget; ein voller Monat unter dem Gesamtbudget', () => {
    const budgets: Budget[] = [{ kategorie_id: '*', ab_monat: '2026-10', monat_cent: 5000, geaendert_von: 'A', geaendert_am: '', rev: 1 }];
    const eintr = [e('2026-10-03', { betrag_cent: 6000 }), e('2026-11-03', { betrag_cent: 4999 })];
    const aus = bestand({ eintraege: eintr, budgets });
    expect(abzeichen(aus, '2026-12-01').some((x) => x.abzeichen_id === 'budget_gesamt')).toBe(false);
    const an = bestand({ eintraege: eintr, budgets, einstellungen: { ...EINSTELLUNGEN_STANDARD, funktion_budget: 'an' } as Einstellungen });
    expect(abzeichen(an, '2026-11-30').some((x) => x.abzeichen_id === 'budget_gesamt')).toBe(false);
    expect(abzeichen(an, '2026-12-01').filter((x) => x.abzeichen_id === 'budget_gesamt').map((x) => x.erreicht_am)).toEqual(['2026-12-01', '2026-12-01']);
  });
  it('Einträge nach heute zählen nicht', () => {
    expect(ids(abzeichen(bestand({ eintraege: [e('2026-12-05', { beleg_datei_id: 'd' })] }), '2026-12-01'))).toEqual([]);
  });
});

describe('ZU28 fortschritt', () => {
  it('Team-Ziel fotos_50 mit Beiträgen ist_a und ist_b', () => {
    const foto = { beleg_datei_id: 'd' };
    const b = bestand({ eintraege: [...viele(22, 'A', foto), ...viele(17, 'B', foto, '2026-06-01')] });
    expect(fortschritt(b, '2026-12-01').find((f) => f.abzeichen_id === 'fotos_50')).toEqual({
      abzeichen_id: 'fotos_50', team: true, ziel: 50, ist_a: 22, ist_b: 17, erreicht: false,
    });
  });
  it('persönliche Ziele je Person mit eigener Zahl; erreicht', () => {
    const b = bestand({ eintraege: [...viele(50, 'A'), ...viele(7, 'B', { quelle: 'nachtrag' })] });
    const f = fortschritt(b, '2026-12-01');
    expect(f.find((x) => x.abzeichen_id === 'eintraege_50' && x.person === 'A')).toEqual({
      abzeichen_id: 'eintraege_50', team: false, person: 'A', ziel: 50, ist_a: 50, ist_b: 0, erreicht: true,
    });
    expect(f.find((x) => x.abzeichen_id === 'nachtrag_10' && x.person === 'B')).toEqual({
      abzeichen_id: 'nachtrag_10', team: false, person: 'B', ziel: 10, ist_a: 0, ist_b: 7, erreicht: false,
    });
  });
  it('Serie als Monate von 3 und 6; Konten als Hälften; Budget nur wenn an', () => {
    const pruef: Pruefstand[] = [{ person: 'A', geprueft_bis: '2026-11-30', geaendert_von: 'A', geaendert_am: '', rev: 1 }];
    const f = fortschritt(bestand({ pruefstand: pruef }), '2026-12-03');
    expect(f.find((x) => x.abzeichen_id === 'serie_3')).toMatchObject({ team: true, ziel: 3, ist_a: 0, ist_b: 0, erreicht: false });
    expect(f.find((x) => x.abzeichen_id === 'konten_geprueft')).toMatchObject({ ziel: 2, ist_a: 1, ist_b: 0, erreicht: false });
    expect(f.some((x) => x.abzeichen_id === 'budget_gesamt')).toBe(false);
  });
});

describe('ziehbareWuensche', () => {
  const w = (id: string, person: Person, text: string, geloescht = false): Wunsch => ({ id, person, text, geloescht, geaendert_am: '', rev: 1 });
  const z = (text: string, status: AbzeichenZeile['status'], empfaenger: Person = 'A'): AbzeichenZeile => ({
    id: `x-${text}`, abzeichen_id: 'erstes_foto', empfaenger, team: false, erreicht_am: '2026-11-01', wunsch_text: text, status,
    eingeloest_am: '', geaendert_von: 'A', geaendert_am: '', rev: 1,
  });
  const liste = [w('1', 'A', 'Frühstück ans Bett'), w('2', 'A', 'Kinoabend'), w('3', 'A', 'Weg', true), w('4', 'B', 'Lieblingskuchen')];
  it('nur aktive eigene Wünsche, ohne die in offenen Belohnungen', () => {
    expect(ziehbareWuensche(liste, [z('Kinoabend', 'offen'), z('Frühstück ans Bett', 'eingeloest')], 'A').map((x) => x.id)).toEqual(['1']);
  });
  it('sind alle vergeben, wieder alle aktiven', () => {
    expect(ziehbareWuensche(liste, [z('Kinoabend', 'offen'), z('Frühstück ans Bett', 'offen')], 'A').map((x) => x.id)).toEqual(['1', '2']);
  });
  it('leere Liste bleibt leer', () => {
    expect(ziehbareWuensche([], [], 'B')).toEqual([]);
  });
});
