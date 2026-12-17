/**
 * Tests des lokalen Servers (Teil 1, 1.9; Umsetzungsplan Welle 2, 2F) und der Testdaten als Zeilen.
 * Läuft im Prozess: Der Server hört auf einem freien Port, die Anfragen gehen über `fetch`.
 *
 * Prüfungen, die eine Aktion aus Welle 2 brauchen (`sync`, `eintrag_speichern`), laufen erst, wenn die
 * Aktion kein Rumpf mehr ist; vorher werden sie übersprungen.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API_VERSION } from '@haushalt/shared/api';
import { NichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type { Eintrag } from '@haushalt/shared/typen';
import { alsZeilen, BLATT_QUELLE, type TestdatenDateien } from '../../testdaten/src/alsZeilen';
import { liesBlatt, zeileZuEintrag } from '../src/kern/tabellenzugriff';
import { sync } from '../src/kern/aktionen/sync';
import { eintragSpeichern } from '../src/kern/aktionen/eintrag_speichern';
import { BLAETTER, SPALTEN, type BlattName } from '../src/kern/umgebung';
import { starteLokalenServer, type LokalerServer } from './lokal';
import { erzeugeLokaleUmgebung, ladeTestdaten, type LokaleUmgebung } from './umgebung';

const hier = dirname(fileURLToPath(import.meta.url));

/** Wahr, solange die Aktion noch der Rumpf aus Welle 0 ist. */
function istRumpf(aufruf: () => unknown): boolean {
  try {
    aufruf();
    return false;
  } catch (f) {
    return f instanceof NichtUmgesetzt;
  }
}
const syncIstRumpf = istRumpf(() => sync({} as never, { seit_rev: 0 }));
const speichernIstRumpf = istRumpf(() => eintragSpeichern({} as never, {} as never));

// ───────────────────────── Testdaten als Zeilen ─────────────────────────

describe('alsZeilen: Testdaten als Sheet-Zeilen', () => {
  const daten: TestdatenDateien = ladeTestdaten();
  const blaetter = alsZeilen(daten, SPALTEN);

  it('liefert jedes Blatt, jede Zeile mit genau den Spalten des Blatts', () => {
    expect(Object.keys(blaetter).sort()).toEqual([...BLAETTER].sort());
    for (const blatt of BLAETTER) {
      for (const zeile of blaetter[blatt]!) expect(Object.keys(zeile)).toEqual(SPALTEN[blatt]);
    }
  });

  it('verliert kein Feld der Testdaten (jedes Feld hat eine Spalte)', () => {
    for (const [blatt, schluessel] of Object.entries(BLATT_QUELLE)) {
      const spalten = new Set(SPALTEN[blatt as BlattName]);
      for (const objekt of daten[schluessel] as readonly object[]) {
        for (const feld of Object.keys(objekt)) expect(spalten.has(feld), `${blatt}.${feld}`).toBe(true);
      }
      expect(blaetter[blatt]).toHaveLength((daten[schluessel] as readonly object[]).length);
    }
  });

  it('Einträge: Rundreise über liesBlatt und zeileZuEintrag ergibt die Einträge, wie der Server sie liefert', () => {
    const umgebung = erzeugeLokaleUmgebung();
    const gelesen = liesBlatt(umgebung.tabellen, 'Einträge').map(zeileZuEintrag);
    const erwartet = daten.eintraege.map((e) => ({ ...e, zahlungsart_id: e.zahlungsart_id === '' ? 'konto' : e.zahlungsart_id, letzte_op_id: '' }));
    expect(gelesen).toEqual(erwartet);
  });

  it('alle Blätter lassen sich mit der Normalisierung des Servers lesen', () => {
    const umgebung = erzeugeLokaleUmgebung();
    for (const blatt of BLAETTER) expect(() => liesBlatt(umgebung.tabellen, blatt)).not.toThrow();
  });

  it('Einstellungen als Schlüssel-Wert-Zeilen, Meta.rev = höchste rev der Daten', () => {
    const einst = blaetter['Einstellungen']!;
    expect(Object.fromEntries(einst.map((z) => [z.schluessel, z.wert]))).toEqual(daten.einstellungen);
    const meta = Object.fromEntries(blaetter['Meta']!.map((z) => [z.schluessel, z.wert]));
    const hoechste = Math.max(...BLAETTER.flatMap((b) => blaetter[b]!.map((z) => (typeof z.rev === 'number' ? z.rev : 0))));
    expect(meta).toEqual({ schema_version: '1', rev: String(hoechste), wiederkehrend_lauf: '' });
  });

  it('s29: leere Zahlungsart bleibt im Sheet leer', () => {
    const leer = blaetter['Einträge']!.filter((z) => z.zahlungsart_id === '');
    expect(leer.map((z) => z.id)).toEqual(daten.eintraege.filter((e) => e.zahlungsart_id === '').map((e) => e.id));
    expect(leer.length).toBeGreaterThan(0);
  });
});

