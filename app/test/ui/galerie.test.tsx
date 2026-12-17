/** Galerie: alle Bausteine in allen Zuständen, Umschalter für Theme, Modus und Bewegung. */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import GalerieSeite from '../../src/seiten/galerie/index';
import { BAUSTEINE } from '../../src/seiten/galerie/liste';

afterEach(() => {
  cleanup();
  const html = document.documentElement;
  delete html.dataset.thema;
  delete html.dataset.modus;
  delete html.dataset.bewegung;
});

/** Alle Bausteine aus Teil 3, 3.7 ohne `Avatar` und `Logo` (die baut 1J). */
const ERWARTET = [
  'Knopf',
  'Auswahl',
  'PersonWahl',
  'Betragsfeld',
  'Ziffernblock',
  'Vorschlagsliste',
  'Schnellvorlagen',
  'ZahlungsartWahl',
  'Teilungsbalken',
  'TeilungWahl',
  'Seilzug',
  'Fortschrittsbalken',
  'Zaehler',
  'Blatt',
  'Zeile',
  'ZeitraumWahl',
  'FilterBlatt',
  'FilterLeiste',
  'Hinweis',
  'Band',
  'Leer',
  'Gerippe',
  'Navigation',
  'Balkendiagramm',
  'Stapeldiagramm',
  'Rangbalken',
  'Vergleichszeile',
  'Sprechblase',
  'Scheinwerfer',
  'ThemaVorschau',
  'HilfeKnopf',
  'Symbol',
];

describe('Galerie', () => {
  it('führt jeden Baustein genau einmal', () => {
    expect([...BAUSTEINE].sort()).toEqual([...ERWARTET].sort());
  });

  it('zeigt jeden Baustein als eigenen Abschnitt mit Überschrift', () => {
    render(<GalerieSeite params={{}} />);
    for (const name of ERWARTET) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy();
    }
  });

  it('Umschalter für Theme, Modus und Bewegung setzen die Attribute am <html>', () => {
    render(<GalerieSeite params={{}} />);
    const html = document.documentElement;
    fireEvent.change(screen.getByLabelText('Aussehen'), { target: { value: 'kobalt' } });
    expect(html.dataset.thema).toBe('kobalt');
    fireEvent.click(screen.getByRole('button', { name: 'Dunkel' }));
    expect(html.dataset.modus).toBe('dunkel');
    fireEvent.click(screen.getByRole('button', { name: 'Bewegung aus' }));
    expect(html.dataset.bewegung).toBe('aus');
    fireEvent.click(screen.getByRole('button', { name: 'Bewegung an' }));
    expect(html.dataset.bewegung).toBe('an');
  });

  it('räumt beim Verlassen die Attribute wieder auf', () => {
    const html = document.documentElement;
    html.dataset.thema = 'enzian';
    html.dataset.modus = 'hell';
    const { unmount } = render(<GalerieSeite params={{}} />);
    fireEvent.change(screen.getByLabelText('Aussehen'), { target: { value: 'petrol' } });
    unmount();
    expect(html.dataset.thema).toBe('enzian');
    expect(html.dataset.modus).toBe('hell');
  });
});
