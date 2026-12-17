/**
 * Warteschlange (Teil 1, 1.10, Befund B5): Jede Änderung geht über sie, online wie offline.
 *
 * 1. Reihenfolge streng nach `erstellt_am` (bei Gleichstand nach Einreihen), immer nur eine Aktion gleichzeitig.
 * 2. Zusammenfassen: Eine neue Aktion zum selben `bezug` und derselben Aktion ersetzt eine noch wartende,
 *    die noch nie gesendet wurde; deren `basis_version` bleibt. Listen (Kategorien, Zahlungsarten, Budgets)
 *    werden je Schlüssel vereinigt. War die wartende Aktion schon einmal unterwegs (Antwort verloren), bleibt sie
 *    mit ihrer `op_id` stehen, und die neue Aktion wird dahinter eingereiht.
 * 3. `NETZ`, `SERVER`, `BELEGT` → bleibt wartend, nächster Versuch nach 2 s, 5 s, 15 s, dann 60 s.
 *    `NICHT_ANGEMELDET` (auch nach stiller Anmeldung im Klient) → alles bleibt liegen, `anmeldungNoetig`.
 *    `UNGUELTIG`, `KONFLIKT`, `GESPERRT`, `NICHT_GEFUNDEN`, `ABWEICHUNG`, `ZU_GROSS` → Zustand `fehler`,
 *    die Schlange läuft mit der nächsten weiter.
 * 4. Gelöscht wird eine Aktion nur nach Erfolg oder nach ausdrücklichem Verwerfen.
 */
import { signal } from '@preact/signals';
import type { Aktion, Anfrage, Antwort, Ergebnis, FehlerDetails, SchreibAktion } from '@haushalt/shared/api';
import type { LokaleDb } from './db';
import type { WarteAktion } from './quelle';
import { istVorfuehrung } from './sperre';

export type RufeFn = <A extends Aktion>(aktion: A, daten: Anfrage[A]) => Promise<Ergebnis<Antwort[A]>>;

/** So liegt eine Aktion in IndexedDB: mit Reihenfolge und den Details des Fehlers (für die Konfliktanzeige). */
export interface GespeicherteWarteAktion extends WarteAktion {
  folge: number;
  fehler?: { code: string; text: string; details?: FehlerDetails };
}

export interface WarteschlangeOptionen {
  db: LokaleDb;
  rufe: RufeFn;
  /** Antwort des Servers in die lokale Kopie übernehmen. */
  beiErfolg: (aktion: GespeicherteWarteAktion, antwort: unknown) => Promise<void>;
  /** Nutzlast kurz vor dem Senden fertig machen (z. B. Bild aus `beleg_bilder` holen). */
  vorbereite?: (aktion: GespeicherteWarteAktion) => Promise<unknown>;
  /** Meldet, ob der Server erreichbar war. */
  meldeNetz?: (erreichbar: boolean) => void;
  jetzt?: () => number;
}

const NOCHMAL = new Set(['NETZ', 'SERVER', 'BELEGT']);
const ANHALTEN = new Set(['NICHT_ANGEMELDET', 'NICHT_ERLAUBT', 'VORFUEHRUNG', 'API_VERSION']);

/** Abstand vor dem nächsten Versuch nach `versuche` gescheiterten Versuchen. */
export function abstandFuer(versuche: number): number {
  if (versuche <= 1) return 2_000;
  if (versuche === 2) return 5_000;
  if (versuche === 3) return 15_000;
  return 60_000;
}

type Roh = Record<string, unknown>;

function vereinige(alt: unknown, neu: unknown, schluessel: (x: Roh) => string): Roh[] {
  const ergebnis = new Map<string, Roh>();
  for (const x of [...((alt as Roh[]) ?? []), ...((neu as Roh[]) ?? [])]) ergebnis.set(schluessel(x), x);
  return [...ergebnis.values()];
}

/** Fasst zwei Nutzlasten derselben Aktion zum selben Bezug zusammen. */
export function fasseZusammen(aktion: SchreibAktion, alt: unknown, neu: unknown): unknown {
  const a = (alt ?? {}) as Roh;
  const n = { ...((neu ?? {}) as Roh) };
  if ('basis_version' in a) n['basis_version'] = a['basis_version'];
  switch (aktion) {
    case 'kategorien_speichern':
      n['kategorien'] = vereinige(a['kategorien'], n['kategorien'], (x) => String(x['id']));
      break;
    case 'zahlungsarten_speichern':
      n['zahlungsarten'] = vereinige(a['zahlungsarten'], n['zahlungsarten'], (x) => String(x['id']));
      break;
    case 'budget_speichern':
      n['budgets'] = vereinige(a['budgets'], n['budgets'], (x) => `${String(x['kategorie_id'])}|${String(x['ab_monat'])}`);
      break;
    case 'einstellungen_speichern':
      n['werte'] = { ...((a['werte'] as Roh) ?? {}), ...((n['werte'] as Roh) ?? {}) };
      break;
    default:
      break;
  }
  return n;
}

