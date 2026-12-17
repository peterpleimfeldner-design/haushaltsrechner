/**
 * Sicherheitsprüfungen über das ganze Repo und die gebauten Bündel (Teil 4, 4.5: Z2, Z3, Z5, Z6).
 * Z1 und Z4 stehen bei server/test/buendel.test.ts und app/test/pwa/manifest.test.ts, Z7 bei
 * app/test/vorfuehrung/abschottung.test.ts; hier läuft Z1 noch einmal über die Prüfung von `npm run bereitstellen`.
 * Die Prüfungen von app/dist laufen nur, wenn die App gebaut ist (`npm run build` ruft sie danach auf).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error – reines JavaScript ohne Typen
import { findeGeheimnisse } from '../../server/skripte/bereitstellung.mjs';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const finde = findeGeheimnisse as (text: string) => string[];

/** Binärdateien und die Sperrdatei (Prüfsummen in Base64) werden nicht durchsucht. */
const UEBERSPRINGEN = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.pdf', '.gif']);

/** Öffentliche Prüfwerte (RFC 4231, SHA-256 von „abc“) in den Attrappen-Tests; nur der Anfang steht hier. */
const AUSNAHMEN = [
  { datei: 'server/test/attrappen.test.ts', befund: 'mögliche ID W9zBRr' },
  { datei: 'server/test/attrappen.test.ts', befund: 'mögliche ID ungWv4' },
  // Lesbarer Schlüssel eines Anlasses aus Name und Jahr, keine Google-ID (Welle 5B).
  { datei: 'app/src/erweiterungen/anlaesse/uebersicht.ts', befund: 'mögliche ID Anlass' },
  { datei: 'app/test/erweiterungen/anlaesse/logik.test.ts', befund: 'mögliche ID Anlass' },
];

function repoDateien(): string[] {
  const ausgabe = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: WURZEL, encoding: 'utf8' });
  return ausgabe
    .split('\0')
    .filter((d) => d && d !== 'package-lock.json' && !UEBERSPRINGEN.has(extname(d).toLowerCase()))
    .filter((d) => existsSync(join(WURZEL, d)));
}

function alleDateien(ordner: string): string[] {
  const aus: string[] = [];
  for (const name of readdirSync(ordner)) {
    const pfad = join(ordner, name);
    if (statSync(pfad).isDirectory()) aus.push(...alleDateien(pfad));
    else aus.push(pfad);
  }
  return aus;
}

describe('Z3: keine Geheimnisse im Repo', () => {
  it('findet die verbotenen Muster in Beispielen', () => {
    // Zusammengesetzt, damit diese Datei selbst sauber bleibt.
    const fremd = ['jemand', '@', 'beispiel-anbieter', '.at'].join('');
    const schluessel = ['AI', 'za', 'SyA12345', '67890abc', 'defghijk'].join('');
    const blattId = ['1AbCdEfGh', 'IjKlMnOpQ', 'rStUvWxYz', '0123456789'].join('');
    expect(finde(`an ${fremd}`)).toHaveLength(1);
    expect(finde(`k ${schluessel}`)).not.toHaveLength(0);
    expect(finde(`id ${blattId}`)).toHaveLength(1);
    expect(finde('a@example.com, noreply@anthropic.com, computeHmacSha256Signature')).toEqual([]);
  });

  it('kein Fund meldet das Geheimnis ganz', () => {
    const schluessel = ['AI', 'za', 'SyA12345', '67890abc', 'defghijk'].join('');
    for (const befund of finde(schluessel)) expect(befund).not.toContain(schluessel);
  });

  it('keine E-Mail außer @example.com und noreply@, kein Google-Schlüssel, keine Sheet-, Ordner- oder Deployment-ID', () => {
    const befunde: string[] = [];
    for (const datei of repoDateien()) {
      for (const b of finde(readFileSync(join(WURZEL, datei), 'utf8'))) {
        if (AUSNAHMEN.some((a) => a.datei === datei && b.startsWith(a.befund))) continue;
        befunde.push(`${datei}: ${b}`);
      }
    }
    expect(befunde).toEqual([]);
  });

  it('Zugangsdateien sind git-ignoriert und nicht im Repo', () => {
    const ignoriert = readFileSync(join(WURZEL, '.gitignore'), 'utf8').split(/\r?\n/);
    for (const muster of ['.env', '.clasp.json', '.clasprc.json', 'server/.bereitstellung.json']) {
      expect(ignoriert).toContain(muster);
    }
    const dateien = repoDateien();
    for (const name of ['.env', '.clasp.json', '.clasprc.json', '.bereitstellung.json']) {
      expect(dateien.filter((d) => d.split('/').pop() === name)).toEqual([]);
    }
  });
});

describe('Z5: keine Emojis in app/src', () => {
  // Zeichen, die als Emoji dargestellt werden, die Bildzeichen-Blöcke ab U+1F000 und der Variantenwähler 16.
  // Schlichte Zeichen wie ✓ (U+2713) sind Text und erlaubt.
  const EMOJI = /\p{Emoji_Presentation}|[\u{1F000}-\u{1FAFF}\u{FE0F}]/u;

  it('kein Emoji-Zeichen im Quelltext der App', () => {
    const funde = alleDateien(join(WURZEL, 'app/src'))
      .filter((d) => /\.(tsx?|css|json|html)$/.test(d))
      .filter((d) => EMOJI.test(readFileSync(d, 'utf8')))
      .map((d) => d.slice(WURZEL.length + 1));
    expect(funde).toEqual([]);
  });
});

describe('Z6: kein Firebase, kein PushManager', () => {
  it('im Quelltext der App und des Servers', () => {
    const funde: string[] = [];
    for (const ordner of ['app/src', 'server/src', 'shared/src']) {
      for (const d of alleDateien(join(WURZEL, ordner))) {
        const text = readFileSync(d, 'utf8');
        if (/firebase/i.test(text) || text.includes('PushManager')) funde.push(d.slice(WURZEL.length + 1));
      }
    }
    expect(funde).toEqual([]);
  });
});

const APP_DIST = join(WURZEL, 'app/dist');

describe.skipIf(!existsSync(APP_DIST))('Z2 und Z6: gebaute App (app/dist)', () => {
  const texte = () =>
    alleDateien(APP_DIST)
      .filter((d) => /\.(js|html|css|webmanifest|json)$/.test(d))
      .map((d) => ({ datei: d.slice(WURZEL.length + 1), text: readFileSync(d, 'utf8') }));

  it('enthält nicht dev:A und keine Adresse von localhost', () => {
    const funde = texte()
      .filter(({ text }) => text.includes('dev:A') || /localhost|127\.0\.0\.1/.test(text))
      .map(({ datei }) => datei);
    expect(funde).toEqual([]);
  });

  it('enthält weder firebase noch PushManager', () => {
    const funde = texte()
      .filter(({ text }) => /firebase/i.test(text) || text.includes('PushManager'))
      .map(({ datei }) => datei);
    expect(funde).toEqual([]);
  });

  // Keine Z3-Suche hier: VITE_API_URL trägt die Deployment-ID absichtlich ins Bündel (sie ist öffentlich).
  it('enthält keine E-Mail-Adresse und keinen Google-Schlüssel', () => {
    const funde = texte().flatMap(({ datei, text }) =>
      finde(text)
        .filter((b) => !b.startsWith('mögliche ID'))
        .map((b) => `${datei}: ${b}`),
    );
    expect(funde).toEqual([]);
  });
});
