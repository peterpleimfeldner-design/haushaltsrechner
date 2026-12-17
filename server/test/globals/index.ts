/**
 * Attrappen der Apps-Script-Globals (SpreadsheetApp, DriveApp, PropertiesService, CacheService, LockService,
 * UrlFetchApp, Utilities, CalendarApp, MailApp, ScriptApp), um die Adapter in `src/gas/` lokal zu testen.
 * Sie bilden nur nach, was die Adapter benutzen, und verhalten sich dabei wie Google:
 * - `setValues` deutet Text mit `=` am Anfang als Formel (liefert dann `#FORMEL`), ein führendes `'` verschluckt Sheets.
 * - Bytes sind vorzeichenbehaftet (−128 … 127) wie in Apps Script; `base64EncodeWebSafe` füllt mit `=` auf.
 * Alle Werte sind erfunden.
 */
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { vi } from 'vitest';

type Wert = string | number | boolean | Date;

// ───────────────────────── Hilfen ─────────────────────────

function iterator<T>(liste: T[]): { hasNext(): boolean; next(): T } {
  let i = 0;
  return { hasNext: () => i < liste.length, next: () => liste[i++]! };
}

const alsVorzeichen = (b: Buffer): number[] => Array.from(b, (x) => (x > 127 ? x - 256 : x));
const ausVorzeichen = (bytes: number[]): Buffer => Buffer.from(bytes.map((x) => x & 255));

// ───────────────────────── SpreadsheetApp ─────────────────────────

export class FalschesBereich {
  constructor(private readonly blatt: FalschesBlatt, private readonly r: number, private readonly c: number,
    private readonly nr: number, private readonly nc: number) {}

  getValues(): Wert[][] {
    return Array.from({ length: this.nr }, (_, i) =>
      Array.from({ length: this.nc }, (_, j) => this.blatt.zelle(this.r + i, this.c + j)));
  }

  setValues(werte: Wert[][]): this {
    if (werte.length !== this.nr || werte.some((z) => z.length !== this.nc)) {
      throw new Error(`setValues: Maße ${werte.length}×${werte[0]?.length} passen nicht zu ${this.nr}×${this.nc}`);
    }
    this.blatt.schreibvorgaenge++;
    werte.forEach((zeile, i) => zeile.forEach((w, j) => this.blatt.setzeZelle(this.r + i, this.c + j, w)));
    return this;
  }

  setNumberFormat(format: string): this {
    for (let j = 0; j < this.nc; j++) this.blatt.formate.set(this.c + j, format);
    return this;
  }
}

export class FalscherSchutz {
  nurWarnung = false;
  setWarningOnly(w: boolean): this {
    this.nurWarnung = w;
    return this;
  }
}

export class FalschesBlatt {
  /** Zellen ab Zeile 1 (Kopfzeile), Spalte 1 → Index 0. */
  readonly zellen: Wert[][] = [];
  readonly formate = new Map<number, string>();
  readonly schutz: FalscherSchutz[] = [];
  /** Zellen, in die eine Formel geschrieben wurde („r:c“). */
  readonly formeln = new Set<string>();
  fixiert = 0;
  schreibvorgaenge = 0;

  constructor(public name: string) {}

  zelle(r: number, c: number): Wert {
    return this.zellen[r - 1]?.[c - 1] ?? '';
  }

  setzeZelle(r: number, c: number, w: Wert): void {
    while (this.zellen.length < r) this.zellen.push([]);
    const zeile = this.zellen[r - 1]!;
    while (zeile.length < c) zeile.push('');
    if (typeof w === 'string' && w.startsWith('=')) {
      this.formeln.add(`${r}:${c}`);
      zeile[c - 1] = '#FORMEL';
    } else {
      zeile[c - 1] = typeof w === 'string' && w.startsWith("'") ? w.slice(1) : w;
    }
  }

