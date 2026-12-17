/** K14: Router – Umschlag lesen, Sitzung prüfen, Aktion aufrufen, Fehler als JSON (Teil 1, 1.4). */
import { API_VERSION, type Aktion, type AntwortUmschlag } from '@haushalt/shared/api';
import { describe, expect, it, vi } from 'vitest';
import { AKTIONS_TABELLE } from '../src/kern/aktionen/index';
import { verarbeiteAnfrage, type AktionsTabelle } from '../src/kern/router';
import { stelleSitzungAus } from '../src/kern/sitzung';
import { AktionsFehler, type AktionsKontext } from '../src/kern/umgebung';
import { erzeugeTestUmgebung, type TestUmgebung } from './attrappen/index';

const TAG_MS = 86_400_000;

function anfrage(aktion: string, sitzung: string, daten: unknown = {}, v: unknown = API_VERSION): string {
  return JSON.stringify({ v, aktion, sitzung, daten });
}

function sitzungFuer(u: TestUmgebung, person: 'A' | 'B' = 'A'): string {
  return stelleSitzungAus(u, person).sitzung;
}

/** Tabelle mit einer eigenen Rumpf-Aktion für `sync`; alles andere bleibt wie im Vertrag. */
function tabelleMit(aktion: Aktion, funktion: (k: AktionsKontext, d: unknown) => unknown): AktionsTabelle {
  return { ...AKTIONS_TABELLE, [aktion]: funktion } as AktionsTabelle;
}

function fehlercode(antwort: AntwortUmschlag): string {
  if (antwort.ok) throw new Error(`Erfolg statt Fehler: ${JSON.stringify(antwort)}`);
  return antwort.fehler.code;
}

