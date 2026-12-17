/**
 * Umgebung im Speicher für Tests der Server-Logik (Teil 1, 1.9). Vollständig ab Welle 0.
 * Jede Attrappe erfüllt ihre Schnittstelle aus `umgebung.ts` und hat zusätzlich Griffe für Tests
 * (Uhr stellen, Sperre belegen, Netz-Drehbuch, gesendete Termine und E-Mails ansehen).
 *
 * Alle Werte sind erfunden: E-Mails nur `@example.com`, kein echter Schlüssel.
 */
import { createHash, createHmac, randomBytes } from 'node:crypto';
import {
  AktionsFehler,
  BLAETTER,
  type Ablage,
  type BlattName,
  type Eigenschaften,
  type Kalender,
  type Krypto,
  type Netz,
  type NetzAntwort,
  type NetzOptionen,
  type Post,
  type Sperre,
  type Tabellen,
  type Termin,
  type Uhr,
  type Umgebung,
  type Zeile,
  type Zellwert,
  type Zwischenspeicher,
} from '../../src/kern/umgebung';

/** Feste Uhr aller Tests: 1. Dezember 2026, 09:00 in Wien (Teil 4, 4.1). */
export const STANDARD_UHR = '2026-12-01T08:00:00.000Z';

/** Skript-Eigenschaften für Tests. Der Schlüssel ist erfunden und sieht absichtlich nicht wie ein Google-Schlüssel aus. */
export const STANDARD_EIGENSCHAFTEN: Readonly<Record<string, string>> = {
  ERLAUBT: 'a@example.com,b@example.com',
  NAMEN: 'Peter,Sabine',
  GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
  GEMINI_KEY: 'test-gemini-schluessel',
  GEMINI_MODELL: 'test-modell',
  SHEET_ID: 'test-sheet',
  ORDNER_ID: 'test-ordner',
  SITZUNG_GEHEIMNIS: Buffer.alloc(32, 7).toString('base64'),
  SITZUNG_GEN: '1',
  APP_URL: 'https://example.com/haushaltsrechner/',
};

// ───────────────────────── Uhr ─────────────────────────

export class TestUhr implements Uhr {
  private ms: number;

  constructor(start: string | Date = STANDARD_UHR) {
    this.ms = new Date(start).getTime();
  }

  jetzt(): Date {
    return new Date(this.ms);
  }

  stelle(zeit: string | Date): void {
    this.ms = new Date(zeit).getTime();
  }

  vorwaerts(ms: number): void {
    this.ms += ms;
  }
}

// ───────────────────────── Tabellen ─────────────────────────

function kopiereZeile(zeile: Zeile): Zeile {
  const kopie: Zeile = {};
  for (const [k, v] of Object.entries(zeile)) kopie[k] = v instanceof Date ? new Date(v.getTime()) : v;
  return kopie;
}

export class TestTabellen implements Tabellen {
  /** Rohdaten je Blatt; Tests dürfen sie direkt lesen und ändern (z. B. eine `Date`-Zelle einschmuggeln). */
  readonly daten = new Map<BlattName, Zeile[]>();
  schreibvorgaenge = 0;
  gespuelt = 0;

  constructor(start: Partial<Record<BlattName, Zeile[]>> = {}) {
    for (const blatt of BLAETTER) this.daten.set(blatt, (start[blatt] ?? []).map(kopiereZeile));
  }

  private blatt(name: BlattName): Zeile[] {
    const zeilen = this.daten.get(name);
    if (!zeilen) throw new Error(`Unbekanntes Blatt: ${name}`);
    return zeilen;
  }

  private pruefeNr(name: BlattName, nr: number): void {
    const anzahl = this.blatt(name).length;
    if (!Number.isInteger(nr) || nr < 1 || nr > anzahl) throw new Error(`Blatt ${name}: Zeile ${nr} gibt es nicht (1 bis ${anzahl}).`);
  }

  lies(blatt: BlattName): Zeile[] {
    return this.blatt(blatt).map(kopiereZeile);
  }

  haengeAn(blatt: BlattName, zeilen: Zeile[]): void {
    this.blatt(blatt).push(...zeilen.map(kopiereZeile));
    this.schreibvorgaenge++;
  }

  schreibe(blatt: BlattName, zeilenNr: number, zeile: Zeile): void {
    this.pruefeNr(blatt, zeilenNr);
    this.blatt(blatt)[zeilenNr - 1] = kopiereZeile(zeile);
    this.schreibvorgaenge++;
  }

