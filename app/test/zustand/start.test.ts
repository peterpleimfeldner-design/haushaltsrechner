/** Start der App, Anmelden, Abmelden, „Kein Zugriff“ (Zusammenspiel von Anmeldung, Quelle und Zustand). */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { konfiguriereKlient, setzeKlientZurueck } from '../../src/api/klient';
import { leseSitzung, speichereSitzung } from '../../src/anmeldung/sitzung';
import { oeffneDb } from '../../src/daten/db';
import * as z from '../../src/zustand/index';
import { meldeAbUndLoesche, meldeAnUndStarte, starteApp, zugriff } from '../../src/zustand/start';
import { VertragsServer } from '../daten/hilfen/vertragsServer';

let server: VertragsServer;
let nr = 0;
let dbName: string;

beforeEach(() => {
  localStorage.clear();
  server = new VertragsServer();
  setzeKlientZurueck();
  dbName = `start-${++nr}`;
});
afterEach(async () => {
  await meldeAbUndLoesche();
});

const verbinde = () => konfiguriereKlient({ url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch });

describe('Start', () => {
  it('ohne gespeicherte Sitzung: keine Quelle, Anmeldung nötig', async () => {
    await starteApp({ dbName, automatik: false });
    verbinde();
    expect(z.aktiveQuelle()).toBeNull();
    expect(zugriff.value).toBe('abgemeldet');
  });

  it('mit Sitzung: echte Quelle, Abgleich holt die Stammdaten', async () => {
    speichereSitzung({ sitzung: server.gibSitzung('B'), person: 'B', namen: { A: 'Erste', B: 'Zweite' }, gueltig_bis: '' });
    await starteApp({ dbName, automatik: false, klient: { url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch } });
    expect(z.quellenArt.value).toBe('echt');
    expect(zugriff.value).toBe('angemeldet');
    expect(z.person.value).toBe('B');
    expect(z.kategorien.value.length).toBeGreaterThan(5);
  });

  it('Anmelden tauscht das Token und startet die Quelle', async () => {
    await starteApp({ dbName, automatik: false, klient: { url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch } });
    const e = await meldeAnUndStarte('dev:A');
    expect(e.ok).toBe(true);
    expect(zugriff.value).toBe('angemeldet');
    expect(z.zahlungsarten.value).toHaveLength(3);
  });

  it('NICHT_ERLAUBT: „Kein Zugriff“ und lokale Daten weg', async () => {
    await starteApp({ dbName, automatik: false, klient: { url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch } });
    await meldeAnUndStarte('dev:A');
    const e = await meldeAnUndStarte('dev:C');
    expect(e).toMatchObject({ ok: false, code: 'NICHT_ERLAUBT' });
    expect(zugriff.value).toBe('kein_zugriff');
    expect(leseSitzung()).toBeNull();
    expect(z.aktiveQuelle()).toBeNull();
    const db = await oeffneDb(dbName);
    expect(await db.alle('kategorien')).toEqual([]);
    db.schliesse();
  });

  it('Drossel: nichts wird gelöscht', async () => {
    await starteApp({ dbName, automatik: false, klient: { url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch } });
    await meldeAnUndStarte('dev:A');
    const e = await meldeAnUndStarte('drossel');
    expect(e).toMatchObject({ ok: false, code: 'NICHT_ANGEMELDET' });
    expect(zugriff.value).toBe('gedrosselt');
    expect(leseSitzung()).not.toBeNull();
    expect(z.kategorien.value.length).toBeGreaterThan(5);
  });

  it('Abmelden leert Zustand und Speicher', async () => {
    await starteApp({ dbName, automatik: false, klient: { url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch } });
    await meldeAnUndStarte('dev:A');
    await meldeAbUndLoesche();
    expect(z.aktiveQuelle()).toBeNull();
    expect(z.kategorien.value).toEqual([]);
    expect(zugriff.value).toBe('abgemeldet');
    expect(leseSitzung()).toBeNull();
  });
});
