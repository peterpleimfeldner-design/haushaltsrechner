/**
 * Zusammenbau Welle 4: Übergaben an Erfassen (Nachtragen aus Prüfen, Kurzbefehl Foto) und „Mehr Angaben“, das
 * sich öffnet, wenn eine Erweiterung den Anlass erst nach dem Öffnen vorbelegt.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Erweiterung } from '../../../src/erweiterungen/index';
import ErfassenSeite from '../../../src/seiten/erfassen/index';
import { setzeVerkleinerer } from '../../../src/seiten/erfassen/beleg';
import { zielAusHash, vonPruefen, fotoZuerst } from '../../../src/seiten/erfassen/hilfen';
import { entferneRueckmeldung } from '../../../src/seiten/erfassen/rueckmeldung';
import { nachtragenHash } from '../../../src/seiten/pruefen/nachtragen';
import * as z from '../../../src/zustand/index';
import { testQuelle, type TestQuelle } from './hilfen';

const vorbelegung = { an: false };
vi.mock('../../../src/erweiterungen/index', async (orig) => {
  const echt = await orig<typeof import('../../../src/erweiterungen/index')>();
  const probe: Erweiterung = {
    id: 'anlaesse',
    aktiv: () => vorbelegung.an,
    erfassenVorbelegung: () => ({ anlass: 'Urlaub Kärnten 2026' }),
  };
  return { ...echt, erweiterungen: [probe] };
});

let q: TestQuelle;

async function oeffne(hash: string) {
  q = testQuelle([]);
  await z.setzeAktiveQuelle(q);
  location.hash = hash;
  render(<ErfassenSeite params={{}} />);
  await screen.findByRole('dialog', { name: 'Neuer Eintrag' });
}

beforeEach(() => {
  localStorage.clear();
  vorbelegung.an = false;
  setzeVerkleinerer(async (b) => b);
});
afterEach(async () => {
  cleanup();
  entferneRueckmeldung();
  await z.setzeAktiveQuelle(null);
  location.hash = '';
});

describe('Nachtragen aus Prüfen (E6)', () => {
  it('Hash liest Ziel, „Speichern und nächster“ und Foto', () => {
    location.hash = nachtragenHash(7777, '2026-11-28');
    expect(zielAusHash('/')).toBe('/pruefen');
    expect(vonPruefen()).toBe(true);
    expect(fotoZuerst()).toBe(false);
    location.hash = '#/erfassen?foto=1';
    expect(fotoZuerst()).toBe(true);
    expect(zielAusHash('/')).toBe('/');
    location.hash = '#/erfassen?zurueck=//boese.example';
    expect(zielAusHash('/')).toBe('/');
  });

  it('Betrag, Datum und quelle = nachtrag sind gesetzt; „Speichern und nächster“ ist da', async () => {
    await oeffne(nachtragenHash(7777, '2026-11-28'));
    expect(screen.getByRole('textbox', { name: 'Betrag' }).textContent?.replace(/\s/g, ' ')).toContain('77,77');
    expect(screen.getByRole('button', { name: 'Speichern und nächster' })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('group', { name: 'Kategorie' })).getAllByRole('button')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Speichern und nächster' }));
    await waitFor(() => expect(q.aufrufe.some((a) => a.aktion === 'eintrag_speichern')).toBe(true));
    const d = q.aufrufe.find((a) => a.aktion === 'eintrag_speichern')!.daten as { eintrag: { betrag_cent: number; datum: string; quelle: string } };
    expect(d.eintrag).toMatchObject({ betrag_cent: 7777, datum: '2026-11-28', quelle: 'nachtrag' });
  });
});

describe('Mehr Angaben', () => {
  it('öffnet, wenn der Anlass erst nach dem Öffnen vorbelegt wird', async () => {
    vorbelegung.an = true;
    await oeffne('#/erfassen');
    const knopf = await screen.findByRole('button', { name: 'Mehr Angaben' });
    await waitFor(() => expect(knopf.getAttribute('aria-expanded')).toBe('true'));
    expect((screen.getByRole('textbox', { name: /Anlass/ }) as HTMLInputElement).value).toBe('Urlaub Kärnten 2026');
  });

  it('bleibt zu ohne Vorbelegung', async () => {
    await oeffne('#/erfassen');
    expect(screen.getByRole('button', { name: 'Mehr Angaben' }).getAttribute('aria-expanded')).toBe('false');
  });
});
