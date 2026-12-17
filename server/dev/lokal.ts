/**
 * Lokaler Server (Teil 1, 1.9): ein kleiner Node-HTTP-Server, der den echten Router
 * (`src/kern/router.ts`) mit der Umgebung im Speicher und den Testdaten ausführt.
 * Die App spricht ihn statt Apps Script an (`VITE_API_URL=http://127.0.0.1:8787/`). Welle 2, Agent 2F.
 *
 * - `POST /` mit dem Umschlag `{ v, aktion, sitzung, daten }` → Antwort des Routers (wie `doPost`).
 * - `GET /` → `{ ok: true, api_version }` (wie `doGet`).
 * - Anmelden mit den ID-Tokens `dev:A` (Peter), `dev:B` (Sabine); `dev:C` ergibt `NICHT_ERLAUBT`.
 * - Schalter unter `/dev/`:
 *   - `POST /dev/verwerfen` – die Antwort der nächsten schreibenden Aktion wird nach dem Schreiben
 *     verworfen (Verbindung wird ohne Antwort geschlossen; E9).
 *   - `POST /dev/uhr` mit `{ "zeit": "2026-12-05T08:00:00Z" }` oder `{ "datum": "2026-12-05" }`
 *     (09:00 in Wien) – Uhr stellen, sie läuft von dort weiter (E16, E37).
 *   - `POST /dev/taeglich` – löst den täglichen Zeitauslöser aus (Erinnerung, E37).
 *   - `POST /dev/zuruecksetzen` – Testdaten neu laden, Uhr zurück auf den 01.12.2026.
 *   - `GET /dev/zustand` – Uhr, Schalter, Anzahl der Zeilen je Blatt, Termine und E-Mails.
 *
 * Nur für die Entwicklung. Nichts aus `server/dev/` wird nach `dist/Code.js` gebündelt (Test Z1).
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { API_VERSION, SCHREIB_AKTIONEN } from '@haushalt/shared/api';
import { fuehreErinnerungAus } from '../src/kern/erinnerung';
import { verarbeiteAnfrage } from '../src/kern/router';
import { BLAETTER } from '../src/kern/umgebung';
import { erzeugeLokaleUmgebung, type LokaleUmgebung } from './umgebung';

/** Höchste Größe einer Anfrage (Belegfoto als Base64 plus Umschlag). */
const HOECHSTENS_BYTES = 20 * 1024 * 1024;

export const STANDARD_PORT = 8787;

export interface LokalerServerOptionen {
  /** 0 = freier Port. Standard 8787. */
  port?: number;
  /** Standard 127.0.0.1 (nur dieser Rechner). */
  host?: string;
  /** Keine Zeile je Anfrage ausgeben. */
  still?: boolean;
}

export interface LokalerServer {
  /** z. B. `http://127.0.0.1:8787/` */
  readonly adresse: string;
  readonly port: number;
  /** Die aktuelle Umgebung (nach `setzeZurueck` eine neue). */
  readonly umgebung: LokaleUmgebung;
  /** Die Antwort der nächsten schreibenden Aktion verwerfen. */
  verwirfNaechsteAntwort(): void;
  /** Testdaten neu laden, Uhr zurückstellen, Schalter aus. */
  setzeZurueck(): void;
  schliesse(): Promise<void>;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '600',
} as const;

function sendeJson(res: ServerResponse, status: number, wert: unknown): void {
  const text = JSON.stringify(wert);
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text) });
  res.end(text);
}

function liesRumpf(req: IncomingMessage): Promise<string> {
  return new Promise((gut, schlecht) => {
    const teile: Buffer[] = [];
    let groesse = 0;
    req.on('data', (teil: Buffer) => {
      groesse += teil.length;
      if (groesse > HOECHSTENS_BYTES) {
        schlecht(new Error('Anfrage zu groß'));
        req.destroy();
        return;
      }
      teile.push(teil);
    });
    req.on('end', () => gut(Buffer.concat(teile).toString('utf8')));
    req.on('error', schlecht);
  });
}