// ───────────────────────── Lokaler Server über HTTP ─────────────────────────

let server: LokalerServer;
let basis: string;

beforeAll(async () => {
  server = await starteLokalenServer({ port: 0, still: true });
  basis = server.adresse;
});

afterAll(async () => {
  await server.schliesse();
});

beforeEach(() => {
  server.setzeZurueck();
});

async function rufe(aktion: string, daten: unknown, sitzung = ''): Promise<any> {
  const antwort = await fetch(basis, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ v: API_VERSION, aktion, sitzung, daten }),
  });
  expect(antwort.headers.get('access-control-allow-origin')).toBe('*');
  return antwort.json();
}

async function steuere(pfad: string, daten?: unknown): Promise<any> {
  const antwort = await fetch(`${basis}dev/${pfad}`, { method: daten === undefined ? 'GET' : 'POST', body: daten === undefined ? undefined : JSON.stringify(daten) });
  return antwort.json();
}

async function anmelden(token: string): Promise<any> {
  return rufe('anmelden', { id_token: token });
}

describe('lokaler Server: Erreichbarkeit', () => {
  it('GET antwortet wie doGet', async () => {
    const antwort = await fetch(basis);
    expect(await antwort.json()).toEqual({ ok: true, api_version: API_VERSION });
  });

  it('OPTIONS erlaubt Anfragen aus der App (CORS)', async () => {
    const antwort = await fetch(basis, { method: 'OPTIONS' });
    expect(antwort.status).toBe(204);
    expect(antwort.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('kaputtes JSON ergibt UNGUELTIG vom echten Router', async () => {
    const antwort = await fetch(basis, { method: 'POST', body: '{kaputt' });
    expect(((await antwort.json()) as any).fehler.code).toBe('UNGUELTIG');
  });
});

describe('lokaler Server: anmelden', () => {
  it('dev:A meldet Peter (A) an', async () => {
    const a = await anmelden('dev:A');
    expect(a.ok).toBe(true);
    expect(a.daten.person).toBe('A');
    expect(a.daten.namen).toEqual({ A: 'Peter', B: 'Sabine' });
    expect(typeof a.daten.sitzung).toBe('string');
  });

  it('dev:B meldet Sabine (B) an', async () => {
    const b = await anmelden('dev:B');
    expect(b.ok).toBe(true);
    expect(b.daten.person).toBe('B');
  });

  it('dev:C (fremdes Konto) ergibt NICHT_ERLAUBT', async () => {
    const c = await anmelden('dev:C');
    expect(c.ok).toBe(false);
    expect(c.fehler.code).toBe('NICHT_ERLAUBT');
  });

  it('ein anderes Token ergibt NICHT_ANGEMELDET', async () => {
    const x = await anmelden('echtes-token');
    expect(x.ok).toBe(false);
    expect(x.fehler.code).toBe('NICHT_ANGEMELDET');
  });

  it('ohne Sitzung kein sync', async () => {
    const s = await rufe('sync', { seit_rev: 0 });
    expect(s.fehler.code).toBe('NICHT_ANGEMELDET');
  });
});

describe('lokaler Server: sync', () => {
  it.skipIf(syncIstRumpf)('liefert die Testdaten', async () => {
    const daten = ladeTestdaten();
    const { daten: a } = await anmelden('dev:A');
    const s = await rufe('sync', { seit_rev: 0 }, a.sitzung);
    expect(s.ok).toBe(true);
    expect(s.daten.voll).toBe(true);
    expect((s.daten.eintraege as Eintrag[]).map((e) => e.id).sort()).toEqual(daten.eintraege.map((e) => e.id).sort());
    expect(s.daten.kategorien).toHaveLength(daten.kategorien.length);
    expect(s.daten.zahlungsarten).toHaveLength(daten.zahlungsarten.length);
    expect(s.daten.einstellungen).toEqual(daten.einstellungen);
  });
});

describe('lokaler Server: Schalter für E9 und E16', () => {
  it('„Uhr stellen“: die nächste Antwort trägt die gestellte Zeit', async () => {
    const z = await steuere('uhr', { zeit: '2026-12-05T08:00:00Z' });
    expect(z.ok).toBe(true);
    const a = await anmelden('dev:A');
    expect(a.server_zeit.slice(0, 16)).toBe('2026-12-05T08:00');
    const zustand = await steuere('zustand');
    expect(zustand.uhr.slice(0, 16)).toBe('2026-12-05T08:00');
  });

  it('„Uhr stellen“ nimmt auch einen Kalendertag (09:00 in Wien)', async () => {
    await steuere('uhr', { datum: '2026-12-05' });
    expect((await steuere('zustand')).uhr.slice(0, 16)).toBe('2026-12-05T08:00');
  });

  it('„Uhr stellen“ mit kaputter Zeit ergibt einen Fehler und ändert nichts', async () => {
    const vorher = (await steuere('zustand')).uhr;
    const z = await steuere('uhr', { zeit: 'gestern' });
    expect(z.ok).toBe(false);
    expect((await steuere('zustand')).uhr.slice(0, 13)).toBe(vorher.slice(0, 13));
  });

  it('„Antwort einmal verwerfen“: die nächste schreibende Anfrage bekommt keine Antwort, die übernächste wieder', async () => {
    const { daten: a } = await anmelden('dev:A');
    expect((await steuere('verwerfen', {})).ok).toBe(true);
    expect((await steuere('zustand')).verwerfen).toBe(true);
    // Lesende Aktionen sind nicht betroffen.
    expect((await anmelden('dev:B')).ok).toBe(true);
    await expect(rufe('eintrag_speichern', { op_id: 'op-verworfen-1' }, a.sitzung)).rejects.toThrow();
    expect((await steuere('zustand')).verwerfen).toBe(false);
    const danach = await rufe('eintrag_speichern', { op_id: 'op-verworfen-2' }, a.sitzung);
    expect(typeof danach.ok).toBe('boolean');
  });

  it.skipIf(speichernIstRumpf)('E9: Wiederholung nach verworfener Antwort legt keinen zweiten Eintrag an', async () => {
    const { daten: a } = await anmelden('dev:A');
    const anzahl = () => server.umgebung.tabellen.lies('Einträge').length;
    const vorher = anzahl();
    const eingabe = {
      op_id: 'op-e9',
      basis_version: null,
      eintrag: {
        id: 'e9-test',
        datum: '2026-12-01',
        betrag_cent: 2345,
        haendler: 'Billa',
        kategorie_id: 'lebensmittel',
        bezahlt_von: 'A',
        teil_art: 'V',
        teil_a: 1,
        teil_b: 1,
        zahlungsart_id: 'konto',
        anlass: '',
        notiz: '',
        beleg_datei_id: '',
        quelle: 'hand',
        kein_duplikat: false,
      },
    };
    await steuere('verwerfen', {});
    await expect(rufe('eintrag_speichern', eingabe, a.sitzung)).rejects.toThrow();
    expect(anzahl()).toBe(vorher + 1);
    const wiederholt = await rufe('eintrag_speichern', eingabe, a.sitzung);
    expect(wiederholt.ok).toBe(true);
    expect(anzahl()).toBe(vorher + 1);
  });

  it('„zurücksetzen“ lädt die Testdaten neu und stellt die Uhr zurück', async () => {
    await steuere('uhr', { zeit: '2027-01-01T08:00:00Z' });
    server.umgebung.tabellen.haengeAn('Kosten', [{ zeit: 'x' }]);
    expect((await steuere('zuruecksetzen', {})).ok).toBe(true);
    expect(server.umgebung.tabellen.lies('Kosten')).toHaveLength(0);
    expect((await steuere('zustand')).uhr.slice(0, 10)).toBe('2026-12-01');
  });

  it('„taeglich“ löst den Zeitauslöser aus und antwortet mit JSON', async () => {
    const t = await steuere('taeglich', {});
    expect(typeof t.ok).toBe('boolean');
    expect(Array.isArray(t.termine)).toBe(true);
  });

  it('unbekannter Schalter ergibt 404 mit JSON', async () => {
    const antwort = await fetch(`${basis}dev/gibtsnicht`, { method: 'POST', body: '{}' });
    expect(antwort.status).toBe(404);
    expect(((await antwort.json()) as any).ok).toBe(false);
  });
});

// ───────────────────────── Abschottung (Z1) ─────────────────────────

describe('Abschottung: dev/ gelangt nie ins Bündel', () => {
  function dateien(ordner: string): string[] {
    return readdirSync(ordner).flatMap((n) => {
      const p = join(ordner, n);
      return statSync(p).isDirectory() ? dateien(p) : [p];
    });
  }

  it('kein Modul unter server/src importiert etwas aus dev/ oder enthält „dev:“', () => {
    for (const datei of dateien(join(hier, '..', 'src'))) {
      const text = readFileSync(datei, 'utf8');
      expect(text, datei).not.toMatch(/from\s+['"][^'"]*\/dev\//);
      expect(text, datei).not.toContain('dev:');
    }
  });

  it('die lokale Umgebung ist eine eigene Instanz je Aufruf', () => {
    const x: LokaleUmgebung = erzeugeLokaleUmgebung();
    const y: LokaleUmgebung = erzeugeLokaleUmgebung();
    x.tabellen.haengeAn('Kosten', [{ zeit: 'x' }]);
    expect(y.tabellen.lies('Kosten')).toHaveLength(0);
  });
});
