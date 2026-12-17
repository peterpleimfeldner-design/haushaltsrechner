import { cleanup, render, screen } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { Logo } from '../../src/avatare/index';

afterEach(cleanup);

const LOGO_SVG = readFileSync(
  join(resolve(dirname(fileURLToPath(import.meta.url)), '../..'), 'logo', 'logo.svg'),
  'utf8',
);

describe('Baustein Logo', () => {
  it('zeigt das App-Zeichen mit Namen für Vorleseprogramme', () => {
    render(<Logo />);
    const svg = screen.getByRole('img', { name: 'Haushaltsrechner' });
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.getAttribute('width')).toBe('48');
  });

  it('nimmt die Personenfarben des aktiven Themes', () => {
    const { container } = render(<Logo groesse={96} />);
    const farben = [...container.querySelectorAll('path')].map((p) => p.getAttribute('fill'));
    expect(farben).toEqual(['var(--a)', 'var(--b)']);
    expect(container.querySelector('svg')?.getAttribute('height')).toBe('96');
  });

  it('hat dieselbe Form wie app/logo/logo.svg', () => {
    const { container } = render(<Logo />);
    const imBaustein = [...container.querySelectorAll('path')].map((p) => p.getAttribute('d'));
    const inDatei = [...LOGO_SVG.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
    expect(imBaustein).toEqual(inDatei);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(LOGO_SVG.match(/viewBox="([^"]+)"/)?.[1]);
  });

  it('kann als Schmuck neben einem sichtbaren Namen stehen', () => {
    const { container } = render(<Logo schmuck />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('role')).toBeNull();
  });
});
