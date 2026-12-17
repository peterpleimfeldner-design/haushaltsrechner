/**
 * Sparpotenzial in der App (Welle 5, Agent 5E): ZU19 Sätze, ZU20 Karte in der Auswertung, ZU24 Referenzlinie
 * „Richtwert“ in der Ansicht „Vergleich“.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import type { Bestand } from '@haushalt/shared/bestand';
import type { Eintrag, Richtwerte } from '@haushalt/shared/typen';
import type { Sparhinweis } from '@haushalt/shared/zusatz/sparpotenzial';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { leseEinstellungen } from '../../../src/einstellungen/index';
import { aktiveErweiterungen } from '../../../src/erweiterungen/index';
import { sparpotenzial } from '../../../src/erweiterungen/sparpotenzial/index';
import { SparKarte } from '../../../src/erweiterungen/sparpotenzial/karte';
import { hinweisText, ansehenFilter } from '../../../src/erweiterungen/sparpotenzial/text';
import { Vergleich } from '../../../src/erweiterungen/sparpotenzial/vergleich';
import { ansichtProps, budgetBestand, eintrag } from '../budget/hilfe';

const HEUTE = '2026-12-17';

function plus(monat: string, k: number): string {
  const i = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1 + k;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** Restaurant: Jänner bis Oktober je 140 €, November 210 € (je 3 Einträge). */
function restaurantDaten(nov = 21000): Eintrag[] {
  const liste: Eintrag[] = [];
  for (let m = '2026-01'; m <= '2026-11'; m = plus(m, 1)) {
    const summe = m === '2026-11' ? nov : 14000;
    for (let i = 0; i < 3; i++) liste.push(eintrag(`${m}-1${i}`, i === 0 ? summe - 2 * Math.floor(summe / 3) : Math.floor(summe / 3), 'restaurant'));
  }
  return liste;
}

function mitDaten(eintraege: Eintrag[], einstellungen: Partial<Bestand['einstellungen']> = {}): Bestand {
  const b = budgetBestand({ eintraege });
  return { ...b, einstellungen: { ...b.einstellungen, ...einstellungen } };
}

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

describe('ZU19 Sätze', () => {
  const kat = budgetBestand().kategorien;
  const h = (art: Sparhinweis['art'], kategorie_id: string, daten: Sparhinweis['daten']): Sparhinweis => ({ schluessel: `${art}:${kategorie_id}`, art, kategorie_id, je_monat_cent: 5000, daten });

  it('Händlervergleich nennt beide Durchschnitte und nie „teurer“', () => {
    const t = hinweisText(h('haendler', 'drogerie', { haendler_hoch: 'dm', schnitt_hoch_cent: 3100, haendler_tief: 'BIPA', schnitt_tief_cent: 1900, einkaeufe_hoch: 12 }), kat);
    expect(t).toBe('Drogerie: Bei dm gebt ihr je Einkauf im Schnitt 31 € aus, bei BIPA 19 €.');
    expect(t.toLowerCase()).not.toContain('teurer');
  });
  it('ein Satz je Art, ganze Euro', () => {
    expect(hinweisText(h('ausreisser', 'restaurant', { monat: '2026-11', summe_cent: 23600, mittel_cent: 14000, mehr_cent: 9600 }), kat)).toBe(
      'Restaurant: Im November waren es 96 € mehr als in euren Monaten davor (im Schnitt 140 €).',
    );
    expect(hinweisText(h('trend', 'lebensmittel', { neu_cent: 64000, alt_cent: 56000 }), kat)).toBe('Lebensmittel: zuletzt 640 € im Monat, in den 3 Monaten davor 560 €.');
    expect(hinweisText(h('richtwert', 'restaurant', { mittel_cent: 24000, richtwert_cent: 18000, mehr_cent: 6000 }), kat)).toBe(
      'Restaurant: Ihr gebt im Monat etwa 60 € mehr aus als ein vergleichbarer Haushalt in Österreich (Richtwert 180 €).',
    );
    expect(hinweisText(h('budget', 'lebensmittel', { monate_darueber: 4, monate: 6 }), kat)).toBe('Lebensmittel lagen in 4 der letzten 6 Monate über eurem Budget.');
  });
  it('„Ansehen“ setzt Kategorie und die letzten 12 Monate', () => {
    const f = ansehenFilter(h('haendler', 'drogerie', { haendler_hoch: 'dm', haendler_tief: 'BIPA' }), ansichtProps(budgetBestand(), HEUTE).filter);
    expect(f).toMatchObject({ kategorien: ['drogerie'], haendler: ['dm', 'BIPA'], zeitraum: { art: 'relativ', was: 'letzte_12_monate' } });
  });
});

