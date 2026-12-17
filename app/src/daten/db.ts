/**
 * Lokale Kopie im Handy (Teil 1, 1.10, Befund B4): IndexedDB über `idb`.
 * Die Quelle der Wahrheit im Gerät. Jeder Schreibzugriff geht über `darfSchreiben()` und ist im
 * Vorführmodus gesperrt (Fehler im Entwicklungsmodus, stilles Nein im Betrieb).
 */
import { openDB, deleteDB, type IDBPDatabase } from 'idb';
import type { Bestand } from '@haushalt/shared/bestand';
import { EINSTELLUNGEN_STANDARD, type Einstellungen, type Namen, type Person } from '@haushalt/shared/typen';
import { darfSchreiben } from './sperre';

export const DB_NAME = 'haushaltsrechner';
const DB_VERSION = 1;

/** Speicher mit Schlüsselfeld (`null` = Schlüssel wird beim Schreiben übergeben). */
const SCHLUESSEL = {
  eintraege: 'id',
  kategorien: 'id',
  zahlungsarten: 'id',
  filter: 'id',
  abrechnungen: 'id',
  pruefstand: 'person',
  wiederkehrend: 'id',
  budgets: ['kategorie_id', 'ab_monat'],
  anlaesse: 'id',
  abzeichen: 'id',
  wuensche: 'id',
  warteschlange: 'op_id',
  beleg_bilder: 'beleg_id',
  entwurf: null,
  meta: null,
} as const satisfies Record<string, string | readonly string[] | null>;

export type SpeicherName = keyof typeof SCHLUESSEL;
export const SPEICHER = Object.keys(SCHLUESSEL) as SpeicherName[];

/** Listen des Bestands, die je einen eigenen Speicher haben. */
export const BESTAND_LISTEN = [
  'eintraege',
  'kategorien',
  'zahlungsarten',
  'filter',
  'abrechnungen',
  'pruefstand',
  'wiederkehrend',
  'budgets',
  'anlaesse',
  'abzeichen',
  'wuensche',
] as const satisfies readonly SpeicherName[];
export type BestandsListe = (typeof BESTAND_LISTEN)[number];

export interface Ich {
  namen: Namen;
  person: Person;
}

export interface LokaleDb {
  readonly name: string;
  alle<T = unknown>(speicher: SpeicherName): Promise<T[]>;
  hole<T = unknown>(speicher: SpeicherName, schluessel: IDBValidKey): Promise<T | undefined>;
  /** Legt an oder ersetzt. `schluessel` nur für `entwurf` und `meta`. */
  lege(speicher: SpeicherName, wert: unknown, schluessel?: IDBValidKey): Promise<void>;
  /** Mehrere Werte in einem Zug. */
  legeAlle(speicher: SpeicherName, werte: readonly unknown[]): Promise<void>;
  entferne(speicher: SpeicherName, schluessel: IDBValidKey): Promise<void>;
  /** Leert den Speicher und füllt ihn neu (in einem Zug). */
  ersetzeAlle(speicher: SpeicherName, werte: readonly unknown[]): Promise<void>;
  leseMeta<T = unknown>(schluessel: string): Promise<T | undefined>;
  schreibeMeta(schluessel: string, wert: unknown): Promise<void>;
  /** Der ganze Bestand; Namen und Person kommen aus der Sitzung. */
  leseBestand(ich?: Ich): Promise<Bestand>;
  /** Leert alle Speicher. */
  loescheAlles(): Promise<void>;
  schliesse(): void;
}

class IdbSpeicher implements LokaleDb {
  constructor(
    readonly name: string,
    private readonly db: IDBPDatabase,
  ) {}

  private pruefe(wo: string): boolean {
    return darfSchreiben(`db.${wo}`);
  }

  alle<T>(speicher: SpeicherName): Promise<T[]> {
    return this.db.getAll(speicher) as Promise<T[]>;
  }

  hole<T>(speicher: SpeicherName, schluessel: IDBValidKey): Promise<T | undefined> {
    return this.db.get(speicher, schluessel) as Promise<T | undefined>;
  }

  async lege(speicher: SpeicherName, wert: unknown, schluessel?: IDBValidKey): Promise<void> {
    if (!this.pruefe(`lege(${speicher})`)) return;
    await this.db.put(speicher, wert, SCHLUESSEL[speicher] === null ? schluessel : undefined);
  }

  async legeAlle(speicher: SpeicherName, werte: readonly unknown[]): Promise<void> {
    if (!this.pruefe(`legeAlle(${speicher})`)) return;
    const tx = this.db.transaction(speicher, 'readwrite');
    await Promise.all([...werte.map((w) => tx.store.put(w)), tx.done]);
  }

  async entferne(speicher: SpeicherName, schluessel: IDBValidKey): Promise<void> {
    if (!this.pruefe(`entferne(${speicher})`)) return;
    await this.db.delete(speicher, schluessel);
  }

  async ersetzeAlle(speicher: SpeicherName, werte: readonly unknown[]): Promise<void> {
    if (!this.pruefe(`ersetzeAlle(${speicher})`)) return;
    const tx = this.db.transaction(speicher, 'readwrite');
    await tx.store.clear();
    await Promise.all([...werte.map((w) => tx.store.put(w)), tx.done]);
  }

  leseMeta<T>(schluessel: string): Promise<T | undefined> {
    return this.db.get('meta', schluessel) as Promise<T | undefined>;
  }

  async schreibeMeta(schluessel: string, wert: unknown): Promise<void> {
    if (!this.pruefe(`schreibeMeta(${schluessel})`)) return;
    await this.db.put('meta', wert, schluessel);
  }

  async leseBestand(ich: Ich = { namen: { A: 'A', B: 'B' }, person: 'A' }): Promise<Bestand> {
    const tx = this.db.transaction([...BESTAND_LISTEN, 'meta'], 'readonly');
    const listen = await Promise.all(BESTAND_LISTEN.map((s) => tx.objectStore(s).getAll()));
    const einstellungen = (await tx.objectStore('meta').get('einstellungen')) as Partial<Einstellungen> | undefined;
    await tx.done;
    const b = Object.fromEntries(BESTAND_LISTEN.map((s, i) => [s, listen[i] ?? []])) as Pick<Bestand, BestandsListe>;
    return {
      ...b,
      einstellungen: { ...EINSTELLUNGEN_STANDARD, ...(einstellungen ?? {}) },
      namen: ich.namen,
      person: ich.person,
    };
  }

  async loescheAlles(): Promise<void> {
    if (!this.pruefe('loescheAlles')) return;
    const tx = this.db.transaction(SPEICHER, 'readwrite');
    await Promise.all([...SPEICHER.map((s) => tx.objectStore(s).clear()), tx.done]);
  }

  schliesse(): void {
    this.db.close();
  }
}

export async function oeffneDb(name: string = DB_NAME): Promise<LokaleDb> {
  const db = await openDB(name, DB_VERSION, {
    upgrade(d) {
      for (const s of SPEICHER) {
        if (d.objectStoreNames.contains(s)) continue;
        const pfad = SCHLUESSEL[s];
        if (pfad === null) d.createObjectStore(s);
        else d.createObjectStore(s, { keyPath: pfad as string | string[] });
      }
    },
  });
  return new IdbSpeicher(name, db);
}

/** Löscht die ganze Datenbank (Abmelden). Offene Verbindungen vorher schließen. */
export async function loescheDatenbank(name: string = DB_NAME): Promise<void> {
  if (!darfSchreiben('loescheDatenbank')) return;
  await deleteDB(name);
}
