/**
 * Tour (Teil 3, 3.11; Teil 4: TU3, TU5–TU11, TU16) gegen eine Testseite mit allen Ankern und die Vorführ-Quelle aus 2G.
 */
import { fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { meldeAbUndLoesche } from '../../src/zustand/start';
import { leseEinstellungen, aendereEinstellungen, TOUR_VERSION } from '../../src/einstellungen/index';
import { ANKER } from '../../src/tour/anker';
import { einstellungenBuehne } from '../../src/tour/buehne';
import {
  beende,
  fragtBeenden,
  laeuft,
  SCHRITTE,
  schrittNr,
  schrittText,
  sollWillkommenZeigen,
  starte,
  tourBereit,
  ziel,
} from '../../src/tour/index';
import { TOUR_BETRAG } from '../../src/tour/schritte';
import { Willkommen } from '../../src/tour/Willkommen';
import * as z from '../../src/zustand/index';
import { aktuellerPfad, anker, baueTourAb, baueTourAuf, knopfIn, tippeTour, warteAufSchritt, type TourAufbau } from './aufbau';
import { protokoll } from './testseite';

let a: TourAufbau;
afterEach(async () => {
  vi.restoreAllMocks();
  await baueTourAb(a);
});

/** Spione für die Abschottung: Netz, Schreibzugriffe auf IndexedDB. */
function spioniere() {
  const globalFetch = vi.spyOn(globalThis, 'fetch');
  const proto = (globalThis as unknown as { IDBObjectStore: { prototype: Record<string, (...x: unknown[]) => unknown> } }).IDBObjectStore.prototype;
  const schreiben = (['put', 'add', 'delete', 'clear'] as const).map((m) => vi.spyOn(proto, m));
  const oeffnen = vi.spyOn(indexedDB, 'open');
  return {
    pruefe: () => {
      expect(globalFetch).not.toHaveBeenCalled();
      expect(a.netz.aufrufe).toBe(0);
      for (const s of schreiben) expect(s).not.toHaveBeenCalled();
      expect(oeffnen).not.toHaveBeenCalled();
    },
  };
}

async function weiterKnopf(nr: number): Promise<void> {
  const s = SCHRITTE[nr]!;
  tippeTour(s.knopf ?? 'Weiter');
  if (nr < SCHRITTE.length - 1) await warteAufSchritt(nr + 1);
}

/** Jeder Schritt über den eigenen Handgriff, so wie ein Mensch tippt. */
async function eigenerHandgriff(nr: number): Promise<void> {
  const s = SCHRITTE[nr]!;
  switch (s.id) {
    case 'plus':
      fireEvent.click(anker(ANKER.plus));
      break;
    case 'ziffernblock':
      for (const t of ['1', '8', 'Komma', '6', '0']) fireEvent.click(knopfIn(anker(ANKER.ziffernblock), t));
      expect(document.querySelector('.betrag-anzeige')?.textContent).toBe(TOUR_BETRAG);
      return weiterKnopf(nr);
    case 'haendler': {
      const feld = anker(ANKER.haendler).querySelector('input')!;
      fireEvent.click(feld);
      fireEvent.input(feld, { target: { value: 'Bi' } });
      await waitFor(() => knopfIn(document.querySelector('.vorschlagsliste') as HTMLElement, 'Billa'));
      fireEvent.click(knopfIn(document.querySelector('.vorschlagsliste') as HTMLElement, 'Billa'));
      await waitFor(() => expect(feld.value).toBe('Billa'));
      return weiterKnopf(nr);
    }
    case 'teilung':
      fireEvent.click(anker(ANKER.teilung).querySelector('button')!);
      break;
    case 'zahlungsart':
      fireEvent.click(knopfIn(anker(ANKER.zahlungsart), 'Pluxee'));
      return weiterKnopf(nr);
    case 'speichern':
      fireEvent.click(anker(ANKER.speichern));
      break;
    case 'foto':
      fireEvent.click(knopfIn(anker(ANKER.foto), 'Foto'));
      break;
    case 'duplikat':
      fireEvent.click(knopfIn(anker(ANKER.duplikat), 'Nicht speichern'));
      break;
    case 'betrag':
      fireEvent.input(anker(ANKER.betrag).querySelector('input')!, { target: { value: '64,37' } });
      await waitFor(() => expect(document.querySelector('.treffer')).not.toBeNull());
      return weiterKnopf(nr);
    case 'filter':
      fireEvent.click(knopfIn(anker(ANKER.filter), 'Lebensmittel dieses Jahr'));
      return weiterKnopf(nr);
    case 'themen':
      fireEvent.click(knopfIn(anker(ANKER.themen), 'Kobalt'));
      return weiterKnopf(nr);
    default:
      return weiterKnopf(nr);
  }
  if (nr < SCHRITTE.length - 1) await warteAufSchritt(nr + 1);
}

/** Nach jedem Schritt: Was muss die Testseite zeigen? */
function pruefeNachSchritt(id: string): void {
  if (id === 'speichern') expect(protokoll.gespeichert).toBe(1);
  if (id === 'foto') expect(protokoll.gelesen).toBe(1);
  if (id === 'duplikat') {
    expect(protokoll.nichtGespeichert).toBe(1);
    expect(protokoll.gespeichert).toBe(1);
  }
}

describe('TU3 Abschottung: die ganze Tour läuft durch', () => {
  for (const art of ['eigener Handgriff', 'Weiter'] as const) {
    it(`Schritt 1 bis 16 über ${art}: kein Netz, kein Schreiben im Handy, Bestand gleich`, async () => {
      a = await baueTourAuf();
      const vorher = await a.quelle.lade();
      expect(vorher.eintraege.length).toBe(2);
      expect(a.quelle.wartende.value.length).toBe(1);
      const warteVorher = structuredClone(a.quelle.wartende.value);
      const spion = spioniere();

      await starte();
      expect(z.quellenArt.value).toBe('vorfuehrung');
      await warteAufSchritt(0);
      for (let nr = 0; nr < SCHRITTE.length; nr++) {
        const s = SCHRITTE[nr]!;
        expect(aktuellerPfad.value, `Bildschirm von Schritt ${nr + 1}`).toBe(s.route);
        if (s.anker) expect(ziel.value, `Ziel von Schritt ${nr + 1}`).toBe(document.querySelector(`[data-tour="${s.anker}"]`));
        expect(document.querySelector('.sprechblase .sprechblase-titel')?.textContent).toBe(s.titel);
        if (art === 'Weiter') await weiterKnopf(nr);
        else await eigenerHandgriff(nr);
        if (nr < SCHRITTE.length - 1) pruefeNachSchritt(s.id);
      }
      await waitFor(() => expect(laeuft.value).toBe(false));
      await waitFor(() => expect(z.eintraege.value).toEqual(vorher.eintraege));
      expect(z.quellenArt.value).toBe('echt');

      spion.pruefe();
      expect(a.quelle.wartende.value).toEqual(warteVorher);
      expect(await a.quelle.lade()).toEqual(vorher);
      expect(z.eintraege.value).toEqual(vorher.eintraege);
      expect(aktuellerPfad.value).toBe('/');
      expect(leseEinstellungen().tour.gesehen_version).toBe(TOUR_VERSION);
    }, 30_000);
  }

  it('außerhalb des Ziels ist ein Tipp wirkungslos', async () => {
    a = await baueTourAuf();
    await starte('plus');
    await warteAufSchritt(2);
    fireEvent.click(document.querySelector('.hilfeknopf')!);
    await new Promise((r) => setTimeout(r, 20));
    expect(aktuellerPfad.value).toBe('/');
    expect(schrittNr.value).toBe(2);
  });

  it('Schritt 4 tippt nicht den Betrag des Beispielbons (keine Warnung in Schritt 8)', () => {
    expect(TOUR_BETRAG).not.toBe('23,45');
  });
});

describe('TU5 Überspringen', () => {
  it('bei jedem Schritt beendet es die Vorführung und bringt die eigenen Daten zurück', async () => {
    a = await baueTourAuf();
    const vorher = await a.quelle.lade();
    for (let nr = 0; nr < SCHRITTE.length; nr++) {
      localStorage.removeItem('hr.einstellungen');
      await starte(SCHRITTE[nr]!.id);
      await warteAufSchritt(nr);
      tippeTour('Überspringen');
      await waitFor(() => expect(z.eintraege.value).toEqual(vorher.eintraege));
      expect(z.quellenArt.value).toBe('echt');
      expect(laeuft.value).toBe(false);
      expect(leseEinstellungen().tour.gesehen_version).toBe(TOUR_VERSION);
      expect(document.querySelector('.tour-ebene')).toBeNull();
    }
    expect(a.netz.aufrufe).toBe(0);
  }, 30_000);
});

describe('TU6/TU7 Blatt „Willkommen“', () => {
  it('erscheint bei leerem Merker, nicht bei gesetztem; „Später“ setzt den Merker; höhere TOUR_VERSION zeigt es wieder', async () => {
    a = await baueTourAuf();
    expect(sollWillkommenZeigen()).toBe(true);
    const r = render(<Willkommen />);
    expect(r.getByText('Sollen wir dir die App in zwei Minuten zeigen? Wir nehmen dafür erfundene Daten.')).toBeTruthy();
    fireEvent.click(r.getByText('Später'));
    expect(leseEinstellungen().tour.gesehen_version).toBe(TOUR_VERSION);
    expect(sollWillkommenZeigen()).toBe(false);
    r.unmount();
    const r2 = render(<Willkommen />);
    expect(r2.queryByText('Später')).toBeNull();
    r2.unmount();
    aendereEinstellungen((e) => ({ ...e, tour: { gesehen_version: TOUR_VERSION - 1, am: null } }));
    expect(sollWillkommenZeigen()).toBe(true);
  });

  it('„Tour starten“ startet die Tour', async () => {
    a = await baueTourAuf();
    const r = render(<Willkommen />);
    fireEvent.click(r.getByText('Tour starten'));
    await warteAufSchritt(0);
    expect(laeuft.value).toBe(true);
    r.unmount();
  });

  it('TU7: Abmelden lässt den Merker stehen; gelöschte Einstellungen zeigen die Tour wieder', async () => {
    a = await baueTourAuf();
    aendereEinstellungen((e) => ({ ...e, tour: { gesehen_version: TOUR_VERSION, am: '2026-12-17T10:00:00Z' } }));
    await meldeAbUndLoesche();
    expect(sollWillkommenZeigen()).toBe(false);
    localStorage.clear();
    expect(sollWillkommenZeigen()).toBe(true);
  });
});

describe('TU8 Einstieg mitten in der Tour', () => {
  it('„Zeig es mir“ bei Doppelt bringt die Vorführung bis zur Warnung', async () => {
    a = await baueTourAuf();
    await starte('duplikat');
    await warteAufSchritt(SCHRITTE.findIndex((s) => s.id === 'duplikat'));
    expect(aktuellerPfad.value).toBe('/erfassen');
    expect(ziel.value).toBe(anker(ANKER.duplikat));
    expect(protokoll.gelesen).toBe(1);
  });

  it('„Zeig es mir“ bei Aufteilen füllt Betrag und Händler vorher aus', async () => {
    a = await baueTourAuf();
    await starte('teilung');
    await warteAufSchritt(5);
    expect(document.querySelector('.betrag-anzeige')?.textContent).toBe(TOUR_BETRAG);
    expect((anker(ANKER.haendler).querySelector('input') as HTMLInputElement).value).toBe('Billa');
  });

  it('jeder Schritt lässt sich direkt anspringen', async () => {
    a = await baueTourAuf();
    for (let nr = 0; nr < SCHRITTE.length; nr++) {
      await starte(SCHRITTE[nr]!.id);
      await warteAufSchritt(nr);
      expect(aktuellerPfad.value).toBe(SCHRITTE[nr]!.route);
      if (SCHRITTE[nr]!.anker) expect(ziel.value).not.toBeNull();
    }
  }, 30_000);
});

describe('TU9 fehlender Anker', () => {
  it('Sprechblase in der Mitte, die Tour läuft weiter', async () => {
    a = await baueTourAuf();
    einstellungenBuehne.ankerWarteMs = 50;
    await starte();
    await warteAufSchritt(0);
    anker(ANKER.saldo).remove();
    tippeTour('Weiter');
    await warteAufSchritt(1);
    expect(ziel.value).toBeNull();
    expect(document.querySelector('.tour-blase-mitte .sprechblase')).not.toBeNull();
    tippeTour('Weiter');
    await warteAufSchritt(2);
  });
});

describe('TU10 Tour ohne Anmeldung', () => {
  it('Namen „Max“ und „Anna“, danach der Anmelde-Bildschirm', async () => {
    a = await baueTourAuf({ angemeldet: false });
    expect(z.aktiveQuelle()).toBeNull();
    await starte('duplikat');
    await warteAufSchritt(10);
    expect(z.namen.value).toEqual({ A: 'Max', B: 'Anna' });
    expect(schrittText()).toContain('Anna');
    await starte('teilung');
    await warteAufSchritt(5);
    expect(schrittText()).toContain('⅓ Max, ⅔ Anna');
    await beende();
    expect(aktuellerPfad.value).toBe('/anmelden');
    expect(z.aktiveQuelle()).toBeNull();
  });
});

describe('TU11 Aussehen bleibt', () => {
  it('das in der Tour gewählte Aussehen bleibt nach dem Ende', async () => {
    a = await baueTourAuf();
    await starte('themen');
    await warteAufSchritt(14);
    fireEvent.click(knopfIn(anker(ANKER.themen), 'Kobalt'));
    tippeTour('Überspringen');
    await waitFor(() => expect(laeuft.value).toBe(false));
    expect(leseEinstellungen().thema).toBe('kobalt');
  });
});

describe('TU16 Zugänglichkeit', () => {
  it('Sprechblase ist ein Dialog mit Namen, Fokus liegt auf dem Ziel', async () => {
    a = await baueTourAuf();
    await starte('speichern');
    await warteAufSchritt(7);
    const dialog = document.querySelector('.sprechblase[role="dialog"]')!;
    const name = document.getElementById(dialog.getAttribute('aria-labelledby')!);
    expect(name?.textContent).toBe('Speichern');
    await waitFor(() => expect(document.activeElement).toBe(anker(ANKER.speichern)));
  });

  it('ohne Ziel liegt der Fokus in der Sprechblase', async () => {
    a = await baueTourAuf();
    await starte();
    await warteAufSchritt(0);
    await waitFor(() => expect(document.querySelector('.sprechblase')!.contains(document.activeElement)).toBe(true));
  });

  it('Zurück-Taste geht einen Schritt zurück, im ersten Schritt fragt sie „Tour beenden?“', async () => {
    a = await baueTourAuf();
    await starte('saldo');
    await warteAufSchritt(1);
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    await warteAufSchritt(0);
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    await waitFor(() => expect(fragtBeenden.value).toBe(true));
    expect(document.querySelector('.sprechblase-titel')?.textContent).toBe('Tour beenden?');
    tippeTour('Tour beenden');
    await waitFor(() => expect(laeuft.value).toBe(false));
    expect(z.quellenArt.value).toBe('echt');
  });

  it('Escape in der Sprechblase geht einen Schritt zurück', async () => {
    a = await baueTourAuf();
    await starte('plus');
    await warteAufSchritt(2);
    fireEvent.keyDown(document.querySelector('.sprechblase')!, { key: 'Escape' });
    await warteAufSchritt(1);
    await tourBereit();
  });
});

describe('Feinschliff: Tour Schritt 1', () => {
  it('wiederholt nicht den Bandtext, sondern sagt, was die Tour zeigt', async () => {
    const { SCHRITTE } = await import('../../src/tour/schritte');
    const { BAND_TEXT } = await import('../../src/tour/TourEbene');
    const text = SCHRITTE[0]!.text({ namen: { A: 'Peter', B: 'Sabine' }, person: 'A', merker: new Set() });
    expect(text).toBe(`In ${SCHRITTE.length} Schritten trägst du eine Ausgabe ein, teilst sie auf und siehst die Abrechnung.`);
    expect(text).not.toContain('erfundenen Daten');
    expect(BAND_TEXT).toContain('erfundenen Daten');
  });
});
