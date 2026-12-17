/**
 * Datenquelle „echt“ (Teil 1, 1.10): IndexedDB + Warteschlange + Abgleich.
 *
 * Eine Änderung läuft immer so: (1) lokal anwenden, (2) einreihen, (3) senden, (4) die Antwort des Servers
 * ersetzt den lokalen Stand, solange zur selben Zeile nichts mehr wartet. Es gibt keinen zweiten Weg.
 */
import { signal, computed, type ReadonlySignal } from '@preact/signals';
import type { Anfrage, Antwort, Ergebnis, FehlerDetails, SchreibAktion, SyncAntwort } from '@haushalt/shared/api';
import { heuteWien } from '@haushalt/shared/datum';
import type { Eintrag, EintragEingabe, Vorlage } from '@haushalt/shared/typen';
import { rufe as rufeStandard } from '../api/klient';
import { leseSitzung } from '../anmeldung/sitzung';
import { oeffneDb, type Ich, type LokaleDb } from './db';
import { betroffeneZeilen, wendeLokalAn, type LokalerEintrag } from './lokal';
import type { Bestand, Datenquelle, WarteAktion } from './quelle';
import { istVorfuehrung } from './sperre';
import { mischeSync, zeilenSchluessel } from './sync';
import { Warteschlange, type GespeicherteWarteAktion, type RufeFn } from './warteschlange';

export type Netzlage = 'online' | 'offline';

export interface Hinweis {
  id: string;
  art: 'wiederkehrend' | 'duplikat' | 'abzeichen' | 'fehler' | 'anmelden';
  text: string;
  /** Betroffene IDs (Einträge, Abzeichen). */
  ids?: string[];
}

/**
 * Eine Aktion im Zustand `KONFLIKT` mit beiden Fassungen (Auswahl „Meine Fassung“ / „Fassung des anderen“).
 * Form (Festlegung Welle 4): `meine` = die gesendete Zeile (`daten.eintrag`, `daten.vorlage` oder die ganze
 * Nutzlast), `andere` = die Zeile des Servers aus `details.aktuell` (gleiche Felder wie `Eintrag` bzw.
 * `Vorlage`) oder `null`, wenn der Server keine mitschickt.
 */
export interface Konflikt {
  op_id: string;
  aktion: SchreibAktion;
  bezug: string;
  basis_version: number | null;
  aktuelle_version: number | null;
  meine: unknown;
  andere: unknown;
}

export interface EchteQuelleOptionen {
  db?: LokaleDb;
  rufe?: RufeFn;
  jetzt?: () => number;
  /** Namen und Person (Standard: aus der gespeicherten Sitzung). */
  holeIch?: () => Ich;
  /** Senden beim Ereignis `online`, beim Zurückkehren und alle 30 Sekunden (Standard: an). */
  automatik?: boolean;
}

export interface EchteQuelle extends Datenquelle {
  art: 'echt';
  readonly db: LokaleDb;
  readonly netz: ReadonlySignal<Netzlage>;
  readonly hinweise: ReadonlySignal<Hinweis[]>;
  readonly konflikte: ReadonlySignal<Konflikt[]>;
  /** Sitzung abgelaufen und still nicht erneuerbar. */
  readonly anmeldungNoetig: ReadonlySignal<boolean>;
  /** Zeitpunkt (ms seit 1970) des letzten erfolgreichen Abgleichs in dieser Sitzung, sonst `null`. */
  readonly abgeglichenAm: ReadonlySignal<number | null>;
  /** Letzter Abgleich scheiterte nicht am Netz, sondern am Server (Code), sonst `null`. */
  readonly abgleichFehler: ReadonlySignal<string | null>;
  /** Abgleich; `voll` holt den ganzen Bestand neu („Alles neu laden“). */
  gleicheAb(opt?: { voll?: boolean }): Promise<void>;
  /** Sendet, was wartet, und wartet auf das Ende. */
  sendeJetzt(): Promise<void>;
  /** Eine Aktion im Fehler erneut versuchen (wahlweise mit neuer Nutzlast, „Bearbeiten“). */
  wiederhole(op_id: string, neueDaten?: unknown): Promise<void>;
  /** „Verwerfen“: Aktion löschen und den Stand des Servers wiederherstellen. */
  verwerfe(op_id: string): Promise<void>;
  loeseKonflikt(op_id: string, wahl: 'meine' | 'andere'): Promise<void>;
  entferneHinweis(id: string): void;
  /** Nach der stillen oder neuen Anmeldung weitersenden. */
  setzeAngemeldet(): void;
  /** Meldet jede Änderung der lokalen Kopie; liefert eine Abmeldung. */
  beiAenderung(cb: () => void): () => void;
  /** Hält Zeitgeber an und wartet laufende Arbeit ab. */
  beende(): Promise<void>;
}

