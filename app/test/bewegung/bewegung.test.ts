/** BW1 bis BW4: die Helfer für Bewegung und Haptik (Teil 3, 3.5). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bewegungErlaubt, haptik, starteBewegung, uebergang, zaehleHoch } from '../../src/bewegung/index';
import { schreibeEinstellungen } from '../../src/einstellungen/index';
import { STANDARD_EINSTELLUNGEN } from '../../src/einstellungen/typen';
import { stelleMedienEin } from '../thema/hilfen';

const html = document.documentElement;

function reduziere(an: boolean): void {
  schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN, bewegung_reduzieren: an });
}

/** Steuerbare Bilder für requestAnimationFrame. */
function stelleBilderEin() {
  let jetzt = 0;
  const warteschlange = new Map<number, (t: number) => void>();
  let naechste = 1;
  vi.stubGlobal('requestAnimationFrame', (fn: (t: number) => void) => {
    const id = naechste++;
    warteschlange.set(id, fn);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => warteschlange.delete(id));
  return {
    bild(ms: number) {
      jetzt += ms;
      const faellig = [...warteschlange.entries()];
      warteschlange.clear();
      for (const [, fn] of faellig) fn(jetzt);
    },
    offen: () => warteschlange.size,
  };
}

beforeEach(() => {
  localStorage.clear();
  html.removeAttribute('data-bewegung');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (document as { startViewTransition?: unknown }).startViewTransition;
});

describe('BW1 bewegungErlaubt', () => {
  it('wahr ohne Einstellung und ohne Wunsch des Handys', () => {
    stelleMedienEin();
    expect(bewegungErlaubt()).toBe(true);
  });

  it('falsch bei prefers-reduced-motion', () => {
    stelleMedienEin({ wenigBewegung: true });
    expect(bewegungErlaubt()).toBe(false);
  });

  it('falsch bei der Einstellung „Bewegung reduzieren“', () => {
    stelleMedienEin();
    reduziere(true);
    expect(bewegungErlaubt()).toBe(false);
  });

  it('starteBewegung setzt data-bewegung und folgt dem Handy', () => {
    const medien = stelleMedienEin();
    const stopp = starteBewegung();
    expect(html.getAttribute('data-bewegung')).toBe('an');
    medien.setze('wenigBewegung', true);
    expect(html.getAttribute('data-bewegung')).toBe('aus');
    stopp();
    medien.setze('wenigBewegung', false);
    expect(html.getAttribute('data-bewegung')).toBe('aus');
  });
});

describe('BW2 zaehleHoch', () => {
  it('endet genau auf dem Zielwert, Werte steigen, am Ende langsamer', () => {
    stelleMedienEin();
    const bilder = stelleBilderEin();
    const werte: number[] = [];
    zaehleHoch(0, 10791, (w) => werte.push(w), 500);
    for (let i = 0; i < 40 && bilder.offen() > 0; i++) bilder.bild(16);
    expect(werte.at(-1)).toBe(10791);
    for (let i = 1; i < werte.length; i++) expect(werte[i]).toBeGreaterThanOrEqual(werte[i - 1] ?? 0);
    expect(werte.length).toBeGreaterThan(5);
    // Ausklingen: der erste Schritt ist größer als der letzte.
    const erster = (werte[1] ?? 0) - (werte[0] ?? 0);
    const letzter = (werte.at(-1) ?? 0) - (werte.at(-2) ?? 0);
    expect(erster).toBeGreaterThan(letzter);
    expect(werte.every((w) => Number.isInteger(w))).toBe(true);
  });

  it('zählt auch abwärts und endet genau', () => {
    stelleMedienEin();
    const bilder = stelleBilderEin();
    const werte: number[] = [];
    zaehleHoch(500, -120, (w) => werte.push(w));
    for (let i = 0; i < 60 && bilder.offen() > 0; i++) bilder.bild(16);
    expect(werte.at(-1)).toBe(-120);
  });

  it('ohne Bewegung sofort und nur einmal der Endwert', () => {
    stelleMedienEin({ wenigBewegung: true });
    const schritt = vi.fn();
    zaehleHoch(0, 2345, schritt);
    expect(schritt).toHaveBeenCalledTimes(1);
    expect(schritt).toHaveBeenCalledWith(2345);
  });

  it('meldet Vorleseprogrammen sofort und nur einmal den Endwert', () => {
    stelleMedienEin();
    const bilder = stelleBilderEin();
    const ansage = vi.fn();
    zaehleHoch(0, 777, () => undefined, 500, ansage);
    expect(ansage).toHaveBeenCalledTimes(1);
    expect(ansage).toHaveBeenCalledWith(777);
    for (let i = 0; i < 40 && bilder.offen() > 0; i++) bilder.bild(16);
    expect(ansage).toHaveBeenCalledTimes(1);
  });

  it('die Abbruchfunktion hält das Zählen an', () => {
    stelleMedienEin();
    const bilder = stelleBilderEin();
    const schritt = vi.fn();
    const stopp = zaehleHoch(0, 1000, schritt);
    bilder.bild(16);
    stopp();
    const anzahl = schritt.mock.calls.length;
    bilder.bild(16);
    expect(schritt.mock.calls.length).toBe(anzahl);
    expect(bilder.offen()).toBe(0);
  });

  it('gleicher Wert: kein Zählen, sofort der Wert', () => {
    stelleMedienEin();
    const schritt = vi.fn();
    zaehleHoch(5, 5, schritt);
    expect(schritt).toHaveBeenCalledExactlyOnceWith(5);
  });
});

describe('BW3 uebergang', () => {
  function stelleViewTransitionEin(verhalten: 'normal' | 'wirft' = 'normal') {
    const aufrufe = vi.fn((fn: () => void) => {
      if (verhalten === 'wirft') throw new DOMException('läuft schon', 'InvalidStateError');
      const erledigt = Promise.resolve().then(fn);
      return { updateCallbackDone: erledigt, finished: erledigt, ready: erledigt, skipTransition: () => undefined };
    });
    (document as { startViewTransition?: unknown }).startViewTransition = aufrufe;
    return aufrufe;
  }

  it('nutzt startViewTransition, wenn vorhanden und erlaubt; Änderung genau einmal', async () => {
    stelleMedienEin();
    const vt = stelleViewTransitionEin();
    const aenderung = vi.fn();
    await uebergang(aenderung);
    expect(vt).toHaveBeenCalledTimes(1);
    expect(aenderung).toHaveBeenCalledTimes(1);
  });

  it('ohne startViewTransition: Änderung direkt und genau einmal', async () => {
    stelleMedienEin();
    const aenderung = vi.fn();
    const ergebnis = uebergang(aenderung);
    expect(aenderung).toHaveBeenCalledTimes(1);
    await ergebnis;
    expect(aenderung).toHaveBeenCalledTimes(1);
  });

  it('ohne Bewegung: kein startViewTransition, Änderung direkt', async () => {
    stelleMedienEin({ wenigBewegung: true });
    const vt = stelleViewTransitionEin();
    const aenderung = vi.fn();
    await uebergang(aenderung);
    expect(vt).not.toHaveBeenCalled();
    expect(aenderung).toHaveBeenCalledTimes(1);
  });

  it('wirft startViewTransition, geschieht die Änderung trotzdem genau einmal', async () => {
    stelleMedienEin();
    stelleViewTransitionEin('wirft');
    const aenderung = vi.fn();
    await uebergang(aenderung);
    expect(aenderung).toHaveBeenCalledTimes(1);
  });
});

describe('BW4 haptik', () => {
  it('ruft navigator.vibrate mit 12 ms beim Speichern und [12, 60, 12] beim Abschließen', () => {
    stelleMedienEin();
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, vibrate });
    haptik('speichern');
    haptik('abschliessen');
    expect(vibrate).toHaveBeenNthCalledWith(1, 12);
    expect(vibrate).toHaveBeenNthCalledWith(2, [12, 60, 12]);
  });

  it('vibriert nicht, wenn Bewegung reduziert ist', () => {
    stelleMedienEin();
    reduziere(true);
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, vibrate });
    haptik('speichern');
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('ohne navigator.vibrate (iPhone) passiert nichts', () => {
    stelleMedienEin();
    vi.stubGlobal('navigator', { userAgent: 'iPhone' });
    expect(() => haptik('speichern')).not.toThrow();
  });
});
