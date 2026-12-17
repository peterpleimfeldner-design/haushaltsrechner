/** U19 Vorschlagsliste (Händler, Notiz, Anlass) auf Baustein-Ebene, dazu Schnellvorlagen. */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Schnellvorlagen } from '../../src/ui/Schnellvorlagen';
import { Vorschlagsliste } from '../../src/ui/Vorschlagsliste';

afterEach(cleanup);

const ALLE = ['Billa', 'Bäckerei Brandl', 'BIPA', 'Bauhaus', 'Baumax', 'Bio-Laden', 'Hofer'];

/** Feld mit Vorschlägen; die Auswahl der Vorschläge macht in der App die Vorschlags-Engine. */
function Feld({ name }: { name: string }) {
  const [wert, setzeWert] = useState('');
  const passend = ALLE.filter((v) => v.toLowerCase().startsWith(wert.toLowerCase()));
  return (
    <div>
      <input aria-label={name} value={wert} onInput={(e) => setzeWert(e.currentTarget.value)} />
      <Vorschlagsliste beschriftung={`Vorschläge für ${name}`} anfang={wert} vorschlaege={passend} onWahl={setzeWert} />
    </div>
  );
}

describe('U19 Vorschlagsliste', () => {
  for (const name of ['Händler', 'Notiz', 'Anlass']) {
    it(`${name}: erscheint ab dem ersten Zeichen, Antippen übernimmt`, () => {
      render(<Feld name={name} />);
      expect(screen.queryByRole('group', { name: `Vorschläge für ${name}` })).toBeNull();
      const feld = screen.getByLabelText(name) as HTMLInputElement;
      fireEvent.input(feld, { target: { value: 'b' } });
      const gruppe = screen.getByRole('group', { name: `Vorschläge für ${name}` });
      expect(gruppe.querySelectorAll('button')).toHaveLength(5);
      fireEvent.click(screen.getByRole('button', { name: 'Bäckerei Brandl' }));
      expect(feld.value).toBe('Bäckerei Brandl');
    });
  }

  it('der getippte Anfang ist im Vorschlag fett', () => {
    render(<Vorschlagsliste beschriftung="Vorschläge" anfang="bä" vorschlaege={['Bäckerei Brandl']} onWahl={() => {}} />);
    const knopf = screen.getByRole('button', { name: 'Bäckerei Brandl' });
    expect(knopf.querySelector('b')?.textContent).toBe('Bä');
  });

  it('ohne Vorschläge verschwindet die Zeile', () => {
    render(<Vorschlagsliste beschriftung="Vorschläge" anfang="x" vorschlaege={[]} onWahl={() => {}} />);
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('Pfeiltasten wandern durch die Vorschläge', () => {
    render(<Vorschlagsliste beschriftung="Vorschläge" anfang="b" vorschlaege={['Billa', 'BIPA']} onWahl={() => {}} />);
    const billa = screen.getByRole('button', { name: 'Billa' });
    billa.focus();
    fireEvent.keyDown(billa, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'BIPA' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement).toBe(billa);
  });
});

describe('Schnellvorlagen', () => {
  it('bis zu 4 Chips mit dem Text der Vorlage (auch mit üblichem Betrag)', () => {
    const onWahl = vi.fn();
    const vorlagen = [
      { schluessel: 'billa', text: 'Billa' },
      { schluessel: 'baeckerei', text: 'Bäckerei 4,80 €' },
      { schluessel: 'dm', text: 'dm' },
      { schluessel: 'omv', text: 'OMV' },
      { schluessel: 'hofer', text: 'Hofer' },
    ];
    render(<Schnellvorlagen vorlagen={vorlagen} onWahl={onWahl} />);
    const gruppe = screen.getByRole('group', { name: 'Schnellvorlagen' });
    expect(gruppe.querySelectorAll('button')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Bäckerei 4,80 €' }));
    expect(onWahl).toHaveBeenCalledWith(vorlagen[1]);
  });

  it('fehlt, solange es keine Vorlage gibt', () => {
    render(<Schnellvorlagen vorlagen={[]} onWahl={() => {}} />);
    expect(screen.queryByRole('group')).toBeNull();
  });
});
