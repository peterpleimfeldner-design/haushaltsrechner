import { describe, expect, it } from 'vitest';
import { sucheBetrag } from '../src/betragssuche';
import { eintrag, ids } from './suchen-hilfe';

const bezug = '2026-12-10';
const treffer = (liste: ReturnType<typeof sucheBetrag>) => ids(liste.map((t) => t.eintrag));

describe('S6 Betrag ±100 Cent', () => {
  it('100 Cent darüber und darunter sind Treffer, 101 nicht', () => {
    const liste = [
      eintrag({ id: 'genau', datum: bezug, betrag_cent: 2345 }),
      eintrag({ id: 'plus100', datum: bezug, betrag_cent: 2445 }),
      eintrag({ id: 'minus100', datum: bezug, betrag_cent: 2245 }),
      eintrag({ id: 'plus101', datum: bezug, betrag_cent: 2446 }),
      eintrag({ id: 'minus101', datum: bezug, betrag_cent: 2244 }),
    ];
    expect(treffer(sucheBetrag(liste, 2345, bezug)).sort()).toEqual(['genau', 'minus100', 'plus100']);
  });

  it('jeder Treffer trägt genau, differenz_cent und tage_abstand', () => {
    const liste = [
      eintrag({ id: 'g', datum: '2026-12-07', betrag_cent: 2345 }),
      eintrag({ id: 'u', datum: '2026-12-12', betrag_cent: 2300 }),
    ];
    const t = sucheBetrag(liste, 2345, bezug);
    expect(t.map(({ eintrag: e, ...rest }) => [e.id, rest])).toEqual([
      ['g', { genau: true, differenz_cent: 0, tage_abstand: 3 }],
      ['u', { genau: false, differenz_cent: 45, tage_abstand: 2 }],
    ]);
  });

  it('gelöschte fehlen', () => {
    expect(sucheBetrag([eintrag({ datum: bezug, geloescht: true })], 2345, bezug)).toEqual([]);
  });
});

describe('S7 Zeitfenster 60 Tage zurück, 7 voraus', () => {
  it('Grenzen eingeschlossen, einen Tag darüber hinaus nicht', () => {
    const liste = [
      eintrag({ id: 'minus60', datum: '2026-10-11' }),
      eintrag({ id: 'minus61', datum: '2026-10-10' }),
      eintrag({ id: 'plus7', datum: '2026-12-17' }),
      eintrag({ id: 'plus8', datum: '2026-12-18' }),
    ];
    expect(treffer(sucheBetrag(liste, 2345, bezug)).sort()).toEqual(['minus60', 'plus7']);
  });
});

describe('S8 Sortierung', () => {
  it('Differenz, dann Tagesabstand, dann erfasst_am absteigend', () => {
    const liste = [
      eintrag({ id: 'd50', datum: bezug, betrag_cent: 2395 }),
      eintrag({ id: 'd0fern', datum: '2026-12-01' }),
      eintrag({ id: 'd0nahAlt', datum: '2026-12-09', erfasst_am: '2026-12-09T08:00:00Z' }),
      eintrag({ id: 'd0nahNeu', datum: '2026-12-11', erfasst_am: '2026-12-11T08:00:00Z' }),
      eintrag({ id: 'd10', datum: '2026-11-01', betrag_cent: 2335 }),
    ];
    expect(treffer(sucheBetrag(liste, 2345, bezug))).toEqual(['d0nahNeu', 'd0nahAlt', 'd0fern', 'd10', 'd50']);
  });
});

describe('S9 Gutschriften', () => {
  it('findet Gutschriften über den Betrag ohne Vorzeichen', () => {
    const liste = [eintrag({ id: 'gut', datum: bezug, betrag_cent: -2345 }), eintrag({ id: 'gut2', datum: bezug, betrag_cent: -2300 })];
    const t = sucheBetrag(liste, 2345, bezug);
    expect(treffer(t)).toEqual(['gut', 'gut2']);
    expect(t[0]!.genau).toBe(true);
    expect(t[1]!.differenz_cent).toBe(45);
  });

  it('eine negative Eingabe sucht ebenfalls ohne Vorzeichen', () => {
    expect(treffer(sucheBetrag([eintrag({ id: 'pos', datum: bezug })], -2345, bezug))).toEqual(['pos']);
  });
});