describe('ZU20 Karte nur in der Auswertung', () => {
  it('Andockstellen: nur Karte und Ansicht in der Auswertung, nie Startseite oder Erfassen', () => {
    expect(sparpotenzial.startKarten).toBeUndefined();
    expect(sparpotenzial.erfassenHinweis).toBeUndefined();
    expect(sparpotenzial.auswertungKarten).toHaveLength(1);
    expect(sparpotenzial.auswertungAnsichten?.map((a) => a.id)).toEqual(['vergleich']);
  });
  it('ausgeschaltet ist nichts zu sehen', () => {
    expect(aktiveErweiterungen([sparpotenzial], { funktion_sparpotenzial: 'aus' })).toEqual([]);
    expect(aktiveErweiterungen([sparpotenzial], { funktion_sparpotenzial: 'an' })).toEqual([sparpotenzial]);
  });
  it('zeigt höchstens einen ruhigen Hinweis mit „Ansehen“', () => {
    const setzeFilter = vi.fn();
    const daten = restaurantDaten();
    render(<SparKarte {...ansichtProps(mitDaten(daten), HEUTE)} eintraege={daten} setzeFilter={setzeFilter} />);
    expect(screen.getByRole('heading', { name: 'Sparpotenzial' })).toBeTruthy();
    expect(screen.getByText('Restaurant: Im November waren es 70 € mehr als in euren Monaten davor (im Schnitt 140 €).')).toBeTruthy();
    expect(document.querySelectorAll('.spar-karte')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Ansehen' }));
    expect(setzeFilter.mock.calls[0]![0]).toMatchObject({ kategorien: ['restaurant'] });
  });
  it('„✕“ merkt sich den Hinweis am Gerät; in diesem Monat kommt keiner mehr', () => {
    const daten = restaurantDaten();
    const props = { ...ansichtProps(mitDaten(daten), HEUTE), eintraege: daten };
    render(<SparKarte {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hinweis ausblenden' }));
    expect(document.querySelector('.spar-karte')).toBeNull();
    expect(leseEinstellungen().zusatz.sparhinweis_weg).toEqual([{ schluessel: 'ausreisser:restaurant', monat: '2026-12' }]);
    cleanup();
    render(<SparKarte {...props} />);
    expect(document.querySelector('.spar-karte')).toBeNull();
  });
  it('ohne genug Daten keine Karte', () => {
    const daten = restaurantDaten().filter((e) => e.datum >= '2026-07');
    render(<SparKarte {...ansichtProps(mitDaten(daten), HEUTE)} eintraege={daten} />);
    expect(document.querySelector('.spar-karte')).toBeNull();
  });
  it('die Hülle lädt die Karte als eigenen Bündelteil nach', async () => {
    const Huelle = sparpotenzial.auswertungKarten![0]!;
    const daten = restaurantDaten();
    render(<Huelle {...ansichtProps(mitDaten(daten), HEUTE)} eintraege={daten} />);
    expect(await screen.findByText(/Restaurant: Im November/)).toBeTruthy();
  });
});

describe('ZU24 Referenzlinie „Richtwert“', () => {
  /** ERFUNDENE Richtwerte, nur für diesen Test. */
  const TEST_RW: Richtwerte = {
    quelle: 'Statistik Austria, Konsumerhebung', erhebung: '2024/25', url: 'https://example.invalid', abgerufen_am: '2026-12-17',
    haushalt: 'Haushalte mit 2 Personen', preisbasis_jahr: 2024,
    werte: [
      { kategorie_id: 'restaurant', bezeichnung_quelle: 'Test', monat_cent: 15000 },
      { kategorie_id: 'lebensmittel', bezeichnung_quelle: 'Test', monat_cent: 50000 },
    ],
    vpi: [{ jahr: 2024, index: 100 }],
  };
  const LEER: Richtwerte = { ...TEST_RW, werte: null };
  const daten = restaurantDaten();
  const linie = (art: string) => document.querySelector(`.diagramm-linie[data-art="${art}"]`);

  it('Schalter aus: eigener Durchschnitt, keine Richtwert-Linie', () => {
    render(<Vergleich p={{ ...ansichtProps(mitDaten(daten), HEUTE), eintraege: daten }} richtwerte={TEST_RW} />);
    expect(linie('schnitt')).not.toBeNull();
    expect(linie('richtwert')).toBeNull();
    expect(screen.queryByText(/Statistik Austria/)).toBeNull();
  });
  it('Schalter an, Werte noch nicht bestätigt: Satz statt Linie', () => {
    render(<Vergleich p={{ ...ansichtProps(mitDaten(daten, { richtwerte: 'an' }), HEUTE), eintraege: daten }} richtwerte={LEER} />);
    expect(linie('richtwert')).toBeNull();
    expect(screen.getByText('Die Richtwerte liegen noch nicht vor.')).toBeTruthy();
  });
  it('Schalter an mit Werten: Linie, Quelle und Jahr; gesamt nur über vergleichbare Kategorien', () => {
    render(<Vergleich p={{ ...ansichtProps(mitDaten(daten, { richtwerte: 'an' }), HEUTE), eintraege: daten }} richtwerte={TEST_RW} />);
    expect(linie('richtwert')).not.toBeNull();
    expect(screen.getByText(/Richtwert: Statistik Austria, Konsumerhebung 2024\/25, auf heutige Preise umgerechnet/)).toBeTruthy();
    expect(screen.getByText(/Vergleich über Lebensmittel und Restaurant/)).toBeTruthy();
  });
  it('Kategorie ohne Richtwert: keine Linie, ein Satz', () => {
    const garten = [...daten, ...daten.map((e) => ({ ...e, id: `g${e.id}`, kategorie_id: 'garten' }))];
    render(<Vergleich p={{ ...ansichtProps(mitDaten(garten, { richtwerte: 'an' }), HEUTE), eintraege: garten }} richtwerte={TEST_RW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Garten' }));
    expect(linie('richtwert')).toBeNull();
    expect(screen.getByText('Für Garten gibt es keinen Richtwert.')).toBeTruthy();
  });
  it('Linienarten unterscheiden sich ohne Farbe (gestrichelt und gepunktet)', () => {
    const grundCss = readFileSync(join(__dirname, '../../../src/stil/grund.css'), 'utf8');
    const regel = (art: string) => new RegExp(`\\.diagramm-linie\\[data-art='${art}'\\]\\s*\\{[^}]*stroke-dasharray:\\s*([^;]+);`).exec(grundCss)?.[1];
    expect(regel('schnitt')).toBeTruthy();
    expect(regel('richtwert')).toBeTruthy();
    expect(regel('schnitt')).not.toBe(regel('richtwert'));
  });
});
