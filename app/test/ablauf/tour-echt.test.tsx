/**
 * Zusammenbau Welle 4: TU3 und TU15 gegen die echten Bildschirme in der echten Hülle.
 * Jeder Schritt der Tour findet sein Ziel auf dem echten Bildschirm (TU15), und die ganze Tour läuft ohne Netz
 * und ohne Schreiben im Handy durch (TU3). Danach sind die eigenen Daten wieder da.
 */
import { cleanup, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { konfiguriereKlient } from '../../src/api/klient';
import { Huelle } from '../../src/huelle';
import { setzeVerkleinerer } from '../../src/seiten/erfassen/beleg';
import { ANKER_BILDSCHIRM } from '../../src/tour/anker';
import { einstellungenBuehne } from '../../src/tour/buehne';
import { beende, bereit, freieVorfuehrung, laeuft, SCHRITTE, schrittNr, starte, tourBereit, ziel } from '../../src/tour/index';
import { erzeugeVorfuehrQuelle } from '../../src/vorfuehrung/index';
import { geheZu, starteRouter } from '../../src/router';
import { neueId } from '../../src/zustand/aktionen';
import * as z from '../../src/zustand/index';
import { setzeVorfuehrLader } from '../../src/zustand/quelle';
import { baueAuf, type Aufbau } from '../daten/hilfen/aufbau';
import { beispielEintrag } from '../daten/quelle.vertrag';
import { setzeBewegung } from '../ui/hilfen';

let a: Aufbau;
let netz = 0;

beforeEach(async () => {
  localStorage.clear();
  setzeBewegung('aus');
  a = await baueAuf();
  await a.quelle.fuehreAus('eintrag_speichern', { op_id: neueId(), basis_version: null, eintrag: beispielEintrag(a.quelle.heute(), { betrag_cent: 1111 }) });
  await a.quelle.sendeJetzt();
  netz = 0;
  const serverFetch = a.server.fetch as typeof fetch;
  konfiguriereKlient({
    url: 'https://beispiel.test/exec',
    fetch: ((...args: Parameters<typeof fetch>) => {
      netz++;
      return serverFetch(...args);
    }) as typeof fetch,
  });
  setzeVorfuehrLader(async () => (ich) => erzeugeVorfuehrQuelle({ ...ich, lesezeit_ms: 5 }));
  setzeVerkleinerer(async (b) => b);
  einstellungenBuehne.ankerWarteMs = 3000;
  await z.setzeAktiveQuelle(a.quelle);
  starteRouter();
  geheZu('/', {}, { ersetzen: true });
});

afterEach(async () => {
  vi.restoreAllMocks();
  if (laeuft.value || z.quellenArt.value === 'vorfuehrung') await beende();
  cleanup();
  setzeVorfuehrLader(null);
  setzeVerkleinerer(null);
  setzeBewegung(null);
  await z.setzeAktiveQuelle(null);
  await a.aufraeumen();
  location.hash = '';
});

async function warteAufSchritt(nr: number): Promise<void> {
  await waitFor(() => expect(schrittNr.value).toBe(nr), { timeout: 5000 });
  await tourBereit();
  await waitFor(() => expect(bereit.value).toBe(true), { timeout: 5000 });
}

describe('TU15/TU3 Tour an den echten Bildschirmen', () => {
  it('jeder Anker steht auf seinem Bildschirm; kein Netz, kein Schreiben; danach eigene Daten', async () => {
    const vorher = z.eintraege.value.map((e) => e.id).sort();
    render(<Huelle erweiterungen={[]} />);
    await waitFor(() => expect(document.querySelector('[data-tour="saldo"]')).not.toBeNull(), { timeout: 10_000 });

    const proto = (globalThis as unknown as { IDBObjectStore: { prototype: Record<string, (...x: unknown[]) => unknown> } }).IDBObjectStore.prototype;
    const schreiben = (['put', 'add', 'delete', 'clear'] as const).map((m) => vi.spyOn(proto, m));
    const globalFetch = vi.spyOn(globalThis, 'fetch');

    await starte();
    const ohneZiel: string[] = [];
    for (let nr = 0; nr < SCHRITTE.length; nr++) {
      await warteAufSchritt(nr);
      const s = SCHRITTE[nr]!;
      if (s.anker) {
        if (!ziel.value) ohneZiel.push(`${s.id} (${ANKER_BILDSCHIRM[s.anker]})`);
        else expect(ziel.value.getAttribute('data-tour')).toBe(s.anker);
      }
      if (nr === SCHRITTE.length - 1) break;
      const knopf = [...document.querySelectorAll<HTMLButtonElement>('.tour-blase button')].find((k) => (k.textContent ?? '').trim() === (s.knopf ?? 'Weiter'));
      expect(knopf, `Knopf in Schritt ${s.id}`).toBeTruthy();
      knopf!.click();
    }
    expect(ohneZiel).toEqual([]);
    expect(netz).toBe(0);
    expect(globalFetch).not.toHaveBeenCalled();
    for (const s of schreiben) expect(s).not.toHaveBeenCalled();

    await beende();
    await waitFor(() => expect(z.quellenArt.value).toBe('echt'));
    expect(z.eintraege.value.map((e) => e.id).sort()).toEqual(vorher);
  }, 60_000);

  it('Ende der Tour: „Weiter umsehen“ behält die Beispieldaten, „Beenden“ bringt die eigenen zurück', async () => {
    const vorher = z.eintraege.value.map((e) => e.id).sort();
    render(<Huelle erweiterungen={[]} />);
    await waitFor(() => expect(document.querySelector('[data-tour="saldo"]')).not.toBeNull(), { timeout: 10_000 });
    await starte('hilfe');
    await warteAufSchritt(SCHRITTE.length - 1);
    const knoepfe = [...document.querySelectorAll<HTMLButtonElement>('.tour-blase button')].map((k) => (k.textContent ?? '').trim());
    expect(knoepfe).toEqual(expect.arrayContaining(['Weiter umsehen', 'Eigene Daten']));
    [...document.querySelectorAll<HTMLButtonElement>('.tour-blase button')].find((k) => k.textContent?.trim() === 'Weiter umsehen')!.click();
    await waitFor(() => expect(freieVorfuehrung.value).toBe(true));
    expect(laeuft.value).toBe(false);
    expect(z.quellenArt.value).toBe('vorfuehrung');
    expect(z.budgets.value.length).toBeGreaterThan(0);
    expect(z.gemeinsameEinstellungen.value.funktion_budget).toBe('an');
    await beende();
    await waitFor(() => expect(z.quellenArt.value).toBe('echt'));
    expect(freieVorfuehrung.value).toBe(false);
    expect(z.eintraege.value.map((e) => e.id).sort()).toEqual(vorher);
  }, 30_000);
});
