/**
 * Umgebung des lokalen Servers: die Attrappen aus `test/attrappen/`, gefüllt mit den Testdaten aus
 * `testdaten/erzeugt/`, dazu eine laufende, stellbare Uhr und eine Antwort von `tokeninfo` für die
 * Entwicklungs-Tokens. Welle 2, Agent 2F.
 *
 * Nur für die Entwicklung. Nichts aus `server/dev/` wird nach `dist/Code.js` gebündelt (Test Z1).
 */
import type { Umgebung } from '../src/kern/umgebung';
import { SPALTEN, type BlattName, type Uhr, type Zeile } from '../src/kern/umgebung';
import { TOKENINFO_URL } from '../src/kern/anmelden';
import {
  STANDARD_EIGENSCHAFTEN,
  STANDARD_UHR,
  TestAblage,
  TestEigenschaften,
  TestKalender,
  TestKrypto,
  TestNetz,
  TestPost,
  TestSperre,
  TestTabellen,
  TestZwischenspeicher,
} from '../test/attrappen/index';
import { alsZeilen, type TestdatenDateien } from '../../testdaten/src/alsZeilen';
import abrechnungen from '../../testdaten/erzeugt/abrechnungen.json';
import abzeichen from '../../testdaten/erzeugt/abzeichen.json';
import anlaesse from '../../testdaten/erzeugt/anlaesse.json';
import budgets from '../../testdaten/erzeugt/budgets.json';
import einstellungen from '../../testdaten/erzeugt/einstellungen.json';
import eintraege from '../../testdaten/erzeugt/eintraege.json';
import filter from '../../testdaten/erzeugt/filter.json';
import kategorien from '../../testdaten/erzeugt/kategorien.json';
import pruefstand from '../../testdaten/erzeugt/pruefstand.json';
import wiederkehrend from '../../testdaten/erzeugt/wiederkehrend.json';
import wuensche from '../../testdaten/erzeugt/wuensche.json';
import zahlungsarten from '../../testdaten/erzeugt/zahlungsarten.json';

/** Entwicklungs-Token → E-Mail. `C` steht für ein fremdes Konto (nicht in `ERLAUBT`). */
export const DEV_KONTEN: Readonly<Record<string, string>> = {
  'dev:A': 'a@example.com',
  'dev:B': 'b@example.com',
  'dev:C': 'c@example.com',
};

/** Die Testdaten aus `testdaten/erzeugt/` (eine frische Kopie je Aufruf). */
export function ladeTestdaten(): TestdatenDateien {
  return structuredClone({
    eintraege,
    kategorien,
    zahlungsarten,
    filter,
    abrechnungen,
    pruefstand,
    wiederkehrend,
    einstellungen,
    budgets,
    anlaesse,
    abzeichen,
    wuensche,
  }) as unknown as TestdatenDateien;
}

/**
 * Uhr, die ab einem gestellten Zeitpunkt weiterläuft (wie eine echte Uhr, nur verschoben).
 * Start: 1. Dezember 2026, 09:00 in Wien, wie die Testdaten.
 */
export class LaufendeUhr implements Uhr {
  private basisMs: number;
  private gestelltBei: number;

  constructor(start: string | Date = STANDARD_UHR, private readonly echt: () => number = Date.now) {
    this.basisMs = new Date(start).getTime();
    this.gestelltBei = this.echt();
  }

  jetzt(): Date {
    return new Date(this.basisMs + (this.echt() - this.gestelltBei));
  }

  /** Stellt die Uhr; danach läuft sie von dort weiter. Wirft bei einer ungültigen Zeit. */
  stelle(zeit: string | Date): void {
    const ms = new Date(zeit).getTime();
    if (!Number.isFinite(ms)) throw new RangeError(`Ungültige Zeit: ${String(zeit)}`);
    this.basisMs = ms;
    this.gestelltBei = this.echt();
  }
}

/** Antwort von `tokeninfo` für die Entwicklungs-Tokens; jedes andere Token ist ungültig (400). */
function tokeninfoAntwort(uhr: Uhr, clientId: string) {
  return (url: string) => {
    const token = new URL(url).searchParams.get('id_token') ?? '';
    const email = DEV_KONTEN[token];
    if (email === undefined) return { status: 400, text: JSON.stringify({ error: 'invalid_token' }) };
    const exp = Math.floor(uhr.jetzt().getTime() / 1000) + 3600;
    return {
      status: 200,
      text: JSON.stringify({ aud: clientId, iss: 'https://accounts.google.com', exp: String(exp), email, email_verified: 'true' }),
    };
  };
}

export interface LokaleUmgebung extends Umgebung {
  tabellen: TestTabellen;
  ablage: TestAblage;
  sperre: TestSperre;
  zwischenspeicher: TestZwischenspeicher;
  eigenschaften: TestEigenschaften;
  netz: TestNetz;
  uhr: LaufendeUhr;
  krypto: TestKrypto;
  kalender: TestKalender;
  post: TestPost;
}

export interface LokaleUmgebungOptionen {
  /** Startzeit der Uhr; Standard wie die Testdaten. */
  uhr?: string | Date;
  /** Ohne Testdaten starten (leeres Sheet wie nach `einrichten`, aber ohne Startwerte). */
  leer?: boolean;
}

/** Baut eine frische Umgebung im Speicher mit den Testdaten. */
export function erzeugeLokaleUmgebung(opt: LokaleUmgebungOptionen = {}): LokaleUmgebung {
  const uhr = new LaufendeUhr(opt.uhr);
  const eigenschaften = new TestEigenschaften({ ...STANDARD_EIGENSCHAFTEN, APP_URL: 'http://localhost:5173/' });
  const blaetter = opt.leer ? {} : (alsZeilen(ladeTestdaten(), SPALTEN) as Partial<Record<BlattName, Zeile[]>>);
  const netz = new TestNetz();
  netz.drehbuch.push({
    wenn: (url) => url.startsWith(`${TOKENINFO_URL}?`),
    antwort: tokeninfoAntwort(uhr, eigenschaften.hole('GOOGLE_CLIENT_ID') ?? ''),
  });
  return {
    tabellen: new TestTabellen(blaetter),
    ablage: new TestAblage(),
    sperre: new TestSperre(),
    zwischenspeicher: new TestZwischenspeicher(uhr),
    eigenschaften,
    netz,
    uhr,
    krypto: new TestKrypto(),
    kalender: new TestKalender(),
    post: new TestPost(),
  };
}
