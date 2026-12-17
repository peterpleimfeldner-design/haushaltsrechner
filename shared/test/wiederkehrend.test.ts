import { describe, expect, it } from 'vitest';
import { faelligeTermine, naechsteFaelligkeit, type TerminVorlage } from '../src/wiederkehrend';

function vorlage(teil: Partial<TerminVorlage>): TerminVorlage {
  return { intervall_monate: 1, tag_im_monat: 5, start_datum: '2026-01-01', ende_datum: '', ...teil };
}

/** Die ersten `n` Termine über wiederholtes `naechsteFaelligkeit`. */
function termine(v: TerminVorlage, n: number): string[] {
  const liste: string[] = [];
  let t = naechsteFaelligkeit(v, null);
  while (t !== '' && liste.length < n) {
    liste.push(t);
    t = naechsteFaelligkeit(v, t);
  }
  return liste;
}

describe('D5 Tag 31 monatlich', () => {
  it('fällt in kurzen Monaten auf den letzten Tag', () => {
    expect(termine(vorlage({ tag_im_monat: 31, start_datum: '2026-01-31' }), 4)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
  });

  it('im Schaltjahr 2028 auf den 29.02.', () => {
    const v = vorlage({ tag_im_monat: 31, start_datum: '2026-01-31' });
    expect(naechsteFaelligkeit(v, '2028-01-31')).toBe('2028-02-29');
    expect(naechsteFaelligkeit(v, '2028-02-29')).toBe('2028-03-31');
  });

  it('Termine vor dem Start entfallen', () => {
    expect(naechsteFaelligkeit(vorlage({ tag_im_monat: 5, start_datum: '2026-01-10' }), null)).toBe('2026-02-05');
  });

  it('nach liegt zwischen zwei Terminen', () => {
    expect(naechsteFaelligkeit(vorlage({}), '2026-06-04')).toBe('2026-06-05');
    expect(naechsteFaelligkeit(vorlage({}), '2026-06-05')).toBe('2026-07-05');
    expect(naechsteFaelligkeit(vorlage({}), '2025-03-01')).toBe('2026-01-05');
  });
});

describe('D6 Intervall 3 und 12', () => {
  it('vierteljährlich über den Jahreswechsel', () => {
    expect(termine(vorlage({ intervall_monate: 3, tag_im_monat: 15, start_datum: '2026-11-01' }), 3)).toEqual([
      '2026-11-15',
      '2027-02-15',
      '2027-05-15',
    ]);
  });

  it('jährlich am 29.02. mit Start im Schaltjahr', () => {
    expect(termine(vorlage({ intervall_monate: 12, tag_im_monat: 29, start_datum: '2028-02-01' }), 3)).toEqual([
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
    ]);
  });

  it('nach weit in der Zukunft trifft den Takt des Starts', () => {
    expect(naechsteFaelligkeit(vorlage({ intervall_monate: 3, tag_im_monat: 1, start_datum: '2026-02-01' }), '2030-01-15')).toBe('2030-02-01');
  });
});

describe('D7 ende_datum', () => {
  const v = vorlage({ tag_im_monat: 10, start_datum: '2026-01-01', ende_datum: '2026-03-10' });

  it('der Termin am Enddatum zählt noch, danach kommt keiner', () => {
    expect(termine(v, 10)).toEqual(['2026-01-10', '2026-02-10', '2026-03-10']);
    expect(naechsteFaelligkeit(v, '2026-03-10')).toBe('');
  });

  it('Ende vor dem ersten Termin: gar keiner', () => {
    expect(naechsteFaelligkeit(vorlage({ tag_im_monat: 20, start_datum: '2026-01-01', ende_datum: '2026-01-19' }), null)).toBe('');
  });

  it('faelligeTermine hält am Ende an', () => {
    expect(faelligeTermine({ ...v, naechste_faelligkeit: '2026-02-10' }, '2026-12-01')).toEqual(['2026-02-10', '2026-03-10']);
  });
});

describe('D8 Aufholen', () => {
  it('6 Monate liegen geblieben: alle Termine bis heute', () => {
    const v = vorlage({ tag_im_monat: 5, start_datum: '2026-01-01', naechste_faelligkeit: '2026-06-05' });
    expect(faelligeTermine(v, '2026-12-01')).toEqual(['2026-06-05', '2026-07-05', '2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05']);
  });

  it('heute ist selbst fällig', () => {
    const v = vorlage({ naechste_faelligkeit: '2026-12-05' });
    expect(faelligeTermine(v, '2026-12-05')).toEqual(['2026-12-05']);
    expect(faelligeTermine(v, '2026-12-04')).toEqual([]);
  });

  it('höchstens 24 Termine', () => {
    const v = vorlage({ start_datum: '2020-01-01', naechste_faelligkeit: '2020-01-05' });
    const t = faelligeTermine(v, '2026-12-01');
    expect(t).toHaveLength(24);
    expect(t[0]).toBe('2020-01-05');
    expect(t[23]).toBe('2021-12-05');
  });

  it('ohne naechste_faelligkeit ab dem ersten Termin, mit leerer keine', () => {
    expect(faelligeTermine(vorlage({}), '2026-02-05')).toEqual(['2026-01-05', '2026-02-05']);
    expect(faelligeTermine(vorlage({ naechste_faelligkeit: '' }), '2026-12-01')).toEqual([]);
  });
});
