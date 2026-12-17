/** U13 Blatt: Fokusfalle, Zurück-Taste schließt, Fokus kehrt zurück; Zustände offen und schließend. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Blatt } from '../../src/ui/Blatt';
import { setzeBewegung } from './hilfen';

afterEach(() => {
  cleanup();
  setzeBewegung(null);
  vi.useRealTimers();
});

function Probe(props: { onSchliessen?: () => void; hoehe?: 'voll' | 'inhalt' }) {
  const [offen, setzeOffen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setzeOffen(true)}>
        Öffnen
      </button>
      <Blatt
        offen={offen}
        titel="Filter"
        hoehe={props.hoehe}
        onSchliessen={() => {
          props.onSchliessen?.();
          setzeOffen(false);
        }}
        fuss={<button type="button">Zeigen</button>}
      >
        <input aria-label="Händler" />
      </Blatt>
    </div>
  );
}

describe('U13 Blatt', () => {
  it('ist ein Dialog mit Titel und setzt den Fokus hinein', () => {
    setzeBewegung('aus');
    render(<Probe />);
    fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
    const dialog = screen.getByRole('dialog', { name: 'Filter' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('Fokusfalle: Tab am Ende springt an den Anfang, Umschalt+Tab zurück', () => {
    setzeBewegung('aus');
    render(<Probe />);
    fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
    const dialog = screen.getByRole('dialog');
    const erstes = screen.getByRole('button', { name: 'Schließen' });
    const letztes = screen.getByRole('button', { name: 'Zeigen' });
    letztes.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(erstes);
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(letztes);
  });

  it('Zurück-Taste (popstate) schließt das Blatt, die App bleibt', () => {
    setzeBewegung('aus');
    const onSchliessen = vi.fn();
    render(<Probe onSchliessen={onSchliessen} />);
    fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
    expect(history.state?.blatt).toBeTruthy();
    fireEvent(window, new PopStateEvent('popstate', { state: null }));
    expect(onSchliessen).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Escape und „Schließen“ schließen, der Fokus kehrt zum Auslöser zurück', () => {
    setzeBewegung('aus');
    const onSchliessen = vi.fn();
    render(<Probe onSchliessen={onSchliessen} />);
    const ausloeser = screen.getByRole('button', { name: 'Öffnen' });
    ausloeser.focus();
    fireEvent.click(ausloeser);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onSchliessen).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(ausloeser);

    fireEvent.click(ausloeser);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(onSchliessen).toHaveBeenCalledTimes(2);
  });

  it('Wischen nach unten am Griff schließt', () => {
    setzeBewegung('aus');
    const onSchliessen = vi.fn();
    render(<Probe onSchliessen={onSchliessen} />);
    fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
    const griff = document.querySelector('.blatt-griff')!;
    fireEvent.pointerDown(griff, { clientY: 100 });
    fireEvent.pointerMove(griff, { clientY: 250 });
    fireEvent.pointerUp(griff, { clientY: 250 });
    expect(onSchliessen).toHaveBeenCalledTimes(1);
  });

  it('mit Bewegung bleibt es kurz im Zustand „schließend“', () => {
    vi.useFakeTimers();
    render(<Probe hoehe="voll" />);
    fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.dataset.zustand).toBe('offen');
    expect(dialog.dataset.hoehe).toBe('voll');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(dialog.dataset.zustand).toBe('schliessend');
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
