/**
 * Aktion `anmelden`: ID-Token einmal über `tokeninfo` prüfen und ein Sitzungstoken ausstellen (Teil 1, 1.5).
 * Welle 1, Agent 1F.
 *
 * Drossel: Fehlversuche zählen im Zwischenspeicher (`anmelden_fehl`, feste Stunde ab dem ersten Fehlversuch).
 * Ab 30 Fehlversuchen lehnt der Server sofort ab, ohne Google zu fragen. Das schützt das Tageskontingent
 * von `UrlFetchApp` (Befund B19).
 */
import type { Anfrage, Antwort } from '@haushalt/shared/api';
import type { Namen } from '@haushalt/shared/typen';
import { personZuAdresse, stelleSitzungAus } from './sitzung';
import { AktionsFehler, type AktionsKontext, type Umgebung } from './umgebung';

export const TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';

/** Gültige Aussteller eines Google-ID-Tokens. */
const AUSSTELLER = ['accounts.google.com', 'https://accounts.google.com'];

export const ANMELDEN_DROSSEL = { schluessel: 'anmelden_fehl', grenze: 30, sekunden: 3600 } as const;

// ───────────────────────── Drossel ─────────────────────────

interface Zaehler {
  /** Anzahl der Fehlversuche. */
  n: number;
  /** Beginn des Zeitfensters in Millisekunden. */
  ab: number;
}

function liesZaehler(umgebung: Umgebung): Zaehler | null {
  const roh = umgebung.zwischenspeicher.hole(ANMELDEN_DROSSEL.schluessel);
  if (roh === null) return null;
  try {
    const z = JSON.parse(roh) as Partial<Zaehler>;
    if (Number.isInteger(z.n) && typeof z.ab === 'number') return { n: z.n!, ab: z.ab };
  } catch {
    // Unlesbarer Wert zählt wie kein Wert.
  }
  return null;
}

function zaehleFehlversuch(umgebung: Umgebung, jetztMs: number): void {
  const alt = liesZaehler(umgebung);
  const z: Zaehler = alt && jetztMs - alt.ab < ANMELDEN_DROSSEL.sekunden * 1000 ? { n: alt.n + 1, ab: alt.ab } : { n: 1, ab: jetztMs };
  // Das Fenster endet eine Stunde nach dem ersten Fehlversuch; spätere Versuche verlängern es nicht.
  const rest = Math.max(1, Math.ceil((z.ab + ANMELDEN_DROSSEL.sekunden * 1000 - jetztMs) / 1000));
  umgebung.zwischenspeicher.setze(ANMELDEN_DROSSEL.schluessel, JSON.stringify(z), rest);
}

function istGedrosselt(umgebung: Umgebung, jetztMs: number): boolean {
  const z = liesZaehler(umgebung);
  return z !== null && jetztMs - z.ab < ANMELDEN_DROSSEL.sekunden * 1000 && z.n >= ANMELDEN_DROSSEL.grenze;
}

// ───────────────────────── Namen ─────────────────────────

/** Anzeigenamen aus `NAMEN` (`Peter,Sabine`); fehlende Teile werden „Person A“ und „Person B“. */
export function liesNamen(umgebung: Umgebung): Namen {
  const [a, b] = (umgebung.eigenschaften.hole('NAMEN') ?? '').split(',').map((t) => t.trim());
  return { A: a || 'Person A', B: b || 'Person B' };
}

// ───────────────────────── Aktion ─────────────────────────

function zeitpunktText(zeit: Date): string {
  return zeit.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Prüft die tokeninfo-Antwort. Liefert die E-Mail oder `null`, wenn das Token nicht taugt. */
function pruefeTokeninfo(status: number, text: string, clientId: string, jetztMs: number): string | null {
  if (status !== 200) return null;
  let info: Record<string, unknown>;
  try {
    const roh: unknown = JSON.parse(text);
    if (typeof roh !== 'object' || roh === null || Array.isArray(roh)) return null;
    info = roh as Record<string, unknown>;
  } catch {
    return null;
  }
  if (info.aud !== clientId) return null;
  if (typeof info.iss !== 'string' || !AUSSTELLER.includes(info.iss)) return null;
  const exp = Number(info.exp);
  if (info.exp === undefined || info.exp === null || info.exp === '' || !Number.isFinite(exp) || exp * 1000 <= jetztMs) return null;
  if (info.email_verified !== 'true' && info.email_verified !== true) return null;
  if (typeof info.email !== 'string' || info.email.trim() === '') return null;
  return info.email;
}

export function anmelden(kontext: AktionsKontext, daten: Anfrage['anmelden']): Antwort['anmelden'] {
  const { umgebung } = kontext;
  const idToken: unknown = daten?.id_token;
  if (typeof idToken !== 'string' || idToken.trim() === '') {
    throw new AktionsFehler('UNGUELTIG', 'Die Anmeldung hat kein Google-Token mitgeschickt.', { felder: [{ feld: 'id_token', grund: 'fehlt' }] });
  }

  const clientId = umgebung.eigenschaften.hole('GOOGLE_CLIENT_ID');
  // Kein AktionsFehler: Fehler der Einrichtung, der Router macht daraus `SERVER`.
  if (!clientId) throw new Error('Skript-Eigenschaft GOOGLE_CLIENT_ID fehlt.');

  const jetztMs = kontext.jetzt.getTime();
  if (istGedrosselt(umgebung, jetztMs)) {
    throw new AktionsFehler('NICHT_ANGEMELDET', 'Zu viele Anmeldeversuche. Bitte in einer Stunde noch einmal versuchen.', { grund: 'DROSSEL' });
  }

  // Netzausfall: Der Router macht daraus `SERVER` (kein Fehlversuch). Die ursprüngliche Meldung nennt die
  // Adresse samt ID-Token; sie darf nicht ins Protokoll, deshalb ein eigener Fehler ohne Einzelheiten.
  let antwort: { status: number; text: string };
  try {
    antwort = umgebung.netz.rufe(`${TOKENINFO_URL}?id_token=${encodeURIComponent(idToken)}`, { methode: 'get' });
  } catch {
    throw new Error('tokeninfo war nicht erreichbar.');
  }

  const email = pruefeTokeninfo(antwort.status, antwort.text, clientId, jetztMs);
  if (email === null) {
    zaehleFehlversuch(umgebung, jetztMs);
    throw new AktionsFehler('NICHT_ANGEMELDET', 'Die Google-Anmeldung ließ sich nicht bestätigen. Bitte noch einmal anmelden.');
  }

  const person = personZuAdresse(umgebung, email);
  if (person === null) {
    zaehleFehlversuch(umgebung, jetztMs);
    throw new AktionsFehler('NICHT_ERLAUBT', 'Dieses Google-Konto hat keinen Zugang zum Haushaltsbuch.');
  }

  const { sitzung, gueltig_bis } = stelleSitzungAus(umgebung, person);
  return { sitzung, person, namen: liesNamen(umgebung), gueltig_bis: zeitpunktText(gueltig_bis) };
}
