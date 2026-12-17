/** U3 Teilungsbalken, dazu TeilungWahl, PersonWahl, Seilzug und Fortschrittsbalken. */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Fortschrittsbalken } from '../../src/ui/Fortschrittsbalken';
import { PersonWahl } from '../../src/ui/PersonWahl';
import { Seilzug } from '../../src/ui/Seilzug';
import { Teilungsbalken } from '../../src/ui/Teilungsbalken';
import { TeilungWahl, zeigeGewaehlt } from '../../src/ui/TeilungWahl';
import { NAMEN, setzeBewegung, text } from './hilfen';

afterEach(() => {
  cleanup();
  setzeBewegung(null);
});

describe('U3 Teilungsbalken', () => {
  it('hat einen Text für Vorleseprogramme mit beiden Beträgen', () => {
    render(<Teilungsbalken a_cent={782} b_cent={1563} namen={NAMEN} groesse="gross" />);
    const balken = screen.getByRole('img', { name: 'Peter 7,82 €, Sabine 15,63 €' });
    expect(balken.dataset.groesse).toBe('gross');
    expect(text(balken.parentElement!.querySelector('.teilung-betraege'))).toContain('Peter 7,82 €');
  });

  it('Breiten im Verhältnis, mit Lücke zwischen den Teilen', () => {
    render(<Teilungsbalken a_cent={100} b_cent={300} namen={NAMEN} groesse="zeile" />);
    const balken = screen.getByRole('img');
    const a = balken.querySelector<HTMLElement>('.teil-a')!;
    expect(a.style.getPropertyValue('--anteil')).toBe('25%');
    expect(balken.dataset.luecke).toBe('ja');
  });

  it('1:0 zeigt nur die Farbe von A, ohne Lücke', () => {
    render(<Teilungsbalken a_cent={2340} b_cent={0} namen={NAMEN} groesse="zeile" />);
    const balken = screen.getByRole('img', { name: 'Peter 23,40 €, Sabine 0,00 €' });
    expect(balken.querySelector('.teil-a')).not.toBeNull();
    expect(balken.querySelector('.teil-b')).toBeNull();
    expect(balken.dataset.luecke).toBe('nein');
  });

  it('0:1 zeigt nur die Farbe von B', () => {
    render(<Teilungsbalken a_cent={0} b_cent={2340} namen={NAMEN} groesse="gross" />);
    const balken = screen.getByRole('img');
    expect(balken.querySelector('.teil-a')).toBeNull();
    expect(balken.querySelector('.teil-b')).not.toBeNull();
  });

  it('Gutschrift: Beträge mit Minus, Breiten nach Betrag ohne Vorzeichen', () => {
    render(<Teilungsbalken a_cent={-500} b_cent={-500} namen={NAMEN} groesse="zeile" />);
    const balken = screen.getByRole('img', { name: 'Peter −5,00 €, Sabine −5,00 €' });
    expect(balken.querySelector<HTMLElement>('.teil-a')!.style.getPropertyValue('--anteil')).toBe('50%');
  });

  it('Aufbau (M2) nur mit Bewegung', () => {
    const { rerender } = render(<Teilungsbalken a_cent={1} b_cent={1} namen={NAMEN} groesse="gross" aufbauen />);
    expect(screen.getByRole('img').dataset.aufbau).toBe('ja');
    setzeBewegung('aus');
    cleanup();
    render(<Teilungsbalken a_cent={1} b_cent={1} namen={NAMEN} groesse="gross" aufbauen />);
    expect(screen.getByRole('img').dataset.aufbau).toBe('nein');
    void rerender;
  });
});