/** Aktion aus dem Rohtext, ohne zu werfen (für den Schalter „verwerfen“ und das Protokoll). */
function aktionAus(rohtext: string): string {
  try {
    const u = JSON.parse(rohtext) as { aktion?: unknown };
    return typeof u?.aktion === 'string' ? u.aktion : '?';
  } catch {
    return '?';
  }
}

function liesJson(rohtext: string): Record<string, unknown> {
  if (rohtext.trim() === '') return {};
  const wert: unknown = JSON.parse(rohtext);
  if (typeof wert !== 'object' || wert === null || Array.isArray(wert)) throw new Error('kein JSON-Objekt');
  return wert as Record<string, unknown>;
}

/** Kalendertag → 09:00 in Wien (Winterzeit +01:00, Sommerzeit +02:00) als Zeitpunkt. */
function neunUhrWien(datum: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) throw new RangeError(`Ungültiges Datum: ${datum}`);
  for (const versatz of ['+01:00', '+02:00']) {
    const d = new Date(`${datum}T09:00:00${versatz}`);
    const teile = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d);
    if (teile.find((t) => t.type === 'hour')?.value === '09') return d;
  }
  throw new RangeError(`Ungültiges Datum: ${datum}`);
}

export function starteLokalenServer(opt: LokalerServerOptionen = {}): Promise<LokalerServer> {
  let umgebung = erzeugeLokaleUmgebung();
  let verwerfen = false;
  const protokoll = (zeile: string) => {
    if (!opt.still) console.log(zeile);
  };

  function zustand() {
    return {
      ok: true,
      uhr: umgebung.uhr.jetzt().toISOString(),
      verwerfen,
      zeilen: Object.fromEntries(BLAETTER.map((b) => [b, umgebung.tabellen.lies(b).length])),
      termine: umgebung.kalender.termine,
      post: umgebung.post.gesendet,
    };
  }

  async function steuere(pfad: string, methode: string, rohtext: string, res: ServerResponse): Promise<void> {
    if (pfad === 'zustand' && methode === 'GET') return sendeJson(res, 200, zustand());
    if (methode !== 'POST') return sendeJson(res, 405, { ok: false, text: 'Schalter nur mit POST (außer zustand).' });
    let daten: Record<string, unknown>;
    try {
      daten = liesJson(rohtext);
    } catch {
      return sendeJson(res, 400, { ok: false, text: 'Der Rumpf ist kein JSON-Objekt.' });
    }
    switch (pfad) {
      case 'verwerfen':
        verwerfen = true;
        protokoll('[dev] Die Antwort der nächsten schreibenden Aktion wird verworfen.');
        return sendeJson(res, 200, { ok: true, verwerfen });
      case 'uhr': {
        try {
          if (typeof daten.zeit === 'string') umgebung.uhr.stelle(daten.zeit);
          else if (typeof daten.datum === 'string') umgebung.uhr.stelle(neunUhrWien(daten.datum));
          else throw new RangeError('„zeit“ oder „datum“ fehlt');
        } catch (f) {
          return sendeJson(res, 400, { ok: false, text: `Uhr nicht gestellt: ${(f as Error).message}` });
        }
        protokoll(`[dev] Uhr gestellt auf ${umgebung.uhr.jetzt().toISOString()}`);
        return sendeJson(res, 200, { ok: true, uhr: umgebung.uhr.jetzt().toISOString() });
      }
      case 'taeglich': {
        let ergebnis: unknown = null;
        let fehler: string | null = null;
        try {
          ergebnis = fuehreErinnerungAus(umgebung);
        } catch (f) {
          fehler = (f as Error).message;
        }
        return sendeJson(res, 200, { ok: fehler === null, ergebnis, fehler, termine: umgebung.kalender.termine });
      }
      case 'zuruecksetzen':
        umgebung = erzeugeLokaleUmgebung();
        verwerfen = false;
        protokoll('[dev] Testdaten neu geladen.');
        return sendeJson(res, 200, { ok: true });
      default:
        return sendeJson(res, 404, { ok: false, text: `Unbekannter Schalter: ${pfad}` });
    }
  }

  async function bearbeite(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const methode = req.method ?? 'GET';
    const pfad = new URL(req.url ?? '/', 'http://lokal').pathname;
    if (methode === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
      return;
    }
    let rohtext: string;
    try {
      rohtext = methode === 'POST' ? await liesRumpf(req) : '';
    } catch {
      return sendeJson(res, 413, { ok: false, fehler: { code: 'ZU_GROSS', text: 'Die Anfrage ist zu groß.' } });
    }

    if (pfad.startsWith('/dev/')) return steuere(pfad.slice('/dev/'.length), methode, rohtext, res);
    if (methode === 'GET') return sendeJson(res, 200, { ok: true, api_version: API_VERSION });
    if (methode !== 'POST') return sendeJson(res, 405, { ok: false, text: 'Nur GET und POST.' });

    const aktion = aktionAus(rohtext);
    const antwort = verarbeiteAnfrage(umgebung, rohtext);
    const schreibend = (SCHREIB_AKTIONEN as readonly string[]).includes(aktion);
    if (verwerfen && schreibend) {
      verwerfen = false;
      protokoll(`[dev] ${aktion}: verarbeitet, Antwort verworfen (${antwort.ok ? 'ok' : antwort.fehler.code})`);
      res.socket?.destroy();
      return;
    }
    protokoll(`${umgebung.uhr.jetzt().toISOString()} ${aktion} → ${antwort.ok ? 'ok' : antwort.fehler.code}`);
    sendeJson(res, 200, antwort);
  }

  const server: Server = createServer((req, res) => {
    bearbeite(req, res).catch((f) => {
      console.error('[dev] Fehler im lokalen Server', f);
      if (!res.headersSent) sendeJson(res, 500, { ok: false, fehler: { code: 'SERVER', text: 'Fehler im lokalen Server.' } });
    });
  });

  return new Promise((gut, schlecht) => {
    server.once('error', schlecht);
    server.listen(opt.port ?? STANDARD_PORT, opt.host ?? '127.0.0.1', () => {
      const { address, port } = server.address() as AddressInfo;
      const host = address.includes(':') ? `[${address}]` : address;
      gut({
        adresse: `http://${host}:${port}/`,
        port,
        get umgebung() {
          return umgebung;
        },
        verwirfNaechsteAntwort() {
          verwerfen = true;
        },
        setzeZurueck() {
          umgebung = erzeugeLokaleUmgebung();
          verwerfen = false;
        },
        schliesse() {
          return new Promise<void>((fertig, fehler) => {
            server.closeAllConnections();
            server.close((f) => (f ? fehler(f) : fertig()));
          });
        },
      });
    });
  });
}

/** Einstieg für `npm run dev -w server` (über `dev/start.mjs`). Port aus `PORT`, sonst 8787. */
export async function starteAusKommandozeile(): Promise<LokalerServer> {
  const port = process.env.PORT ? Number(process.env.PORT) : STANDARD_PORT;
  const server = await starteLokalenServer({ port });
  console.log(`Lokaler Server läuft: ${server.adresse} (PID ${process.pid})`);
  console.log(`Uhr: ${server.umgebung.uhr.jetzt().toISOString()} · Anmelden mit dev:A (Peter) oder dev:B (Sabine)`);
  console.log(`Schalter: POST ${server.adresse}dev/verwerfen | dev/uhr {"datum":"2026-12-05"} | dev/taeglich | dev/zuruecksetzen · GET dev/zustand`);
  const ende = () => {
    void server.schliesse().then(() => process.exit(0));
  };
  process.once('SIGINT', ende);
  process.once('SIGTERM', ende);
  return server;
}
