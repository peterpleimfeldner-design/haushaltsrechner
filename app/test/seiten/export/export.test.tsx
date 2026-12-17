/** Seite „Daten speichern“ (#/export): Zeitraum wählen, Excel und CSV speichern; U12 Zustände. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { csvFuerZeitraum } from '../../../src/export';
import ExportSeite from '../../../src/seiten/export/index';
import * as z from '../../../src/zustand';
import { setzeBewegung } from '../../ui/hilfen';
import { geliefert, merkeFilter, probeQuelle, testfilter, text } from '../auswertung/hilfe';

const ausgaben: { blob: Blob; name: string }[] = [];
let scheitern = false;
vi.mock('../../../src/export/ausgabe', () => ({
  gibAus: vi.fn(async (blob: Blob, name: string) => {
    if (scheitern) throw new Error('kaputt');
    ausgaben.push({ blob, name });
    return 'heruntergeladen';
  }),
}));

async function zeige(kuerzel: string | null, opt: { echt?: boolean } = {}) {
  merkeFilter(kuerzel ? testfilter(kuerzel) : null);
  const p = probeQuelle(geliefert(), opt);
  await z.setzeAktiveQuelle(p.quelle);
  render(<ExportSeite params={{}} />);
  await screen.findByRole('heading', { name: 'Daten speichern' });
  return p;
}

beforeEach(() => {
  localStorage.clear();
  setzeBewegung('aus');
  ausgaben.length = 0;
  scheitern = false;
});
afterEach(async () => {
  cleanup();
  setzeBewegung(null);
  await z.setzeAktiveQuelle(null);
});

describe('Export-Seite', () => {
  it('startet mit dem Zeitraum der Auswertung und speichert alle Einträge des Zeitraums als CSV', async () => {
    await zeige('FB');
    expect(screen.getByRole('button', { name: '3. Quartal 2026, Zeitraum wählen' })).toBeTruthy();
    const b = geliefert();
    const soll = csvFuerZeitraum({ ...b, namen: z.namen.value }, { von: '2026-07-01', bis: '2026-09-30' });
    const anzahl = soll.trim().split('\r\n').length - 1;
    expect(text(screen.getByTestId('export-umfang'))).toMatch(new RegExp(`^${anzahl} Einträge, zusammen `));
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum als CSV speichern' }));
    await waitFor(() => expect(ausgaben).toHaveLength(1));
    expect(ausgaben[0]!.name).toBe('Haushalt_2026-07-01_bis_2026-09-30.csv');
    expect(await ausgaben[0]!.blob.text()).toBe(soll);
    expect(text(await screen.findByRole('status'))).toBe('Gespeichert. Die Datei liegt bei deinen Downloads.');
  });

  it('Excel mit Dateinamen des Zeitraums', async () => {
    await zeige('FA');
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum als Excel speichern' }));
    await waitFor(() => expect(ausgaben).toHaveLength(1), { timeout: 5000 });
    expect(ausgaben[0]!.name).toBe('Haushalt_2026-01-01_bis_2026-12-31.xlsx');
    expect(ausgaben[0]!.blob.size).toBeGreaterThan(1000);
  });

  it('blättern ändert den Zeitraum und die Zahl', async () => {
    await zeige('FB');
    const vorher = text(screen.getByTestId('export-umfang'));
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum davor' }));
    expect(screen.getByRole('button', { name: '2. Quartal 2026, Zeitraum wählen' })).toBeTruthy();
    expect(text(screen.getByTestId('export-umfang'))).not.toBe(vorher);
  });

  it('U12 leer: Zeitraum ohne Einträge', async () => {
    merkeFilter({ ...testfilter('FA'), zeitraum: { art: 'jahr', jahr: 2019 } });
    await z.setzeAktiveQuelle(probeQuelle().quelle);
    render(<ExportSeite params={{}} />);
    expect(await screen.findByText('In diesem Zeitraum gibt es keine Einträge.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Zeitraum als CSV speichern' })).toBeNull();
  });

  it('U12 lädt: Gerippe', async () => {
    render(<ExportSeite params={{}} />);
    expect(screen.getByRole('status', { name: 'Wird geladen' })).toBeTruthy();
  });

  it('U12 Fehler: Satz, was passiert ist', async () => {
    await zeige('FB');
    scheitern = true;
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum als CSV speichern' }));
    expect(text(await screen.findByRole('status'))).toBe('Die Datei wurde nicht gespeichert. Bitte versuche es noch einmal.');
  });

  it('U12 offline: Speichern geht ohne Netz', async () => {
    const p = await zeige('FB', { echt: true });
    p.netz.value = 'offline';
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum als CSV speichern' }));
    await waitFor(() => expect(ausgaben).toHaveLength(1));
    expect(text(await screen.findByRole('status'))).toBe('Gespeichert. Die Datei liegt bei deinen Downloads.');
  });
});