  schreibeSpalte(blatt: BlattName, spalte: string, werte: Map<number, Zellwert>): void {
    for (const nr of werte.keys()) this.pruefeNr(blatt, nr);
    const zeilen = this.blatt(blatt);
    for (const [nr, wert] of werte) zeilen[nr - 1]![spalte] = wert;
    this.schreibvorgaenge++;
  }

  spuele(): void {
    this.gespuelt++;
  }
}

// ───────────────────────── Ablage ─────────────────────────

export interface TestDatei {
  id: string;
  ordnerPfad: string[];
  name: string;
  mime: string;
  base64: string;
}

export class TestAblage implements Ablage {
  readonly dateien = new Map<string, TestDatei>();
  private zaehler = 0;

  lege(ordnerPfad: string[], name: string, mime: string, base64: string): string {
    const id = `datei-${++this.zaehler}`;
    this.dateien.set(id, { id, ordnerPfad: [...ordnerPfad], name, mime, base64 });
    return id;
  }

  finde(ordnerPfad: string[], name: string): string | null {
    for (const d of this.dateien.values()) {
      if (d.name === name && d.ordnerPfad.join('/') === ordnerPfad.join('/')) return d.id;
    }
    return null;
  }

  hole(dateiId: string): { mime: string; base64: string } | null {
    const d = this.dateien.get(dateiId);
    if (!d || d.ordnerPfad[0] !== 'Belege') return null;
    return { mime: d.mime, base64: d.base64 };
  }
}

// ───────────────────────── Sperre ─────────────────────────

export class TestSperre implements Sperre {
  /** `true`: Die Sperre wird nicht frei, `mit` wirft `BELEGT` (wie nach 8 s Warten). */
  belegt = false;
  /** `true`, solange eine Arbeit unter der Sperre läuft. */
  gehalten = false;
  aufrufe = 0;

  mit<T>(arbeit: () => T): T {
    this.aufrufe++;
    if (this.belegt) throw new AktionsFehler('BELEGT', 'Der Server ist gerade beschäftigt. Bitte gleich noch einmal versuchen.');
    const vorher = this.gehalten;
    this.gehalten = true;
    try {
      return arbeit();
    } finally {
      this.gehalten = vorher;
    }
  }
}

// ───────────────────────── Zwischenspeicher ─────────────────────────

/** Höchste Frist von CacheService in Sekunden. */
export const CACHE_HOECHSTENS_SEKUNDEN = 21_600;

export class TestZwischenspeicher implements Zwischenspeicher {
  private readonly werte = new Map<string, { wert: string; bis: number }>();

  constructor(private readonly uhr: Uhr) {}

  hole(schluessel: string): string | null {
    const eintrag = this.werte.get(schluessel);
    if (!eintrag) return null;
    if (this.uhr.jetzt().getTime() >= eintrag.bis) {
      this.werte.delete(schluessel);
      return null;
    }
    return eintrag.wert;
  }

  setze(schluessel: string, wert: string, sekunden: number): void {
    if (!Number.isInteger(sekunden) || sekunden < 1 || sekunden > CACHE_HOECHSTENS_SEKUNDEN) {
      throw new RangeError(`Zwischenspeicher: Frist ${sekunden} s liegt außerhalb von 1 bis ${CACHE_HOECHSTENS_SEKUNDEN}.`);
    }
    this.werte.set(schluessel, { wert, bis: this.uhr.jetzt().getTime() + sekunden * 1000 });
  }
}

// ───────────────────────── Eigenschaften ─────────────────────────

export class TestEigenschaften implements Eigenschaften {
  readonly werte = new Map<string, string>();

  constructor(start: Record<string, string | null>) {
    for (const [k, v] of Object.entries(start)) if (v !== null) this.werte.set(k, v);
  }

  hole(name: string): string | null {
    return this.werte.get(name) ?? null;
  }

  setze(name: string, wert: string): void {
    this.werte.set(name, wert);
  }
}

// ───────────────────────── Netz ─────────────────────────

export interface DrehbuchEintrag {
  /** Passt auf die Adresse (RegExp) oder entscheidet selbst. */
  wenn: RegExp | ((url: string, optionen: NetzOptionen) => boolean);
  antwort: NetzAntwort | ((url: string, optionen: NetzOptionen) => NetzAntwort);
  /** Nach dem ersten Treffer verbraucht. */
  einmal?: boolean;
}

export class TestNetz implements Netz {
  /** Wird von oben nach unten durchsucht; der erste passende Eintrag antwortet. */
  readonly drehbuch: DrehbuchEintrag[] = [];
  readonly aufrufe: { url: string; optionen: NetzOptionen }[] = [];

