/**
 * TH2 `thema/`: setzt `data-thema`, `data-modus` und `theme-color`; „Wie das Handy“ folgt `matchMedia`,
 * auch bei einer Änderung, während die App offen ist.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { leseEinstellungen } from '../../src/einstellungen/index';
import { EINSTELLUNGEN_SCHLUESSEL } from '../../src/einstellungen/typen';
import { THEMA_INFO, setzeAussehen, starteThema, wendeThemaAn, wirksamerModus } from '../../src/thema/index';
import { stelleMedienEin } from './hilfen';
import { MODI, THEMEN, fassung } from './themen-css';

const html = document.documentElement;

function meta(): HTMLMetaElement | null {
  return document.head.querySelector('meta[name="theme-color"]');
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="#000000">';
  // Die Grundfarben der Theme-Dateien als Stil einsetzen, damit `theme-color` sie lesen kann.
  const regeln = THEMEN.flatMap((t) =>
    MODI.map((m) => `[data-thema='${t}'][data-modus='${m}'] { --grund: ${fassung(t, m)['--grund']}; }`),
  ).join('\n');
  const stil = document.createElement('style');
  stil.textContent = regeln;
  document.head.append(stil);
  for (const a of ['data-thema', 'data-modus', 'data-bewegung']) html.removeAttribute(a);
});

afterEach(() => {
  wendeThemaAn('enzian', 'hell');
  vi.unstubAllGlobals();
});

describe('TH2 thema', () => {
  it('wirksamerModus löst „system“ über prefers-color-scheme auf', () => {
    const medien = stelleMedienEin({ dunkel: true });
    expect(wirksamerModus('system')).toBe('dunkel');
    medien.setze('dunkel', false);
    expect(wirksamerModus('system')).toBe('hell');
    expect(wirksamerModus('hell')).toBe('hell');
    expect(wirksamerModus('dunkel')).toBe('dunkel');
  });

  it('setzt data-thema, data-modus und theme-color (= --grund)', () => {
    stelleMedienEin();
    wendeThemaAn('petrol', 'dunkel');
    expect(html.getAttribute('data-thema')).toBe('petrol');
    expect(html.getAttribute('data-modus')).toBe('dunkel');
    expect(meta()?.content.toLowerCase()).toBe(fassung('petrol', 'dunkel')['--grund']?.toLowerCase());
  });

  it('legt das Meta-Tag theme-color an, wenn es fehlt', () => {
    stelleMedienEin();
    meta()?.remove();
    wendeThemaAn('kobalt', 'hell');
    expect(meta()?.content.toLowerCase()).toBe(fassung('kobalt', 'hell')['--grund']?.toLowerCase());
  });

  it('„Wie das Handy“ folgt einer Änderung, während die App offen ist', () => {
    const medien = stelleMedienEin({ dunkel: false });
    wendeThemaAn('schiefer', 'system');
    expect(html.getAttribute('data-modus')).toBe('hell');
    medien.setze('dunkel', true);
    expect(html.getAttribute('data-modus')).toBe('dunkel');
    expect(meta()?.content.toLowerCase()).toBe(fassung('schiefer', 'dunkel')['--grund']?.toLowerCase());
  });

  it('fester Modus hört nicht mehr auf das Handy', () => {
    const medien = stelleMedienEin({ dunkel: false });
    wendeThemaAn('enzian', 'system');
    wendeThemaAn('enzian', 'hell');
    expect(medien.zuhoererAnzahl()).toBe(0);
    medien.setze('dunkel', true);
    expect(html.getAttribute('data-modus')).toBe('hell');
  });

  it('mehrfaches Anwenden mit „system“ hängt nur einen Zuhörer an', () => {
    const medien = stelleMedienEin();
    wendeThemaAn('enzian', 'system');
    wendeThemaAn('petrol', 'system');
    expect(medien.zuhoererAnzahl()).toBe(1);
    medien.setze('dunkel', true);
    expect(html.getAttribute('data-thema')).toBe('petrol');
    expect(html.getAttribute('data-modus')).toBe('dunkel');
  });

  it('ohne matchMedia gilt „system“ als hell', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(wirksamerModus('system')).toBe('hell');
    expect(() => wendeThemaAn('enzian', 'system')).not.toThrow();
  });

  it('starteThema wendet die gespeicherten Einstellungen an, auch Bewegung', () => {
    stelleMedienEin();
    localStorage.setItem(
      EINSTELLUNGEN_SCHLUESSEL,
      JSON.stringify({ thema: 'kobalt', modus: 'dunkel', bewegung_reduzieren: true }),
    );
    const stopp = starteThema();
    expect(html.getAttribute('data-thema')).toBe('kobalt');
    expect(html.getAttribute('data-modus')).toBe('dunkel');
    expect(html.getAttribute('data-bewegung')).toBe('aus');
    stopp();
  });

  it('setzeAussehen schreibt die Einstellungen und wechselt sofort', async () => {
    stelleMedienEin();
    const stopp = starteThema();
    await setzeAussehen({ thema: 'schiefer', modus: 'dunkel' });
    expect(leseEinstellungen().thema).toBe('schiefer');
    expect(leseEinstellungen().modus).toBe('dunkel');
    expect(html.getAttribute('data-thema')).toBe('schiefer');
    expect(html.getAttribute('data-modus')).toBe('dunkel');
    await setzeAussehen({ bewegung_reduzieren: true });
    expect(html.getAttribute('data-bewegung')).toBe('aus');
    stopp();
  });

  it('jedes Theme hat einen Namen und einen Satz zur Idee', () => {
    for (const t of THEMEN) {
      expect(THEMA_INFO[t].name.length).toBeGreaterThan(3);
      expect(THEMA_INFO[t].satz).toMatch(/\.$/);
    }
    expect(THEMA_INFO.enzian.name).toBe('Enzian und Marille');
  });
});