function neueOpId(): string {
  return globalThis.crypto.randomUUID();
}

export class Warteschlange {
  /** Alle Aktionen, die noch nicht bestätigt sind (auch die im Fehler), in Sendereihenfolge. */
  readonly wartende = signal<GespeicherteWarteAktion[]>([]);
  /** Die Sitzung ist abgelaufen und still nicht zu erneuern: „Bitte anmelden – 3 Einträge warten“. */
  readonly anmeldungNoetig = signal(false);

  private liste: GespeicherteWarteAktion[] = [];
  private folge = 0;
  private naechste = new Map<string, number>();
  private laufend: Promise<void> | null = null;
  private readonly jetzt: () => number;

  constructor(private readonly opt: WarteschlangeOptionen) {
    this.jetzt = opt.jetzt ?? Date.now;
  }

  /** Liest die Schlange aus IndexedDB (nach einem Neustart: laufende gelten wieder als wartend). */
  async lade(): Promise<void> {
    const roh = await this.opt.db.alle<GespeicherteWarteAktion>('warteschlange');
    this.liste = roh.map((w, i) => ({ ...w, folge: typeof w.folge === 'number' ? w.folge : i }));
    for (const w of this.liste) {
      if (w.zustand === 'laeuft') {
        w.zustand = 'wartet';
        // Die App wurde mitten im Senden beendet: Die Aktion kann angekommen sein, also nicht mehr zusammenfassen.
        w.versuche = Math.max(1, w.versuche);
        await this.opt.db.lege('warteschlange', w);
      }
    }
    this.folge = this.liste.reduce((m, w) => Math.max(m, w.folge + 1), 0);
    this.veroeffentliche();
  }

  private veroeffentliche(): void {
    this.liste.sort((x, y) => (x.erstellt_am < y.erstellt_am ? -1 : x.erstellt_am > y.erstellt_am ? 1 : x.folge - y.folge));
    this.wartende.value = this.liste.map((w) => ({ ...w }));
  }

  naechsterVersuch(op_id: string): number | undefined {
    return this.naechste.get(op_id);
  }

  /** Reiht eine Aktion ein (oder fasst sie mit einer wartenden zusammen). */
  async reiheEin(aktion: SchreibAktion, daten: unknown, bezug: string): Promise<GespeicherteWarteAktion> {
    const roh = { ...((daten ?? {}) as Roh) };
    const op_id = typeof roh['op_id'] === 'string' && roh['op_id'] ? (roh['op_id'] as string) : neueOpId();
    if ('op_id' in roh) roh['op_id'] = op_id;
    // Nur mit einer Aktion zusammenfassen, die noch nie unterwegs war. Nach einem gescheiterten Versuch kann der
    // Server sie schon ausgeführt haben (Antwort verloren): Dann geht sie unverändert mit ihrer `op_id` erneut
    // (wiederholbar), und die neue Änderung folgt als eigene Aktion auf dem erwarteten Stand.
    const alt = this.liste.find((w) => w.bezug === bezug && w.aktion === aktion && w.zustand === 'wartet' && w.versuche === 0);
    let neu: GespeicherteWarteAktion;
    if (alt) {
      const zusammen = fasseZusammen(aktion, alt.daten, roh) as Roh;
      if ('op_id' in zusammen) zusammen['op_id'] = op_id;
      neu = { ...alt, op_id, daten: zusammen, versuche: 0 };
      this.liste = this.liste.filter((w) => w !== alt);
      this.naechste.delete(alt.op_id);
      await this.opt.db.entferne('warteschlange', alt.op_id);
    } else {
      neu = {
        op_id,
        aktion,
        daten: roh,
        bezug,
        erstellt_am: new Date(this.jetzt()).toISOString(),
        versuche: 0,
        zustand: 'wartet',
        folge: this.folge++,
      };
    }
    await this.opt.db.lege('warteschlange', neu);
    this.liste.push(neu);
    this.veroeffentliche();
    return { ...neu };
  }

