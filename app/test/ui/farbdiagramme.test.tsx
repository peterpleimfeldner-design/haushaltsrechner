/**
 * Farbige Diagramme der Auswertung: feste Farbe je Kategorie, Ringdiagramm, farbig geteilte Säulen,
 * Aufbau nur mit erlaubter Bewegung.
 */
import { START_KATEGORIEN, START_ZAHLUNGSARTEN } from '@haushalt/shared/typen';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Balkendiagramm } from '../../src/ui/Balkendiagramm';
import { FARBE_UEBRIGE, farbPlaetze, kategorieFarben, zahlungsartFarben } from '../../src/ui/kategorieFarben';
import { Rangbalken } from '../../src/ui/Rangbalken';
import { Ringdiagramm, anteilText, ringBoegen } from '../../src/ui/Ringdiagramm';
import { text } from './hilfen';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.bewegung;
});

const START = START_KATEGORIEN.map((k, i) => ({ id: k.id, reihenfolge: i }));

describe('Farbe je Kategorie', () => {
  it('jede Kategorie der Startliste hat eine eigene Farbe', () => {
    const farbe = kategorieFarben(START);
    const farben = START.map((k) => farbe(k.id));
    expect(new Set(farben).size).toBe(START.length);
    expect(farbe('lebensmittel')).toBe('var(--kat-1)');
    expect(farbe('restaurant')).toBe('var(--kat-8)');
  });

  it('die Farbe hängt an der Kategorie, nicht an Reihenfolge oder Rang', () => {
    const umgedreht = [...START].reverse().map((k, i) => ({ ...k, reihenfolge: i }));
    expect(kategorieFarben(umgedreht)('geschenke')).toBe(kategorieFarben(START)('geschenke'));
  });

  it('eigene Kategorien bekommen zuerst freie Plätze, unbekannte IDs die neutrale Farbe', () => {
    const eigene = [
      { id: 'lebensmittel', reihenfolge: 0 },
      { id: 'katze', reihenfolge: 20 },
      { id: 'auto', reihenfolge: 15 },
    ];
    const plaetze = farbPlaetze(eigene, { lebensmittel: 1 });
    expect([plaetze.get('lebensmittel'), plaetze.get('auto'), plaetze.get('katze')]).toEqual([1, 2, 3]);
    // Mehr als zwölf: danach reihum.
    const viele = Array.from({ length: 14 }, (_, i) => ({ id: `k${i}`, reihenfolge: i }));
    expect(farbPlaetze(viele, {}).get('k12')).toBe(1);
    expect(kategorieFarben(START)('gibt-es-nicht')).toBe(FARBE_UEBRIGE);
  });

  it('Zahlungsarten der Startliste haben verschiedene Farben', () => {
    const farbe = zahlungsartFarben(START_ZAHLUNGSARTEN.map((z, i) => ({ id: z.id, reihenfolge: i })));
    expect(new Set(START_ZAHLUNGSARTEN.map((z) => farbe(z.id))).size).toBe(START_ZAHLUNGSARTEN.length);
  });
});

const TEILE = [
  { schluessel: 'lebensmittel', name: 'Lebensmittel', betrag_cent: 41230, farbe: 'var(--kat-1)', onClick: vi.fn() },
  { schluessel: 'restaurant', name: 'Restaurant', betrag_cent: 18640, farbe: 'var(--kat-8)', onClick: vi.fn() },
  { schluessel: 'uebrige', name: 'Übrige', betrag_cent: 130, farbe: FARBE_UEBRIGE, sammel: true },
];

