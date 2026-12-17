/** Anmeldung: Sitzung speichern, GIS nur bei Bedarf laden, still anmelden, W12 (Abmelden löscht alle Speicher). */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { konfiguriereKlient, setzeKlientZurueck } from '../../src/api/klient';
import { GIS_URL, holeIdTokenStill, ladeGis, setzeGisZurueck } from '../../src/anmeldung/gis';
import { loescheLokaleDaten, meldeAn, meldeStillAn } from '../../src/anmeldung/index';
import { leseSitzung, speichereSitzung } from '../../src/anmeldung/sitzung';
import { oeffneDb } from '../../src/daten/db';
import { EINSTELLUNGEN_SCHLUESSEL } from '../../src/einstellungen/typen';
import { VertragsServer } from './hilfen/vertragsServer';

let server: VertragsServer;

/** Eine Attrappe von `google.accounts.id`. */
function gisAttrappe(token: string | null) {
  let rueckruf: ((a: { credential: string }) => void) | undefined;
  const id = {
    initialize: vi.fn((cfg: { callback: (a: { credential: string }) => void }) => {
      rueckruf = cfg.callback;
    }),
    prompt: vi.fn(() => {
      if (token) setTimeout(() => rueckruf?.({ credential: token }), 0);
    }),
    renderButton: vi.fn(),
    disableAutoSelect: vi.fn(),
    cancel: vi.fn(),
  };
  (globalThis as unknown as { google: unknown }).google = { accounts: { id } };
  return id;
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  delete (globalThis as unknown as { google?: unknown }).google;
  setzeGisZurueck();
  server = new VertragsServer();
  setzeKlientZurueck();
  konfiguriereKlient({ url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch });
});
afterEach(() => {
  delete (globalThis as unknown as { google?: unknown }).google;
});

describe('Sitzung', () => {
  it('meldeAn tauscht das ID-Token gegen ein Sitzungstoken und speichert Person und Namen', async () => {
    const e = await meldeAn('dev:B');
    expect(e.ok).toBe(true);
    expect(leseSitzung()).toMatchObject({ person: 'B', namen: { A: 'Erste', B: 'Zweite' } });
    expect(server.sitzungen.has(leseSitzung()!.sitzung)).toBe(true);
  });

  it('kaputter Speicher ergibt keine Sitzung', () => {
    localStorage.setItem('hr.sitzung', '{kaputt');
    expect(leseSitzung()).toBeNull();
  });

  it('abgelehnte Anmeldung speichert nichts', async () => {
    const e = await meldeAn('dev:C');
    expect(e).toMatchObject({ ok: false, code: 'NICHT_ERLAUBT' });
    expect(leseSitzung()).toBeNull();
  });
});

describe('Google Identity Services', () => {
  it('das Skript wird erst bei Bedarf und nur einmal geladen', async () => {
    // Eigenes Dokument-Stück: happy-dom lädt keine fremden Skripte, deshalb wird das Element nur gesammelt.
    const skripte: HTMLScriptElement[] = [];
    const dok = {
      createElement: (tag: string) => document.createElement(tag),
      head: { appendChild: (el: HTMLScriptElement) => skripte.push(el) },
    } as unknown as Document;
    const p1 = ladeGis(dok);
    const p2 = ladeGis(dok);
    expect(skripte.length).toBe(1);
    expect(skripte[0]!.src).toBe(GIS_URL);
    gisAttrappe(null);
    skripte[0]!.dispatchEvent(new Event('load'));
    const [g1, g2] = await Promise.all([p1, p2]);
    expect(g1).toBe(g2);
  });

  it('ist Google schon da, wird kein Skript eingefügt', async () => {
    gisAttrappe(null);
    await ladeGis();
    expect(document.querySelectorAll('script').length).toBe(0);
  });

  it('holeIdTokenStill liefert das Token aus One Tap', async () => {
    const id = gisAttrappe('dev:A');
    await expect(holeIdTokenStill('client-1')).resolves.toBe('dev:A');
    // Sicherheit (Koordination): kein `auto_select`, ein verlorenes Handy meldet sich nicht still neu an.
    expect(id.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'client-1', auto_select: false }));
  });

  it('holeIdTokenStill liefert null, wenn nichts kommt', async () => {
    gisAttrappe(null);
    await expect(holeIdTokenStill('client-1', { zeitgrenze_ms: 10 })).resolves.toBeNull();
  });

  it('meldeStillAn meldet über One Tap und den Server an', async () => {
    gisAttrappe('dev:A');
    await expect(meldeStillAn('client-1')).resolves.toBe(true);
    expect(leseSitzung()?.person).toBe('A');
  });

  it('meldeStillAn ohne Client-ID tut nichts', async () => {
    await expect(meldeStillAn('')).resolves.toBe(false);
  });
});

describe('W12 Abmelden', () => {
  it('löscht alle Speicher, die Einstellungen am Gerät bleiben', async () => {
    localStorage.setItem(EINSTELLUNGEN_SCHLUESSEL, JSON.stringify({ v: 1, thema: 'petrol' }));
    speichereSitzung({ sitzung: 's', person: 'A', namen: { A: 'x', B: 'y' }, gueltig_bis: '' });
    const db = await oeffneDb('abmelden');
    await db.lege('eintraege', { id: 'e1' });
    await db.lege('warteschlange', { op_id: 'o1', erstellt_am: '' });
    await db.lege('beleg_bilder', { beleg_id: 'b1' });
    db.schliesse();

    await loescheLokaleDaten('abmelden');

    expect(leseSitzung()).toBeNull();
    expect(localStorage.getItem(EINSTELLUNGEN_SCHLUESSEL)).toContain('petrol');
    const neu = await oeffneDb('abmelden');
    expect(await neu.alle('eintraege')).toEqual([]);
    expect(await neu.alle('warteschlange')).toEqual([]);
    expect(await neu.alle('beleg_bilder')).toEqual([]);
    neu.schliesse();
  });

  it('ruft disableAutoSelect, wenn Google geladen ist (verlorenes Handy)', async () => {
    const id = gisAttrappe(null);
    await loescheLokaleDaten('abmelden2');
    expect(id.disableAutoSelect).toHaveBeenCalled();
  });
});
