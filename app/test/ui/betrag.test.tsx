/** U2 Betragsfeld und Ziffernblock (Teil 3, 3.7; Teil 2, 2.1). */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Betragsfeld } from '../../src/ui/Betragsfeld';
import { Ziffernblock } from '../../src/ui/Ziffernblock';
import { text } from './hilfen';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Eingabe(props: { start?: string; gutschrift?: boolean; fehler?: string }) {
  const [wert, setzeWert] = useState(props.start ?? '');
  return (
    <Betragsfeld
      text={wert}
      onText={setzeWert}
      gutschrift={props.gutschrift}
      fehler={props.fehler}
      vorschlaege={[{ cent: 2345 }]}
    />
  );
}

const anzeige = () => screen.getByRole('textbox', { name: 'Betrag' });
const taste = (name: string) => screen.getByRole('button', { name });

describe('U2 Betragsfeld und Ziffernblock', () => {
  it('leer zeigt 0,00 € ganz in Nebenfarbe', () => {
    render(<Eingabe />);
    expect(text(anzeige())).toBe('0,00 €');
    expect(anzeige().dataset.zustand).toBe('leer');
    expect(text(anzeige().querySelector('.betrag-rest'))).toBe('0,00');
  });

  it('„1“ „0“ zeigt 10,00 € mit grauen Nachkommastellen', () => {
    render(<Eingabe />);
    fireEvent.click(taste('1'));
    fireEvent.click(taste('0'));
    expect(text(anzeige())).toBe('10,00 €');
    expect(text(anzeige().querySelector('.betrag-rest'))).toBe(',00');
    expect(anzeige().dataset.zustand).toBe('teilweise');
  });

  it('„1“ „,“ „2“ zeigt 1,20 €', () => {
    render(<Eingabe />);
    fireEvent.click(taste('1'));
    fireEvent.click(taste('Komma'));
    fireEvent.click(taste('2'));
    expect(text(anzeige())).toBe('1,20 €');
    expect(text(anzeige().querySelector('.betrag-rest'))).toBe('0');
  });

  it('volle Eingabe ist gefüllt, Tausenderpunkt wird gesetzt', () => {
    render(<Eingabe start="12345,67" />);
    expect(text(anzeige())).toBe('12.345,67 €');
    expect(anzeige().dataset.zustand).toBe('gefuellt');
  });

  it('Komma-Taste ist gesperrt, sobald ein Komma steht', () => {
    render(<Eingabe />);
    expect((taste('Komma') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(taste('5'));
    fireEvent.click(taste('Komma'));
    expect((taste('Komma') as HTMLButtonElement).disabled).toBe(true);
  });

  it('kurzes Löschen entfernt ein Zeichen, langes Drücken leert das Feld', () => {
    vi.useFakeTimers();
    render(<Eingabe start="23,45" />);
    const loeschen = taste('Löschen');
    fireEvent.pointerDown(loeschen);
    fireEvent.pointerUp(loeschen);
    fireEvent.click(loeschen);
    expect(text(anzeige())).toBe('23,40 €');
    fireEvent.pointerDown(loeschen);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    fireEvent.pointerUp(loeschen);
    fireEvent.click(loeschen);
    expect(text(anzeige())).toBe('0,00 €');
  });

  it('angeschlossene Tastatur: Ziffern, Punkt und Komma als Komma, Rücktaste', () => {
    render(<Eingabe />);
    const feld = anzeige();
    fireEvent.keyDown(feld, { key: '7' });
    fireEvent.keyDown(feld, { key: '.' });
    fireEvent.keyDown(feld, { key: '5' });
    expect(text(feld)).toBe('7,50 €');
    fireEvent.keyDown(feld, { key: ',' });
    expect(text(feld)).toBe('7,50 €');
    fireEvent.keyDown(feld, { key: 'Backspace' });
    fireEvent.keyDown(feld, { key: 'Backspace' });
    fireEvent.keyDown(feld, { key: '3' });
    expect(text(feld)).toBe('73,00 €');
    fireEvent.keyDown(feld, { key: 'Delete' });
    expect(text(feld)).toBe('0,00 €');
  });

  it('Gutschrift zeigt ein Minus und den Zustand „gutschrift“', () => {
    render(<Eingabe start="4,8" gutschrift />);
    expect(text(anzeige())).toBe('−4,80 €');
    expect(anzeige().dataset.zustand).toBe('gutschrift');
  });

  it('Fehler wird angesagt und am Feld vermerkt', () => {
    render(<Eingabe fehler="Bitte einen Betrag eintippen." />);
    expect(anzeige().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('Bitte einen Betrag eintippen.');
  });

  it('Betragsvorschlag übernimmt den Betrag', () => {
    render(<Eingabe />);
    fireEvent.click(screen.getByRole('button', { name: '23,45 € übernehmen' }));
    expect(text(anzeige())).toBe('23,45 €');
  });
});

describe('Ziffernblock allein', () => {
  it('hat 12 Tasten in fester Reihenfolge und meldet jede Taste', () => {
    const onTaste = vi.fn();
    render(<Ziffernblock text="" onTaste={onTaste} />);
    const gruppe = screen.getByRole('group', { name: 'Ziffernblock' });
    const namen = Array.from(gruppe.querySelectorAll('.ziffer')).map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(namen).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Komma', '0', 'Löschen']);
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    expect(onTaste).toHaveBeenCalledWith('9');
  });

  it('ohne Vorschläge fehlt die Zeile „Schon einmal“', () => {
    render(<Ziffernblock text="" onTaste={() => {}} />);
    expect(screen.queryByText('Schon einmal:')).toBeNull();
  });
});
