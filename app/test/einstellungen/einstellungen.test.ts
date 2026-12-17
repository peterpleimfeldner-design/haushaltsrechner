/** W15 Einstellungen am Gerät: Standardwerte, fehlende Felder, kaputtes JSON, Schreiben und Lesen. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aendereEinstellungen,
  beobachteEinstellungen,
  leseEinstellungen,
  schreibeEinstellungen,
} from '../../src/einstellungen/index';
import { EINSTELLUNGEN_SCHLUESSEL, STANDARD_EINSTELLUNGEN } from '../../src/einstellungen/typen';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('W15 Einstellungen', () => {
  it('ohne Eintrag gelten die Standardwerte', () => {
    expect(leseEinstellungen()).toEqual(STANDARD_EINSTELLUNGEN);
  });

  it('kaputtes JSON ergibt die Standardwerte', () => {
    localStorage.setItem(EINSTELLUNGEN_SCHLUESSEL, '{kaputt');
    expect(leseEinstellungen()).toEqual(STANDARD_EINSTELLUNGEN);
  });

  it('JSON ohne Objekt (Zahl, Liste, null) ergibt die Standardwerte', () => {
    for (const roh of ['42', '[1,2]', 'null', '"text"']) {
      localStorage.setItem(EINSTELLUNGEN_SCHLUESSEL, roh);
      expect(leseEinstellungen()).toEqual(STANDARD_EINSTELLUNGEN);
    }
  });

  it('fehlende Felder werden mit den Standardwerten ergänzt, vorhandene bleiben', () => {
    localStorage.setItem(
      EINSTELLUNGEN_SCHLUESSEL,
      JSON.stringify({ thema: 'kobalt', tipps: { aus: true }, zusatz: { stand_als_seilzug: false } }),
    );
    const e = leseEinstellungen();
    expect(e.thema).toBe('kobalt');
    expect(e.modus).toBe('system');
    expect(e.tipps).toEqual({ aus: true, gesehen: [] });
    expect(e.zusatz.stand_als_seilzug).toBe(false);
    expect(e.zusatz.rueckblick_gesehen).toEqual([]);
    expect(e.tour).toEqual({ gesehen_version: null, am: null });
    expect(e.auswertung).toEqual({ ansicht: 'ueberblick', filter: null });
  });

  it('ungültige Werte werden durch Standardwerte ersetzt', () => {
    localStorage.setItem(
      EINSTELLUNGEN_SCHLUESSEL,
      JSON.stringify({ thema: 'lila', modus: 'grell', bewegung_reduzieren: 'ja', tipps: { gesehen: 'x' }, tour: 5 }),
    );
    const e = leseEinstellungen();
    expect(e.thema).toBe('enzian');
    expect(e.modus).toBe('system');
    expect(e.bewegung_reduzieren).toBe(false);
    expect(e.tipps.gesehen).toEqual([]);
    expect(e.tour).toEqual({ gesehen_version: null, am: null });
  });

  it('schreiben und wieder lesen ergibt dieselben Werte', () => {
    const neu = {
      ...STANDARD_EINSTELLUNGEN,
      thema: 'petrol' as const,
      modus: 'dunkel' as const,
      bewegung_reduzieren: true,
      tour: { gesehen_version: 1, am: '2026-12-17' },
      tipps: { aus: false, gesehen: ['erfassen-foto'] },
    };
    schreibeEinstellungen(neu);
    expect(JSON.parse(localStorage.getItem(EINSTELLUNGEN_SCHLUESSEL) ?? '{}').thema).toBe('petrol');
    expect(leseEinstellungen()).toEqual(neu);
  });

  it('Standardwerte werden beim Lesen nicht verändert (keine geteilten Listen)', () => {
    const e = leseEinstellungen();
    e.tipps.gesehen.push('x');
    expect(STANDARD_EINSTELLUNGEN.tipps.gesehen).toEqual([]);
    expect(leseEinstellungen().tipps.gesehen).toEqual([]);
  });

  it('aendereEinstellungen schreibt die Änderung und meldet sie den Beobachtern', () => {
    const beobachter = vi.fn();
    const stopp = beobachteEinstellungen(beobachter);
    const e = aendereEinstellungen((alt) => ({ ...alt, thema: 'schiefer' }));
    expect(e.thema).toBe('schiefer');
    expect(leseEinstellungen().thema).toBe('schiefer');
    expect(beobachter).toHaveBeenCalledTimes(1);
    expect(beobachter.mock.calls[0]?.[0].thema).toBe('schiefer');
    stopp();
    aendereEinstellungen((alt) => ({ ...alt, thema: 'enzian' }));
    expect(beobachter).toHaveBeenCalledTimes(1);
  });

  it('eine Änderung in einem anderen Tab wird gemeldet', () => {
    const beobachter = vi.fn();
    const stopp = beobachteEinstellungen(beobachter);
    localStorage.setItem(EINSTELLUNGEN_SCHLUESSEL, JSON.stringify({ thema: 'kobalt' }));
    window.dispatchEvent(new StorageEvent('storage', { key: EINSTELLUNGEN_SCHLUESSEL }));
    expect(beobachter).toHaveBeenCalledTimes(1);
    expect(beobachter.mock.calls[0]?.[0].thema).toBe('kobalt');
    stopp();
  });

  it('ohne nutzbaren Speicher (privater Modus) gelten Standardwerte, Schreiben wirft nicht', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('voll');
    });
    expect(leseEinstellungen()).toEqual(STANDARD_EINSTELLUNGEN);
    expect(() => schreibeEinstellungen(STANDARD_EINSTELLUNGEN)).not.toThrow();
  });
});
