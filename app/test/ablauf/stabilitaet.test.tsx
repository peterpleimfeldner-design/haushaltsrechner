/**
 * Stabilitätstest 18.12.2026 (Peter: „App hängt nach Eintrag öffnen und schließen“).
 * Je Befund ein Test, der ohne die Korrektur scheitert:
 *
 * S1 Schnell hin und zurück (Start → Einträge → Start), während der Browser noch überblendet:
 *    Die veraltete Überblendung setzte danach „Einträge“ ein, obwohl die Adresse „Start“ zeigte.
 * S2 Ein offenes Blatt, das sich neu aufbaut (Datenstand ändert sich: Vorführung beendet, Eintrag
 *    gespeichert, Abgleich), nahm per `history.back()` den Verlaufseintrag des eigenen Nachfolgers weg.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Huelle } from '../../src/huelle';
import { hilfeOffen } from '../../src/seiten/hilfe/blatt';
import { setzeVerkleinerer } from '../../src/seiten/erfassen/beleg';
import { aktuellerPfad, geheZu, starteRouter } from '../../src/router';
import { Blatt } from '../../src/ui/Blatt';
import * as z from '../../src/zustand/index';
import { zugriff } from '../../src/zustand/start';
import { testQuelle } from '../seiten/erfassen/hilfen';
import { setzeBewegung } from '../ui/hilfen';

const lange = { timeout: 10_000 };

type Rueckruf = () => void;
interface VtDoc {
  startViewTransition?: (fn: Rueckruf) => unknown;
}

describe('S1 Seitenwechsel während einer Überblendung', { timeout: 30_000 }, () => {
  let wartend: Rueckruf[] = [];

  beforeEach(async () => {
    localStorage.clear();
    setzeVerkleinerer(async (b) => b);
    localStorage.setItem('hr.einstellungen', JSON.stringify({ v: 1, tour: { gesehen_version: 99, am: '2026-12-01T00:00:00Z' }, tipps: { aus: true, gesehen: [] } }));
    await z.setzeAktiveQuelle(testQuelle([]));
    zugriff.value = 'angemeldet';
    starteRouter();
    // Browser, der den Rückruf der Überblendung erst später aufruft (wie am Handy beobachtet).
    wartend = [];
    (document as unknown as VtDoc).startViewTransition = (fn) => {
      wartend.push(fn);
      const nie = new Promise<void>(() => undefined);
      return { updateCallbackDone: nie, ready: nie, finished: nie, skipTransition: () => undefined };
    };
  });

  afterEach(async () => {
    cleanup();
    delete (document as unknown as VtDoc).startViewTransition;
    hilfeOffen.value = false;
    zugriff.value = 'unbekannt';
    setzeVerkleinerer(null);
    await z.setzeAktiveQuelle(null);
    location.hash = '';
  });

  it('Start → Einträge → sofort zurück zu Start: am Ende steht Start, nicht die veraltete Seite', async () => {
    geheZu('/', {}, { ersetzen: true });
    render(<Huelle erweiterungen={[]} />);
    await screen.findByRole('heading', { level: 1, name: 'Start' }, lange);

    geheZu('/eintraege');
    await waitFor(() => expect(wartend.length).toBe(1), lange);
    // Noch bevor der Browser umschaltet, tippt man auf „Start“.
    geheZu('/');
    await waitFor(() => expect(aktuellerPfad.value).toBe('/'));
    await new Promise((r) => setTimeout(r, 50));

    // Jetzt kommt der verspätete Rückruf der ersten Überblendung.
    act(() => {
      for (const fn of wartend.splice(0)) fn();
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('heading', { level: 1, name: 'Einträge' })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Start' })).toBeTruthy();
  });

  it('auch nach der Notfallfrist (Änderung ohne Rückruf) gewinnt die zuletzt gewählte Seite', async () => {
    geheZu('/', {}, { ersetzen: true });
    render(<Huelle erweiterungen={[]} />);
    await screen.findByRole('heading', { level: 1, name: 'Start' }, lange);
    geheZu('/eintraege');
    await waitFor(() => expect(wartend.length).toBe(1), lange);
    geheZu('/');
    // Die Notfallfrist von `uebergang` (300 ms) läuft ab und schaltet ohne Rückruf.
    await new Promise((r) => setTimeout(r, 450));
    expect(screen.queryByRole('heading', { level: 1, name: 'Einträge' })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Start' })).toBeTruthy();
  });
});

describe('S2 Blatt baut sich neu auf, während es offen ist', () => {
  let echtesZurueck: History['back'];
  beforeEach(() => {
    setzeBewegung('aus');
    history.replaceState(null, '', '#/liste');
    // Wie im Browser: `back()` wirkt erst in einer späteren Aufgabe (happy-dom sofort).
    echtesZurueck = history.back.bind(history);
    vi.spyOn(history, 'back').mockImplementation(() => {
      setTimeout(() => echtesZurueck(), 5);
    });
  });
  afterEach(() => {
    cleanup();
    setzeBewegung(null);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  /** Wie die Eintragsseite: erst ein Gerippe-Blatt, dann (neuer Datenstand) ein anderes Blatt an derselben Stelle. */
  function Wechselnd(props: { stand: number; onZu: () => void }) {
    const inhalt = <p>Stand {props.stand}</p>;
    // Bewusst verschiedene Elternstruktur je Stand, damit Preact das Blatt neu aufbaut.
    return props.stand % 2 === 0 ? (
      <Blatt offen titel="Eintrag" onSchliessen={props.onZu}>
        {inhalt}
      </Blatt>
    ) : (
      <div>
        <Blatt offen titel="Eintrag" onSchliessen={props.onZu}>
          {inhalt}
        </Blatt>
      </div>
    );
  }

  it('der Verlaufseintrag des Blatts bleibt erhalten; Zurück schließt danach genau dieses Blatt', async () => {
    let setzeStand: (n: number) => void = () => undefined;
    const zu = vi.fn();
    function Probe() {
      const [stand, setze] = useState(0);
      const [offen, setzeOffen] = useState(true);
      setzeStand = setze;
      return offen ? (
        <Wechselnd
          stand={stand}
          onZu={() => {
            zu();
            setzeOffen(false);
          }}
        />
      ) : null;
    }
    const vorher = history.length;
    render(<Probe />);
    await new Promise((r) => setTimeout(r, 60));
    expect(history.length).toBe(vorher + 1);
    expect((history.state as { blatt?: number } | null)?.blatt).toBeDefined();

    // Neuer Datenstand: das Blatt wird neu aufgebaut, bleibt aber offen.
    act(() => setzeStand(1));
    await new Promise((r) => setTimeout(r, 200));
    expect(zu).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Eintrag' })).toBeTruthy();
    expect((history.state as { blatt?: number } | null)?.blatt).toBeDefined();
    // Kein zusätzlicher Verlaufseintrag (sonst bräuchte man zweimal Zurück).
    expect(history.length).toBe(vorher + 1);

    // Zurück-Taste schließt das Blatt.
    act(() => history.back());
    await waitFor(() => expect(zu).toHaveBeenCalledTimes(1));
    expect(location.hash).toBe('#/liste');
  });

  it('Vorführung beenden mit offenem Eintrag: neuer Datenstand und Seitenwechsel ohne Verlaufseintrag führen nicht zurück ins Blatt', async () => {
    // Nachstellen: Mehr → Beispieldaten ansehen → Eintrag öffnen → „Beenden“. Die echten Daten kommen (Blatt baut
    // sich neu auf), gleich danach ersetzt die Tour die Adresse durch `#/mehr` und das Blatt verschwindet.
    // Vorher holte ein verspätetes `history.back()` die Adresse des Eintrags zurück („gibt es nicht mehr“).
    let setzeStand: (n: number) => void = () => undefined;
    let setzeDa: (da: boolean) => void = () => undefined;
    function Probe() {
      const [stand, s] = useState(0);
      const [da, d] = useState(true);
      setzeStand = s;
      setzeDa = d;
      return da ? <Wechselnd stand={stand} onZu={() => d(false)} /> : null;
    }
    history.replaceState(null, '', '#/eintrag/x');
    render(<Probe />);
    await new Promise((r) => setTimeout(r, 60));
    act(() => setzeStand(1));
    history.replaceState(history.state, '', '#/mehr');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    act(() => setzeDa(false));
    await new Promise((r) => setTimeout(r, 400));
    expect(location.hash).toBe('#/mehr');
    expect((history.state as { blatt?: number } | null)?.blatt).toBeUndefined();
  });

  it('baut sich ein Blatt ab, ohne dass ein neues kommt, nimmt es seinen Verlaufseintrag trotzdem zurück', async () => {
    let schliesseVonAussen: () => void = () => undefined;
    function Probe() {
      const [da, setzeDa] = useState(true);
      schliesseVonAussen = () => setzeDa(false);
      return da ? <Wechselnd stand={0} onZu={() => setzeDa(false)} /> : null;
    }
    render(<Probe />);
    await new Promise((r) => setTimeout(r, 60));
    expect((history.state as { blatt?: number } | null)?.blatt).toBeDefined();
    act(() => schliesseVonAussen());
    await waitFor(() => expect((history.state as { blatt?: number } | null)?.blatt).toBeUndefined(), { timeout: 2000 });
    expect(location.hash).toBe('#/liste');
  });
});