  /** Ersetzt die Nutzlast einer noch nicht gesendeten Aktion (z. B. Beleg-ID nachtragen). */
  async aendere(op_id: string, daten: unknown): Promise<void> {
    const w = this.liste.find((x) => x.op_id === op_id);
    if (!w) return;
    w.daten = daten;
    await this.opt.db.lege('warteschlange', w);
    this.veroeffentliche();
  }

  /** Setzt eine Aktion im Fehler wieder auf wartend, auf Wunsch mit neuer Nutzlast („Bearbeiten“). */
  async setzeZurueck(op_id: string, neueDaten?: unknown): Promise<void> {
    const w = this.liste.find((x) => x.op_id === op_id);
    if (!w) return;
    await this.opt.db.entferne('warteschlange', w.op_id);
    if (neueDaten !== undefined) {
      const roh = { ...(neueDaten as Roh) };
      const neu = typeof roh['op_id'] === 'string' && roh['op_id'] !== w.op_id ? (roh['op_id'] as string) : neueOpId();
      if ('op_id' in roh || 'op_id' in (w.daten as Roh)) roh['op_id'] = neu;
      w.op_id = neu;
      w.daten = roh;
    }
    w.zustand = 'wartet';
    w.versuche = 0;
    delete w.fehler;
    this.naechste.delete(w.op_id);
    await this.opt.db.lege('warteschlange', w);
    this.veroeffentliche();
  }

  /** „Verwerfen“: entfernt die Aktion endgültig. */
  async verwerfe(op_id: string): Promise<GespeicherteWarteAktion | undefined> {
    const w = this.liste.find((x) => x.op_id === op_id);
    if (!w) return undefined;
    this.liste = this.liste.filter((x) => x !== w);
    this.naechste.delete(op_id);
    await this.opt.db.entferne('warteschlange', op_id);
    this.veroeffentliche();
    return w;
  }

  /** Sendet, bis nichts mehr sendbar ist. Gleichzeitige Aufrufe teilen sich einen Lauf. */
  sende(): Promise<void> {
    this.laufend ??= this.lauf().finally(() => {
      this.laufend = null;
    });
    return this.laufend;
  }

  /** Wartet, bis ein laufender Sendevorgang fertig ist. */
  async ruhe(): Promise<void> {
    await this.laufend;
  }

  private async speichere(w: GespeicherteWarteAktion): Promise<void> {
    await this.opt.db.lege('warteschlange', w);
    this.veroeffentliche();
  }

  private async lauf(): Promise<void> {
    for (;;) {
      // In der Vorführung wird nichts gesendet und nichts in der Schlange verändert (Teil 1, 1.10).
      if (istVorfuehrung()) return;
      if (this.anmeldungNoetig.value) return;
      const w = this.liste.find((x) => x.zustand !== 'fehler');
      if (!w) return;
      if ((this.naechste.get(w.op_id) ?? 0) > this.jetzt()) return;

      w.zustand = 'laeuft';
      await this.speichere(w);
      let daten: unknown = w.daten;
      try {
        if (this.opt.vorbereite) daten = await this.opt.vorbereite(w);
      } catch {
        daten = w.daten;
      }
      const e = await this.opt.rufe(w.aktion, daten as never);

      if (e.ok) {
        this.liste = this.liste.filter((x) => x !== w);
        this.naechste.delete(w.op_id);
        await this.opt.db.entferne('warteschlange', w.op_id);
        this.veroeffentliche();
        this.opt.meldeNetz?.(true);
        try {
          await this.opt.beiErfolg(w, e.daten);
        } catch {
          // Die Antwort ließ sich nicht übernehmen; der nächste Abgleich holt den Stand.
        }
        continue;
      }

      if (NOCHMAL.has(e.code)) {
        w.zustand = 'wartet';
        w.versuche++;
        this.naechste.set(w.op_id, this.jetzt() + abstandFuer(w.versuche));
        await this.speichere(w);
        this.opt.meldeNetz?.(e.code !== 'NETZ');
        return;
      }
      if (ANHALTEN.has(e.code)) {
        w.zustand = 'wartet';
        if (e.code === 'NICHT_ANGEMELDET') this.anmeldungNoetig.value = true;
        await this.speichere(w);
        return;
      }
      w.zustand = 'fehler';
      w.versuche++;
      w.fehler = { code: e.code, text: e.text ?? '', ...(e.details ? { details: e.details } : {}) };
      await this.speichere(w);
      this.opt.meldeNetz?.(true);
    }
  }
}