describe('K14 Router', () => {
  it('Rumpf-Aktion läuft durch den ganzen Router: Kontext, Daten, Antwort, Serverzeit', () => {
    const u = erzeugeTestUmgebung({ uhr: '2026-12-17T09:12:33.456Z' });
    const sitzung = sitzungFuer(u, 'B');
    const rumpf = vi.fn((k: AktionsKontext, d: unknown) => ({ erhalten: d, person: k.person, heute: k.heute }));
    const antwort = verarbeiteAnfrage(u, anfrage('sync', sitzung, { seit_rev: 0 }), tabelleMit('sync', rumpf));
    expect(antwort).toEqual({
      ok: true,
      daten: { erhalten: { seit_rev: 0 }, person: 'B', heute: '2026-12-17' },
      server_zeit: '2026-12-17T09:12:33Z',
    });
    const k = rumpf.mock.calls[0]![0];
    expect(k.aktion).toBe('sync');
    expect(k.umgebung).toBe(u);
    expect(k.jetzt.toISOString()).toBe('2026-12-17T09:12:33.456Z');
    expect(k.jetzt_text).toBe('2026-12-17T09:12:33Z');
  });

  it('heute ist der Kalendertag in Wien (23:30 UTC am 31.12. → 1.1.)', () => {
    const u = erzeugeTestUmgebung({ uhr: '2026-12-31T23:30:00Z' });
    const sitzung = sitzungFuer(u);
    const antwort = verarbeiteAnfrage(u, anfrage('sync', sitzung), tabelleMit('sync', (k) => k.heute));
    expect(antwort.ok && antwort.daten).toBe('2027-01-01');
  });

  it('eine Aktion, die unerwartet wirft, ergibt SERVER als JSON', () => {
    const u = erzeugeTestUmgebung();
    const fehler = vi.spyOn(console, 'error').mockImplementation(() => {});
    const antwort = verarbeiteAnfrage(u, anfrage('wunsch_speichern', sitzungFuer(u), { op_id: 'x' }), tabelleMit('wunsch_speichern', () => { throw new Error('x'); }));
    expect(antwort).toEqual({ ok: false, fehler: { code: 'SERVER', text: expect.any(String) } });
    expect(JSON.parse(JSON.stringify(antwort))).toEqual(antwort);
    fehler.mockRestore();
  });

  it('eine Ausnahme in einer Aktion ergibt SERVER, ohne Innereien zu verraten', () => {
    const u = erzeugeTestUmgebung();
    const fehler = vi.spyOn(console, 'error').mockImplementation(() => {});
    const antwort = verarbeiteAnfrage(
      u,
      anfrage('sync', sitzungFuer(u)),
      tabelleMit('sync', () => {
        throw new TypeError('geheimes Innenleben');
      }),
    );
    expect(fehlercode(antwort)).toBe('SERVER');
    expect(JSON.stringify(antwort)).not.toContain('geheimes Innenleben');
    expect(fehler).toHaveBeenCalled();
    fehler.mockRestore();
  });

  it('auch ein geworfener Nicht-Error-Wert ergibt SERVER', () => {
    const u = erzeugeTestUmgebung();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const antwort = verarbeiteAnfrage(
      u,
      anfrage('sync', sitzungFuer(u)),
      tabelleMit('sync', () => {
        throw 'Text statt Fehler';
      }),
    );
    expect(fehlercode(antwort)).toBe('SERVER');
    vi.restoreAllMocks();
  });

  it('AktionsFehler wird mit Code, Text und Details weitergegeben', () => {
    const u = erzeugeTestUmgebung();
    const antwort = verarbeiteAnfrage(
      u,
      anfrage('eintrag_speichern', sitzungFuer(u)),
      tabelleMit('eintrag_speichern', () => {
        throw new AktionsFehler('KONFLIKT', 'Der Eintrag wurde inzwischen geändert.', { aktuell: { id: 'e1' } });
      }),
    );
    expect(antwort).toEqual({ ok: false, fehler: { code: 'KONFLIKT', text: 'Der Eintrag wurde inzwischen geändert.', details: { aktuell: { id: 'e1' } } } });
  });

  it('AktionsFehler ohne Details hat kein Feld details', () => {
    const u = erzeugeTestUmgebung();
    const antwort = verarbeiteAnfrage(
      u,
      anfrage('sync', sitzungFuer(u)),
      tabelleMit('sync', () => {
        throw new AktionsFehler('BELEGT', 'Beschäftigt.');
      }),
    );
    expect(antwort).toEqual({ ok: false, fehler: { code: 'BELEGT', text: 'Beschäftigt.' } });
  });

  it.each(['{kaputt', '', 'null', '[]', '"text"', '42'])('kaputtes JSON oder kein Objekt %j → UNGUELTIG', (roh) => {
    const u = erzeugeTestUmgebung();
    expect(fehlercode(verarbeiteAnfrage(u, roh))).toBe('UNGUELTIG');
  });

  it.each([['gibt_es_nicht'], ['__proto__'], ['toString'], [42], [null]])('unbekannte Aktion %j → UNGUELTIG', (aktion) => {
    const u = erzeugeTestUmgebung();
    const roh = JSON.stringify({ v: API_VERSION, aktion, sitzung: sitzungFuer(u), daten: {} });
    expect(fehlercode(verarbeiteAnfrage(u, roh))).toBe('UNGUELTIG');
  });

  it.each([[0], [2], ['1'], [null], [undefined]])('falsche v %j → API_VERSION', (v) => {
    const u = erzeugeTestUmgebung();
    const roh = JSON.stringify({ v, aktion: 'sync', sitzung: sitzungFuer(u), daten: {} });
    expect(fehlercode(verarbeiteAnfrage(u, roh, tabelleMit('sync', () => ({}))))).toBe('API_VERSION');
  });

  it.each([[''], [undefined], [null], [123]])('fehlende Sitzung %j → NICHT_ANGEMELDET, Aktion läuft nicht', (sitzung) => {
    const u = erzeugeTestUmgebung();
    const rumpf = vi.fn(() => ({}));
    const roh = JSON.stringify({ v: API_VERSION, aktion: 'sync', sitzung, daten: {} });
    expect(fehlercode(verarbeiteAnfrage(u, roh, tabelleMit('sync', rumpf)))).toBe('NICHT_ANGEMELDET');
    expect(rumpf).not.toHaveBeenCalled();
  });

  it('abgelaufene Sitzung → NICHT_ANGEMELDET; Person entfernt → NICHT_ERLAUBT', () => {
    const u = erzeugeTestUmgebung();
    const sitzung = sitzungFuer(u, 'B');
    const rumpf = vi.fn(() => ({}));
    u.eigenschaften.setze('ERLAUBT', 'a@example.com');
    expect(fehlercode(verarbeiteAnfrage(u, anfrage('sync', sitzung), tabelleMit('sync', rumpf)))).toBe('NICHT_ERLAUBT');
    u.eigenschaften.setze('ERLAUBT', 'a@example.com,b@example.com');
    u.uhr.vorwaerts(31 * TAG_MS);
    expect(fehlercode(verarbeiteAnfrage(u, anfrage('sync', sitzung), tabelleMit('sync', rumpf)))).toBe('NICHT_ANGEMELDET');
    expect(rumpf).not.toHaveBeenCalled();
  });

  it.each([[null], [[]], ['text'], [undefined]])('daten %j ist kein Objekt → UNGUELTIG', (daten) => {
    const u = erzeugeTestUmgebung();
    const roh = JSON.stringify({ v: API_VERSION, aktion: 'sync', sitzung: sitzungFuer(u), daten });
    expect(fehlercode(verarbeiteAnfrage(u, roh, tabelleMit('sync', () => ({}))))).toBe('UNGUELTIG');
  });

  it('sitzung_neu nur, wenn die Sitzung erneuert wurde', () => {
    const u = erzeugeTestUmgebung();
    const sitzung = sitzungFuer(u);
    const tabelle = tabelleMit('sync', () => ({}));
    const frisch = verarbeiteAnfrage(u, anfrage('sync', sitzung), tabelle);
    expect(frisch.ok && 'sitzung_neu' in frisch).toBe(false);
    u.uhr.vorwaerts(20 * TAG_MS);
    const alt = verarbeiteAnfrage(u, anfrage('sync', sitzung), tabelle);
    expect(alt.ok && typeof alt.sitzung_neu).toBe('string');
    if (alt.ok) {
      const nochmal = verarbeiteAnfrage(u, anfrage('sync', alt.sitzung_neu!), tabelle);
      expect(nochmal.ok && 'sitzung_neu' in nochmal).toBe(false);
    }
  });

  it('anmelden braucht keine Sitzung; Person im Kontext ist null', () => {
    const u = erzeugeTestUmgebung();
    const rumpf = vi.fn((k: AktionsKontext) => ({ person: k.person }));
    const antwort = verarbeiteAnfrage(u, anfrage('anmelden', '', { id_token: 't' }), tabelleMit('anmelden', rumpf));
    expect(antwort.ok && antwort.daten).toEqual({ person: null });
  });

  it('anmelden mit echter Aktion läuft durch und liefert eine brauchbare Sitzung', () => {
    const u = erzeugeTestUmgebung();
    const jetztS = Math.floor(u.uhr.jetzt().getTime() / 1000);
    u.netz.drehbuch.push({
      wenn: /tokeninfo/,
      antwort: {
        status: 200,
        text: JSON.stringify({ iss: 'accounts.google.com', aud: 'test-client.apps.googleusercontent.com', email: 'b@example.com', email_verified: 'true', exp: String(jetztS + 3000) }),
      },
    });
    const antwort = verarbeiteAnfrage(u, anfrage('anmelden', '', { id_token: 't' }));
    if (!antwort.ok) throw new Error(JSON.stringify(antwort));
    const daten = antwort.daten as { sitzung: string; person: string };
    expect(daten.person).toBe('B');
    const weiter = verarbeiteAnfrage(u, anfrage('sync', daten.sitzung), tabelleMit('sync', (k) => k.person));
    expect(weiter.ok && weiter.daten).toBe('B');
  });

  it('wirft nie, auch nicht, wenn die Umgebung selbst kaputt ist', () => {
    const u = erzeugeTestUmgebung();
    const sitzung = sitzungFuer(u);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    u.uhr.jetzt = () => {
      throw new Error('Uhr kaputt');
    };
    expect(fehlercode(verarbeiteAnfrage(u, anfrage('sync', sitzung)))).toBe('SERVER');
    vi.restoreAllMocks();
  });
});