  getName(): string { return this.name; }
  getLastRow(): number {
    for (let r = this.zellen.length; r > 0; r--) if (this.zellen[r - 1]!.some((w) => w !== '')) return r;
    return 0;
  }
  getLastColumn(): number {
    return Math.max(0, ...this.zellen.map((z) => { let c = z.length; while (c > 0 && z[c - 1] === '') c--; return c; }));
  }
  getMaxRows(): number { return Math.max(1000, this.zellen.length); }
  getRange(r: number, c: number, nr = 1, nc = 1): FalschesBereich {
    if (r < 1 || c < 1 || nr < 1 || nc < 1) throw new Error(`getRange(${r}, ${c}, ${nr}, ${nc}) ist ungültig`);
    return new FalschesBereich(this, r, c, nr, nc);
  }
  getDataRange(): FalschesBereich {
    return new FalschesBereich(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn()));
  }
  setFrozenRows(n: number): this { this.fixiert = n; return this; }
  protect(): FalscherSchutz { const s = new FalscherSchutz(); this.schutz.push(s); return s; }
  getProtections(_typ: string): FalscherSchutz[] { return [...this.schutz]; }

  /** Testhilfe: Kopfzeile als Liste. */
  kopf(): string[] { return (this.zellen[0] ?? []).map(String).filter((s) => s !== ''); }
  /** Testhilfe: Datenzeilen als Objekte. */
  objekte(): Record<string, Wert>[] {
    const kopf = this.zellen[0] ?? [];
    return this.zellen.slice(1).map((z) => Object.fromEntries(kopf.map((k, i) => [String(k), z[i] ?? ''])));
  }
}

export class FalscheTabelle {
  readonly blaetter: FalschesBlatt[];
  constructor(public readonly id: string, startblatt = 'Tabellenblatt1') {
    this.blaetter = startblatt ? [new FalschesBlatt(startblatt)] : [];
  }
  getId(): string { return this.id; }
  getSheets(): FalschesBlatt[] { return [...this.blaetter]; }
  getSheetByName(name: string): FalschesBlatt | null { return this.blaetter.find((b) => b.name === name) ?? null; }
  insertSheet(name: string): FalschesBlatt {
    if (this.getSheetByName(name)) throw new Error(`Blatt ${name} gibt es schon`);
    const b = new FalschesBlatt(name);
    this.blaetter.push(b);
    return b;
  }
  deleteSheet(blatt: FalschesBlatt): void {
    if (this.blaetter.length === 1) throw new Error('Das letzte Blatt kann nicht gelöscht werden');
    this.blaetter.splice(this.blaetter.indexOf(blatt), 1);
  }
}

// ───────────────────────── DriveApp ─────────────────────────

export class FalscheDatei {
  eltern: FalscherOrdner;
  constructor(readonly id: string, readonly name: string, readonly mime: string, readonly bytes: number[], eltern: FalscherOrdner) {
    this.eltern = eltern;
  }
  getId(): string { return this.id; }
  getName(): string { return this.name; }
  getMimeType(): string { return this.mime; }
  getBlob(): { getBytes(): number[] } { return { getBytes: () => [...this.bytes] }; }
  getParents() { return iterator([this.eltern]); }
  moveTo(ziel: FalscherOrdner): this { this.eltern = ziel; return this; }
}

export class FalscherOrdner {
  constructor(private readonly drive: FalschesDrive, readonly id: string, readonly name: string, readonly eltern: FalscherOrdner | null) {}
  getId(): string { return this.id; }
  getName(): string { return this.name; }
  getParents() { return iterator(this.eltern ? [this.eltern] : []); }
  getFoldersByName(name: string) {
    return iterator([...this.drive.ordner.values()].filter((o) => o.eltern === this && o.name === name));
  }
  getFilesByName(name: string) {
    return iterator([...this.drive.dateien.values()].filter((d) => d.eltern === this && d.name === name));
  }
  createFolder(name: string): FalscherOrdner { return this.drive.neuerOrdner(name, this); }
  createFile(blob: { name: string; mime: string; bytes: number[] }): FalscheDatei {
    const d = new FalscheDatei(this.drive.neueId('datei'), blob.name, blob.mime, blob.bytes, this);
    this.drive.dateien.set(d.id, d);
    return d;
  }
}

