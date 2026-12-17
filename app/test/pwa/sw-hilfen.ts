/**
 * Prüfstand für `public/sw.js`: Die Datei läuft unverändert in einer nachgebauten Umgebung mit
 * Vorrat (Cache Storage) im Speicher, steuerbarem Netz und Fenstern, die Nachrichten sammeln.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SW_PFAD = resolve(dirname(fileURLToPath(import.meta.url)), '../../public/sw.js');
export const SW_CODE = readFileSync(SW_PFAD, 'utf8');

type Schluessel = string | { url: string };
const urlVon = (k: Schluessel) => (typeof k === 'string' ? k : k.url);

class Vorrat {
  eintraege = new Map<string, Response>();
  async put(k: Schluessel, r: Response) {
    this.eintraege.set(urlVon(k), r.clone());
  }
  async match(k: Schluessel) {
    return this.eintraege.get(urlVon(k))?.clone();
  }
  async keys() {
    return [...this.eintraege.keys()].map((url) => ({ url }));
  }
}

export class VorratsSpeicher {
  vorraete = new Map<string, Vorrat>();
  async open(name: string) {
    let v = this.vorraete.get(name);
    if (!v) {
      v = new Vorrat();
      this.vorraete.set(name, v);
    }
    return v;
  }
  async has(name: string) {
    return this.vorraete.has(name);
  }
  async delete(name: string) {
    return this.vorraete.delete(name);
  }
  async keys() {
    return [...this.vorraete.keys()];
  }
  async match(k: Schluessel, opt: { cacheName?: string } = {}) {
    const namen = opt.cacheName ? [opt.cacheName] : [...this.vorraete.keys()];
    for (const n of namen) {
      const r = await this.vorraete.get(n)?.match(k);
      if (r) return r;
    }
    return undefined;
  }
  /** URLs eines Vorrats (für Prüfungen). */
  urls(name: string): string[] {
    return [...(this.vorraete.get(name)?.eintraege.keys() ?? [])].sort();
  }
}

export interface Fenster {
  nachrichten: unknown[];
  postMessage(n: unknown): void;
}

export interface SwUmgebung {
  speicher: VorratsSpeicher;
  /** Dateien „im Netz“: URL → Inhalt. */
  netz: Map<string, string>;
  online: boolean;
  abrufe: string[];
  fenster: Fenster[];
  listener: Record<string, (e: unknown) => void>;
  intern: {
    findeDateien: (html: string, holeText: (url: string) => Promise<string>) => Promise<{ pflicht: string[]; schriften: string[] }>;
    pruefeNeueVersion: () => Promise<void>;
    aktiviere: () => Promise<boolean>;
  };
  /** Ein Ereignis auslösen; liefert die Antwort (falls `respondWith`) und wartet `waitUntil` ab. */
  sende(typ: string, daten?: Record<string, unknown>): Promise<{ antwort: Response | null; beantwortet: boolean }>;
}

export function erzeugeSw(scope: string): SwUmgebung {
  const speicher = new VorratsSpeicher();
  const netz = new Map<string, string>();
  const listener: Record<string, (e: unknown) => void> = {};
  const fenster: Fenster[] = [];
  const u: Partial<SwUmgebung> = { speicher, netz, online: true, abrufe: [], fenster, listener };
  const fetchAttrappe = async (anfrage: string | { url: string }) => {
    const url = typeof anfrage === 'string' ? anfrage : anfrage.url;
    u.abrufe!.push(url);
    if (!u.online) throw new TypeError('Failed to fetch');
    const inhalt = netz.get(url);
    if (inhalt === undefined) return new Response('fehlt', { status: 404 });
    const typ = url.endsWith('.js') ? 'text/javascript' : url.endsWith('.css') ? 'text/css' : 'text/html';
    return new Response(inhalt, { status: 200, headers: { 'Content-Type': typ } });
  };
  const self = {
    registration: { scope },
    addEventListener: (typ: string, fn: (e: unknown) => void) => {
      listener[typ] = fn;
    },
    skipWaiting: async () => undefined,
    clients: {
      claim: async () => undefined,
      matchAll: async () => fenster,
    },
  };
  const fabrik = new Function(
    'self',
    'caches',
    'fetch',
    `${SW_CODE}\n;return { findeDateien: findeDateien, pruefeNeueVersion: pruefeNeueVersion, aktiviere: aktiviere };`,
  ) as (s: unknown, c: unknown, f: unknown) => SwUmgebung['intern'];
  u.intern = fabrik(self, speicher, fetchAttrappe);
  u.sende = async (typ, daten = {}) => {
    let antwort: Promise<Response> | null = null;
    const warten: Promise<unknown>[] = [];
    const ereignis = {
      ...daten,
      respondWith: (p: Promise<Response>) => {
        antwort = p;
      },
      waitUntil: (p: Promise<unknown>) => {
        warten.push(p);
      },
    };
    listener[typ]?.(ereignis);
    const r = antwort ? await antwort : null;
    await Promise.all(warten);
    return { antwort: r, beantwortet: antwort !== null };
  };
  return u as SwUmgebung;
}

export function neuesFenster(): Fenster {
  const f: Fenster = {
    nachrichten: [],
    postMessage(n) {
      f.nachrichten.push(n);
    },
  };
  return f;
}

/** Eine kleine gebaute App wie von Vite (Basis `./`), Fassung `v`. */
export function gebauteApp(scope: string, v: string): Map<string, string> {
  const a = (p: string) => new URL(p, scope).href;
  return new Map([
    [
      a('./'),
      `<!doctype html><html><head><script src="./thema-start.js"></script><script type="module" crossorigin src="./assets/index-${v}.js"></script><link rel="stylesheet" crossorigin href="./assets/index-${v}.css"></head><body><div id="app"></div></body></html>`,
    ],
    [a('thema-start.js'), 'void 0;'],
    [a('manifest.webmanifest'), '{}'],
    [a('favicon.svg'), '<svg/>'],
    [
      a(`assets/index-${v}.js`),
      `const m=["assets/start-${v}.js","assets/index-${v}.css"];import("./start-${v}.js");import("./vorfuehrung-${v}.js");e.style.css;`,
    ],
    [a(`assets/start-${v}.js`), `import{a}from"./knopf-${v}.js";`],
    [a(`assets/knopf-${v}.js`), 'export const a=1;'],
    [a(`assets/vorfuehrung-${v}.js`), 'export const b=2;'],
    [
      a(`assets/index-${v}.css`),
      `@font-face{src:url(./bricolage-grotesque-latin-wght-normal-${v}.woff2)}@font-face{src:url(./atkinson-hyperlegible-next-latin-wght-normal-${v}.woff2)}@font-face{src:url(./fraunces-latin-soft-normal-${v}.woff2)}`,
    ],
    [a(`assets/bricolage-grotesque-latin-wght-normal-${v}.woff2`), 'b'],
    [a(`assets/atkinson-hyperlegible-next-latin-wght-normal-${v}.woff2`), 'a'],
    [a(`assets/fraunces-latin-soft-normal-${v}.woff2`), 'f'],
  ]);
}

export function anfrage(url: string, mode: 'navigate' | 'cors' | 'no-cors' = 'cors', method = 'GET') {
  return { url, mode, method };
}
