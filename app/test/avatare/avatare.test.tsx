import { AVATARE } from '@haushalt/shared/typen';
import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { AVATAR_NAMEN, AVATAR_ZEICHEN, Avatar, initialen } from '../../src/avatare/index';

afterEach(cleanup);

/** Erlaubte Formen in einem Avatar-Zeichen (Teil 3, 3.15: nur gefüllte Flächen). */
const FORMEN = ['path', 'rect', 'circle', 'ellipse', 'polygon'];

/** Alle Zahlen aus einer Pfadangabe (Koordinaten und Längen). */
function zahlen(text: string): number[] {
  return (text.match(/-?\d*\.?\d+/g) ?? []).map(Number);
}

describe('AV1 die zehn Avatare', () => {
  it('es gibt genau die zehn Zeichen aus dem Vertrag, jedes mit deutschem Namen', () => {
    expect(Object.keys(AVATAR_ZEICHEN).sort()).toEqual([...AVATARE].sort());
    expect(Object.keys(AVATAR_NAMEN).sort()).toEqual([...AVATARE].sort());
    expect(AVATAR_NAMEN.enzian).toBe('Enzianblüte');
    for (const name of Object.values(AVATAR_NAMEN)) expect(name.length).toBeGreaterThan(2);
  });

  for (const kennung of AVATARE) {
    describe(kennung, () => {
      function zeichne(): SVGSVGElement {
        const Zeichen = AVATAR_ZEICHEN[kennung];
        const { container } = render(<Zeichen />);
        const svg = container.querySelector('svg');
        expect(svg).not.toBeNull();
        return svg as SVGSVGElement;
      }

      it('ist ein SVG im Raster 48 und nimmt die Farbe über currentColor', () => {
        const svg = zeichne();
        expect(svg.getAttribute('viewBox')).toBe('0 0 48 48');
        expect(svg.getAttribute('fill')).toBe('currentColor');
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      });

      it('besteht nur aus ein bis drei gefüllten Formen ohne Strich und ohne feste Farbe', () => {
        const svg = zeichne();
        const kinder = [...svg.querySelectorAll('*')];
        expect(kinder.length).toBeGreaterThanOrEqual(1);
        expect(kinder.length).toBeLessThanOrEqual(3);
        for (const el of [svg, ...kinder]) {
          if (el !== svg) expect(FORMEN).toContain(el.tagName.toLowerCase());
          expect(el.getAttribute('stroke')).toBeNull();
          expect(el.getAttribute('style')).toBeNull();
          const fill = el.getAttribute('fill');
          if (fill !== null) expect(fill).toBe('currentColor');
        }
      });

      it('enthält keinen Text, keine Bilder und keine Verweise', () => {
        const svg = zeichne();
        expect(svg.textContent?.trim()).toBe('');
        expect(svg.outerHTML).not.toMatch(/<(text|image|foreignObject|use|style)\b/i);
        expect(svg.outerHTML).not.toMatch(/href|url\(/i);
      });

      it('bleibt mit allen Koordinaten im Raster 0 bis 48', () => {
        const svg = zeichne();
        for (const el of svg.querySelectorAll('*')) {
          const werte: number[] = [];
          for (const name of ['x', 'y', 'cx', 'cy', 'width', 'height', 'r', 'rx', 'ry']) {
            const w = el.getAttribute(name);
            if (w !== null) werte.push(Number(w));
          }
          for (const name of ['d', 'points']) {
            const w = el.getAttribute(name);
            if (w !== null) werte.push(...zahlen(w).map(Math.abs));
          }
          for (const w of werte) {
            expect(Number.isFinite(w)).toBe(true);
            expect(w).toBeGreaterThanOrEqual(0);
            expect(w).toBeLessThanOrEqual(48);
          }
        }
      });
    });
  }
});

describe('AV2 Baustein Avatar', () => {
  it('zeigt als Standard die Initialen und trägt den Namen für Vorleseprogramme', () => {
    render(<Avatar person="A" name="Peter" />);
    const bild = screen.getByRole('img', { name: 'Peter' });
    expect(bild.textContent).toBe('P');
    expect(bild.querySelector('svg')).toBeNull();
  });

  it('zeigt bei „initialen“ und bei unbekannter Kennung die Initialen', () => {
    render(
      <>
        <Avatar person="A" name="Peter" kennung="initialen" />
        <Avatar person="B" name="Sabine" kennung="einhorn" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Peter' }).textContent).toBe('P');
    expect(screen.getByRole('img', { name: 'Sabine' }).textContent).toBe('S');
  });

  it('zeigt bei bekannter Kennung das Zeichen und weiterhin den Namen', () => {
    render(<Avatar person="B" name="Sabine" kennung="berg" />);
    const bild = screen.getByRole('img', { name: 'Sabine' });
    expect(bild.textContent).toBe('');
    const svg = bild.querySelector('svg');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 48 48');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
  });

  it('nimmt die Personenfarbe des Themes', () => {
    render(
      <>
        <Avatar person="A" name="Peter" />
        <Avatar person="B" name="Sabine" kennung="sonne" />
      </>,
    );
    const a = screen.getByRole('img', { name: 'Peter' });
    const b = screen.getByRole('img', { name: 'Sabine' });
    expect(a.getAttribute('style')).toMatch(/background:\s*var\(--a\)/);
    expect(a.getAttribute('style')).toMatch(/color:\s*var\(--auf-a\)/);
    expect(b.getAttribute('style')).toMatch(/background:\s*var\(--b\)/);
    expect(b.getAttribute('style')).toMatch(/color:\s*var\(--auf-b\)/);
  });

  it('kennt die Größen 24, 40 und 72, Standard 40', () => {
    render(
      <>
        <Avatar person="A" name="Klein" groesse={24} />
        <Avatar person="A" name="Mittel" />
        <Avatar person="A" name="Groß" groesse={72} />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Klein' }).getAttribute('style')).toMatch(/width:\s*24px/);
    expect(screen.getByRole('img', { name: 'Mittel' }).getAttribute('style')).toMatch(/width:\s*40px/);
    expect(screen.getByRole('img', { name: 'Groß' }).getAttribute('style')).toMatch(/height:\s*72px/);
  });

  it('bildet Initialen aus dem ersten Buchstaben, auch mit Umlaut und Leerzeichen', () => {
    expect(initialen('Peter')).toBe('P');
    expect(initialen('  sabine ')).toBe('S');
    expect(initialen('Ömer')).toBe('Ö');
    expect(initialen('')).toBe('?');
  });
});
