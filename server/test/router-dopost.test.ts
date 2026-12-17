/** A4: `doPost` liefert immer JSON, auch bei einer Ausnahme (Befund B2). */
import { API_VERSION } from '@haushalt/shared/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Umgebung } from '../src/kern/umgebung';
import { erzeugeTestUmgebung } from './attrappen/index';

/** Die Umgebung, die der gemockte Adapter liefert; `null` = Adapter wirft. */
const zustand = vi.hoisted(() => ({ umgebung: null as unknown }));

vi.mock('../src/gas/index', () => ({
  bauUmgebung: (): Umgebung => {
    if (zustand.umgebung === null) throw new Error('Adapter kaputt');
    return zustand.umgebung as Umgebung;
  },
  richteEin: () => {},
}));

interface TextAusgabe {
  inhalt: string;
  mime: string | null;
}

/** Nachbau von ContentService, soweit `haupt.ts` ihn braucht. */
function contentServiceAttrappe() {
  return {
    MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
    createTextOutput(inhalt: string) {
      const ausgabe: TextAusgabe & { setMimeType(m: string): TextAusgabe } = {
        inhalt,
        mime: null,
        setMimeType(m: string) {
          ausgabe.mime = m;
          return ausgabe;
        },
      };
      return ausgabe;
    },
  };
}

function lies(ausgabe: unknown): unknown {
  const a = ausgabe as TextAusgabe;
  expect(a.mime).toBe('application/json');
  return JSON.parse(a.inhalt);
}

describe('A4 doPost liefert immer JSON', () => {
  beforeEach(() => {
    vi.stubGlobal('ContentService', contentServiceAttrappe());
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    zustand.umgebung = null;
  });

  it('Ausnahme beim Bau der Umgebung → SERVER als JSON', async () => {
    const { doPost } = await import('../src/haupt');
    expect(lies(doPost({ postData: { contents: '{}' } }))).toMatchObject({ ok: false, fehler: { code: 'SERVER' } });
  });

  it.each([[{}], [{ postData: {} }], [undefined]])('Ereignis ohne Inhalt %j → JSON-Fehler', async (ereignis) => {
    zustand.umgebung = erzeugeTestUmgebung();
    const { doPost } = await import('../src/haupt');
    expect(lies(doPost(ereignis as never))).toMatchObject({ ok: false, fehler: { code: 'UNGUELTIG' } });
  });

  it('kaputtes JSON → UNGUELTIG als JSON', async () => {
    zustand.umgebung = erzeugeTestUmgebung();
    const { doPost } = await import('../src/haupt');
    expect(lies(doPost({ postData: { contents: '{nicht json' } }))).toMatchObject({ ok: false, fehler: { code: 'UNGUELTIG' } });
  });

  it('Aktion wirft unerwartet → SERVER als JSON, kein HTML', async () => {
    const u = erzeugeTestUmgebung();
    zustand.umgebung = u;
    const { doPost } = await import('../src/haupt');
    const { stelleSitzungAus } = await import('../src/kern/sitzung');
    const contents = JSON.stringify({ v: API_VERSION, aktion: 'sync', sitzung: stelleSitzungAus(u, 'A').sitzung, daten: { seit_rev: 0 } });
    vi.spyOn(u.tabellen, 'lies').mockImplementation(() => { throw new Error('x'); });
    expect(lies(doPost({ postData: { contents } }))).toMatchObject({ ok: false, fehler: { code: 'SERVER' } });
  });

  it('Anmeldung über doPost → Erfolg als JSON', async () => {
    const u = erzeugeTestUmgebung();
    zustand.umgebung = u;
    const exp = String(Math.floor(u.uhr.jetzt().getTime() / 1000) + 3000);
    u.netz.drehbuch.push({
      wenn: /tokeninfo/,
      antwort: { status: 200, text: JSON.stringify({ iss: 'accounts.google.com', aud: 'test-client.apps.googleusercontent.com', email: 'a@example.com', email_verified: 'true', exp }) },
    });
    const { doPost } = await import('../src/haupt');
    const contents = JSON.stringify({ v: API_VERSION, aktion: 'anmelden', sitzung: '', daten: { id_token: 't' } });
    expect(lies(doPost({ postData: { contents } }))).toMatchObject({ ok: true, daten: { person: 'A' } });
  });

  it('doGet liefert die API-Version als JSON', async () => {
    const { doGet } = await import('../src/haupt');
    expect(lies(doGet())).toEqual({ ok: true, api_version: API_VERSION });
  });
});