  rufe(url: string, optionen: NetzOptionen): NetzAntwort {
    this.aufrufe.push({ url, optionen: structuredClone(optionen) });
    const index = this.drehbuch.findIndex((e) => (e.wenn instanceof RegExp ? e.wenn.test(url) : e.wenn(url, optionen)));
    if (index < 0) throw new Error(`Netz-Attrappe: kein Drehbuch-Eintrag für ${optionen.methode.toUpperCase()} ${url}`);
    const eintrag = this.drehbuch[index]!;
    if (eintrag.einmal) this.drehbuch.splice(index, 1);
    const antwort = typeof eintrag.antwort === 'function' ? eintrag.antwort(url, optionen) : eintrag.antwort;
    return { ...antwort };
  }
}

// ───────────────────────── Krypto ─────────────────────────

export class TestKrypto implements Krypto {
  private feste: number[] = [];

  hmacSha256(geheimnis: string, text: string): string {
    return createHmac('sha256', geheimnis).update(text, 'utf8').digest('base64url');
  }

  sha256(text: string): string {
    return createHash('sha256').update(text, 'utf8').digest('base64url');
  }

  zufallBase64(bytes: number): string {
    return randomBytes(bytes).toString('base64');
  }

  /** Legt die nächsten Ergebnisse von `zufallZahl` fest; danach liefert sie 0. */
  legeZufallFest(zahlen: number[]): void {
    this.feste = [...zahlen];
  }

  zufallZahl(grenze: number): number {
    if (!Number.isInteger(grenze) || grenze < 1) throw new RangeError(`zufallZahl: Grenze ${grenze} ist keine ganze Zahl ≥ 1.`);
    const zahl = this.feste.length > 0 ? this.feste.shift()! : 0;
    if (zahl < 0 || zahl >= grenze) throw new RangeError(`zufallZahl: festgelegte Zahl ${zahl} liegt nicht in [0, ${grenze}).`);
    return zahl;
  }
}

// ───────────────────────── Kalender und Post ─────────────────────────

export class TestKalender implements Kalender {
  readonly termine: (Termin & { id: string })[] = [];
  /** `true`: `legeTermin` wirft wie eine Ausnahme von CalendarApp. */
  fehlerBeimAnlegen = false;
  private zaehler = 0;

  legeTermin(termin: Termin): string {
    if (this.fehlerBeimAnlegen) throw new Error('Kalender-Attrappe: Termin konnte nicht angelegt werden.');
    const id = `termin-${++this.zaehler}`;
    this.termine.push({ ...termin, gaeste: [...termin.gaeste], id });
    return id;
  }

  findeTermin(kennung: string): string | null {
    return this.termine.find((t) => t.kennung === kennung)?.id ?? null;
  }
}

export class TestPost implements Post {
  readonly gesendet: { an: string[]; betreff: string; text: string }[] = [];

  sende(an: string[], betreff: string, text: string): void {
    this.gesendet.push({ an: [...an], betreff, text });
  }
}

// ───────────────────────── Zusammenbau ─────────────────────────

export interface TestUmgebung extends Umgebung {
  tabellen: TestTabellen;
  ablage: TestAblage;
  sperre: TestSperre;
  zwischenspeicher: TestZwischenspeicher;
  eigenschaften: TestEigenschaften;
  netz: TestNetz;
  uhr: TestUhr;
  krypto: TestKrypto;
  kalender: TestKalender;
  post: TestPost;
}

export interface TestUmgebungOptionen {
  /** Startinhalt der Blätter (Rohzeilen). */
  blaetter?: Partial<Record<BlattName, Zeile[]>>;
  /** Abweichende Eigenschaften; `null` entfernt einen Standardwert. */
  eigenschaften?: Record<string, string | null>;
  /** Startzeit der Uhr. */
  uhr?: string | Date;
}

export function erzeugeTestUmgebung(opt: TestUmgebungOptionen = {}): TestUmgebung {
  const uhr = new TestUhr(opt.uhr);
  return {
    tabellen: new TestTabellen(opt.blaetter),
    ablage: new TestAblage(),
    sperre: new TestSperre(),
    zwischenspeicher: new TestZwischenspeicher(uhr),
    eigenschaften: new TestEigenschaften({ ...STANDARD_EIGENSCHAFTEN, ...opt.eigenschaften }),
    netz: new TestNetz(),
    uhr,
    krypto: new TestKrypto(),
    kalender: new TestKalender(),
    post: new TestPost(),
  };
}
