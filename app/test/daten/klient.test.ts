/** API-Client: Umschlag, W11 (HTML → SERVER, Zeitgrenze → NETZ), W6 (still neu anmelden), TU4 (Vorführung ohne fetch). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { konfiguriereKlient, rufe, setzeKlientZurueck } from '../../src/api/klient';
import { leseSitzung, speichereSitzung } from '../../src/anmeldung/sitzung';
import { quellenArt } from '../../src/daten/sperre';
import { VertragsServer } from './hilfen/vertragsServer';

let server: VertragsServer;

beforeEach(() => {
  localStorage.clear();
  server = new VertragsServer();
  setzeKlientZurueck();
  konfiguriereKlient({ url: 'https://beispiel.test/exec', fetch: server.fetch as typeof fetch });
  speichereSitzung({ sitzung: server.gibSitzung('A'), person: 'A', namen: { A: 'Erste', B: 'Zweite' }, gueltig_bis: '2027-01-16T09:00:00Z' });
});

afterEach(() => {
  quellenArt.value = 'echt';
  vi.useRealTimers();
});

describe('Umschlag und Transport', () => {
  it('sendet POST mit text/plain, ohne weitere Header, Sitzung im JSON', async () => {
    const ergebnis = await rufe('sync', { seit_rev: 0 });
    expect(ergebnis.ok).toBe(true);
    const aufruf = server.aufrufe[0]!;
    expect(aufruf.method).toBe('POST');
    expect(aufruf.headers).toEqual({ 'Content-Type': 'text/plain;charset=utf-8' });
    const umschlag = JSON.parse(aufruf.body);
    expect(umschlag).toEqual({ v: 1, aktion: 'sync', sitzung: leseSitzung()!.sitzung, daten: { seit_rev: 0 } });
  });

  it('übernimmt sitzung_neu in den Speicher', async () => {
    server.sitzungNeu = 'S-neu';
    await rufe('sync', { seit_rev: 0 });
    expect(leseSitzung()!.sitzung).toBe('S-neu');
  });

  it('liefert Fehlercodes des Servers mit Text und Details', async () => {
    const e = await rufe('eintrag_loeschen', { op_id: 'x', id: 'gibt-es-nicht', basis_version: 1, geloescht: true });
    expect(e).toMatchObject({ ok: false, code: 'NICHT_GEFUNDEN' });
  });
});

describe('W11 Fehler der Leitung', () => {
  it('HTML statt JSON ergibt SERVER', async () => {
    server.html = true;
    await expect(rufe('sync', { seit_rev: 0 })).resolves.toMatchObject({ ok: false, code: 'SERVER' });
  });

  it('Netzfehler ergibt NETZ und wirft nicht', async () => {
    server.offline = true;
    await expect(rufe('sync', { seit_rev: 0 })).resolves.toEqual({ ok: false, code: 'NETZ' });
  });

  it('Zeitgrenze ergibt NETZ', async () => {
    server.haengt = true;
    await expect(rufe('sync', { seit_rev: 0 }, { zeitgrenze_ms: 20 })).resolves.toEqual({ ok: false, code: 'NETZ' });
  });

  it('ohne Adresse des Servers ergibt NETZ ohne Aufruf', async () => {
    konfiguriereKlient({ url: '' });
    await expect(rufe('sync', { seit_rev: 0 })).resolves.toMatchObject({ ok: false, code: 'NETZ' });
    expect(server.aufrufe).toHaveLength(0);
  });
});

describe('W6 still neu anmelden', () => {
  it('NICHT_ANGEMELDET → still neu anmelden, dann einmal erneut', async () => {
    speichereSitzung({ ...leseSitzung()!, sitzung: 'abgelaufen' });
    const still = vi.fn(async () => {
      speichereSitzung({ ...leseSitzung()!, sitzung: server.gibSitzung('A') });
      return true;
    });
    konfiguriereKlient({ stilleAnmeldung: still });
    const e = await rufe('sync', { seit_rev: 0 });
    expect(e.ok).toBe(true);
    expect(still).toHaveBeenCalledTimes(1);
    expect(server.aufrufeVon('sync')).toHaveLength(2);
  });

  it('scheitert die stille Anmeldung, bleibt es bei NICHT_ANGEMELDET', async () => {
    speichereSitzung({ ...leseSitzung()!, sitzung: 'abgelaufen' });
    konfiguriereKlient({ stilleAnmeldung: async () => false });
    await expect(rufe('sync', { seit_rev: 0 })).resolves.toMatchObject({ ok: false, code: 'NICHT_ANGEMELDET' });
    expect(server.aufrufeVon('sync')).toHaveLength(1);
  });

  it('NICHT_ERLAUBT meldet sich beim Halter (lokale Daten löschen)', async () => {
    const halter = vi.fn(async () => {});
    konfiguriereKlient({ beiNichtErlaubt: halter });
    await rufe('anmelden', { id_token: 'dev:C' });
    expect(halter).toHaveBeenCalledTimes(1);
  });

  it('Drossel (NICHT_ANGEMELDET mit grund DROSSEL) löscht nichts und meldet nicht „kein Zugriff“', async () => {
    const halter = vi.fn(async () => {});
    konfiguriereKlient({ beiNichtErlaubt: halter });
    const e = await rufe('anmelden', { id_token: 'drossel' });
    expect(e).toMatchObject({ ok: false, code: 'NICHT_ANGEMELDET', details: { grund: 'DROSSEL' } });
    expect(halter).not.toHaveBeenCalled();
    expect(leseSitzung()).not.toBeNull();
  });
});

describe('TU4 Vorführmodus', () => {
  it('rufe() liefert VORFUEHRUNG ohne fetch', async () => {
    const f = vi.fn(server.fetch);
    konfiguriereKlient({ fetch: f as typeof fetch });
    quellenArt.value = 'vorfuehrung';
    await expect(rufe('sync', { seit_rev: 0 })).resolves.toEqual({ ok: false, code: 'VORFUEHRUNG' });
    expect(f).not.toHaveBeenCalled();
  });
});
