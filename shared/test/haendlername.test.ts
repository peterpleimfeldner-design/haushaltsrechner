/** Händler und Vermerk trennen (Rückmeldung 18.12.2026, echte Fälle aus den ersten Einträgen). */
import { describe, expect, it } from 'vitest';
import { aufraeumVorschlaege, notizMitVermerk, trenneHaendler } from '../src/haendlername';
import { eintrag } from './suchen-hilfe';

/** Ausschnitt der ersten echten Einträge (Händler nachgebildet, Beträge erfunden). */
const ECHT = [
  eintrag({ haendler: 'Billa' }),
  eintrag({ haendler: 'Billa' }),
  eintrag({ haendler: 'Amazon' }),
  eintrag({ haendler: 'Amazon Baum', datum: '2026-12-01' }),
  eintrag({ haendler: 'Amazon Ernst', datum: '2026-12-01' }),
  eintrag({ haendler: 'Billa Gutschein Franz', datum: '2026-12-18' }),
  eintrag({ haendler: 'Kuba Spende' }),
  eintrag({ haendler: 'Chinesisch Cosmos' }),
  eintrag({ haendler: 'Ö-Ticket' }),
];

describe('trenneHaendler', () => {
  it('trennt bekannten Händler und Vermerk', () => {
    // In ECHT stehen beide Namen schon einmal (der Eintrag selbst), deshalb 1.
    expect(trenneHaendler('Amazon Ernst', ECHT, 1)).toEqual({ haendler: 'Amazon', notiz: 'Ernst' });
    expect(trenneHaendler('Billa Gutschein Franz', ECHT, 1)).toEqual({ haendler: 'Billa', notiz: 'Gutschein Franz' });
  });

  it('nimmt die übliche Schreibweise des Händlers', () => {
    expect(trenneHaendler('amazon geschenk mama', ECHT)).toEqual({ haendler: 'Amazon', notiz: 'geschenk mama' });
  });

  it('kennt häufige Geschäfte auch ohne früheren Eintrag', () => {
    expect(trenneHaendler('Hofer Grillkohle', [])).toEqual({ haendler: 'Hofer', notiz: 'Grillkohle' });
    expect(trenneHaendler('dm Windeln', [])).toEqual({ haendler: 'dm', notiz: 'Windeln' });
  });

  it('lässt unbekannte Namen und Namen aus mehreren Wörtern ganz', () => {
    expect(trenneHaendler('Kuba Spende', ECHT)).toBeNull();
    expect(trenneHaendler('Chinesisch Cosmos', ECHT)).toBeNull();
    expect(trenneHaendler('Billa Plus', ECHT)).toBeNull();
    expect(trenneHaendler('Burger King', ECHT)).toBeNull();
    expect(trenneHaendler('Billa', ECHT)).toBeNull();
  });

  it('nimmt den längsten passenden Namen', () => {
    expect(trenneHaendler('Billa Plus Gutschein', ECHT)).toEqual({ haendler: 'Billa Plus', notiz: 'Gutschein' });
  });

  it('lässt einen schon so verwendeten Namen in Ruhe', () => {
    const mit = [...ECHT, eintrag({ haendler: 'Spar Kirchdorf' })];
    expect(trenneHaendler('Spar Kirchdorf', mit)).toBeNull();
    expect(trenneHaendler('Spar Kirchdorf', mit, 1)).not.toBeNull();
  });

  it('trennt keine Zahlen oder Satzzeichen ab', () => {
    expect(trenneHaendler('Billa 2', ECHT)).toBeNull();
    expect(trenneHaendler('Billa - Kekse', ECHT)).toEqual({ haendler: 'Billa', notiz: 'Kekse' });
  });
});

describe('notizMitVermerk', () => {
  it('setzt den Vermerk vor eine vorhandene Notiz und doppelt nichts', () => {
    expect(notizMitVermerk('Ernst', '')).toBe('Ernst');
    expect(notizMitVermerk('Ernst', 'Weihnachten')).toBe('Ernst, Weihnachten');
    expect(notizMitVermerk('Ernst', 'für Ernst')).toBe('für Ernst');
  });
});

describe('aufraeumVorschlaege', () => {
  it('findet die drei echten Fälle, neueste zuerst', () => {
    const v = aufraeumVorschlaege(ECHT);
    expect(v.map((x) => [x.eintrag.haendler, x.haendler, x.notiz])).toEqual([
      ['Billa Gutschein Franz', 'Billa', 'Gutschein Franz'],
      ['Amazon Baum', 'Amazon', 'Baum'],
      ['Amazon Ernst', 'Amazon', 'Ernst'],
    ]);
  });

  it('übergeht gelöschte Einträge und Stornos', () => {
    const v = aufraeumVorschlaege([...ECHT.slice(0, 3), eintrag({ haendler: 'Amazon Test', geloescht: true }), eintrag({ haendler: 'Amazon X', quelle: 'korrektur' })]);
    expect(v).toEqual([]);
  });
});
