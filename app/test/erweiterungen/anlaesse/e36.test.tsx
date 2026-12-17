/**
 * E36 als Ablauf ohne Browser: Anlass „Urlaub Kärnten 2026“ öffnen, umbenennen, neuen Eintrag mit Datum im
 * Zeitraum erfassen. Die App spricht über eine Datenquelle mit dem echten Router und den Attrappen des
 * Servers im selben Prozess (Testdaten aus `testdaten/erzeugt`).
 */
import { signal } from '@preact/signals';
import { API_VERSION, type Antwort, type Ergebnis, type SyncAntwort } from '@haushalt/shared/api';
import type { Anlass } from '@haushalt/shared/typen';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { verarbeiteAnfrage, zeitpunktText } from '../../../../server/src/kern/router';
import { stelleSitzungAus } from '../../../../server/src/kern/sitzung';
import { eintragZuZeile, ergaenzeStartwerte, liesBlatt } from '../../../../server/src/kern/tabellenzugriff';
import { erzeugeTestUmgebung, type TestUmgebung } from '../../../../server/test/attrappen/index';
import anlaesseJson from '../../../../testdaten/erzeugt/anlaesse.json';
import eintraegeJson from '../../../../testdaten/erzeugt/eintraege.json';
import type { Datenquelle } from '../../../src/daten/quelle';
import AnlassSeite from '../../../src/erweiterungen/anlaesse/seite2';
import AnlaesseSeite from '../../../src/erweiterungen/anlaesse/seite';
import ErfassenSeite from '../../../src/seiten/erfassen/index';
import { setzeVerkleinerer } from '../../../src/seiten/erfassen/beleg';
import { entferneRueckmeldung } from '../../../src/seiten/erfassen/rueckmeldung';
import * as z from '../../../src/zustand/index';

const KAERNTEN = 'Urlaub Kärnten 2026';
const NEU = 'Kärnten August 2026';

let u: TestUmgebung;

function rufe(aktion: string, sitzung: string, daten: unknown) {
  return verarbeiteAnfrage(u, JSON.stringify({ v: API_VERSION, aktion, sitzung, daten }));
}

/** Datenquelle, die jede Anfrage durch den echten Router schickt. */
function serverQuelle(): Datenquelle {
  const sitzung = stelleSitzungAus(u, 'A').sitzung;
  return {
    art: 'echt',
    lade: async () => {
      const a = rufe('sync', sitzung, { seit_rev: 0 });
      if (!a.ok) throw new Error(a.fehler.text);
      const s = a.daten as SyncAntwort;
      return {
        eintraege: s.eintraege, kategorien: s.kategorien, zahlungsarten: s.zahlungsarten, filter: s.filter, abrechnungen: s.abrechnungen,
        pruefstand: s.pruefstand, wiederkehrend: s.wiederkehrend, einstellungen: s.einstellungen, budgets: s.budgets, anlaesse: s.anlaesse,
        abzeichen: s.abzeichen, wuensche: s.wuensche, namen: { A: 'Peter', B: 'Sabine' }, person: 'A',
      };
    },
    fuehreAus: async (aktion, daten) => {
      const a = rufe(aktion, sitzung, daten);
      return (a.ok ? { ok: true, daten: a.daten } : { ok: false, code: a.fehler.code, text: a.fehler.text, details: a.fehler.details }) as Ergebnis<never>;
    },
    gleicheAb: async () => {},
    leseBeleg: async (): Promise<Antwort['beleg_auslesen']> => ({ beleg_datei_id: '', vorschlag: null, ki_fehler: null }),
    holeBeleg: async () => null,
    wartende: signal([]),
    heute: () => '2026-12-17',
  };
}

beforeEach(async () => {
  localStorage.clear();
  setzeVerkleinerer(async (b) => b);
  const jetzt = new Date('2026-12-17T09:00:00Z');
  u = erzeugeTestUmgebung({ uhr: jetzt });
  ergaenzeStartwerte(u.tabellen, zeitpunktText(jetzt));
  u.tabellen.haengeAn('Einträge', (eintraegeJson as never[]).map((e: never) => eintragZuZeile({ ...(e as object), letzte_op_id: '' } as never)));
  u.tabellen.haengeAn('Anlässe', (anlaesseJson as Anlass[]).map((a) => ({ ...a, letzte_op_id: '' })));
  await z.setzeAktiveQuelle(serverQuelle());
});

afterEach(async () => {
  cleanup();
  entferneRueckmeldung();
  await z.setzeAktiveQuelle(null);
  location.hash = '';
});

const imSheet = () => liesBlatt(u.tabellen, 'Einträge');

