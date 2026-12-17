/**
 * TH3 `public/thema-start.js` setzt die Attribute vor dem ersten Zeichnen und kommt mit fehlenden
 * oder kaputten Einstellungen zurecht. Dazu: `theme-color` passt zu den Theme-Dateien.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EINSTELLUNGEN_SCHLUESSEL } from '../../src/einstellungen/typen';
import { stelleMedienEin } from './hilfen';
import { MODI, THEMEN, fassung, pfadRelativ } from './themen-css';

const PFAD = pfadRelativ('../../public/thema-start.js');
const INDEX = pfadRelativ('../../index.html');
const html = document.documentElement;

function starte(): void {
  // Das Skript läuft im Browser als klassisches Skript; hier im selben globalen Raum.
  new Function(readFileSync(PFAD, 'utf8'))();
}

function attribute() {
  return {
    thema: html.getAttribute('data-thema'),
    modus: html.getAttribute('data-modus'),
    bewegung: html.getAttribute('data-bewegung'),
    farbe: document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content.toLowerCase(),
  };
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="#F4F6F8">';
  for (const a of ['data-thema', 'data-modus', 'data-bewegung']) html.removeAttribute(a);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('TH3 thema-start.js', () => {
  it('wird in index.html vor dem Modul der App geladen, nicht als Inline-Skript', () => {
    const index = readFileSync(INDEX, 'utf8');
    const start = index.indexOf('thema-start.js');
    const modul = index.indexOf('type="module"');
    expect(start).toBeGreaterThan(0);
    expect(start).toBeLessThan(modul);
  });

  it('ohne Einstellungen: Enzian, Modus vom Handy, Bewegung an', () => {
    stelleMedienEin({ dunkel: true });
    starte();
    expect(attribute()).toEqual({
      thema: 'enzian',
      modus: 'dunkel',
      bewegung: 'an',
      farbe: fassung('enzian', 'dunkel')['--grund']?.toLowerCase(),
    });
  });

  it('übernimmt Theme, Modus und Bewegung aus den Einstellungen', () => {
    stelleMedienEin();
    localStorage.setItem(
      EINSTELLUNGEN_SCHLUESSEL,
      JSON.stringify({ thema: 'petrol', modus: 'dunkel', bewegung_reduzieren: true }),
    );
    starte();
    expect(attribute()).toMatchObject({ thema: 'petrol', modus: 'dunkel', bewegung: 'aus' });
  });

  it('kaputtes JSON: Startwerte', () => {
    stelleMedienEin();
    localStorage.setItem(EINSTELLUNGEN_SCHLUESSEL, '{oh nein');
    starte();
    expect(attribute()).toMatchObject({ thema: 'enzian', modus: 'hell', bewegung: 'an' });
  });

  it('JSON null oder unbekannte Werte: Startwerte', () => {
    stelleMedienEin();
    for (const roh of ['null', JSON.stringify({ thema: 'lila', modus: 'bunt' })]) {
      localStorage.setItem(EINSTELLUNGEN_SCHLUESSEL, roh);
      starte();
      expect(attribute()).toMatchObject({ thema: 'enzian', modus: 'hell', bewegung: 'an' });
    }
  });

  it('gesperrter Speicher und fehlendes matchMedia: Startwerte, kein Fehler', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    vi.stubGlobal('matchMedia', undefined);
    expect(() => starte()).not.toThrow();
    expect(attribute()).toMatchObject({ thema: 'enzian', modus: 'hell', bewegung: 'an' });
  });

  it('prefers-reduced-motion schaltet Bewegung ab, auch ohne Einstellung', () => {
    stelleMedienEin({ wenigBewegung: true });
    starte();
    expect(attribute().bewegung).toBe('aus');
  });

  it.each(THEMEN.flatMap((t) => MODI.map((m) => [t, m] as const)))(
    'theme-color für %s %s ist --grund aus der Theme-Datei',
    (thema, modus) => {
      stelleMedienEin();
      localStorage.setItem(EINSTELLUNGEN_SCHLUESSEL, JSON.stringify({ thema, modus }));
      starte();
      expect(attribute().farbe).toBe(fassung(thema, modus)['--grund']?.toLowerCase());
    },
  );
});
