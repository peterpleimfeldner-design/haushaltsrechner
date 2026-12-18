/**
 * Dauerhafter Klick-Test über alle Routen (Stabilitätstest 18.12.2026), mit den Beispieldaten der Vorführung
 * in der echten Hülle und mit eingeschalteter Überblendung (verzögerter Rückruf wie am Handy):
 *
 * - jede Route einzeln: Seite erscheint, keine Fehlerseite, kein „NaN“ oder „undefined“ im Text;
 * - Blätter (Erfassen, Eintrag) schließen mit „Schließen“, Escape und Zurück, danach steht die Seite darunter;
 * - rasendes Hin- und Herwechseln: am Ende steht genau die zuletzt gewählte Seite;
 * - kein `console.error`, kein Fehler am Fenster, keine unbehandelte Ablehnung (Vitest bricht dann ab).
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { erweiterungen } from '../../src/erweiterungen/index';
import { Huelle } from '../../src/huelle';
import { konfig } from '../../src/konfig';
import { aktuellerPfad, alleRouten, geheZu, starteRouter } from '../../src/router';
import { hilfeOffen } from '../../src/seiten/hilfe/blatt';
import { setzeVerkleinerer } from '../../src/seiten/erfassen/beleg';
import { UNTERSEITEN } from '../../src/seiten/mehr/index';
import { erzeugeVorfuehrQuelle } from '../../src/vorfuehrung/index';
import * as z from '../../src/zustand/index';
import { zugriff } from '../../src/zustand/start';

const lange = { timeout: 10_000 };

/** Erwartete Überschrift der Hauptseiten. */
const HAUPTSEITEN: Record<string, string> = {
  '/': 'Start',
  '/eintraege': 'Einträge',
  '/pruefen': 'Schon erfasst?',
  '/abrechnung': 'Abrechnung',
  '/auswertung': 'Auswertung',
  '/export': 'Daten speichern',
  '/mehr': 'Mehr',
  '/hilfe': 'Hilfe',
};

type Rueckruf = () => void;
interface VtDoc {
  startViewTransition?: (fn: Rueckruf) => unknown;
}

let fehler: string[] = [];
const beiFehler = (e: ErrorEvent) => fehler.push(`Fenster: ${e.message}`);

beforeEach(async () => {
  localStorage.clear();
  setzeVerkleinerer(async (b) => b);
  localStorage.setItem('hr.einstellungen', JSON.stringify({ v: 1, tour: { gesehen_version: 99, am: '2026-12-01T00:00:00Z' }, tipps: { aus: true, gesehen: [] } }));
  await z.setzeAktiveQuelle(erzeugeVorfuehrQuelle({ lesezeit_ms: 5 }));
  zugriff.value = 'angemeldet';
  starteRouter();
  // Überblendung an, der Browser ruft wie am Handy erst etwas später zurück.
  (document as unknown as VtDoc).startViewTransition = (fn) => {
    const erledigt = new Promise<void>((r) => setTimeout(() => r(fn()), 20));
    const abbruch = Promise.reject(new DOMException('Transition was skipped', 'AbortError'));
    return { updateCallbackDone: erledigt, ready: abbruch, finished: abbruch, skipTransition: () => undefined };
  };
  fehler = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    fehler.push(`console.error: ${args.map(String).join(' ')}`);
  });
  window.addEventListener('error', beiFehler);
});

afterEach(async () => {
  window.removeEventListener('error', beiFehler);
  vi.restoreAllMocks();
  cleanup();
  delete (document as unknown as VtDoc).startViewTransition;
  hilfeOffen.value = false;
  zugriff.value = 'unbekannt';
  setzeVerkleinerer(null);
  await z.setzeAktiveQuelle(null);
  location.hash = '';
});

function hauptText(): string {
  return document.querySelector('main')?.textContent ?? '';
}

function ueberschriften(): string[] {
  return [...document.querySelectorAll('main h1')].map((h) => h.textContent ?? '');
}

function pruefeSeite(pfad: string): void {
  const text = hauptText();
  expect(text, `${pfad}: Fehlerseite`).not.toMatch(/Diese Seite gibt es nicht|ließ sich nicht laden/);
  expect(text, `${pfad}: kaputte Zahl oder Lücke`).not.toMatch(/NaN|undefined|Infinity|\[object Object\]/);
}