export class FalschesDrive {
  readonly ordner = new Map<string, FalscherOrdner>();
  readonly dateien = new Map<string, FalscheDatei>();
  readonly wurzel: FalscherOrdner;
  private zaehler = 0;
  constructor() { this.wurzel = this.neuerOrdner('Meine Ablage', null); }
  neueId(art: string): string { return `${art}-${++this.zaehler}`; }
  neuerOrdner(name: string, eltern: FalscherOrdner | null): FalscherOrdner {
    const o = new FalscherOrdner(this, this.neueId('ordner'), name, eltern);
    this.ordner.set(o.id, o);
    return o;
  }
  getFolderById(id: string): FalscherOrdner {
    const o = this.ordner.get(id);
    if (!o) throw new Error(`Ordner ${id} nicht gefunden`);
    return o;
  }
  getFileById(id: string): FalscheDatei {
    const d = this.dateien.get(id);
    if (!d) throw new Error(`Datei ${id} nicht gefunden`);
    return d;
  }
  createFolder(name: string): FalscherOrdner { return this.neuerOrdner(name, this.wurzel); }
}

// ───────────────────────── Kalender, Post, Auslöser ─────────────────────────

export class FalscherTermin {
  readonly erinnerungen: number[] = [];
  readonly tags = new Map<string, string>();
  constructor(readonly id: string, readonly titel: string, readonly beginn: Date, readonly ende: Date,
    readonly optionen: { description?: string; guests?: string; sendInvites?: boolean }) {}
  addPopupReminder(minuten: number): this {
    if (minuten < 5 || minuten > 40_320) throw new Error('Erinnerung außerhalb von 5 Minuten bis 4 Wochen');
    this.erinnerungen.push(minuten);
    return this;
  }
  setTag(k: string, v: string): this { this.tags.set(k, v); return this; }
  getTag(k: string): string | null { return this.tags.get(k) ?? null; }
  getId(): string { return this.id; }
}

export class FalscherKalender {
  readonly termine: FalscherTermin[] = [];
  createEvent(titel: string, beginn: Date, ende: Date, optionen: FalscherTermin['optionen'] = {}): FalscherTermin {
    const t = new FalscherTermin(`termin-${this.termine.length + 1}@google.com`, titel, beginn, ende, optionen);
    this.termine.push(t);
    return t;
  }
  getEvents(von: Date, bis: Date): FalscherTermin[] {
    return this.termine.filter((t) => t.ende > von && t.beginn < bis);
  }
}

export class FalscherAusloeser {
  constructor(readonly funktion: string, readonly tage: number, readonly stunde: number, readonly zeitzone: string) {}
  getHandlerFunction(): string { return this.funktion; }
}

// ───────────────────────── Zusammenbau ─────────────────────────

export interface Globals {
  tabellen: Map<string, FalscheTabelle>;
  drive: FalschesDrive;
  eigenschaften: Map<string, string>;
  zwischenspeicher: Map<string, { wert: string; sekunden: number }>;
  sperre: { frei: boolean; gehalten: boolean; wartezeit: number | null };
  netzAufrufe: { url: string; optionen: Record<string, unknown> }[];
  netzAntwort: { status: number; text: string };
  kalender: FalscherKalender;
  kalenderFehler: boolean;
  mails: { an: string; betreff: string; text: string }[];
  ausloeser: FalscherAusloeser[];
  gespuelt: number;
}