describe('TeilungWahl', () => {
  it('zeigt die Schnellknöpfe mit Namen und meldet die Wahl', () => {
    const onWahl = vi.fn();
    render(
      <TeilungWahl namen={NAMEN} betrag_cent={2340} teilung={{ teil_art: 'V', teil_a: 1, teil_b: 1 }} anteile={{ a: 1170, b: 1170 }} onWahl={onWahl} />,
    );
    const gruppe = screen.getByRole('group', { name: 'Teilung' });
    expect(screen.getByRole('button', { name: 'Halbe-halbe' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'nur Sabine' }));
    expect(onWahl).toHaveBeenCalledWith({ teil_art: 'V', teil_a: 0, teil_b: 1 });
    expect(gruppe.querySelector('[role="img"]')?.getAttribute('aria-label')?.replace(/\u00a0/g, ' ')).toBe('Peter 11,70 €, Sabine 11,70 €');
  });

  it('eigener Wert in Prozent und als Betrag', () => {
    const onWahl = vi.fn();
    render(
      <TeilungWahl namen={NAMEN} betrag_cent={2000} teilung={{ teil_art: 'V', teil_a: 1, teil_b: 1 }} anteile={{ a: 1000, b: 1000 }} onWahl={onWahl} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Eigener Wert' }));
    const prozent = screen.getByLabelText('Anteil von Peter in Prozent');
    fireEvent.input(prozent, { target: { value: '30' } });
    expect(onWahl).toHaveBeenLastCalledWith({ teil_art: 'V', teil_a: 30, teil_b: 70 });
    fireEvent.click(screen.getByRole('button', { name: 'Betrag' }));
    const betrag = screen.getByLabelText('Anteil von Peter in Euro');
    fireEvent.input(betrag, { target: { value: '5,50' } });
    expect(onWahl).toHaveBeenLastCalledWith({ teil_art: 'B', teil_a: 550, teil_b: 1450 });
  });

  it('eigener Wert ist hervorgehoben, wenn keine Schnellwahl passt', () => {
    render(
      <TeilungWahl namen={NAMEN} betrag_cent={1000} teilung={{ teil_art: 'V', teil_a: 3, teil_b: 7 }} anteile={{ a: 300, b: 700 }} onWahl={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Eigener Wert' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('PersonWahl', () => {
  it('zwei Hälften mit Namen, gewählte ist gedrückt', () => {
    const onWahl = vi.fn();
    render(<PersonWahl namen={NAMEN} gewaehlt="A" onWahl={onWahl} beschriftung="Bezahlt von" />);
    expect(screen.getByRole('group', { name: 'Bezahlt von' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Peter' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Sabine' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Sabine' }));
    expect(onWahl).toHaveBeenCalledWith('B');
  });

  it('Pfeiltasten wechseln den Fokus zwischen den Hälften', () => {
    render(<PersonWahl namen={NAMEN} gewaehlt={null} onWahl={() => {}} beschriftung="Bezahlt von" />);
    const peter = screen.getByRole('button', { name: 'Peter' });
    peter.focus();
    fireEvent.keyDown(peter, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sabine' }));
  });
});

describe('Seilzug', () => {
  const knoten = () => document.querySelector<HTMLElement>('.seilzug-knoten')!;

  it('quitt: Knoten auf der Marke', () => {
    render(<Seilzug auslenkung_promille={0} namen={NAMEN} />);
    expect(knoten().style.getPropertyValue('--stelle')).toBe('50%');
    expect(document.querySelector('.seilzug')!.getAttribute('data-zustand')).toBe('quitt');
  });

  it('A vorne: Knoten wandert nach rechts (50 % + Auslenkung / 20)', () => {
    render(<Seilzug auslenkung_promille={306} namen={NAMEN} />);
    expect(knoten().style.getPropertyValue('--stelle')).toBe('65.3%');
    expect(document.querySelector('.seilzug')!.getAttribute('data-zustand')).toBe('a-vorne');
  });

  it('B vorne und voll ausgelenkt, Werte außerhalb werden begrenzt', () => {
    render(<Seilzug auslenkung_promille={-1500} namen={NAMEN} />);
    expect(knoten().style.getPropertyValue('--stelle')).toBe('0%');
    expect(document.querySelector('.seilzug')!.getAttribute('data-zustand')).toBe('b-vorne-voll');
  });

  it('ist für Vorleseprogramme stumm (der Satz steht daneben)', () => {
    render(<Seilzug auslenkung_promille={100} namen={NAMEN} />);
    expect(document.querySelector('.seilzug')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('ohne Bewegung sofort am Ziel (keine Gleitbewegung)', () => {
    setzeBewegung('aus');
    render(<Seilzug auslenkung_promille={100} namen={NAMEN} />);
    expect(document.querySelector('.seilzug')!.getAttribute('data-animiert')).toBe('nein');
  });
});

describe('Fortschrittsbalken', () => {
  it('leer, teilweise, erreicht', () => {
    const { rerender } = render(<Fortschrittsbalken wert={0} ziel={10000} beschriftung="Urlaub" />);
    const balken = screen.getByRole('progressbar', { name: 'Urlaub' });
    expect(balken.dataset.zustand).toBe('leer');
    rerender(<Fortschrittsbalken wert={4000} ziel={10000} beschriftung="Urlaub" />);
    expect(balken.dataset.zustand).toBe('teilweise');
    expect(balken.getAttribute('aria-valuetext')?.replace(/\u00a0/g, ' ')).toBe('40,00 € von 100,00 €');
    rerender(<Fortschrittsbalken wert={12000} ziel={10000} beschriftung="Urlaub" />);
    expect(balken.dataset.zustand).toBe('erreicht');
  });

  it('mit zwei Beiträgen in den Personenfarben', () => {
    render(<Fortschrittsbalken wert={3000} ziel={10000} beitraege={{ a: 1000, b: 2000 }} namen={NAMEN} beschriftung="Team-Ziel" />);
    const balken = screen.getByRole('progressbar', { name: 'Team-Ziel' });
    expect(balken.querySelector<HTMLElement>('.fortschritt-a')!.style.getPropertyValue('--anteil')).toBe('10%');
    expect(balken.querySelector<HTMLElement>('.fortschritt-b')!.style.getPropertyValue('--anteil')).toBe('20%');
    expect(balken.getAttribute('aria-valuetext')?.replace(/\u00a0/g, ' ')).toBe('30,00 € von 100,00 €; Peter 10,00 €, Sabine 20,00 €');
  });
});

describe('Feinschliff: gewählter Teilungs-Chip im Bild', () => {
  const rechteck = (left: number, right: number) => ({ left, right, top: 0, bottom: 40, x: left, y: 0, width: right - left, height: 40, toJSON: () => ({}) }) as DOMRect;

  it('rollt die Chip-Reihe waagrecht, bis der gewählte Chip ganz sichtbar ist', () => {
    render(<TeilungWahl namen={NAMEN} betrag_cent={1000} teilung={{ teil_art: 'V', teil_a: 0, teil_b: 1 }} anteile={{ a: 0, b: 1000 }} onWahl={() => undefined} />);
    const reihe = screen.getByRole('group', { name: 'Schnellwahl der Teilung' });
    const chip = reihe.querySelector<HTMLElement>('[aria-pressed="true"]')!;
    expect(chip).toBeTruthy();
    reihe.getBoundingClientRect = () => rechteck(0, 335);
    chip.getBoundingClientRect = () => rechteck(300, 420);
    reihe.scrollLeft = 0;
    zeigeGewaehlt(reihe);
    expect(reihe.scrollLeft).toBe(85);
    chip.getBoundingClientRect = () => rechteck(-50, 70);
    zeigeGewaehlt(reihe);
    expect(reihe.scrollLeft).toBe(35);
  });
});