async function starteHuelle(): Promise<void> {
  geheZu('/', {}, { ersetzen: true });
  render(<Huelle erweiterungen={erweiterungen} />);
  await screen.findByRole('heading', { level: 1, name: 'Start' }, lange);
  await waitFor(() => expect(z.eintraege.value.length).toBeGreaterThan(0), lange);
}

/** Alle Pfade der App mit Beispielwerten für die Platzhalter. */
function allePfade(): string[] {
  const id = z.eintraege.value[0]!.id;
  const routen = alleRouten(erweiterungen, z.gemeinsameEinstellungen.value as unknown as Record<string, string>, { entwicklung: konfig.entwicklung });
  const pfade: string[] = [];
  for (const r of routen) {
    if (r.pfad === '/anmelden' || r.pfad === '/galerie') continue;
    if (r.pfad === '/mehr/:unterseite') {
      for (const name of Object.keys(UNTERSEITEN)) pfade.push(`/mehr/${name}`);
      continue;
    }
    pfade.push(
      r.pfad
        .replace(':id', r.pfad.startsWith('/eintrag') ? id : 'gibt-es-nicht')
        .replace(':monat', '2026-11')
        .replace(':thema', 'erfassen')
        .replace(':unterseite', 'ueber'),
    );
  }
  return pfade;
}

