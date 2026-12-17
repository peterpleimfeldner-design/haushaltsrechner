/**
 * `npm run bereitstellen` (Welle 4B): Deployment-ID, Bündelprüfung (Z1, Z3, Z6), clasp-Befehle,
 * Workflow ohne clasp, Sparregeln im Pages-Workflow.
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error – reines JavaScript ohne Typen
import { baueBuendel } from '../../server/esbuild.mjs';
// @ts-expect-error – reines JavaScript ohne Typen
import * as b from '../../server/skripte/bereitstellung.mjs';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
// Erfundene ID in der richtigen Form, zusammengesetzt (Z3 soll diese Datei nicht melden).
const ID = ['AKfycb', 'xTESTxTESTx', '0000000000', 'nurxfuerxdenxtest'].join('');

let ordner: string;
beforeAll(() => {
  ordner = mkdtempSync(join(tmpdir(), 'haushalt-bereitstellung-'));
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Deployment-ID', () => {
  it('kommt zuerst aus HR_DEPLOYMENT_ID', () => {
    expect(b.leseDeploymentId({ umgebung: { HR_DEPLOYMENT_ID: ` ${ID} ` }, datei: join(ordner, 'fehlt.json') })).toEqual({
      id: ID,
      herkunft: 'Umgebungsvariable HR_DEPLOYMENT_ID',
    });
  });

  it('sonst aus server/.bereitstellung.json', () => {
    const datei = join(ordner, 'b.json');
    writeFileSync(datei, JSON.stringify({ deploymentId: ID }));
    expect(b.leseDeploymentId({ umgebung: {}, datei }).id).toBe(ID);
  });

  it('meldet fehlende, kaputte und falsch geformte IDs', () => {
    expect(b.leseDeploymentId({ umgebung: {}, datei: join(ordner, 'fehlt.json') }).fehler).toMatch(/Keine Deployment-ID/);
    const kaputt = join(ordner, 'kaputt.json');
    writeFileSync(kaputt, '{');
    expect(b.leseDeploymentId({ umgebung: {}, datei: kaputt }).fehler).toMatch(/kein gültiges JSON/);
    const falsch = b.leseDeploymentId({ umgebung: { HR_DEPLOYMENT_ID: 'abc' }, datei: kaputt });
    expect(falsch.fehler).toMatch(/AKfycb/);
  });

  it('wird in der Ausgabe gekürzt', () => {
    expect(b.kurz(ID)).not.toContain(ID);
  });
});

describe('clasp-Befehle', () => {
  const befehle = b.claspBefehle(ID, 'Fassung-abc1234-2026-12-17') as string[][];

  it('lädt hoch und aktualisiert dieselbe Bereitstellung mit clasp 3.4.1', () => {
    expect(befehle).toEqual([
      ['npx', '-y', '@google/clasp@3.4.1', 'push', '-f'],
      ['npx', '-y', '@google/clasp@3.4.1', 'update-deployment', ID, '-d', 'Fassung-abc1234-2026-12-17'],
    ]);
  });

  it('legt nie eine neue Bereitstellung an (die /exec-Adresse bleibt gleich)', () => {
    const alles = befehle.flat().join(' ');
    expect(alles).not.toMatch(/create-deployment|\bdeploy\b/);
  });

  it('lehnt Beschreibungen mit Leerzeichen ab (Übergabe über die Shell)', () => {
    expect(() => b.claspBefehle(ID, 'mit leerzeichen')).toThrow();
  });

  it('Adresse der Web-App', () => {
    expect(b.webAppAdresse(ID)).toBe(`https://script.google.com/macros/s/${ID}/exec`);
  });
});

describe('.clasp.json', () => {
  it('fehlt → Hinweis auf den Hauptordner', () => {
    expect(b.pruefeClaspDatei(join(ordner, 'fehlt.json'))).toMatch(/Hauptordner/);
  });

  it('rootDir muss dist sein', () => {
    const datei = join(ordner, 'clasp.json');
    writeFileSync(datei, JSON.stringify({ scriptId: 'x', rootDir: 'src' }));
    expect(b.pruefeClaspDatei(datei)).toMatch(/rootDir/);
    writeFileSync(datei, JSON.stringify({ scriptId: 'x', rootDir: 'dist' }));
    expect(b.pruefeClaspDatei(datei)).toBeNull();
  });
});

describe('Bündelprüfung vor dem Hochladen (Z1, Z3, Z6)', () => {
  let code = '';
  let manifest = '';
  const manifestQuelle = readFileSync(join(WURZEL, 'server/appsscript.json'), 'utf8');

  beforeAll(async () => {
    const ausgabe = join(ordner, 'dist', 'Code.js');
    await baueBuendel({ ausgabe });
    code = readFileSync(ausgabe, 'utf8');
    manifest = readFileSync(join(ordner, 'dist', 'appsscript.json'), 'utf8');
  }, 60_000);

  it('der Bau kopiert appsscript.json unverändert neben das Bündel', () => {
    expect(manifest).toBe(manifestQuelle);
    expect(readdirSync(join(ordner, 'dist')).sort()).toEqual(['Code.js', 'appsscript.json']);
  });

  it('das echte Bündel besteht die Prüfung', () => {
    expect(b.pruefeBuendel({ code, manifest, manifestQuelle })).toEqual([]);
  });

  it('meldet fehlende Einstiege, dev:, Geheimnisse, firebase, PushManager und ein abweichendes Manifest', () => {
    const fremd = ['peter', '@', 'beispiel-anbieter', '.at'].join('');
    const kaputt = `${code.replace(/^function taeglich\(/m, 'var taeglich = function(')}\nvar x = "dev:A ${fremd} firebase PushManager";`;
    const befunde = b.pruefeBuendel({ code: kaputt, manifest: '{}', manifestQuelle }) as string[];
    const text = befunde.join('\n');
    expect(text).toContain('function taeglich');
    expect(text).toContain('dev:');
    expect(text).toContain('E-Mail-Adresse');
    expect(text).not.toContain(fremd);
    expect(text).toContain('firebase');
    expect(text).toContain('PushManager');
    expect(text).toContain('weicht');
    expect(text).toContain('executeAs');
  });
});

describe('Workflows', () => {
  const ordnerWf = join(WURZEL, '.github/workflows');
  const workflows = readdirSync(ordnerWf).map((n) => readFileSync(join(ordnerWf, n), 'utf8'));
  const pages = readFileSync(join(ordnerWf, 'pages.yml'), 'utf8');

  it('kein Workflow ruft clasp auf (Bereitstellen des Servers nur lokal)', () => {
    for (const text of workflows) expect(text).not.toMatch(/@google\/clasp|clasp (push|deploy|update-deployment|create-deployment)|npm run bereitstellen/);
  });

  it('Pages-Workflow hält die Sparregeln ein', () => {
    expect(pages).toMatch(/push:\s*\n\s*branches: \[main\]/);
    expect(pages).not.toMatch(/pull_request|workflow_dispatch|schedule:/);
    expect(pages).toContain('paths-ignore');
    expect(pages).toContain('cancel-in-progress: true');
    expect(pages).toMatch(/timeout-minutes: \d+/);
    expect(pages).toContain('cache: npm');
  });

  it('Pages-Workflow gibt die Fassung an den Bau weiter', () => {
    expect(pages).toContain('VITE_FASSUNG');
  });
});