describe('Ringdiagramm', () => {
  it('Bögen ergeben zusammen den ganzen Ring, negative Beträge zählen nicht', () => {
    const b = ringBoegen([300, 100, -50]);
    expect(b.map((x) => x.laenge)).toEqual([75, 25, 0]);
    expect(b[1]!.start).toBe(75);
    expect(ringBoegen([0, 0]).every((x) => x.laenge === 0)).toBe(true);
  });

  it('Anteile in ganzen Prozent, Kleinstes als „< 1 %“', () => {
    expect(anteilText(1, 4)).toBe('25\u00a0%');
    expect(anteilText(1, 1000)).toBe('<\u00a01\u00a0%');
    expect(anteilText(0, 0)).toBe('0\u00a0%');
  });

  it('Legende mit Farbe, Betrag und Anteil; Antippen ruft die Kategorie auf, „Übrige“ ist nicht antippbar', () => {
    document.documentElement.dataset.bewegung = 'aus';
    render(<Ringdiagramm titel="Ausgaben nach Kategorie" spalte="Kategorie" teile={TEILE} mitte="21 Einträge" />);
    const liste = screen.getByRole('list', { name: 'Ausgaben nach Kategorie' });
    expect(text(liste)).toContain('Lebensmittel412,30 €69 %');
    fireEvent.click(within(liste).getByRole('button', { name: /^Restaurant: 186,40 €, 31 %$/ }));
    expect(TEILE[1]!.onClick).toHaveBeenCalled();
    expect(within(liste).getAllByRole('button')).toHaveLength(2);
    expect(document.querySelectorAll('.ring-teil')).toHaveLength(3);
    expect(text(document.querySelector('.ring-summe'))).toBe('600,00 €');
  });

  it('Tabelle: Kategorien im Körper, „Übrige“ und Summe unter dem Strich', () => {
    render(<Ringdiagramm titel="Ausgaben nach Kategorie" spalte="Kategorie" teile={TEILE} />);
    fireEvent.click(screen.getByRole('button', { name: 'Als Tabelle' }));
    const t = screen.getByRole('table', { name: 'Ausgaben nach Kategorie' });
    expect([...t.querySelectorAll('tbody tr')].map((r) => text(r))).toEqual(['Lebensmittel412,30 €', 'Restaurant186,40 €']);
    expect([...t.querySelectorAll('tfoot tr')].map((r) => text(r))).toEqual(['Übrige1,30 €', 'Summe600,00 €']);
  });

  it('ohne Bewegung kein Aufbau, mit Bewegung füllt sich der Ring', () => {
    document.documentElement.dataset.bewegung = 'aus';
    render(<Ringdiagramm titel="R" spalte="K" teile={TEILE} />);
    expect(document.querySelector('.ringdiagramm')!.getAttribute('data-aufbau')).toBe('nein');
    cleanup();
    delete document.documentElement.dataset.bewegung;
    render(<Ringdiagramm titel="R" spalte="K" teile={TEILE} />);
    expect(document.querySelector('.ringdiagramm')!.getAttribute('data-aufbau')).toBe('ja');
  });
});

describe('Farbige Säulen und Balken', () => {
  const SCHRITTE = [
    {
      schluessel: '2026-11',
      name: 'Nov',
      langname: 'November 2026',
      wert_cent: 500,
      teile: [
        { schluessel: 'lebensmittel', farbe: 'var(--kat-1)', wert_cent: 300 },
        { schluessel: 'restaurant', farbe: 'var(--kat-8)', wert_cent: 200 },
        { schluessel: 'leer', farbe: 'var(--kat-2)', wert_cent: 0 },
      ],
    },
    { schluessel: '2026-12', name: 'Dez', langname: 'Dezember 2026', wert_cent: -100, teile: [{ schluessel: 'x', farbe: 'red', wert_cent: -100 }] },
  ];

  it('Säule aus farbigen Teilen je Kategorie, Legende mit Farben; negative Säulen bleiben einfarbig', () => {
    render(<Balkendiagramm titel="Ausgaben je Monat" schritte={SCHRITTE} farbLegende={[{ name: 'Lebensmittel', farbe: 'var(--kat-1)' }]} />);
    const nov = screen.getByRole('button', { name: 'November 2026: 5,00 €' });
    const teile = nov.querySelectorAll<HTMLElement>('.balken-teil');
    expect(teile).toHaveLength(2);
    expect(teile[0]!.style.background).toBe('var(--kat-1)');
    expect(screen.getByRole('button', { name: 'Dezember 2026: −1,00 €' }).querySelectorAll('.balken-teil')).toHaveLength(0);
    expect(text(screen.getByRole('list', { name: 'Legende' }))).toContain('Lebensmittel');
  });

  it('eine Farbe für alle Säulen', () => {
    render(<Balkendiagramm titel="T" schritte={SCHRITTE.slice(0, 1).map(({ teile: _t, ...s }) => s)} farbe="var(--kat-3)" />);
    const g = document.querySelector<HTMLElement>('.balkendiagramm')!;
    expect(g.getAttribute('data-farbe')).toBe('ja');
    expect(g.style.getPropertyValue('--balken-farbe')).toBe('var(--kat-3)');
  });

  it('Rangbalken mit Farbe der Zeile', () => {
    render(<Rangbalken titel="Bezahlt mit" zeilen={[{ schluessel: 'bar', name: 'Bar', betrag_cent: 100, farbe: 'var(--kat-12)' }]} />);
    const balken = document.querySelector<HTMLElement>('.rang-balken')!;
    expect(balken.getAttribute('data-farbig')).toBe('ja');
    expect(balken.style.getPropertyValue('--balken-farbe')).toBe('var(--kat-12)');
  });
});
