/** Gemeinsamer Aufbau der Tour-Tests: echte Quelle (Vertrags-Server, fake-indexeddb), Vorführ-Quelle aus 2G, Testseite. */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { konfiguriereKlient } from '../../src/api/klient';
import { aktuellerPfad, geheZu, starteRouter } from '../../src/router';
import { einstellungenBuehne } from '../../src/tour/buehne';
import { beende, bereit, laeuft, schrittNr, tourBereit } from '../../src/tour/index';
import { TourEbene } from '../../src/tour/TourEbene';
import { erzeugeVorfuehrQuelle } from '../../src/vorfuehrung/index';
import * as z from '../../src/zustand/index';
import { setzeVorfuehrLader } from '../../src/zustand/quelle';
import { baueAuf, type Aufbau } from '../daten/hilfen/aufbau';
import { beispielEintrag } from '../daten/quelle.vertrag';
import { neueId } from '../../src/zustand/aktionen';
import { setzeProtokollZurueck, Testseite } from './testseite';

export interface TourAufbau extends Aufbau {
  /** Zahl der Aufrufe an den Server seit dem Aufbau. */
  netz: { aufrufe: number };
}

export async function baueTourAuf(opt: { angemeldet?: boolean } = {}): Promise<TourAufbau> {
  const a = await baueAuf();
  // Echte Daten: ein gesendeter Eintrag und einer, der noch in der Warteschlange wartet.
  await a.quelle.fuehreAus('eintrag_speichern', { op_id: neueId(), basis_version: null, eintrag: beispielEintrag(a.quelle.heute(), { betrag_cent: 1111 }) });
  await a.quelle.sendeJetzt();
  a.server.offline = true;
  await a.quelle.fuehreAus('eintrag_speichern', { op_id: neueId(), basis_version: null, eintrag: beispielEintrag(a.quelle.heute(), { betrag_cent: 2222 }) });
  await a.quelle.sendeJetzt(); // scheitert (kein Netz); der Eintrag bleibt in der Warteschlange
  const netz = { aufrufe: 0 };
  const serverFetch = a.server.fetch as typeof fetch;
  konfiguriereKlient({
    url: 'https://beispiel.test/exec',
    fetch: ((...args: Parameters<typeof fetch>) => {
      netz.aufrufe++;
      return serverFetch(...args);
    }) as typeof fetch,
  });
  setzeVorfuehrLader(async () => (ich) => erzeugeVorfuehrQuelle({ ...ich, lesezeit_ms: 5 }));
  einstellungenBuehne.ankerWarteMs = 400;
  await z.setzeAktiveQuelle(opt.angemeldet === false ? null : a.quelle);
  starteRouter();
  geheZu('/', {}, { ersetzen: true });
  setzeProtokollZurueck();
  render(
    <>
      <main>
        <Testseite />
      </main>
      <TourEbene />
    </>,
  );
  return { ...a, netz };
}

export async function baueTourAb(a: TourAufbau): Promise<void> {
  if (laeuft.value || z.quellenArt.value === 'vorfuehrung') await beende();
  cleanup();
  setzeVorfuehrLader(null);
  await z.setzeAktiveQuelle(null);
  await a.aufraeumen();
}

/** Wartet, bis der Schritt `nr` (ab 0) vorbereitet ist. */
export async function warteAufSchritt(nr: number): Promise<void> {
  await waitFor(() => {
    if (schrittNr.value !== nr) throw new Error(`Schritt ${schrittNr.value} statt ${nr}`);
  });
  await tourBereit();
  await waitFor(() => {
    if (!bereit.value) throw new Error('nicht bereit');
  });
}

/** Tippt in der Sprechblase oder im Band auf den Knopf `name`. */
export function tippeTour(name: string): void {
  const knopf = [...document.querySelectorAll<HTMLButtonElement>('.tour-ebene button')].find((k) => (k.textContent ?? '').trim() === name);
  if (!knopf) throw new Error(`Knopf „${name}“ fehlt in der Tour`);
  fireEvent.click(knopf);
}

export function anker(name: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
  if (!el) throw new Error(`Anker ${name} fehlt`);
  return el;
}

export function knopfIn(wurzel: HTMLElement, name: string): HTMLElement {
  const k = [...wurzel.querySelectorAll<HTMLElement>('button, a')].find((x) => (x.getAttribute('aria-label') ?? x.textContent ?? '').trim() === name);
  if (!k) throw new Error(`Knopf ${name} fehlt`);
  return k;
}

export { aktuellerPfad };
