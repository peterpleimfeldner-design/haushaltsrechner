/**
 * Sitzungstoken ausstellen und prüfen (Teil 1, 1.5). Welle 1, Agent 1F.
 *
 * Format: `base64url(nutzlast) + "." + base64url(HMAC-SHA256(SITZUNG_GEHEIMNIS, base64url(nutzlast)))`.
 * Die Prüfung braucht keinen Netzaufruf. Apps Script hat weder `Buffer` noch `btoa`; deshalb
 * kodiert diese Datei base64url selbst.
 */
import type { Person } from '@haushalt/shared/typen';
import { AktionsFehler, type Umgebung } from './umgebung';

/** Laufzeit 30 Tage; Erneuerung, wenn weniger als 15 Tage übrig sind. */
export const SITZUNG_TAGE = 30;
export const ERNEUERN_UNTER_TAGEN = 15;

const TAG_SEKUNDEN = 86_400;

export interface SitzungsNutzlast {
  /** Person. */
  p: Person;
  /** Ablauf als Unix-Sekunden. */
  x: number;
  /** Generation (`SITZUNG_GEN`). */
  g: number;
}

export interface GepruefteSitzung {
  person: Person;
  /** Neues Token, wenn die Restlaufzeit unter 15 Tagen lag; sonst `null`. */
  erneuert: string | null;
}

// ───────────────────────── ERLAUBT ─────────────────────────

/**
 * Die Adressen aus `ERLAUBT`, kleingeschrieben und ohne Leerzeichen. Index 0 = A, Index 1 = B.
 * Ein Eintrag ohne `@` (etwa der Platzhalter `<sabines-google-mail>`) wird zu `null`.
 */
export function erlaubteAdressen(umgebung: Umgebung): [string | null, string | null] {
  const teile = (umgebung.eigenschaften.hole('ERLAUBT') ?? '').split(',').map((t) => t.trim().toLowerCase());
  const adresse = (t: string | undefined): string | null => (t && /^[^\s@<>]+@[^\s@<>]+$/.test(t) ? t : null);
  return [adresse(teile[0]), adresse(teile[1])];
}

/** Person zu einer E-Mail oder `null`, wenn sie nicht in `ERLAUBT` steht. */
export function personZuAdresse(umgebung: Umgebung, email: string): Person | null {
  const gesucht = email.trim().toLowerCase();
  if (gesucht === '') return null;
  const [a, b] = erlaubteAdressen(umgebung);
  if (a !== null && gesucht === a) return 'A';
  if (b !== null && gesucht === b) return 'B';
  return null;
}

// ───────────────────────── base64url ─────────────────────────

const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function utf8Bytes(text: string): number[] {
  const bytes: number[] = [];
  for (const zeichen of text) {
    const c = zeichen.codePointAt(0)!;
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return bytes;
}

/** Text (UTF-8) → base64url ohne Auffüllung. */
export function base64urlKodieren(text: string): string {
  const bytes = utf8Bytes(text);
  let aus = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    aus += ZEICHEN[(n >> 18) & 63]! + ZEICHEN[(n >> 12) & 63]!;
    if (i + 1 < bytes.length) aus += ZEICHEN[(n >> 6) & 63]!;
    if (i + 2 < bytes.length) aus += ZEICHEN[n & 63]!;
  }
  return aus;
}

/** base64url → Text (UTF-8). `null` bei ungültigen Zeichen, ungültiger Länge oder kaputtem UTF-8. */
export function base64urlDekodieren(text: string): string | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const bytes: number[] = [];
  let puffer = 0;
  let bits = 0;
  for (const zeichen of text) {
    puffer = (puffer << 6) | ZEICHEN.indexOf(zeichen);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((puffer >> bits) & 0xff);
    }
  }
  // Übrige Bits müssen null sein, sonst gäbe es zwei Schreibweisen für dieselben Bytes.
  if ((puffer & ((1 << bits) - 1)) !== 0) return null;
  return utf8Text(bytes);
}

function utf8Text(bytes: number[]): string | null {
  let aus = '';
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i]!;
    let laenge: number;
    let c: number;
    if (b < 0x80) [laenge, c] = [1, b];
    else if (b >= 0xc2 && b < 0xe0) [laenge, c] = [2, b & 31];
    else if (b >= 0xe0 && b < 0xf0) [laenge, c] = [3, b & 15];
    else if (b >= 0xf0 && b < 0xf5) [laenge, c] = [4, b & 7];
    else return null;
    if (i + laenge > bytes.length) return null;
    for (let k = 1; k < laenge; k++) {
      const f = bytes[i + k]!;
      if ((f & 0xc0) !== 0x80) return null;
      c = (c << 6) | (f & 63);
    }
    if ((laenge === 3 && (c < 0x800 || (c >= 0xd800 && c <= 0xdfff))) || (laenge === 4 && (c < 0x10000 || c > 0x10ffff))) return null;
    aus += String.fromCodePoint(c);
    i += laenge;
  }
  return aus;
}

