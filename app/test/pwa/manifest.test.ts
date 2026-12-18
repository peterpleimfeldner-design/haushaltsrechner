/** Web-Manifest gültig und vollständig (LG2), CSP ohne Lücken (Z4). */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GRUND_ROUTEN, passe, pfadAusHash } from '../../src/router';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const app = (p: string) => resolve(APP, p);

interface Symbolangabe {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}
interface Manifest {
  id: string;
  name: string;
  short_name: string;
  lang: string;
  start_url: string;
  scope: string;
  display: string;
  background_color: string;
  theme_color: string;
  icons: Symbolangabe[];
  shortcuts: { name: string; short_name: string; url: string; icons: Symbolangabe[] }[];
}

const manifest = JSON.parse(readFileSync(app('public/manifest.webmanifest'), 'utf8')) as Manifest;

/** Breite und Höhe aus dem Kopf einer PNG-Datei. */
function pngMasse(datei: string): string {
  const b = readFileSync(datei);
  expect(b.subarray(1, 4).toString('latin1')).toBe('PNG');
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
}

describe('Web-Manifest', () => {
  it('hat die Pflichtangaben für die Installation, mit relativen Pfaden für GitHub Pages', () => {
    expect(manifest.name).toBe('Haushaltsrechner');
    // Name am Homebildschirm (Peter, 18.12.2026)
    expect(manifest.short_name).toBe('Kassasturz');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.lang).toBe('de');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.id).toBe('./');
    expect(manifest.background_color).toMatch(/^#[0-9A-F]{6}$/i);
    expect(manifest.theme_color).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it('LG2: nennt 192 und 512 mit „any“, 192 und 512 mit „maskable“ und eines mit „monochrome“', () => {
    const mit = (purpose: string) => manifest.icons.filter((i) => (i.purpose ?? 'any').split(' ').includes(purpose)).map((i) => i.sizes).sort();
    expect(mit('any')).toEqual(['192x192', '512x512']);
    expect(mit('maskable')).toEqual(['192x192', '512x512']);
    expect(mit('monochrome').length).toBeGreaterThanOrEqual(1);
  });

  it('jedes genannte Symbol liegt in public/ und hat die angegebene Größe', () => {
    const alle = [...manifest.icons, ...manifest.shortcuts.flatMap((s) => s.icons)];
    for (const s of alle) {
      expect(s.src.startsWith('/'), s.src).toBe(false);
      const datei = app(`public/${s.src}`);
      expect(existsSync(datei), s.src).toBe(true);
      expect(s.type).toBe('image/png');
      expect(pngMasse(datei), s.src).toBe(s.sizes);
    }
  });

  it('die drei Kurzbefehle führen auf vorhandene Seiten', () => {
    expect(manifest.shortcuts.map((s) => s.name)).toEqual(['Neuer Eintrag', 'Beleg fotografieren', 'Schon erfasst?']);
    expect(manifest.shortcuts.map((s) => s.icons[0]!.src)).toEqual([
      'icons/kurzbefehl-eintrag-96.png',
      'icons/kurzbefehl-beleg-96.png',
      'icons/kurzbefehl-suche-96.png',
    ]);
    for (const s of manifest.shortcuts) {
      expect(s.url.startsWith('./#/'), s.url).toBe(true);
      expect(passe(pfadAusHash(s.url.slice(2)), GRUND_ROUTEN), s.url).not.toBeNull();
    }
  });
});

describe('Z4: Inhaltssicherheit', () => {
  const html = readFileSync(app('index.html'), 'utf8');
  const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1] ?? '';
  const regel = (name: string) => csp.split(';').map((t) => t.trim()).find((t) => t.startsWith(`${name} `)) ?? '';

  it('CSP-Meta-Tag ist vorhanden', () => {
    expect(csp).not.toBe('');
  });

  it('Skripte ohne unsafe-eval und ohne unsafe-inline', () => {
    expect(csp).not.toContain('unsafe-eval');
    expect(regel('script-src')).not.toBe('');
    expect(regel('script-src')).not.toContain('unsafe-inline');
    expect(regel('default-src')).not.toContain('unsafe-inline');
  });

  it('erlaubt Service Worker und Manifest nur von der eigenen Herkunft', () => {
    expect(regel('worker-src')).toBe("worker-src 'self'");
    expect(regel('manifest-src')).toBe("manifest-src 'self'");
  });

  it('index.html hat kein eingebettetes Skript; jedes Skript ist eine eigene Datei', () => {
    const skripte = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    expect(skripte.length).toBeGreaterThan(0);
    for (const [, attribute, inhalt] of skripte) {
      expect(attribute).toMatch(/\bsrc=/);
      expect(inhalt!.trim()).toBe('');
    }
  });

  it('die Dateien in public/ enthalten kein eval und kein new Function', () => {
    for (const datei of ['public/sw.js', 'public/thema-start.js']) {
      const text = readFileSync(app(datei), 'utf8');
      expect(text, datei).not.toMatch(/\beval\s*\(|new\s+Function\s*\(/);
    }
  });
});
