/**
 * Zustand der App (Teil 1, 1.10) mit Preact Signals. Die Bildschirme lesen nur von hier und ändern nur über
 * `zustand/aktionen.ts`. Dahinter steht genau eine aktive Datenquelle (echt oder Vorführung).
 *
 * Bestandslisten werden aus der Quelle geladen (`ladeAusQuelle`), Netzlage, Wartende, Hinweise und Konflikte
 * folgen der aktiven Quelle unmittelbar. Abgeleitet: offener Saldo, Stammdaten für die Vorschläge,
 * gespeicherte Filter ohne gelöschte.
 */
import { computed, signal } from '@preact/signals';
import { berechneAbrechnung, offeneUebertraege, standAnzeige, uebertragCent, type AbrechnungsZahlen, type StandAnzeige } from '@haushalt/shared/abrechnung';
import type { Stammdaten } from '@haushalt/shared/vorschlaege';
import {
  EINSTELLUNGEN_STANDARD,
  type Abrechnung,
  type AbzeichenZeile,
  type Anlass,
  type Budget,
  type Eintrag,
  type Einstellungen,
  type GespeicherterFilter,
  type Kategorie,
  type Namen,
  type Person,
  type Pruefstand,
  type Vorlage,
  type Wunsch,
  type Zahlungsart,
} from '@haushalt/shared/typen';
import type { EchteQuelle, Hinweis, Konflikt, Netzlage } from '../daten/echt';
import type { Bestand, Datenquelle, WarteAktion } from '../daten/quelle';
import { quellenArt } from '../daten/sperre';

export { quellenArt } from '../daten/sperre';
export type { Hinweis, Konflikt, Netzlage } from '../daten/echt';

// ───────────── Bestand ─────────────

export const eintraege = signal<Eintrag[]>([]);
export const kategorien = signal<Kategorie[]>([]);
export const zahlungsarten = signal<Zahlungsart[]>([]);
/** Alle gespeicherten Filter, auch gelöschte (für den Abgleich); die Oberfläche nimmt `gespeicherteFilter`. */
export const alleFilter = signal<GespeicherterFilter[]>([]);
export const abrechnungen = signal<Abrechnung[]>([]);
export const pruefstand = signal<Pruefstand[]>([]);
export const wiederkehrend = signal<Vorlage[]>([]);
/** Gemeinsame Schalter und Avatare (Blatt `Einstellungen`), nicht die Einstellungen am Gerät. */
export const gemeinsameEinstellungen = signal<Einstellungen>({ ...EINSTELLUNGEN_STANDARD });
export const budgets = signal<Budget[]>([]);
export const anlaesse = signal<Anlass[]>([]);
export const abzeichen = signal<AbzeichenZeile[]>([]);
export const wuensche = signal<Wunsch[]>([]);
export const namen = signal<Namen>({ A: 'A', B: 'B' });
export const person = signal<Person>('A');
/** Wahr, sobald der erste Bestand aus der aktiven Quelle geladen ist. */
export const geladen = signal(false);

// ───────────── Quelle ─────────────

const aktiv = signal<Datenquelle | null>(null);
const eigeneHinweise = signal<Hinweis[]>([]);
let abmelden: (() => void) | null = null;

function alsEcht(q: Datenquelle | null): EchteQuelle | null {
  return q && q.art === 'echt' && 'netz' in q ? (q as EchteQuelle) : null;
}

export function aktiveQuelle(): Datenquelle | null {
  return aktiv.value;
}

/** Die aktive Quelle als Signal (für Ansichten, die bei einem Wechsel neu zeichnen). */
export const quelle = computed(() => aktiv.value);

// ───────────── abgeleitet ─────────────

/** Offener Saldo aller offenen Einträge und der Stand aus Sicht der angemeldeten Person. */
export const offenerSaldo = computed<{ zahlen: AbrechnungsZahlen; stand: StandAnzeige; uebertrag_cent: number }>(() => {
  let zahlen: AbrechnungsZahlen;
  try {
    zahlen = berechneAbrechnung(eintraege.value, '9999-12-31');
  } catch {
    zahlen = { ids: [], anzahl: 0, von_datum: null, summe_cent: 0, bezahlt_a_cent: 0, bezahlt_b_cent: 0, anteil_a_cent: 0, anteil_b_cent: 0, saldo_cent: 0 };
  }
  // Noch nicht überwiesene Abrechnungen zählen im Stand mit (mitgenommen in den nächsten Monat).
  const uebertrag_cent = uebertragCent(offeneUebertraege(abrechnungen.value));
  return { zahlen, stand: standAnzeige({ ...zahlen, saldo_cent: zahlen.saldo_cent + uebertrag_cent }, person.value), uebertrag_cent };
});

/** Stammdaten für die Vorschlags-Engine (`shared/vorschlaege.ts`, Parameter `stamm`). */
export const stamm = computed<Stammdaten>(() => ({ kategorien: kategorien.value, zahlungsarten: zahlungsarten.value }));

/** Gespeicherte Filter ohne gelöschte, nach Reihenfolge. */
export const gespeicherteFilter = computed(() =>
  alleFilter.value.filter((f) => !f.geloescht).sort((a, b) => a.reihenfolge - b.reihenfolge || a.name.localeCompare(b.name, 'de')),
);

