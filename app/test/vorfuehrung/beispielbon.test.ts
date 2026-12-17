/** Gezeichneter Beispielbon für den Foto-Schritt der Tour (Teil 3, 3.11). */
import { describe, expect, it } from 'vitest';
import { BEISPIELBON } from '../../src/vorfuehrung/beispieldaten';
import { beispielbonDatei, beispielbonSvg } from '../../src/vorfuehrung/beispielbon';

describe('Beispielbon', () => {
  it('ist gültiges SVG mit Händler, Betrag und Datum', () => {
    const svg = beispielbonSvg('2026-12-17');
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const wurzel = doc.documentElement;
    expect(wurzel.tagName.toLowerCase()).toBe('svg');
    expect(wurzel.getAttribute('viewBox')).toMatch(/^0 0 \d+ \d+$/);
    expect(wurzel.getAttribute('role')).toBe('img');
    const text = wurzel.textContent ?? '';
    expect(text).toContain('BILLA');
    expect(text).toContain('23,45');
    expect(text).toContain('17.12.2026');
    expect(BEISPIELBON).toEqual({ haendler: 'Billa', betrag_cent: 2345, kategorie_id: 'lebensmittel' });
  });

  it('die Posten ergeben zusammen die Summe', () => {
    const svg = beispielbonSvg('2026-12-17');
    const posten = [...svg.matchAll(/data-posten-cent="(\d+)"/g)].map((t) => Number(t[1]));
    expect(posten.length).toBeGreaterThanOrEqual(4);
    expect(posten.reduce((s, x) => s + x, 0)).toBe(2345);
  });

  it('gleiche Zeichnung bei gleichem Datum, enthält keine Schrift aus dem Netz und kein Skript', () => {
    expect(beispielbonSvg('2026-12-17')).toBe(beispielbonSvg('2026-12-17'));
    expect(beispielbonSvg('2026-12-17')).not.toMatch(/<script|https?:\/\/(?!www\.w3\.org)/i);
  });

  it('als Datei für die Belegauslesung', async () => {
    const datei = beispielbonDatei('2026-12-17');
    expect(datei.type).toBe('image/svg+xml');
    expect(await datei.text()).toBe(beispielbonSvg('2026-12-17'));
  });
});
