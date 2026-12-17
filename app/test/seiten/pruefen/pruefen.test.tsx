/**
 * B4 Prüfen „Schon erfasst?“: U9 (Treffer bei jeder Ziffer, „Nachtragen“ füllt Betrag und Datum),
 * Sollwerte der Betragssuche aus `erwartet.json`, Merker „Konto geprüft bis“, U12 (leer, lädt, Fehler, offline).
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PruefenSeite, { pruefZustand } from '../../../src/seiten/pruefen/index';
import { leseNachtragen, nachtragenHash } from '../../../src/seiten/pruefen/nachtragen';
import { abgeglichenUm, EINE_STUNDE_MS, setzeUhr } from '../../../src/seiten/pruefen/stand';
import * as tipps from '../../../src/tipps/index';
import * as z from '../../../src/zustand/index';
import { ERWARTET, erzeugeAttrappe, HEUTE, type Attrappe } from '../abrechnung/attrappe';

const JETZT = Date.UTC(2026, 11, 1, 8, 12);
let q: Attrappe;

beforeEach(async () => {
  document.documentElement.dataset.bewegung = 'aus';
  location.hash = '#/pruefen';
  pruefZustand.betrag.value = '';
  pruefZustand.buchung.value = '';
  abgeglichenUm.value = JETZT;
  setzeUhr(() => JETZT);
  q = erzeugeAttrappe();
  await z.setzeAktiveQuelle(q);
});

afterEach(async () => {
  cleanup();
  setzeUhr(null);
  await z.setzeAktiveQuelle(null);
  vi.restoreAllMocks();
});

const taste = (t: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name: t })));
async function tippe(text: string) {
  for (const t of text) await taste(t === ',' ? 'Komma' : t);
}
async function setzeBuchung(datum: string) {
  await act(async () => void fireEvent.input(screen.getByLabelText('Buchung am'), { target: { value: datum } }));
}
const genau = () => screen.queryByRole('list', { name: 'Genau dieser Betrag' });
const aehnlich = () => screen.queryByRole('list', { name: 'Ähnlich (± 1 €)' });
const ids = (liste: HTMLElement | null) => (liste ? within(liste).queryAllByRole('link').map((a) => a.getAttribute('href')!.replace('#/eintrag/', '')) : []);

describe('U9 Treffer bei jeder Ziffer', () => {
  it('64 → 64,3 → 64,37 sucht jeweils mit dem Wert im Feld', async () => {
    render(<PruefenSeite params={{}} />);
    await setzeBuchung('2026-11-28');
    await tippe('64');
    // 64,00 ±1 €: s17a (64,37), s17b (63,84), s17c (65,40 → 1,40 entfernt, nicht dabei)
    expect([...ids(genau()), ...ids(aehnlich())].sort()).toEqual(expect.arrayContaining(['s17a', 's17b']));
    await tippe(',3');
    expect(ids(genau())).toEqual([]);
    await tippe('7');
    expect(ids(genau())).toEqual(['s17a']);
    expect(ids(aehnlich())).toEqual(['s17b']);
  });

  for (const fall of ERWARTET.betragssuche) {
    it(`Sollwert: ${fall.zweck}`, async () => {
      render(<PruefenSeite params={{}} />);
      await setzeBuchung(fall.bezug_datum);
      pruefZustand.betrag.value = '';
      const text = (fall.betrag_cent / 100).toFixed(2).replace('.', ',');
      await tippe(text);
      expect(ids(genau())).toEqual(fall.treffer.filter((t) => t.genau).map((t) => t.id));
      expect(ids(aehnlich())).toEqual(fall.treffer.filter((t) => !t.genau).map((t) => t.id));
    });
  }

  it('abgerechnete Treffer tragen das Schloss', async () => {
    render(<PruefenSeite params={{}} />);
    await setzeBuchung('2025-06-01');
    await tippe('33,5');
    const zeile = within(genau()!).getAllByRole('listitem')[0]!;
    expect(zeile.getAttribute('data-status')).toBe('abgerechnet');
  });

  it('„Nachtragen“ öffnet Erfassen mit Betrag und Datum; danach ist der Betrag leer, das Datum bleibt', async () => {
    const melde = vi.spyOn(tipps, 'melde');
    render(<PruefenSeite params={{}} />);
    await setzeBuchung('2026-11-28');
    await tippe('77,77');
    expect(screen.getByText('Kein Eintrag mit diesem Betrag in den letzten 60 Tagen.')).toBeTruthy();
    const knopf = screen.getByRole('button', { name: /^Nachtragen: 77,77\s€ am 28\.11\.$/ });
    expect(knopf.getAttribute('data-art')).toBe('haupt');
    await act(async () => void fireEvent.click(knopf));
    expect(location.hash).toBe(nachtragenHash(7777, '2026-11-28'));
    expect(leseNachtragen(location.hash)).toEqual({ betrag_cent: 7777, datum: '2026-11-28', quelle: 'nachtrag', zurueck: '/pruefen' });
    expect(pruefZustand.betrag.value).toBe('');
    expect(pruefZustand.buchung.value).toBe('2026-11-28');
    expect(melde).toHaveBeenCalledWith('nachgetragen');
  });

  it('mit Treffer heißt der Knopf „Trotzdem nachtragen“ und nimmt ohne Buchungsdatum heute', async () => {
    render(<PruefenSeite params={{}} />);
    await tippe('47,8');
    const knopf = screen.getByRole('button', { name: /^Trotzdem nachtragen: 47,80\s€ am 01\.12\.$/ });
    await act(async () => void fireEvent.click(knopf));
    expect(leseNachtragen(location.hash)).toMatchObject({ betrag_cent: 4780, datum: HEUTE });
  });
});

describe('Konto geprüft bis', () => {
  it('zeigt beide Merker und setzt für die angemeldete Person heute', async () => {
    render(<PruefenSeite params={{}} />);
    expect(screen.getByRole('button', { name: /Peter geprüft bis 20\.11\./ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Sabine geprüft bis 31\.10\./ })).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Peter: bis heute geprüft' })));
    await waitFor(() => expect(q.aufrufe.at(-1)).toMatchObject({ aktion: 'konto_geprueft_setzen', daten: { person: 'A', geprueft_bis: HEUTE } }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Peter geprüft bis 01\.12\./ })).toBeTruthy());
  });

  it('mit Buchungsdatum setzt der Knopf dieses Datum', async () => {
    render(<PruefenSeite params={{}} />);
    await setzeBuchung('2026-11-25');
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Peter: bis 25.11. geprüft' })));
    await waitFor(() => expect(q.aufrufe.at(-1)).toMatchObject({ daten: { person: 'A', geprueft_bis: '2026-11-25' } }));
  });

  it('Antippen eines Namens öffnet die Datumswahl', async () => {
    render(<PruefenSeite params={{}} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: /Sabine geprüft bis/ })));
    const dialog = screen.getByRole('dialog');
    await act(async () => void fireEvent.input(within(dialog).getByLabelText('Geprüft bis'), { target: { value: '2026-11-15' } }));
    await act(async () => void fireEvent.click(within(dialog).getByRole('button', { name: 'Speichern' })));
    await waitFor(() => expect(q.aufrufe.at(-1)).toMatchObject({ daten: { person: 'B', geprueft_bis: '2026-11-15' } }));
  });
});

describe('U12 Zustände', () => {
  it('leer: Satz vor der ersten Ziffer', async () => {
    const melde = vi.spyOn(tipps, 'melde');
    render(<PruefenSeite params={{}} />);
    expect(screen.getByText('Tippe einen Betrag aus dem Konto ein. Du siehst sofort, ob er schon erfasst ist.')).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Betrag' }).closest('[data-tour="betrag"]')).toBeTruthy();
    expect(melde).toHaveBeenCalledWith('pruefen_offen');
  });

  it('lädt: Gerippe, solange nichts geladen ist', async () => {
    await z.setzeAktiveQuelle(null);
    render(<PruefenSeite params={{}} />);
    expect(screen.getByText('Deine Einträge werden geholt.')).toBeTruthy();
  });

  it('Stand älter als 1 Stunde und online: gleicht beim Öffnen ab', async () => {
    abgeglichenUm.value = JETZT - EINE_STUNDE_MS - 1;
    render(<PruefenSeite params={{}} />);
    await waitFor(() => expect(q.gleicheAb).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(abgeglichenUm.value).toBe(JETZT));
  });

  it('Stand frisch: kein Abgleich', async () => {
    render(<PruefenSeite params={{}} />);
    await act(async () => {});
    expect(q.gleicheAb).not.toHaveBeenCalled();
  });

  it('offline: alles geht, Band nennt den Stand', async () => {
    q.netz.value = 'offline';
    render(<PruefenSeite params={{}} />);
    expect(screen.getByText('Kein Netz. Einträge von Sabine nach 09:12 fehlen hier vielleicht.')).toBeTruthy();
    await setzeBuchung('2026-11-28');
    await tippe('64,37');
    expect(ids(genau())).toEqual(['s17a']);
  });

  it('Fehler: Merker lässt sich nicht setzen', async () => {
    render(<PruefenSeite params={{}} />);
    q.naechsterFehler = 'UNGUELTIG';
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Peter: bis heute geprüft' })));
    await waitFor(() => expect(screen.getByText('Der Merker wurde nicht gespeichert. Bitte versuche es noch einmal.')).toBeTruthy());
  });
});