export const wartende = computed<WarteAktion[]>(() => aktiv.value?.wartende.value ?? []);
/** Nur die Aktionen, die nicht gesendet werden konnten („Nicht gesendet“ mit „Bearbeiten“ und „Verwerfen“). */
export const nichtGesendet = computed(() => wartende.value.filter((w) => w.zustand === 'fehler'));
export const netz = computed<Netzlage>(() => alsEcht(aktiv.value)?.netz.value ?? 'online');
export const konflikte = computed<Konflikt[]>(() => alsEcht(aktiv.value)?.konflikte.value ?? []);
export const anmeldungNoetig = computed(() => alsEcht(aktiv.value)?.anmeldungNoetig.value ?? false);
/** Letzter erfolgreicher Abgleich mit dem Server (ms seit 1970) in dieser Sitzung, sonst `null`. */
export const abgeglichenAm = computed<number | null>(() => alsEcht(aktiv.value)?.abgeglichenAm.value ?? null);
/** Code des letzten gescheiterten Abgleichs (nicht Netz), sonst `null`. Der Hinweis dazu steht in `hinweise`. */
export const abgleichFehler = computed<string | null>(() => alsEcht(aktiv.value)?.abgleichFehler.value ?? null);
export const hinweise = computed<Hinweis[]>(() => [...eigeneHinweise.value, ...(alsEcht(aktiv.value)?.hinweise.value ?? [])]);

// ───────────── Laden ─────────────

function setzeBestand(b: Bestand | null): void {
  eintraege.value = b?.eintraege ?? [];
  kategorien.value = [...(b?.kategorien ?? [])].sort((x, y) => x.reihenfolge - y.reihenfolge);
  zahlungsarten.value = [...(b?.zahlungsarten ?? [])].sort((x, y) => x.reihenfolge - y.reihenfolge);
  alleFilter.value = b?.filter ?? [];
  abrechnungen.value = b?.abrechnungen ?? [];
  pruefstand.value = b?.pruefstand ?? [];
  wiederkehrend.value = b?.wiederkehrend ?? [];
  gemeinsameEinstellungen.value = b?.einstellungen ?? { ...EINSTELLUNGEN_STANDARD };
  budgets.value = b?.budgets ?? [];
  anlaesse.value = b?.anlaesse ?? [];
  abzeichen.value = b?.abzeichen ?? [];
  wuensche.value = b?.wuensche ?? [];
  if (b) {
    namen.value = b.namen;
    person.value = b.person;
  }
}

async function ladeEinmal(): Promise<void> {
  const q = aktiv.value;
  try {
    const b = q ? await q.lade() : null;
    if (q !== aktiv.value) {
      nochmal = true; // Quelle inzwischen gewechselt: Ergebnis verwerfen, neu laden
      return;
    }
    setzeBestand(b);
    geladen.value = b !== null;
  } catch {
    // Lesefehler: alter Stand bleibt sichtbar.
  }
}

let laufend: Promise<void> | null = null;
let nochmal = false;

/**
 * Lädt den Bestand der aktiven Quelle in die Signale. Wirft nie.
 * Kommt ein Aufruf, während geladen wird, lädt der laufende Durchgang danach noch einmal; jeder Aufrufer
 * wartet, bis der Stand nach seinem Aufruf in den Signalen steht.
 */
export function ladeAusQuelle(): Promise<void> {
  if (laufend) {
    nochmal = true;
    return laufend;
  }
  laufend = (async () => {
    do {
      nochmal = false;
      await ladeEinmal();
    } while (nochmal);
  })().finally(() => {
    laufend = null;
  });
  return laufend;
}

/**
 * Macht `q` zur aktiven Quelle und lädt ihren Bestand. `null` = keine (abgemeldet); dann sind alle Listen leer.
 * Die Quelle gehört weiter dem Aufrufer (kein Beenden hier).
 */
export async function setzeAktiveQuelle(q: Datenquelle | null): Promise<void> {
  abmelden?.();
  abmelden = null;
  aktiv.value = q;
  quellenArt.value = q?.art ?? 'echt';
  geladen.value = false;
  const echt = alsEcht(q);
  if (echt) abmelden = echt.beiAenderung(() => void ladeAusQuelle());
  if (!q) {
    setzeBestand(null);
    eigeneHinweise.value = [];
    return;
  }
  await ladeAusQuelle();
}

/** Abgleich mit dem Server (echt) und neu laden. `voll`: ganzen Bestand neu holen („Alles neu laden“). Wirft nie. */
export async function gleicheAb(opt: { voll?: boolean } = {}): Promise<void> {
  const q = aktiv.value;
  if (!q) return;
  try {
    const echt = alsEcht(q);
    if (echt) await echt.gleicheAb(opt);
    else await q.gleicheAb();
  } catch {
    // Vertrag: wirft nicht; trotzdem abgesichert.
  }
  await ladeAusQuelle();
}

/** Ein Hinweis der App selbst (nicht aus der Quelle). */
export function zeigeHinweis(h: Omit<Hinweis, 'id'>): string {
  const id = `z${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  eigeneHinweise.value = [...eigeneHinweise.value, { ...h, id }];
  return id;
}

export function entferneHinweis(id: string): void {
  eigeneHinweise.value = eigeneHinweise.value.filter((h) => h.id !== id);
  alsEcht(aktiv.value)?.entferneHinweis(id);
}