/** Vergleich in konstanter Zeit (bei gleicher Länge). */
function gleichKonstant(a: string, b: string): boolean {
  let unterschied = a.length ^ b.length;
  const laenge = Math.max(a.length, b.length);
  for (let i = 0; i < laenge; i++) unterschied |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return unterschied === 0;
}

// ───────────────────────── Ausstellen und Prüfen ─────────────────────────

function geheimnis(umgebung: Umgebung): string {
  const wert = umgebung.eigenschaften.hole('SITZUNG_GEHEIMNIS');
  // Kein AktionsFehler: Das ist ein Fehler der Einrichtung, der Router macht daraus `SERVER`.
  if (!wert) throw new Error('Skript-Eigenschaft SITZUNG_GEHEIMNIS fehlt. Bitte einrichten() ausführen.');
  return wert;
}

function generation(umgebung: Umgebung): number {
  const wert = Number(umgebung.eigenschaften.hole('SITZUNG_GEN') ?? '1');
  if (!Number.isInteger(wert)) throw new Error('Skript-Eigenschaft SITZUNG_GEN ist keine ganze Zahl.');
  return wert;
}

function unixSekunden(zeit: Date): number {
  return Math.floor(zeit.getTime() / 1000);
}

function signiere(umgebung: Umgebung, nutzlast: SitzungsNutzlast): string {
  const teil = base64urlKodieren(JSON.stringify({ p: nutzlast.p, x: nutzlast.x, g: nutzlast.g }));
  return `${teil}.${umgebung.krypto.hmacSha256(geheimnis(umgebung), teil)}`;
}

export function stelleSitzungAus(umgebung: Umgebung, person: Person): { sitzung: string; gueltig_bis: Date } {
  const x = unixSekunden(umgebung.uhr.jetzt()) + SITZUNG_TAGE * TAG_SEKUNDEN;
  const sitzung = signiere(umgebung, { p: person, x, g: generation(umgebung) });
  return { sitzung, gueltig_bis: new Date(x * 1000) };
}

function nichtAngemeldet(): AktionsFehler {
  return new AktionsFehler('NICHT_ANGEMELDET', 'Bitte neu anmelden.');
}

function istNutzlast(wert: unknown): wert is SitzungsNutzlast {
  if (typeof wert !== 'object' || wert === null || Array.isArray(wert)) return false;
  const n = wert as Record<string, unknown>;
  return (n.p === 'A' || n.p === 'B') && Number.isInteger(n.x) && Number.isInteger(n.g);
}

/**
 * Wirft `AktionsFehler('NICHT_ANGEMELDET')` bei ungültiger, abgelaufener oder alter Sitzung
 * und `AktionsFehler('NICHT_ERLAUBT')`, wenn für die Person keine Adresse mehr in `ERLAUBT` steht.
 */
export function pruefeSitzung(umgebung: Umgebung, sitzung: string): GepruefteSitzung {
  const teile = typeof sitzung === 'string' ? sitzung.split('.') : [];
  if (teile.length !== 2 || teile[0] === '' || teile[1] === '') throw nichtAngemeldet();
  const [teil, signatur] = teile as [string, string];

  const erwartet = umgebung.krypto.hmacSha256(geheimnis(umgebung), teil);
  if (!gleichKonstant(signatur, erwartet)) throw nichtAngemeldet();

  const text = base64urlDekodieren(teil);
  let nutzlast: unknown;
  try {
    nutzlast = text === null ? null : JSON.parse(text);
  } catch {
    nutzlast = null;
  }
  if (!istNutzlast(nutzlast)) throw nichtAngemeldet();

  const jetzt = unixSekunden(umgebung.uhr.jetzt());
  if (nutzlast.x <= jetzt) throw nichtAngemeldet();
  if (nutzlast.g !== generation(umgebung)) throw nichtAngemeldet();

  const [a, b] = erlaubteAdressen(umgebung);
  if ((nutzlast.p === 'A' ? a : b) === null) {
    throw new AktionsFehler('NICHT_ERLAUBT', 'Dieses Konto hat keinen Zugang mehr.');
  }

  const erneuert = nutzlast.x - jetzt < ERNEUERN_UNTER_TAGEN * TAG_SEKUNDEN ? stelleSitzungAus(umgebung, nutzlast.p).sitzung : null;
  return { person: nutzlast.p, erneuert };
}
