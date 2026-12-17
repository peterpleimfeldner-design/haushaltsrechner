/** Diagramme: Balkendiagramm (mit Linien), Stapeldiagramm, Rangbalken, Vergleichszeile. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Balkendiagramm } from '../../src/ui/Balkendiagramm';
import { Rangbalken } from '../../src/ui/Rangbalken';
import { Stapeldiagramm } from '../../src/ui/Stapeldiagramm';
import { Vergleichszeile } from '../../src/ui/Vergleichszeile';
import { text } from './hilfen';

afterEach(cleanup);

const SCHRITTE = [
  { schluessel: '2026-08', name: 'Aug', langname: 'August 2026', wert_cent: 39000, vorjahr_cent: 41000 },
  { schluessel: '2026-09', name: 'Sep', langname: 'September 2026', wert_cent: 41050, vorjahr_cent: 40480 },
  { schluessel: '2026-10', name: 'Okt', langname: 'Oktober 2026', wert_cent: 0, vorjahr_cent: 35000 },
  { schluessel: '2026-11', name: 'Nov', langname: 'November 2026', wert_cent: -1200, vorjahr_cent: null },
];

describe('Balkendiagramm', () => {
  it('ein Balken je Schritt mit Namen, gewählter Balken ist gedrückt', () => {
    const onWahl = vi.fn();
    render(<Balkendiagramm titel="Lebensmittel je Monat" schritte={SCHRITTE} gewaehlt="2026-09" onWahl={onWahl} />);
    const grafik = screen.getByRole('group', { name: 'Lebensmittel je Monat' });
    const sep = within(grafik).getByRole('button', { name: 'September 2026: 410,50 €' });
    expect(sep.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(grafik).getByRole('button', { name: 'August 2026: 390,00 €' }));
    expect(onWahl).toHaveBeenCalledWith('2026-08');
  });

  it('leerer Schritt und negativer Wert sind markiert', () => {
    render(<Balkendiagramm titel="Verlauf" schritte={SCHRITTE} />);
    expect(screen.getByRole('button', { name: 'Oktober 2026: 0,00 €' }).getAttribute('data-zustand')).toBe('leer');
    expect(screen.getByRole('button', { name: 'November 2026: −12,00 €' }).getAttribute('data-zustand')).toBe('negativ');
  });

  it('Vorjahr als gestrichelter Umriss, Linien für Mittel, Budget, Schnitt und Richtwert', () => {
    render(
      <Balkendiagramm
        titel="Verlauf"
        schritte={SCHRITTE}
        mitVorjahr
        linien={[
          { art: 'mittel', name: 'Gleitendes Mittel', werte_cent: [null, 40000, 30000, 25000] },
          { art: 'budget', name: 'Budget', werte_cent: [40000, 40000, 45000, 45000] },
          { art: 'schnitt', name: 'Euer Schnitt', werte_cent: [37264, 37264, 37264, 37264] },
          { art: 'richtwert', name: 'Richtwert', werte_cent: [52000, 52000, 52000, 52000] },
        ]}
      />,
    );
    expect(document.querySelectorAll('.diagramm-vorjahr')).toHaveLength(3);
    for (const art of ['mittel', 'budget', 'schnitt', 'richtwert']) {
      expect(document.querySelector(`.diagramm-linie[data-art="${art}"]`)).not.toBeNull();
    }
    const legende = screen.getByRole('list', { name: 'Legende' });
    expect(text(legende)).toContain('Budget');
    expect(text(legende)).toContain('Vorjahr');
  });

  it('Pfeiltasten wandern durch die Balken', () => {
    render(<Balkendiagramm titel="Verlauf" schritte={SCHRITTE} onWahl={() => {}} />);
    const aug = screen.getByRole('button', { name: 'August 2026: 390,00 €' });
    aug.focus();
    fireEvent.keyDown(aug, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'September 2026: 410,50 €' }));
  });

  it('„Als Tabelle“ zeigt dieselben Zahlen', () => {
    render(<Balkendiagramm titel="Verlauf" schritte={SCHRITTE} mitVorjahr />);
    fireEvent.click(screen.getByRole('button', { name: 'Als Tabelle' }));
    const tabelle = screen.getByRole('table', { name: 'Verlauf' });
    expect(text(tabelle)).toContain('September 2026');
    expect(text(tabelle)).toContain('410,50 €');
    expect(text(tabelle)).toContain('404,80 €');
    expect(screen.getByRole('button', { name: 'Als Grafik' })).toBeTruthy();
  });
});

describe('Stapeldiagramm', () => {
  const GRUPPEN = [
    { schluessel: 'lebensmittel', name: 'Lebensmittel', werte_cent: [30000, 32000] },
    { schluessel: 'restaurant', name: 'Restaurant', werte_cent: [12000, 9000] },
    { schluessel: 'uebrige', name: 'Übrige', werte_cent: [5000, 4000] },
  ];
  const SPALTEN = [
    { schluessel: '2026-10', name: 'Okt', langname: 'Oktober 2026' },
    { schluessel: '2026-11', name: 'Nov', langname: 'November 2026' },
  ];

  it('größte Gruppe unten und am dunkelsten, Legende mit Summen', () => {
    render(<Stapeldiagramm titel="Kategorien" spalten={SPALTEN} gruppen={GRUPPEN} />);
    const teile = document.querySelector('.stapel-spalte')!.querySelectorAll('.stapel-teil');
    expect(teile[0]!.getAttribute('data-stufe')).toBe('1');
    expect(teile[2]!.getAttribute('data-stufe')).toBe('5');
    const legende = screen.getByRole('list', { name: 'Legende' });
    expect(text(legende)).toContain('Lebensmittel');
    expect(text(legende)).toContain('620,00 €');
  });

  it('gewählter Teil: die anderen treten zurück', () => {
    const onWahl = vi.fn();
    render(<Stapeldiagramm titel="Kategorien" spalten={SPALTEN} gruppen={GRUPPEN} gewaehlt="restaurant" onWahl={onWahl} />);
    const knopf = screen.getByRole('button', { name: 'Restaurant: 210,00 €' });
    expect(knopf.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.stapeldiagramm')!.getAttribute('data-gewaehlt')).toBe('restaurant');
    fireEvent.click(screen.getByRole('button', { name: 'Lebensmittel: 620,00 €' }));
    expect(onWahl).toHaveBeenCalledWith('lebensmittel');
  });

  it('Tabelle als Ersatz mit Zeilen- und Spaltensummen', () => {
    render(<Stapeldiagramm titel="Kategorien" spalten={SPALTEN} gruppen={GRUPPEN} />);
    fireEvent.click(screen.getByRole('button', { name: 'Als Tabelle' }));
    const tabelle = screen.getByRole('table', { name: 'Kategorien' });
    expect(text(tabelle)).toContain('470,00 €');
    expect(text(tabelle)).toContain('920,00 €');
  });
});

describe('Rangbalken', () => {
  it('Name links, Betrag rechts, Balken relativ zum größten; mit Vergleichspfeil', () => {
    render(
      <Rangbalken
        titel="Händler"
        zeilen={[
          { schluessel: 'billa', name: 'Billa', betrag_cent: 40000, vergleich_cent: 2500 },
          { schluessel: 'hofer', name: 'Hofer', betrag_cent: 20000, vergleich_cent: -1000 },
          { schluessel: 'spar', name: 'Spar', betrag_cent: 10000, vergleich_cent: 0 },
        ]}
      />,
    );
    const liste = screen.getByRole('list', { name: 'Händler' });
    const zeilen = liste.querySelectorAll('li');
    expect(text(zeilen[0]!)).toContain('Billa');
    expect(text(zeilen[0]!)).toContain('400,00 €');
    expect(text(zeilen[0]!)).toContain('25,00 € mehr');
    expect(text(zeilen[1]!)).toContain('10,00 € weniger');
    expect(text(zeilen[2]!)).toContain('gleich viel');
    expect(zeilen[1]!.querySelector<HTMLElement>('.rang-balken')!.style.getPropertyValue('--anteil')).toBe('50%');
  });
});

describe('Vergleichszeile', () => {
  it('mehr, weniger, gleich, kein Vergleich', () => {
    const { rerender } = render(<Vergleichszeile veraenderung_cent={21205} veraenderung_promille={57} bezug="im Quartal davor" />);
    expect(text(document.querySelector('.vergleich'))).toBe('212,05 € mehr als im Quartal davor (+5,7 %)');
    expect(document.querySelector('.vergleich')!.getAttribute('data-richtung')).toBe('mehr');
    rerender(<Vergleichszeile veraenderung_cent={-8010} veraenderung_promille={-20} bezug="im Monat davor" />);
    expect(text(document.querySelector('.vergleich'))).toBe('80,10 € weniger als im Monat davor (−2,0 %)');
    rerender(<Vergleichszeile veraenderung_cent={0} veraenderung_promille={0} bezug="im Jahr davor" />);
    expect(text(document.querySelector('.vergleich'))).toBe('Gleich viel wie im Jahr davor');
    rerender(<Vergleichszeile veraenderung_cent={null} veraenderung_promille={null} bezug="im Jahr davor" />);
    expect(text(document.querySelector('.vergleich'))).toBe('Für diesen Zeitraum gibt es noch keine Einträge zum Vergleichen.');
  });

  it('ohne Prozent, wenn der Vergleich keine Ausgaben hatte', () => {
    render(<Vergleichszeile veraenderung_cent={5000} veraenderung_promille={null} bezug="im selben Zeitraum 2025" />);
    expect(text(document.querySelector('.vergleich'))).toBe('50,00 € mehr als im selben Zeitraum 2025');
  });
});