const LOKAL = 'lokal:';
export const ABGLEICH_FEHLER_ID = 'abgleich-fehler';
export const ABGLEICH_FEHLER_TEXT = 'Der Abgleich hat nicht geklappt. Deine Einträge bleiben am Handy und gehen beim nächsten Versuch mit.';
const ALLE_30_S = 30_000;
const istLokaleBelegId = (id: unknown): id is string => typeof id === 'string' && id.startsWith(LOKAL);

/** Blob → Base64 (ohne `data:`-Vorspann). */
export async function blobZuBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export function base64ZuBytes(b64: string): Uint8Array<ArrayBuffer> {
  const text = atob(b64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

type Mime = Anfrage['beleg_auslesen']['mime'];
function mimeVon(blob: Blob): Mime {
  return blob.type === 'image/png' || blob.type === 'image/webp' ? blob.type : 'image/jpeg';
}

interface BelegBild {
  beleg_id: string;
  mime: Mime;
  bytes: ArrayBuffer;
}

function ohneLokal(e: Eintrag): Eintrag {
  const { lokal_offen: _weg, ...rest } = e as LokalerEintrag;
  return rest;
}

/** Felder der Eingabe aus einem gespeicherten Eintrag. */
function alsEingabe(e: Eintrag): EintragEingabe {
  return {
    id: e.id,
    datum: e.datum,
    betrag_cent: e.betrag_cent,
    haendler: e.haendler,
    kategorie_id: e.kategorie_id,
    bezahlt_von: e.bezahlt_von,
    teil_art: e.teil_art,
    teil_a: e.teil_a,
    teil_b: e.teil_b,
    zahlungsart_id: e.zahlungsart_id,
    anlass: e.anlass,
    notiz: e.notiz,
    beleg_datei_id: e.beleg_datei_id,
    quelle: e.quelle,
    kein_duplikat: e.kein_duplikat,
  };
}

class Echt implements EchteQuelle {
  readonly art = 'echt' as const;
  readonly netz = signal<Netzlage>('online');
  readonly hinweise = signal<Hinweis[]>([]);
  readonly abgeglichenAm = signal<number | null>(null);
  readonly abgleichFehler = signal<string | null>(null);
  readonly wartende: ReadonlySignal<WarteAktion[]>;
  readonly konflikte: ReadonlySignal<Konflikt[]>;
  readonly anmeldungNoetig: ReadonlySignal<boolean>;

  private readonly ws: Warteschlange;
  private readonly rufe: RufeFn;
  private readonly jetzt: () => number;
  private readonly holeIch: () => Ich;
  private readonly zuhoerer = new Set<() => void>();
  private readonly aufraeumer: (() => void)[] = [];
  private beendet = false;
  private hinweisNr = 0;

  constructor(
    readonly db: LokaleDb,
    opt: EchteQuelleOptionen,
  ) {
    this.rufe = opt.rufe ?? (rufeStandard as RufeFn);
    this.jetzt = opt.jetzt ?? Date.now;
    this.holeIch = opt.holeIch ?? (() => {
      const s = leseSitzung();
      return s ? { namen: s.namen, person: s.person } : { namen: { A: 'A', B: 'B' }, person: 'A' };
    });
    this.ws = new Warteschlange({
      db,
      rufe: this.rufe,
      jetzt: this.jetzt,
      beiErfolg: (w, antwort) => this.uebernimm(w, antwort),
      vorbereite: (w) => this.vorbereite(w),
      meldeNetz: (erreichbar) => {
        this.netz.value = erreichbar ? 'online' : 'offline';
      },
    });
    this.wartende = this.ws.wartende;
    this.anmeldungNoetig = this.ws.anmeldungNoetig;
    this.konflikte = computed(() =>
      this.ws.wartende.value
        .filter((w) => w.fehler?.code === 'KONFLIKT')
        .map((w) => {
          const d = w.daten as Record<string, unknown>;
          const andere = (w as GespeicherteWarteAktion).fehler?.details?.aktuell as { version?: number } | undefined;
          return {
            op_id: w.op_id,
            aktion: w.aktion,
            bezug: w.bezug,
            basis_version: typeof d['basis_version'] === 'number' ? d['basis_version'] : null,
            aktuelle_version: typeof andere?.version === 'number' ? andere.version : null,
            meine: d['eintrag'] ?? d['vorlage'] ?? d,
            andere: andere ?? null,
          };
        }),
    );
  }

  async starte(automatik: boolean): Promise<void> {
    await this.ws.lade();
    if (!automatik || typeof window === 'undefined') return;
    const anstossen = () => this.stosseAn();
    const sichtbar = () => {
      if (document.visibilityState === 'visible') {
        this.stosseAn();
        void this.gleicheAb();
      }
    };
    window.addEventListener('online', anstossen);
    document.addEventListener('visibilitychange', sichtbar);
    const uhr = setInterval(() => {
      if (this.ws.wartende.value.some((w) => w.zustand === 'wartet')) this.stosseAn();
    }, ALLE_30_S);
    this.aufraeumer.push(
      () => window.removeEventListener('online', anstossen),
      () => document.removeEventListener('visibilitychange', sichtbar),
      () => clearInterval(uhr),
    );
    this.stosseAn();
  }

  // ───────────── Vertrag ─────────────

  heute(): string {
    return heuteWien(new Date(this.jetzt()));
  }

  lade(): Promise<Bestand> {
    return this.db.leseBestand(this.holeIch());
  }

  async fuehreAus<A extends SchreibAktion>(aktion: A, daten: Anfrage[A]): Promise<Ergebnis<Antwort[A]>> {
    try {
      if (istVorfuehrung()) return { ok: false, code: 'VORFUEHRUNG' };
      if (aktion === 'beleg_auslesen') return (await this.belegDirekt(daten as Anfrage['beleg_auslesen'])) as Ergebnis<Antwort[A]>;
      const r = await wendeLokalAn(aktion, daten, {
        db: this.db,
        heute: this.heute(),
        jetztIso: new Date(this.jetzt()).toISOString(),
        person: this.holeIch().person,
      });
      if (!r.ergebnis.ok) return r.ergebnis;
      await this.ws.reiheEin(aktion, daten, r.bezug as string);
      this.melde();
      this.stosseAn();
      return r.ergebnis;
    } catch (e) {
      return { ok: false, code: 'SERVER', text: e instanceof Error ? e.message : String(e) };
    }
  }

  async gleicheAb(opt: { voll?: boolean } = {}): Promise<void> {
    try {
      if (this.beendet || istVorfuehrung()) return;
      const seit_rev = opt.voll ? 0 : ((await this.db.leseMeta<number>('rev')) ?? 0);
      const e = await this.rufe('sync', { seit_rev });
      if (!e.ok) {
        if (e.code === 'NETZ') this.netz.value = 'offline';
        // Sitzung abgelaufen oder überall abgemeldet, und die stille Anmeldung im Klient hat nicht geklappt:
        // sichtbar machen („Bitte melde dich neu an“), auch wenn gerade nichts wartet.
        else if (e.code === 'NICHT_ANGEMELDET') this.ws.anmeldungNoetig.value = true;
        else if (e.code !== 'VORFUEHRUNG' && e.code !== 'NICHT_ERLAUBT') this.meldeAbgleichFehler(e.code);
        return;
      }
      this.netz.value = 'online';
      // Der Server hat die Sitzung angenommen: Eine frühere Meldung „Bitte anmelden“ ist erledigt.
      if (this.ws.anmeldungNoetig.value) this.setzeAngemeldet();
      this.abgleichFehler.value = null;
      this.hinweise.value = this.hinweise.value.filter((h) => h.id !== ABGLEICH_FEHLER_ID);
      this.abgeglichenAm.value = Date.now();
      await mischeSync(this.db, e.daten as SyncAntwort, this.gesperrteZeilen());
      const neu = e.daten.neu_gebucht ?? [];
      if (neu.length) {
        const text = neu.length === 1 ? 'Eine wiederkehrende Ausgabe wurde eingetragen.' : `${neu.length} wiederkehrende Ausgaben wurden eingetragen.`;
        this.fuegeHinweisHinzu({ art: 'wiederkehrend', text, ids: neu });
      }
      this.melde();
    } catch {
      // Abgleich darf nie werfen; der nächste Anlass versucht es wieder.
    }
  }

  async leseBeleg(bild: Blob, beleg_id: string): Promise<Antwort['beleg_auslesen']> {
    const leer: Antwort['beleg_auslesen'] = { beleg_datei_id: '', vorschlag: null, ki_fehler: null };
    try {
      if (istVorfuehrung()) return leer;
      const mime = mimeVon(bild);
      const bild_base64 = await blobZuBase64(bild);
      const e = await this.rufe('beleg_auslesen', { beleg_id, mime, bild_base64, auslesen: true });
      if (e.ok) {
        this.netz.value = 'online';
        return e.daten;
      }
      if (e.code === 'NETZ' || e.code === 'SERVER' || e.code === 'BELEGT' || e.code === 'NICHT_ANGEMELDET') {
        if (e.code === 'NETZ') this.netz.value = 'offline';
        // B11: Foto am Handy aufbewahren und später nur ablegen.
        const eintrag: BelegBild = { beleg_id, mime, bytes: await bild.arrayBuffer() };
        await this.db.lege('beleg_bilder', eintrag);
        await this.ws.reiheEin('beleg_auslesen', { beleg_id, mime, bild_base64: '', auslesen: false }, `beleg:${beleg_id}`);
        this.melde();
        return { beleg_datei_id: LOKAL + beleg_id, vorschlag: null, ki_fehler: null };
      }
      return leer;
    } catch {
      return leer;
    }
  }

  async holeBeleg(beleg_datei_id: string): Promise<Blob | null> {
    try {
      if (istLokaleBelegId(beleg_datei_id)) {
        const b = await this.db.hole<BelegBild>('beleg_bilder', beleg_datei_id.slice(LOKAL.length));
        return b ? new Blob([b.bytes], { type: b.mime }) : null;
      }
      const e = await this.rufe('beleg_holen', { beleg_datei_id });
      if (!e.ok) return null;
      return new Blob([base64ZuBytes(e.daten.bild_base64)], { type: e.daten.mime });
    } catch {
      return null;
    }
  }

  // ───────────── Erweiterungen der echten Quelle ─────────────

  async sendeJetzt(): Promise<void> {
    await this.ws.ruhe();
    if (!this.beendet) await this.ws.sende();
  }

  async wiederhole(op_id: string, neueDaten?: unknown): Promise<void> {
    await this.ws.setzeZurueck(op_id, neueDaten);
    this.melde();
    this.stosseAn();
  }

  async verwerfe(op_id: string): Promise<void> {
    const w = (await this.ws.verwerfe(op_id)) as GespeicherteWarteAktion | undefined;
    if (!w) return;
    const aktuell = w.fehler?.details?.aktuell;
    if (aktuell && (await this.schreibeStandDesServers(w, aktuell))) {
      this.melde();
      return;
    }
    await this.gleicheAb({ voll: true });
    this.melde();
  }

  async loeseKonflikt(op_id: string, wahl: 'meine' | 'andere'): Promise<void> {
    const w = this.ws.wartende.value.find((x) => x.op_id === op_id) as GespeicherteWarteAktion | undefined;
    if (!w || w.fehler?.code !== 'KONFLIKT') return;
    if (wahl === 'andere') {
      await this.verwerfe(op_id);
      return;
    }
    const aktuell = w.fehler.details?.aktuell as { version?: number } | undefined;
    if (typeof aktuell?.version !== 'number') return;
    const neu = { ...(w.daten as Record<string, unknown>), op_id: globalThis.crypto.randomUUID(), basis_version: aktuell.version };
    // Lokal die erwartete Version setzen, damit weitere Änderungen darauf aufbauen.
    if (w.aktion === 'eintrag_speichern' || w.aktion === 'eintrag_loeschen') {
      const id = w.bezug.slice('eintrag:'.length);
      const lokal = await this.db.hole<LokalerEintrag>('eintraege', id);
      if (lokal) await this.db.lege('eintraege', { ...lokal, version: aktuell.version + 1, lokal_offen: true });
    }
    await this.wiederhole(op_id, neu);
  }

  entferneHinweis(id: string): void {
    this.hinweise.value = this.hinweise.value.filter((h) => h.id !== id);
  }

  setzeAngemeldet(): void {
    this.ws.anmeldungNoetig.value = false;
    this.stosseAn();
  }

  beiAenderung(cb: () => void): () => void {
    this.zuhoerer.add(cb);
    return () => this.zuhoerer.delete(cb);
  }

  async beende(): Promise<void> {
    this.beendet = true;
    for (const f of this.aufraeumer.splice(0)) f();
    await this.ws.ruhe();
  }

  // ───────────── intern ─────────────

  private melde(): void {
    for (const cb of this.zuhoerer) {
      try {
        cb();
      } catch {
        // Zuhörer dürfen nichts stören.
      }
    }
  }

  private stosseAn(): void {
    if (this.beendet) return;
    void this.ws.sende().then(() => this.melde());
  }

  /** Ein Fehlerhinweis „Abgleich“ steht höchstens einmal da. */
  private meldeAbgleichFehler(code: string): void {
    this.abgleichFehler.value = code;
    if (this.hinweise.value.some((h) => h.id === ABGLEICH_FEHLER_ID)) return;
    this.hinweise.value = [...this.hinweise.value, { id: ABGLEICH_FEHLER_ID, art: 'fehler', text: ABGLEICH_FEHLER_TEXT }];
  }

  private fuegeHinweisHinzu(h: Omit<Hinweis, 'id'>): void {
    this.hinweise.value = [...this.hinweise.value, { ...h, id: `h${++this.hinweisNr}` }];
  }

  /** Zeilen, zu denen noch eine Aktion wartet (auch im Fehler). */
  private gesperrteZeilen(ausser?: string): Set<string> {
    const s = new Set<string>();
    for (const w of this.ws.wartende.value) {
      if (w.op_id === ausser) continue;
      for (const z of betroffeneZeilen(w.aktion, w.daten)) s.add(z);
    }
    return s;
  }

  private async vorbereite(w: GespeicherteWarteAktion): Promise<unknown> {
    if (w.aktion === 'beleg_auslesen') {
      const d = w.daten as Anfrage['beleg_auslesen'];
      const b = await this.db.hole<BelegBild>('beleg_bilder', d.beleg_id);
      if (!b) return d;
      return { ...d, mime: b.mime, bild_base64: await blobZuBase64(new Blob([b.bytes], { type: b.mime })) };
    }
    if (w.aktion === 'eintrag_speichern') {
      // Ein Foto, das noch nicht hochgeladen ist, wird nach dem Hochladen nachgezogen.
      const d = w.daten as Anfrage['eintrag_speichern'];
      if (istLokaleBelegId(d.eintrag?.beleg_datei_id)) return { ...d, eintrag: { ...d.eintrag, beleg_datei_id: '' } };
    }
    return w.daten;
  }

  /** Schreibt Zeilen der Antwort, außer zu ihnen wartet noch eine Aktion. */
  private async legeFrei(liste: Parameters<typeof zeilenSchluessel>[0], zeilen: unknown[], gesperrt: Set<string>): Promise<void> {
    const frei = zeilen.filter((z) => z && !gesperrt.has(zeilenSchluessel(liste, z)));
    if (frei.length) await this.db.legeAlle(liste, frei);
  }

  private async uebernimm(w: GespeicherteWarteAktion, antwort: unknown): Promise<void> {
    const a = antwort as Record<string, unknown>;
    const gesperrt = this.gesperrteZeilen(w.op_id);
    switch (w.aktion) {
      case 'eintrag_speichern': {
        let e = a['eintrag'] as Eintrag;
        const gesendet = (w.daten as Anfrage['eintrag_speichern']).eintrag;
        // Ging der Eintrag ohne lokales Foto, bleibt der lokale Verweis, bis das Foto oben ist.
        if (istLokaleBelegId(gesendet?.beleg_datei_id) && e.beleg_datei_id === '') e = { ...e, beleg_datei_id: gesendet.beleg_datei_id };
        await this.legeFrei('eintraege', [ohneLokal(e)], gesperrt);
        const dup = (a['moegliche_duplikate'] as string[] | undefined) ?? [];
        if (dup.length) this.fuegeHinweisHinzu({ art: 'duplikat', text: 'Vielleicht doppelt eingetragen.', ids: [e.id, ...dup] });
        break;
      }
      case 'eintrag_loeschen':
        await this.legeFrei('eintraege', [a['eintrag']], gesperrt);
        break;
      case 'eintrag_korrigieren':
        await this.legeFrei('eintraege', [a['storno'], a['neu']].filter(Boolean), gesperrt);
        break;
      case 'kategorien_speichern':
        await this.legeFrei('kategorien', (a['kategorien'] as unknown[]) ?? [], gesperrt);
        break;
      case 'zahlungsarten_speichern':
        await this.legeFrei('zahlungsarten', (a['zahlungsarten'] as unknown[]) ?? [], gesperrt);
        break;
      case 'filter_speichern':
        await this.legeFrei('filter', [a['filter']], gesperrt);
        break;
      case 'konto_geprueft_setzen':
        await this.legeFrei('pruefstand', (a['pruefstand'] as unknown[]) ?? [], gesperrt);
        break;
      case 'wiederkehrend_speichern':
        await this.legeFrei('wiederkehrend', [a['vorlage'] as Vorlage], gesperrt);
        await this.legeFrei('eintraege', (a['gebucht'] as unknown[]) ?? [], gesperrt);
        break;
      case 'abrechnung_abschliessen':
      case 'abrechnung_ausgeglichen':
      case 'abrechnung_zuruecknehmen':
        await this.legeFrei('abrechnungen', [a['abrechnung']], gesperrt);
        // Die Einträge der Abrechnung hat der Server geändert: holen.
        await this.gleicheAb();
        break;
      case 'budget_speichern':
        await this.legeFrei('budgets', (a['budgets'] as unknown[]) ?? [], gesperrt);
        break;
      case 'anlass_speichern':
        await this.legeFrei('anlaesse', [a['anlass']], gesperrt);
        if (Number(a['geaenderte_eintraege'] ?? 0) > 0) await this.gleicheAb();
        break;
      case 'wunsch_speichern':
        await this.legeFrei('wuensche', [a['wunsch']], gesperrt);
        break;
      case 'belohnung_speichern':
        await this.legeFrei('abzeichen', [a['abzeichen']], gesperrt);
        break;
      case 'abzeichen_pruefen': {
        const neu = (a['neu'] as { id: string }[] | undefined) ?? [];
        await this.legeFrei('abzeichen', neu, gesperrt);
        if (neu.length) this.fuegeHinweisHinzu({ art: 'abzeichen', text: 'Neues Abzeichen erreicht.', ids: neu.map((x) => x.id) });
        break;
      }
      case 'einstellungen_speichern': {
        const lokal = (await this.db.leseMeta<Record<string, string>>('einstellungen')) ?? {};
        const vomServer = { ...((a['einstellungen'] as Record<string, string>) ?? {}) };
        for (const s of Object.keys(vomServer)) if (gesperrt.has(`einstellungen:${s}`) && lokal[s] !== undefined) vomServer[s] = lokal[s]!;
        await this.db.schreibeMeta('einstellungen', { ...lokal, ...vomServer });
        break;
      }
      case 'beleg_auslesen':
        await this.belegHochgeladen(w.daten as Anfrage['beleg_auslesen'], String(a['beleg_datei_id'] ?? ''));
        break;
      default:
        break;
    }
    this.melde();
  }

  /** Nach dem Hochladen eines Fotos: wartende Aktionen und lokale Einträge auf die echte ID umstellen (W8). */
  private async belegHochgeladen(d: Anfrage['beleg_auslesen'], echteId: string): Promise<void> {
    const lokaleId = LOKAL + d.beleg_id;
    for (const w of this.ws.wartende.value) {
      if (w.aktion !== 'eintrag_speichern' || w.zustand === 'laeuft') continue;
      const daten = w.daten as Anfrage['eintrag_speichern'];
      if (daten.eintrag?.beleg_datei_id === lokaleId) await this.ws.aendere(w.op_id, { ...daten, eintrag: { ...daten.eintrag, beleg_datei_id: echteId } });
    }
    const offen = new Set(
      this.ws.wartende.value
        .filter((w) => w.aktion === 'eintrag_speichern')
        .map((w) => (w.daten as Anfrage['eintrag_speichern']).eintrag?.id),
    );
    for (const e of await this.db.alle<LokalerEintrag>('eintraege')) {
      if (e.beleg_datei_id !== lokaleId) continue;
      await this.db.lege('eintraege', { ...e, beleg_datei_id: echteId });
      if (!offen.has(e.id)) {
        await this.ws.reiheEin(
          'eintrag_speichern',
          { op_id: globalThis.crypto.randomUUID(), basis_version: e.version, eintrag: { ...alsEingabe(e), beleg_datei_id: echteId } },
          `eintrag:${e.id}`,
        );
        await this.db.lege('eintraege', { ...e, beleg_datei_id: echteId, version: e.version + 1, lokal_offen: true });
      }
    }
    await this.db.entferne('beleg_bilder', d.beleg_id);
  }

  /** Beleg über `fuehreAus` (online, ohne Warteschlange). */
  private async belegDirekt(d: Anfrage['beleg_auslesen']): Promise<Ergebnis<Antwort['beleg_auslesen']>> {
    if (typeof d !== 'object' || d === null || typeof d.beleg_id !== 'string' || !d.beleg_id || typeof d.bild_base64 !== 'string') {
      return { ok: false, code: 'UNGUELTIG', text: 'Die Eingabe ist nicht gültig.', details: { felder: [{ feld: 'beleg_id', grund: 'ungueltig' }] } };
    }
    return this.rufe('beleg_auslesen', d);
  }

  /** Stand des Servers aus `details.aktuell` in die lokale Kopie schreiben. */
  private async schreibeStandDesServers(w: GespeicherteWarteAktion, aktuell: unknown): Promise<boolean> {
    if (typeof aktuell !== 'object' || aktuell === null) return false;
    if (w.aktion === 'eintrag_speichern' || w.aktion === 'eintrag_loeschen') {
      await this.db.lege('eintraege', ohneLokal(aktuell as Eintrag));
      return true;
    }
    if (w.aktion === 'wiederkehrend_speichern') {
      await this.db.lege('wiederkehrend', aktuell);
      return true;
    }
    return false;
  }
}

/** Baut die echte Datenquelle (öffnet bei Bedarf die Datenbank und lädt die Warteschlange). */
export async function erzeugeEchteQuelle(opt: EchteQuelleOptionen = {}): Promise<EchteQuelle> {
  const db = opt.db ?? (await oeffneDb());
  const q = new Echt(db, opt);
  await q.starte(opt.automatik !== false);
  return q;
}

export type { FehlerDetails };
