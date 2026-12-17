/**
 * Zusammenbau Welle 4: Hülle mit echtem Router und echten Bildschirmen (Abläufe ohne Browser).
 * Anmeldepflicht, Navigation, Blatt über der Hauptseite, „?“ → Hilfe zum Bildschirm, E1 und E6 (Nachtragen).
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Huelle } from '../../src/huelle';
import { hilfeOffen } from '../../src/seiten/hilfe/blatt';
import { pruefZustand } from '../../src/seiten/pruefen/index';
import { setzeVerkleinerer } from '../../src/seiten/erfassen/beleg';
import { aktuellerPfad, geheZu, starteRouter } from '../../src/router';
import * as z from '../../src/zustand/index';
import { zugriff } from '../../src/zustand/start';
import { testQuelle, type TestQuelle } from '../seiten/erfassen/hilfen';
import { setzeBewegung } from '../ui/hilfen';

let q: TestQuelle;
const lange = { timeout: 10_000 };

beforeEach(async () => {
  localStorage.clear();
  setzeBewegung('aus');
  setzeVerkleinerer(async (b) => b);
  // Tour-Merker setzen, damit „Willkommen“ nicht dazwischenkommt.
  localStorage.setItem('hr.einstellungen', JSON.stringify({ v: 1, tour: { gesehen_version: 99, am: '2026-12-01T00:00:00Z' }, tipps: { aus: true, gesehen: [] } }));
  q = testQuelle([]);
  await z.setzeAktiveQuelle(q);
  zugriff.value = 'angemeldet';
  starteRouter();
});
afterEach(async () => {
  cleanup();
  hilfeOffen.value = false;
  zugriff.value = 'unbekannt';
  setzeBewegung(null);
  setzeVerkleinerer(null);
  await z.setzeAktiveQuelle(null);
  location.hash = '';
});

describe('Hülle', { timeout: 30_000 }, () => {
  it('ohne Anmeldung führt jede Seite zum Anmelden, dort ohne Navigation', async () => {
    zugriff.value = 'abgemeldet';
    await z.setzeAktiveQuelle(null);
    geheZu('/eintraege', {}, { ersetzen: true });
    render(<Huelle erweiterungen={[]} />);
    await waitFor(() => expect(aktuellerPfad.value).toBe('/anmelden'), lange);
    expect(await screen.findByRole('heading', { name: 'Haushaltsrechner' }, lange)).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Hauptnavigation' })).toBeNull();
  });

  it('Hilfe bleibt ohne Anmeldung erreichbar', async () => {
    zugriff.value = 'abgemeldet';
    geheZu('/hilfe', {}, { ersetzen: true });
    render(<Huelle erweiterungen={[]} />);
    await screen.findByRole('heading', { name: 'Hilfe' }, lange);
    expect(aktuellerPfad.value).toBe('/hilfe');
  });

  it('Erfassen liegt als Blatt über der Startseite; „?“ öffnet die Hilfe zum Bildschirm', async () => {
    geheZu('/', {}, { ersetzen: true });
    render(<Huelle erweiterungen={[]} />);
    await screen.findByRole('heading', { name: 'Start' }, lange);
    geheZu('/erfassen');
    const blatt = await screen.findByRole('dialog', { name: 'Neuer Eintrag' }, lange);
    expect(screen.getByRole('heading', { name: 'Start' })).toBeTruthy();
    fireEvent.click(within(blatt).getByRole('button', { name: 'Hilfe' }));
    await waitFor(() => expect(hilfeOffen.value).toBe(true));
    expect(await screen.findByRole('dialog', { name: 'Beleg eintragen' }, lange)).toBeTruthy();
  });

  it('E1: Plus, 2 3 , 4 5, Lebensmittel, Speichern → Hinweis mit Rückgängig, zurück auf Start', async () => {
    geheZu('/', {}, { ersetzen: true });
    render(<Huelle erweiterungen={[]} />);
    await screen.findByRole('heading', { name: 'Start' }, lange);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Hauptnavigation' })).getByRole('link', { name: 'Neuer Eintrag' }));
    const blatt = await screen.findByRole('dialog', { name: 'Neuer Eintrag' }, lange);
    const block = within(blatt).getByRole('group', { name: 'Ziffernblock' });
    for (const t of ['2', '3', 'Komma', '4', '5']) fireEvent.click(within(block).getByRole('button', { name: t }));
    fireEvent.click(within(within(blatt).getByRole('group', { name: 'Kategorie' })).getByRole('button', { name: /^Lebensmittel/ }));
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByText('Gespeichert.', {}, lange)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rückgängig' })).toBeTruthy();
    await waitFor(() => expect(aktuellerPfad.value).toBe('/'), lange);
    const d = q.aufrufe.find((x) => x.aktion === 'eintrag_speichern')!.daten as { eintrag: { betrag_cent: number; zahlungsart_id: string } };
    expect(d.eintrag).toMatchObject({ betrag_cent: 2345, zahlungsart_id: 'konto' });
  });

  it('E6: Prüfen 77,77 → Nachtragen → Speichern und nächster → zurück bei Prüfen, Betrag leer', async () => {
    pruefZustand.betrag.value = '';
    geheZu('/pruefen', {}, { ersetzen: true });
    render(<Huelle erweiterungen={[]} />);
    await screen.findByRole('heading', { name: 'Schon erfasst?' }, lange);
    const block = screen.getByRole('group', { name: 'Ziffernblock' });
    for (const t of ['7', '7', 'Komma', '7', '7']) fireEvent.click(within(block).getByRole('button', { name: t }));
    fireEvent.click(await screen.findByRole('button', { name: /nachtragen/i }, lange));
    const blatt = await screen.findByRole('dialog', { name: 'Neuer Eintrag' }, lange);
    fireEvent.click(within(within(blatt).getByRole('group', { name: 'Kategorie' })).getByRole('button', { name: /^Lebensmittel/ }));
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern und nächster' }));
    await waitFor(() => expect(aktuellerPfad.value).toBe('/pruefen'), lange);
    const d = q.aufrufe.find((x) => x.aktion === 'eintrag_speichern')!.daten as { eintrag: { betrag_cent: number; quelle: string } };
    expect(d.eintrag).toMatchObject({ betrag_cent: 7777, quelle: 'nachtrag' });
    expect(pruefZustand.betrag.value).toBe('');
  });
});
