/**
 * API-Client (Teil 1, 1.4 und 1.10). Eine Adresse, nur einfache Anfragen:
 * `POST`, `Content-Type: text/plain`, kein weiterer Header; das Sitzungstoken steht im JSON (Befund B2).
 *
 * `rufe()` wirft nie. Netzfehler und Zeitüberschreitung kommen als `NETZ`, alles, was kein JSON ist, als `SERVER`.
 * Bei `NICHT_ANGEMELDET` meldet er sich einmal still neu an und wiederholt die Aktion.
 * Im Vorführmodus antwortet er sofort mit `VORFUEHRUNG`, ohne `fetch`.
 */
import { API_VERSION, type Aktion, type Anfrage, type Antwort, type AntwortUmschlag, type Ergebnis } from '@haushalt/shared/api';
import { erneuereSitzung, leseSitzung } from '../anmeldung/sitzung';
import { istVorfuehrung } from '../daten/sperre';
import { konfig } from '../konfig';

/** Zeitgrenzen in ms (Teil 1, 1.10). */
export const ZEITGRENZEN = { standard: 15_000, sync: 30_000, beleg_auslesen: 45_000 } as const;

export interface KlientOptionen {
  url: string;
  fetch: typeof fetch;
  holeSitzung: () => string;
  beiSitzungNeu: (token: string) => void;
  /** Holt still ein neues Sitzungstoken; `true` bei Erfolg. */
  stilleAnmeldung: () => Promise<boolean>;
  /** Server meldet `NICHT_ERLAUBT`: Seite „Kein Zugriff“, lokale Daten löschen. */
  beiNichtErlaubt: () => void | Promise<void>;
}

function standard(): KlientOptionen {
  return {
    url: konfig.apiUrl,
    fetch: (...args) => globalThis.fetch(...args),
    holeSitzung: () => leseSitzung()?.sitzung ?? '',
    beiSitzungNeu: erneuereSitzung,
    stilleAnmeldung: async () => false,
    beiNichtErlaubt: () => {},
  };
}

let optionen: KlientOptionen = standard();
/** Läuft gerade eine stille Anmeldung, warten alle darauf (nur eine gleichzeitig). */
let laufendeAnmeldung: Promise<boolean> | null = null;

export function konfiguriereKlient(neu: Partial<KlientOptionen>): void {
  optionen = { ...optionen, ...neu };
}

/** Für Tests: zurück auf die Standardwerte. */
export function setzeKlientZurueck(): void {
  optionen = standard();
  laufendeAnmeldung = null;
}

function zeitgrenzeFuer(aktion: Aktion): number {
  if (aktion === 'sync') return ZEITGRENZEN.sync;
  if (aktion === 'beleg_auslesen') return ZEITGRENZEN.beleg_auslesen;
  return ZEITGRENZEN.standard;
}

async function einmal<A extends Aktion>(aktion: A, daten: Anfrage[A], zeitgrenze: number): Promise<Ergebnis<Antwort[A]>> {
  if (!optionen.url) return { ok: false, code: 'NETZ', text: 'Keine Adresse des Servers eingestellt.' };
  const umschlag = { v: API_VERSION, aktion, sitzung: aktion === 'anmelden' ? '' : optionen.holeSitzung(), daten };
  const abbruch = new AbortController();
  const uhr = setTimeout(() => abbruch.abort(), zeitgrenze);
  let text: string;
  try {
    const antwort = await optionen.fetch(optionen.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(umschlag),
      redirect: 'follow',
      credentials: 'omit',
      signal: abbruch.signal,
    });
    text = await antwort.text();
  } catch {
    return { ok: false, code: 'NETZ' };
  } finally {
    clearTimeout(uhr);
  }

  let roh: AntwortUmschlag<A>;
  try {
    roh = JSON.parse(text) as AntwortUmschlag<A>;
  } catch {
    return { ok: false, code: 'SERVER', text: 'Der Server hat keine lesbare Antwort geschickt.' };
  }
  if (typeof roh !== 'object' || roh === null || typeof roh.ok !== 'boolean') {
    return { ok: false, code: 'SERVER', text: 'Der Server hat keine lesbare Antwort geschickt.' };
  }
  if (roh.ok) {
    if (typeof roh.sitzung_neu === 'string' && roh.sitzung_neu) optionen.beiSitzungNeu(roh.sitzung_neu);
    return { ok: true, daten: roh.daten };
  }
  const f = roh.fehler ?? { code: 'SERVER', text: '' };
  return { ok: false, code: f.code ?? 'SERVER', text: f.text, ...(f.details ? { details: f.details } : {}) };
}

async function stillAnmelden(): Promise<boolean> {
  laufendeAnmeldung ??= optionen
    .stilleAnmeldung()
    .catch(() => false)
    .finally(() => {
      laufendeAnmeldung = null;
    });
  return laufendeAnmeldung;
}

/** Ruft eine Aktion des Servers auf. Wirft nie. */
export async function rufe<A extends Aktion>(
  aktion: A,
  daten: Anfrage[A],
  opt: { zeitgrenze_ms?: number } = {},
): Promise<Ergebnis<Antwort[A]>> {
  if (istVorfuehrung()) return { ok: false, code: 'VORFUEHRUNG' };
  const zeitgrenze = opt.zeitgrenze_ms ?? zeitgrenzeFuer(aktion);
  try {
    let e = await einmal(aktion, daten, zeitgrenze);
    if (!e.ok && e.code === 'NICHT_ANGEMELDET' && aktion !== 'anmelden') {
      if (await stillAnmelden()) e = await einmal(aktion, daten, zeitgrenze);
    }
    if (!e.ok && e.code === 'NICHT_ERLAUBT') {
      try {
        await optionen.beiNichtErlaubt();
      } catch {
        // Der Halter darf den Aufruf nicht zum Werfen bringen.
      }
    }
    return e;
  } catch {
    return { ok: false, code: 'SERVER' };
  }
}