describe('Klick-Test über alle Routen', { timeout: 120_000 }, () => {
  it('jede Route zeigt ihre Seite ohne Fehler', async () => {
    await starteHuelle();
    const pfade = allePfade();
    expect(pfade.length).toBeGreaterThan(20);
    for (const pfad of pfade) {
      act(() => geheZu(pfad));
      await waitFor(() => expect(aktuellerPfad.value).toBe(pfad));
      const erwartet = HAUPTSEITEN[pfad];
      if (erwartet) {
        await waitFor(() => expect(ueberschriften()).toEqual([erwartet]), lange);
      } else {
        // Blatt oder Unterseite: eine Überschrift oder ein Dialog ist da.
        await waitFor(() => expect(document.querySelectorAll('main h1, [role="dialog"]').length).toBeGreaterThan(0), lange);
        await new Promise((r) => setTimeout(r, 60));
      }
      pruefeSeite(pfad);
    }
    expect(fehler).toEqual([]);
  });

  it('Blätter schließen mit „Schließen“, Escape und Zurück; danach steht die richtige Seite', async () => {
    await starteHuelle();
    const id = z.eintraege.value[0]!.id;
    // Ein Eintrag kehrt dorthin zurück, woher man kam; Erfassen schließt immer zur Startseite (E1).
    const ziele: [string, string][] = [
      [`/eintrag/${id}`, '/eintraege'],
      ['/erfassen', '/'],
    ];
    for (const art of ['Schließen', 'Escape', 'Zurück'] as const) {
      for (const [pfad, zurueck] of ziele) {
        act(() => geheZu('/eintraege'));
        await waitFor(() => expect(ueberschriften()).toEqual(['Einträge']), lange);
        act(() => geheZu(pfad));
        const blatt = await screen.findByRole('dialog', {}, lange);
        await new Promise((r) => setTimeout(r, 60));
        if (art === 'Schließen') fireEvent.click(within(blatt).getByRole('button', { name: 'Schließen' }));
        else if (art === 'Escape') fireEvent.keyDown(blatt, { key: 'Escape' });
        else act(() => history.back());
        await waitFor(() => expect(aktuellerPfad.value, `${art} ${pfad}`).toBe(zurueck), lange);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), lange);
        await waitFor(() => expect(ueberschriften()).toEqual([HAUPTSEITEN[zurueck]]), lange);
      }
    }
    expect(fehler).toEqual([]);
  });

  it('nach dem Schließen eines Eintrags führt ein einziges Zurück zur Seite davor (kein doppelter Verlaufseintrag)', async () => {
    // Befund 18.12.: Start → Einträge → Eintrag öffnen → Schließen. Danach blieb „Zurück“ einmal auf „Einträge“.
    await starteHuelle();
    const id = z.eintraege.value[0]!.id;
    act(() => geheZu('/eintraege'));
    await waitFor(() => expect(ueberschriften()).toEqual(['Einträge']), lange);
    for (const art of ['Schließen', 'Zurück'] as const) {
      act(() => geheZu(`/eintrag/${id}`));
      const blatt = await screen.findByRole('dialog', { name: 'Eintrag' }, lange);
      await new Promise((r) => setTimeout(r, 60));
      if (art === 'Schließen') fireEvent.click(within(blatt).getByRole('button', { name: 'Schließen' }));
      else act(() => history.back());
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), lange);
      await waitFor(() => expect(aktuellerPfad.value, art).toBe('/eintraege'), lange);
      await new Promise((r) => setTimeout(r, 700));
    }
    // Ein Zurück: weg von „Einträge“, zurück auf Start.
    act(() => history.back());
    await waitFor(() => expect(aktuellerPfad.value).toBe('/'), lange);
    await waitFor(() => expect(ueberschriften()).toEqual(['Start']), lange);
    expect(fehler).toEqual([]);
  });

  it('Eintrag öffnen, bearbeiten, speichern, wieder öffnen und löschen: kein Hänger, keine Fehler', async () => {
    await starteHuelle();
    act(() => geheZu('/eintraege'));
    await waitFor(() => expect(ueberschriften()).toEqual(['Einträge']), lange);
    const id = z.eintraege.value.find((e) => e.abrechnung_id === '' && !e.geloescht)!.id;

    act(() => geheZu(`/eintrag/${id}`));
    let blatt = await screen.findByRole('dialog', { name: 'Eintrag' }, lange);
    fireEvent.click(within(within(blatt).getByRole('group', { name: 'Kategorie' })).getByRole('button', { name: /^Tanken/ }));
    const speichern = within(blatt).getByRole('button', { name: 'Speichern' });
    // ungeduldig: dreimal tippen
    fireEvent.click(speichern);
    fireEvent.click(speichern);
    fireEvent.click(speichern);
    await waitFor(() => expect(aktuellerPfad.value).toBe('/eintraege'), lange);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), lange);
    expect(z.eintraege.value.find((e) => e.id === id)?.kategorie_id).toBe('tanken');

    act(() => geheZu(`/eintrag/${id}`));
    blatt = await screen.findByRole('dialog', { name: 'Eintrag' }, lange);
    fireEvent.click(within(blatt).getByRole('button', { name: 'Eintrag löschen' }));
    await waitFor(() => expect(aktuellerPfad.value).toBe('/eintraege'), lange);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), lange);
    expect(z.eintraege.value.find((e) => e.id === id)?.geloescht ?? true).toBe(true);
    expect(ueberschriften()).toEqual(['Einträge']);
    expect(fehler).toEqual([]);
  });

  it('rasend schnelles Wechseln: am Ende steht genau die zuletzt gewählte Seite', async () => {
    await starteHuelle();
    const reihen = [
      ['/eintraege', '/', '/auswertung', '/eintraege', '/mehr', '/'],
      ['/', '/eintraege', '/', '/eintraege'],
      ['/auswertung', '/abrechnung', '/pruefen', '/auswertung'],
      ['/mehr', '/hilfe', '/export', '/mehr'],
    ];
    for (const reihe of reihen) {
      for (const [i, pfad] of reihe.entries()) {
        act(() => geheZu(pfad));
        // abwechselnd sofort und nach einer kurzen Pause (Seite lädt gerade, Überblendung läuft)
        if (i % 2 === 1) await new Promise((r) => setTimeout(r, 5));
      }
      const ziel = reihe[reihe.length - 1]!;
      // länger als jede Überblendung und als die Notfallfrist
      await new Promise((r) => setTimeout(r, 450));
      await waitFor(() => expect(ueberschriften()).toEqual([HAUPTSEITEN[ziel]]), lange);
      await new Promise((r) => setTimeout(r, 100));
      expect(ueberschriften(), `nach ${reihe.join(' → ')}`).toEqual([HAUPTSEITEN[ziel]]);
    }
    expect(fehler).toEqual([]);
  });
});