/** Legt alle Globals als Attrappen an (`vi.stubGlobal`). Zurücksetzen mit `vi.unstubAllGlobals()`. */
export function installiereGlobals(): Globals {
  const g: Globals = {
    tabellen: new Map(), drive: new FalschesDrive(), eigenschaften: new Map(), zwischenspeicher: new Map(),
    sperre: { frei: true, gehalten: false, wartezeit: null }, netzAufrufe: [], netzAntwort: { status: 200, text: '{}' },
    kalender: new FalscherKalender(), kalenderFehler: false, mails: [], ausloeser: [], gespuelt: 0,
  };
  let tabellenZaehler = 0;

  vi.stubGlobal('SpreadsheetApp', {
    ProtectionType: { SHEET: 'SHEET', RANGE: 'RANGE' },
    openById(id: string) {
      const t = g.tabellen.get(id);
      if (!t) throw new Error(`Tabelle ${id} nicht gefunden`);
      return t;
    },
    create(name: string) {
      const t = new FalscheTabelle(`sheet-${++tabellenZaehler}`);
      g.tabellen.set(t.id, t);
      // Wie Google: Die neue Tabelle liegt als Datei in „Meine Ablage“.
      g.drive.dateien.set(t.id, new FalscheDatei(t.id, name, 'application/vnd.google-apps.spreadsheet', [], g.drive.wurzel));
      return t;
    },
    flush() { g.gespuelt++; },
  });
  vi.stubGlobal('DriveApp', g.drive);
  vi.stubGlobal('PropertiesService', {
    getScriptProperties: () => ({
      getProperty: (k: string) => g.eigenschaften.get(k) ?? null,
      setProperty(k: string, v: string) { g.eigenschaften.set(k, v); return this; },
    }),
  });
  vi.stubGlobal('CacheService', {
    getScriptCache: () => ({
      get: (k: string) => g.zwischenspeicher.get(k)?.wert ?? null,
      put: (k: string, wert: string, sekunden: number) => { g.zwischenspeicher.set(k, { wert, sekunden }); },
    }),
  });
  vi.stubGlobal('LockService', {
    getScriptLock: () => ({
      tryLock(ms: number) { g.sperre.wartezeit = ms; if (!g.sperre.frei) return false; g.sperre.gehalten = true; return true; },
      releaseLock() { g.sperre.gehalten = false; },
    }),
  });
  vi.stubGlobal('UrlFetchApp', {
    fetch(url: string, optionen: Record<string, unknown>) {
      g.netzAufrufe.push({ url, optionen });
      return { getResponseCode: () => g.netzAntwort.status, getContentText: () => g.netzAntwort.text };
    },
  });
  vi.stubGlobal('Utilities', {
    Charset: { UTF_8: 'UTF_8' },
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    base64Encode: (bytes: number[]) => ausVorzeichen(bytes).toString('base64'),
    base64EncodeWebSafe: (bytes: number[]) => ausVorzeichen(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64Decode: (text: string) => alsVorzeichen(Buffer.from(text, 'base64')),
    newBlob: (bytes: number[], mime: string, name: string) => ({ bytes, mime, name }),
    computeHmacSha256Signature: (wert: string, schluessel: string) =>
      alsVorzeichen(createHmac('sha256', Buffer.from(schluessel, 'utf8')).update(wert, 'utf8').digest()),
    computeDigest: (_alg: string, wert: string) => alsVorzeichen(createHash('sha256').update(wert, 'utf8').digest()),
    getUuid: () => randomUUID(),
  });
  vi.stubGlobal('CalendarApp', {
    getDefaultCalendar() {
      if (g.kalenderFehler) throw new Error('Kalender nicht erreichbar');
      return g.kalender;
    },
  });
  vi.stubGlobal('MailApp', {
    sendEmail(an: string, betreff: string, text: string) { g.mails.push({ an, betreff, text }); },
  });
  vi.stubGlobal('ScriptApp', {
    getProjectTriggers: () => [...g.ausloeser],
    deleteTrigger(a: FalscherAusloeser) { g.ausloeser.splice(g.ausloeser.indexOf(a), 1); },
    newTrigger(funktion: string) {
      const b = { tage: 0, stunde: -1, zeitzone: '' };
      const uhr = {
        everyDays(n: number) { b.tage = n; return uhr; },
        atHour(h: number) { b.stunde = h; return uhr; },
        inTimezone(z: string) { b.zeitzone = z; return uhr; },
        create() {
          if (b.stunde >= 0 && b.tage === 0) throw new Error('atHour braucht eine Häufigkeit');
          const a = new FalscherAusloeser(funktion, b.tage, b.stunde, b.zeitzone);
          g.ausloeser.push(a);
          return a;
        },
      };
      return { timeBased: () => uhr };
    },
  });
  return g;
}
