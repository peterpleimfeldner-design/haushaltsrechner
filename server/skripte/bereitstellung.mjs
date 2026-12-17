/**
 * Bausteine für `npm run bereitstellen` (Welle 4B): Deployment-ID finden, Bündel prüfen,
 * clasp-Befehle zusammenstellen. Reine Funktionen, damit test/sicherheit sie prüfen kann.
 * Nichts davon läuft in einem GitHub-Workflow.
 */
import { existsSync, readFileSync } from 'node:fs';

/** Feste clasp-Fassung; Peter hat sich mit dieser Fassung angemeldet. */
export const CLASP = '@google/clasp@3.4.1';
export const EINSTIEGE = ['doPost', 'doGet', 'einrichten', 'taeglich'];
const DEPLOYMENT_ID = /^AKfycb[A-Za-z0-9_-]{20,}$/;

/**
 * Deployment-ID aus `HR_DEPLOYMENT_ID` oder aus der git-ignorierten Datei
 * `server/.bereitstellung.json` (`{ "deploymentId": "AKfycb…" }`).
 * @param {{ umgebung?: Record<string, string | undefined>, datei: string }} quelle
 * @returns {{ id: string, herkunft: string } | { fehler: string }}
 */
export function leseDeploymentId({ umgebung = process.env, datei }) {
  let id = umgebung.HR_DEPLOYMENT_ID?.trim();
  let herkunft = 'Umgebungsvariable HR_DEPLOYMENT_ID';
  if (!id) {
    if (!existsSync(datei)) {
      return {
        fehler:
          'Keine Deployment-ID. HR_DEPLOYMENT_ID setzen oder server/.bereitstellung.json mit {"deploymentId": "…"} anlegen.',
      };
    }
    try {
      id = String(JSON.parse(readFileSync(datei, 'utf8')).deploymentId ?? '').trim();
    } catch {
      return { fehler: 'server/.bereitstellung.json ist kein gültiges JSON.' };
    }
    herkunft = 'server/.bereitstellung.json';
  }
  if (!DEPLOYMENT_ID.test(id)) {
    return { fehler: `Die Deployment-ID aus ${herkunft} hat nicht die erwartete Form (beginnt mit AKfycb).` };
  }
  return { id, herkunft };
}