describe('E36 Anlass öffnen, umbenennen, im Zeitraum erfassen', () => {
  it('Übersicht zeigt den Anlass mit Summe, Zeitraum und Zahl der Einträge', async () => {
    render(<AnlaesseSeite params={{}} />);
    const link = await screen.findByRole('link', { name: /Urlaub Kärnten 2026/ });
    expect(link.textContent).toContain('1.527,00');
    expect(link.textContent).toContain('01.08. bis 15.08.2026, 4 Einträge, abgeschlossen');
    expect(link.getAttribute('href')).toBe('#/anlass/an-kaernten-2026');
  });

  it('Seite zeigt 4 Einträge und 1.527,00 € über vier Kategorien; Umbenennen ändert alle vier im Sheet', async () => {
    render(<AnlassSeite params={{ id: 'an-kaernten-2026' }} />);
    expect(await screen.findByRole('heading', { level: 1, name: KAERNTEN })).toBeTruthy();
    expect(screen.getByLabelText(/^Summe/).textContent).toMatch(/1\.527,00/);
    expect(within(screen.getByRole('list', { name: 'Kategorien' })).getAllByRole('listitem')).toHaveLength(4);
    const eintraege = screen.getByRole('heading', { name: 'Einträge' }).parentElement!;
    expect(within(eintraege).getAllByRole('link')).toHaveLength(4);

    fireEvent.click(screen.getByRole('button', { name: /Bearbeiten/ }));
    const blatt = await screen.findByRole('dialog', { name: 'Anlass bearbeiten' });
    const name = within(blatt).getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    expect(name.value).toBe(KAERNTEN);
    fireEvent.input(name, { target: { value: NEU } });
    expect(within(blatt).getByText('Der neue Name gilt für alle 4 Einträge.')).toBeTruthy();
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));

    expect(await screen.findByRole('heading', { level: 1, name: NEU })).toBeTruthy();
    const umbenannt = imSheet().filter((e) => e.anlass === NEU);
    expect(umbenannt.map((e) => e.id).sort()).toEqual(['s13', 's26b', 's26c', 's26d']);
    expect(imSheet().filter((e) => e.anlass === KAERNTEN)).toHaveLength(0);
    expect(liesBlatt(u.tabellen, 'Anlässe')).toEqual([expect.objectContaining({ id: 'an-kaernten-2026', name: NEU })]);
  });

  it('doppelter Name wird vor dem Senden gemeldet', async () => {
    render(<AnlaesseSeite params={{}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Neuer Anlass/ }));
    const blatt = await screen.findByRole('dialog', { name: 'Neuer Anlass' });
    fireEvent.input(within(blatt).getByRole('textbox', { name: 'Name' }), { target: { value: 'urlaub kärnten 2026' } });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    expect(within(blatt).getByRole('alert').textContent).toBe('Diesen Anlass gibt es schon.');
    expect(liesBlatt(u.tabellen, 'Anlässe')).toHaveLength(1);
  });

  async function erfasseAm(datum: string) {
    location.hash = '#/erfassen';
    render(<ErfassenSeite params={{}} />);
    await screen.findByRole('dialog', { name: 'Neuer Eintrag' });
    fireEvent.click(screen.getByRole('button', { name: /^Datum:/ }));
    fireEvent.input(screen.getByLabelText('Datum wählen'), { target: { value: datum } });
    const block = screen.getByRole('group', { name: 'Ziffernblock' });
    for (const t of ['1', '2']) fireEvent.click(within(block).getByRole('button', { name: t }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Kategorie' })).getByRole('button', { name: /^Restaurant/ }));
  }

  const anlassFeld = () => {
    const mehr = screen.getByRole('button', { name: /Mehr Angaben/ });
    if (mehr.getAttribute('aria-expanded') !== 'true') fireEvent.click(mehr);
    return screen.getByRole('textbox', { name: /Anlass/ }) as HTMLInputElement;
  };

  const neuGespeichert = () => imSheet().filter((e) => e.betrag_cent === 1200 && e.datum === '2026-08-07');

  it('im Erfassen-Blatt ist der Anlass vorbelegt, mit Hinweis, und wird gespeichert', async () => {
    await erfasseAm('2026-08-07');
    await waitFor(() => expect(anlassFeld().value).toBe(KAERNTEN));
    expect(screen.getByText('Anlass „Urlaub Kärnten 2026“ ist gesetzt. Unter „mehr“ lässt er sich entfernen.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(neuGespeichert()).toHaveLength(1));
    expect(neuGespeichert()[0]!.anlass).toBe(KAERNTEN);
  });

  it('der vorbelegte Anlass ist entfernbar', async () => {
    await erfasseAm('2026-08-07');
    await waitFor(() => expect(anlassFeld().value).toBe(KAERNTEN));
    fireEvent.input(anlassFeld(), { target: { value: '' } });
    expect(screen.queryByText(/ist gesetzt/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(neuGespeichert()).toHaveLength(1));
    expect(neuGespeichert()[0]!.anlass).toBe('');
  });

  it('außerhalb des Zeitraums bleibt der Anlass leer', async () => {
    await erfasseAm('2026-08-20');
    expect(anlassFeld().value).toBe('');
  });
});
