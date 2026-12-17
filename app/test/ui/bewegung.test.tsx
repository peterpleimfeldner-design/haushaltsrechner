/** BW6: Knopf „bestätigt“, Teilungsbalken und Zaehler zeigen bei `data-bewegung="aus"` sofort den Endzustand. */
import { cleanup, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Knopf } from '../../src/ui/Knopf';
import { Teilungsbalken } from '../../src/ui/Teilungsbalken';
import { Zaehler } from '../../src/ui/Zaehler';
import { NAMEN, setzeBewegung, text } from './hilfen';

afterEach(() => {
  cleanup();
  setzeBewegung(null);
  vi.useRealTimers();
});

describe('BW6 Bausteine ohne Bewegung', () => {
  it('Knopf „bestätigt“: Häkchen sofort ganz gezeichnet', () => {
    setzeBewegung('aus');
    render(
      <Knopf art="haupt" zustand="bestaetigt">
        Speichern
      </Knopf>,
    );
    const knopf = screen.getByRole('button', { name: 'Speichern' });
    expect(knopf.dataset.zustand).toBe('bestaetigt');
    expect(knopf.querySelector('.knopf-haken')).not.toBeNull();
    expect(knopf.dataset.animiert).toBe('nein');
  });

  it('Knopf „bestätigt“ mit Bewegung zeichnet das Häkchen (M1)', () => {
    render(
      <Knopf art="haupt" zustand="bestaetigt">
        Speichern
      </Knopf>,
    );
    expect(screen.getByRole('button', { name: 'Speichern' }).dataset.animiert).toBe('ja');
  });

  it('Teilungsbalken: kein Aufbau, kein Gleiten', () => {
    setzeBewegung('aus');
    render(<Teilungsbalken a_cent={500} b_cent={1500} namen={NAMEN} groesse="gross" aufbauen />);
    const balken = screen.getByRole('img');
    expect(balken.dataset.aufbau).toBe('nein');
    expect(balken.dataset.animiert).toBe('nein');
  });

  it('Zaehler: sofort der Endwert', () => {
    setzeBewegung('aus');
    const { rerender } = render(<Zaehler cent={4354} />);
    rerender(<Zaehler cent={10791} />);
    const z = document.querySelector('.zaehler')!;
    expect(text(z.querySelector('.zaehler-sichtbar'))).toBe('107,91 €');
    expect(z.getAttribute('data-zustand')).toBe('ruhend');
  });

  it('Zaehler mit Bewegung: zählt und endet genau auf dem Zielwert; Vorleseprogramme hören nur den Endwert', async () => {
    const { rerender } = render(<Zaehler cent={4354} />);
    rerender(<Zaehler cent={10791} />);
    const z = document.querySelector('.zaehler')!;
    expect(z.getAttribute('data-zustand')).toBe('zaehlend');
    expect(text(z.querySelector('[aria-live]'))).toBe('107,91 €');
    expect(z.querySelector('.zaehler-sichtbar')!.getAttribute('aria-hidden')).toBe('true');
    await waitFor(() => expect(z.getAttribute('data-zustand')).toBe('ruhend'), { timeout: 2000 });
    expect(text(z.querySelector('.zaehler-sichtbar'))).toBe('107,91 €');
  });
});