/** Kürzt eine ID für die Ausgabe. */
export function kurz(id) {
  return `${id.slice(0, 10)}…`;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const GOOGLE_SCHLUESSEL = /AIza[0-9A-Za-z_-]{10,}/g;
const LANGE_ID = /[A-Za-z0-9_-]{25,}/g;

/**
 * Z3: keine E-Mail-Adresse außer `@example.com` und `noreply@…`, nichts, das wie ein
 * Google-Schlüssel aussieht, keine lange gemischte ID (Sheet, Ordner, Deployment).
 * Funde werden gekürzt gemeldet, damit ein Geheimnis nie ganz in der Ausgabe steht.
 * @param {string} text
 * @returns {string[]}
 */
export function findeGeheimnisse(text) {
  const befunde = [];
  for (const m of text.matchAll(EMAIL)) {
    const adresse = m[0];
    if (/@example\.com$/i.test(adresse) || /^noreply@/i.test(adresse)) continue;
    befunde.push(`E-Mail-Adresse ${adresse.slice(0, 3)}…`);
  }
  for (const m of text.matchAll(GOOGLE_SCHLUESSEL)) befunde.push(`möglicher Google-Schlüssel ${m[0].slice(0, 6)}…`);
  for (const m of text.matchAll(LANGE_ID)) {
    const wort = m[0];
    if (wort.startsWith('AIza')) continue;
    // Keine IDs: Bezeichner in camelCase und PascalCase (computeHmacSha256Signature,
    // OffscreenCanvasRenderingContext2D), Dateinamen mit Datum (Haushalt_2026-06-01_bis_…), das Base64-Alphabet.
    if (/^[a-z]+(?:[A-Z][a-z0-9]+)+$/.test(wort) || /^(?:[A-Z][a-z0-9]+)+[A-Z0-9]*$/.test(wort)) continue;
    if (/\d{4}-\d{2}-\d{2}/.test(wort) || wort.includes('ABCDEFGHIJ')) continue;
    if (/[A-Z]/.test(wort) && /[a-z]/.test(wort) && /[0-9]/.test(wort)) befunde.push(`mögliche ID ${wort.slice(0, 6)}…`);
  }
  return befunde;
}

/**
 * Prüft das Bündel vor dem Hochladen (Z1, Z3, Z6) und das Manifest in dist/.
 * @param {{ code: string, manifest: string, manifestQuelle: string }} eingabe
 * @returns {string[]} Befunde; leer = in Ordnung
 */
export function pruefeBuendel({ code, manifest, manifestQuelle }) {
  const befunde = [];
  for (const name of EINSTIEGE) {
    if (!new RegExp(`^function ${name}\\(`, 'm').test(code)) befunde.push(`Z1: function ${name} fehlt auf oberster Ebene`);
  }
  if (code.includes('dev:')) befunde.push('Z1: Bündel enthält „dev:“ (Entwicklungsanmeldung)');
  for (const b of findeGeheimnisse(code)) befunde.push(`Z3: ${b}`);
  if (/firebase/i.test(code)) befunde.push('Z6: Bündel enthält „firebase“');
  if (code.includes('PushManager')) befunde.push('Z6: Bündel enthält „PushManager“');
  if (manifest !== manifestQuelle) befunde.push('dist/appsscript.json weicht von server/appsscript.json ab');
  try {
    const m = JSON.parse(manifest);
    if (m.webapp?.executeAs !== 'USER_DEPLOYING') befunde.push('Manifest: webapp.executeAs ist nicht USER_DEPLOYING');
    if (m.webapp?.access !== 'ANYONE_ANONYMOUS') befunde.push('Manifest: webapp.access ist nicht ANYONE_ANONYMOUS');
  } catch {
    befunde.push('Manifest ist kein gültiges JSON');
  }
  return befunde;
}

/**
 * Prüft `server/.clasp.json`: vorhanden und rootDir dist. Die Datei liegt nur im Hauptordner.
 * @param {string} datei
 * @returns {string | null} Fehlermeldung oder null
 */
export function pruefeClaspDatei(datei) {
  if (!existsSync(datei)) {
    return 'server/.clasp.json fehlt. Bereitstellen geht nur im Hauptordner des Projekts (dort liegt die Datei, git-ignoriert).';
  }
  try {
    const d = JSON.parse(readFileSync(datei, 'utf8'));
    if (!d.scriptId) return 'server/.clasp.json hat keine scriptId.';
    if (String(d.rootDir ?? '').replace(/^\.[\\/]/, '').replace(/[\\/]+$/, '') !== 'dist') {
      return 'server/.clasp.json: rootDir muss "dist" sein.';
    }
  } catch {
    return 'server/.clasp.json ist kein gültiges JSON.';
  }
  return null;
}

/**
 * Die beiden clasp-Aufrufe: Code hochladen, dann dieselbe Bereitstellung auf eine neue Fassung setzen.
 * @param {string} id Deployment-ID
 * @param {string} beschreibung ohne Leerzeichen (wird unter Windows über die Shell übergeben)
 * @returns {string[][]}
 */
export function claspBefehle(id, beschreibung) {
  if (/\s/.test(beschreibung)) throw new Error('Beschreibung ohne Leerzeichen angeben');
  return [
    ['npx', '-y', CLASP, 'push', '-f'],
    ['npx', '-y', CLASP, 'update-deployment', id, '-d', beschreibung],
  ];
}

/** Adresse der Web-App zu einer Deployment-ID. */
export function webAppAdresse(id) {
  return `https://script.google.com/macros/s/${id}/exec`;
}
