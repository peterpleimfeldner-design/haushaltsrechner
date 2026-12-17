/**
 * `npm run bereitstellen`: baut den Server, prüft das Bündel, lädt es mit clasp hoch und setzt
 * die bestehende Web-App-Bereitstellung (dieselbe Deployment-ID, dieselbe /exec-Adresse) auf die neue Fassung.
 *
 *   npm run bereitstellen              alles
 *   npm run bereitstellen -- --trocken nur bauen und prüfen, clasp-Befehle anzeigen statt ausführen
 *
 * Läuft nur lokal im Hauptordner (dort liegt die git-ignorierte server/.clasp.json), nie in GitHub Actions.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baueBuendel } from '../esbuild.mjs';
import {
  claspBefehle,
  kurz,
  leseDeploymentId,
  pruefeBuendel,
  pruefeClaspDatei,
  webAppAdresse,
} from './bereitstellung.mjs';

const SERVER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const trocken = process.argv.includes('--trocken');

function abbruch(text) {
  console.error(`Abbruch: ${text}`);
  process.exit(1);
}

if (process.env.GITHUB_ACTIONS) abbruch('Bereitstellen läuft nur lokal, nicht in GitHub Actions.');

// 1. Voraussetzungen
const claspFehler = pruefeClaspDatei(resolve(SERVER, '.clasp.json'));
if (claspFehler && !trocken) abbruch(claspFehler);
if (claspFehler) console.warn(`Hinweis: ${claspFehler}`);

const deployment = leseDeploymentId({ datei: resolve(SERVER, '.bereitstellung.json') });
if ('fehler' in deployment && !trocken) abbruch(deployment.fehler);
if ('fehler' in deployment) console.warn(`Hinweis: ${deployment.fehler}`);

// 2. Bauen
const ausgabe = await baueBuendel();
console.log(`Gebaut: ${ausgabe}`);

// 3. Prüfen
const befunde = pruefeBuendel({
  code: readFileSync(resolve(SERVER, 'dist/Code.js'), 'utf8'),
  manifest: readFileSync(resolve(SERVER, 'dist/appsscript.json'), 'utf8'),
  manifestQuelle: readFileSync(resolve(SERVER, 'appsscript.json'), 'utf8'),
});
if (befunde.length > 0) abbruch(`Bündel nicht in Ordnung:\n  - ${befunde.join('\n  - ')}`);
console.log('Bündel geprüft: Einstiege vorhanden, keine Geheimnisse, Manifest gleich.');

// 4. Hochladen und Bereitstellung aktualisieren
const git = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: SERVER, encoding: 'utf8' });
const sha = git.status === 0 ? git.stdout.trim() : 'ohne-git';
const beschreibung = `Fassung-${sha}-${new Date().toISOString().slice(0, 10)}`;
const id = 'id' in deployment ? deployment.id : 'AKfycb-FEHLT';
const befehle = claspBefehle(id, beschreibung);

for (const befehl of befehle) {
  const anzeige = befehl.map((t) => (t === id ? kurz(id) : t)).join(' ');
  if (trocken) {
    console.log(`(trocken) ${anzeige}`);
    continue;
  }
  console.log(`> ${anzeige}`);
  const lauf = spawnSync(befehl[0], befehl.slice(1), {
    cwd: SERVER,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (lauf.status !== 0) abbruch(`${befehl[3]} ist fehlgeschlagen (Code ${lauf.status}).`);
}

if (trocken) {
  console.log('Trockenlauf fertig. Nichts hochgeladen.');
  process.exit(0);
}

// 5. Kurzprobe: GET /exec antwortet mit api_version 1
try {
  const antwort = await fetch(webAppAdresse(id), { redirect: 'follow' });
  const json = await antwort.json();
  if (json?.ok === true && json?.api_version === 1) console.log('Web-App antwortet: api_version 1.');
  else console.warn(`Web-App antwortet unerwartet (HTTP ${antwort.status}).`);
} catch (fehler) {
  console.warn(`Web-App nicht erreichbar: ${fehler instanceof Error ? fehler.message : String(fehler)}`);
}
console.log(`Bereitgestellt: ${beschreibung} auf ${kurz(id)}`);
