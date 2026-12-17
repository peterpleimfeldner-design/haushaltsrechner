/**
 * Vorschlags-Engine (Teil 2, 2.7). Welle 1, Agent 1G.
 *
 * Reine Funktionen: Sie rechnen im Handy aus der lokalen Kopie, bei jedem Tastendruck, ohne Netz.
 * `heute` wird immer übergeben.
 */
import { tageZwischen } from './datum';
import { eingabeAusBetrag } from './geld';
import type { Datum, Eintrag, Kategorie, Person, Vorbelegung, Zahlungsart } from './typen';

export type { Vorbelegung } from './typen';

export interface HaendlerVorschlag {
  haendler: string;
  punkte: number;
  vorbelegung: Vorbelegung;
}

export interface Schnellvorlage {
  schluessel: string;
  haendler: string;
  text: string;
  vorbelegung: Vorbelegung;
}

/**
 * Stammdaten, damit abgeschaltete Kategorien und Zahlungsarten nicht vorgeschlagen werden
 * und Schnellvorlagen den Namen der Kategorie zeigen können. Fehlt eine Liste, gilt alles als aktiv.
 */
export interface Stammdaten {
  kategorien?: readonly Pick<Kategorie, 'id' | 'aktiv' | 'name'>[];
  zahlungsarten?: readonly Pick<Zahlungsart, 'id' | 'aktiv' | 'name'>[];
}

const HOECHSTENS_HAENDLER = 5;
const HOECHSTENS_NOTIZEN = 5;
const HOECHSTENS_ANLAESSE = 5;
const HOECHSTENS_BETRAEGE = 3;
const HOECHSTENS_VORLAGEN = 4;
const VORLAGEN_JE_HAENDLER = 2;
const MINDESTENS_JE_VORLAGE = 3;
const TAGE_VORLAGEN = 180;
const TAGE_BETRAEGE = 365;
const TAGE_ANLASS_ZUERST = 30;
const LETZTE_FUER_KATEGORIE = 10;

const LEERE_VORBELEGUNG: Vorbelegung = {
  kategorie_id: null,
  teil_art: null,
  teil_a: null,
  teil_b: null,
  zahlungsart_id: null,
  betrag_cent: null,
};

// ───────────────────────── Grundlagen ─────────────────────────

const ERSATZ: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd' };

/** Zwischenspeicher, damit derselbe Text bei jedem Tastendruck nur einmal umgewandelt wird. */
const normalCache = new Map<string, string>();
const CACHE_GRENZE = 20_000;

/** Trim, Leerzeichen zusammenfassen, klein, Umlaute und Akzente auf den Grundbuchstaben, ß → ss. */
export function normalisiere(text: string): string {
  const gemerkt = normalCache.get(text);
  if (gemerkt !== undefined) return gemerkt;
  const ergebnis = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ßæœøłđ]/g, (z) => ERSATZ[z] ?? z)
    .replace(/\s+/g, ' ')
    .trim();
  if (normalCache.size >= CACHE_GRENZE) normalCache.clear();
  normalCache.set(text, ergebnis);
  return ergebnis;
}

/** Punkte eines Eintrags nach seinem Alter: 0–30 Tage 8, 31–90 Tage 4, 91–365 Tage 2, älter 1. Zukunft zählt wie heute. */
export function punkteFuerDatum(datum: Datum, heute: Datum): number {
  const alter = Math.max(0, tageZwischen(datum, heute));
  if (alter <= 30) return 8;
  if (alter <= 90) return 4;
  if (alter <= 365) return 2;
  return 1;
}

/** Alter in Tagen; Zukunft = 0. */
function alterInTagen(datum: Datum, heute: Datum): number {
  return Math.max(0, tageZwischen(datum, heute));
}

/** Grundmenge: nicht gelöscht, von Hand, per Foto oder nachgetragen. */
function inGrundmenge(x: Eintrag): boolean {
  return !x.geloescht && (x.quelle === 'hand' || x.quelle === 'foto' || x.quelle === 'nachtrag');
}

/** Wahr, wenn `a` jünger ist als `b` (nach `datum`, dann `erfasst_am`). */
function istJuenger(a: Eintrag, b: Eintrag): boolean {
  if (a.datum !== b.datum) return a.datum > b.datum;
  return a.erfasst_am > b.erfasst_am;
}

/** Sortiert eine Kopie vom jüngsten zum ältesten Eintrag. */
function neuesteZuerst(liste: readonly Eintrag[]): Eintrag[] {
  return [...liste].sort((a, b) => (istJuenger(a, b) ? -1 : istJuenger(b, a) ? 1 : 0));
}

/**
 * Trefferstufe: 1 = der Text beginnt mit dem Anfang, 2 = ein späteres Wort beginnt damit, 0 = kein Treffer.
 * Beide Werte sind schon normalisiert; ein leerer Anfang trifft alles mit Stufe 1.
 */
function trefferstufe(text: string, anfang: string): 0 | 1 | 2 {
  if (anfang === '' || text.startsWith(anfang)) return 1;
  let pos = text.indexOf(anfang, 1);
  while (pos > 0) {
    if (!istWortzeichen(text.charCodeAt(pos - 1))) return 2;
    pos = text.indexOf(anfang, pos + 1);
  }
  return 0;
}

/** Buchstabe oder Ziffer (nach `normalisiere` nur noch Kleinbuchstaben). */
function istWortzeichen(code: number): boolean {
  return (code >= 97 && code <= 122) || (code >= 48 && code <= 57) || code > 127;
}

/** Ein Vorschlag während der Rechnung: alle Einträge mit demselben normalisierten Text. */
interface Gruppe {
  schluessel: string;
  /** Anzeige: Schreibweise des jüngsten Eintrags. */
  text: string;
  juengster: Eintrag;
  punkte: number;
  eintraege: Eintrag[];
}

interface Rangiert extends Gruppe {
  stufe: number;
}

/** Rangfolge: Trefferstufe, Punkte absteigend, jüngstes Datum absteigend, Text aufsteigend. */
function vergleicheRang(a: Rangiert, b: Rangiert): number {
  if (a.stufe !== b.stufe) return a.stufe - b.stufe;
  if (a.punkte !== b.punkte) return b.punkte - a.punkte;
  if (a.juengster.datum !== b.juengster.datum) return a.juengster.datum > b.juengster.datum ? -1 : 1;
  if (a.schluessel !== b.schluessel) return a.schluessel < b.schluessel ? -1 : 1;
  return a.text < b.text ? -1 : a.text > b.text ? 1 : 0;
}

/** Fasst Einträge nach einem Textfeld zusammen (leere Texte fallen weg). */
function gruppiere(eintraege: readonly Eintrag[], feld: (x: Eintrag) => string, heute: Datum): Map<string, Gruppe> {
  const gruppen = new Map<string, Gruppe>();
  for (const x of eintraege) {
    const roh = feld(x);
    const schluessel = normalisiere(roh);
    if (schluessel === '') continue;
    const punkte = punkteFuerDatum(x.datum, heute);
    const g = gruppen.get(schluessel);
    if (g === undefined) {
      gruppen.set(schluessel, { schluessel, text: roh.trim(), juengster: x, punkte, eintraege: [x] });
    } else {
      g.punkte += punkte;
      g.eintraege.push(x);
      if (istJuenger(x, g.juengster)) {
        g.juengster = x;
        g.text = roh.trim();
      }
    }
  }
  return gruppen;
}

/** Gruppen mit Treffer zum Anfang, nach der Rangfolge sortiert. */
function rangiere(gruppen: Iterable<Gruppe>, anfang: string): Rangiert[] {
  const a = normalisiere(anfang);
  const treffer: Rangiert[] = [];
  for (const g of gruppen) {
    const stufe = trefferstufe(g.schluessel, a);
    if (stufe > 0) treffer.push({ ...g, stufe });
  }
  return treffer.sort(vergleicheRang);
}

/**
 * „Oft derselbe Betrag“: Haben von den letzten 5 Einträgen mindestens 3 denselben Betrag, gilt er als üblich.
 * Gutschriften (Betrag ≤ 0) gelten nie als üblich.
 */
function ueblicherBetrag(eintraege: readonly Eintrag[]): number | null {
  const letzte = neuesteZuerst(eintraege).slice(0, 5);
  const zaehler = new Map<number, number>();
  for (const x of letzte) {
    const n = (zaehler.get(x.betrag_cent) ?? 0) + 1;
    zaehler.set(x.betrag_cent, n);
    if (n >= 3) return x.betrag_cent > 0 ? x.betrag_cent : null;
  }
  return null;
}

function istAbgeschaltet(liste: readonly { id: string; aktiv: boolean }[] | undefined, id: string): boolean {
  return liste?.some((s) => s.id === id && !s.aktiv) ?? false;
}

/** Teilung eines Eintrags für die Vorbelegung; fester Betrag wird zu `V 1:1`. */
function teilungVon(x: Eintrag): Pick<Vorbelegung, 'teil_art' | 'teil_a' | 'teil_b'> {
  if (x.teil_art === 'B') return { teil_art: 'V', teil_a: 1, teil_b: 1 };
  return { teil_art: 'V', teil_a: x.teil_a, teil_b: x.teil_b };
}

// ───────────────────────── Händler ─────────────────────────

/** Höchstens 5. */
export function haendlerVorschlaege(
  eintraege: readonly Eintrag[],
  anfang: string,
  heute: Datum,
  opt?: { kategorie_id?: string; stamm?: Stammdaten },
): HaendlerVorschlag[] {
  const grundmenge = eintraege.filter(inGrundmenge);
  const kategorie = opt?.kategorie_id;
  const auswahl = kategorie ? grundmenge.filter((x) => x.kategorie_id === kategorie) : grundmenge;
  const besten = rangiere(gruppiere(auswahl, (x) => x.haendler, heute).values(), anfang).slice(0, HOECHSTENS_HAENDLER);
  if (besten.length === 0) return [];

  // Für die Vorbelegung zählen alle Einträge des Händlers, nicht nur die der gewählten Kategorie.
  const alleJeHaendler = kategorie ? gruppiere(grundmenge, (x) => x.haendler, heute) : null;
  return besten.map((g) => ({
    haendler: g.text,
    punkte: g.punkte,
    vorbelegung: vorbelegungAusEintraegen(alleJeHaendler?.get(g.schluessel)?.eintraege ?? g.eintraege, opt?.stamm),
  }));
}

/** Vorbelegung aus der Gewohnheit eines Händlers. Unbekannter Händler: alle Felder `null`. */
export function vorbelegungFuerHaendler(
  eintraege: readonly Eintrag[],
  haendler: string,
  _heute: Datum,
  stamm?: Stammdaten,
): Vorbelegung {
  const schluessel = normalisiere(haendler);
  if (schluessel === '') return { ...LEERE_VORBELEGUNG };
  const eigene = eintraege.filter((x) => inGrundmenge(x) && normalisiere(x.haendler) === schluessel);
  return vorbelegungAusEintraegen(eigene, stamm);
}

/** Vorbelegung aus den Einträgen eines Händlers (schon auf die Grundmenge beschränkt). */
function vorbelegungAusEintraegen(eigene: readonly Eintrag[], stamm: Stammdaten | undefined): Vorbelegung {
  if (eigene.length === 0) return { ...LEERE_VORBELEGUNG };
  const sortiert = neuesteZuerst(eigene);

  // Häufigste Kategorie unter den letzten 10; bei Gleichstand die, die zuletzt vorkam.
  const zaehler = new Map<string, number>();
  for (const x of sortiert.slice(0, LETZTE_FUER_KATEGORIE)) zaehler.set(x.kategorie_id, (zaehler.get(x.kategorie_id) ?? 0) + 1);
  let kategorie = '';
  let meiste = 0;
  for (const [id, n] of zaehler) {
    // Die Map behält die Reihenfolge des ersten Auftretens, also vom jüngsten Eintrag her: Bei Gleichstand bleibt die jüngere.
    if (n > meiste) {
      kategorie = id;
      meiste = n;
    }
  }

  const mitKategorie = sortiert.find((x) => x.kategorie_id === kategorie) ?? sortiert[0]!;
  const juengster = sortiert[0]!;
  return {
    kategorie_id: istAbgeschaltet(stamm?.kategorien, kategorie) ? null : kategorie,
    ...teilungVon(mitKategorie),
    zahlungsart_id: istAbgeschaltet(stamm?.zahlungsarten, juengster.zahlungsart_id) ? null : juengster.zahlungsart_id,
    betrag_cent: ueblicherBetrag(sortiert),
  };
}

// ───────────────────────── Notiz und Anlass ─────────────────────────

/** Höchstens 5. */
export function notizVorschlaege(
  eintraege: readonly Eintrag[],
  anfang: string,
  heute: Datum,
  opt?: { haendler?: string; kategorie_id?: string },
): string[] {
  const grundmenge = eintraege.filter(inGrundmenge);
  if (normalisiere(anfang) !== '') {
    return rangiere(gruppiere(grundmenge, (x) => x.notiz, heute).values(), anfang)
      .slice(0, HOECHSTENS_NOTIZEN)
      .map((g) => g.text);
  }

  // Leerer Anfang: nur mit Händler oder Kategorie; die Notizen des Händlers gehen vor denen der Kategorie.
  const haendler = normalisiere(opt?.haendler ?? '');
  const kategorie = opt?.kategorie_id ?? '';
  const ergebnis: string[] = [];
  const gesehen = new Set<string>();
  const fuelle = (auswahl: readonly Eintrag[]) => {
    for (const g of rangiere(gruppiere(auswahl, (x) => x.notiz, heute).values(), '')) {
      if (ergebnis.length >= HOECHSTENS_NOTIZEN) return;
      if (gesehen.has(g.schluessel)) continue;
      gesehen.add(g.schluessel);
      ergebnis.push(g.text);
    }
  };
  if (haendler !== '') fuelle(grundmenge.filter((x) => normalisiere(x.haendler) === haendler));
  if (kategorie !== '') fuelle(grundmenge.filter((x) => x.kategorie_id === kategorie));
  return ergebnis;
}

/** Höchstens 5. Leerer Anfang: die Anlässe der letzten 30 Tage zuerst. */
export function anlassVorschlaege(eintraege: readonly Eintrag[], anfang: string, heute: Datum): string[] {
  const grundmenge = eintraege.filter(inGrundmenge);
  const rangiert = rangiere(gruppiere(grundmenge, (x) => x.anlass, heute).values(), anfang);
  if (normalisiere(anfang) === '') {
    const kuerzlich = (g: Gruppe) => alterInTagen(g.juengster.datum, heute) <= TAGE_ANLASS_ZUERST;
    rangiert.sort((a, b) => Number(kuerzlich(b)) - Number(kuerzlich(a)) || vergleicheRang(a, b));
  }
  return rangiert.slice(0, HOECHSTENS_ANLAESSE).map((g) => g.text);
}

// ───────────────────────── Betrag ─────────────────────────

/** Höchstens 3, in Cent. Beträge, die beim Händler (sonst in der Kategorie) im letzten Jahr mindestens zweimal vorkamen. */
export function betragVorschlaege(
  eintraege: readonly Eintrag[],
  getippt: string,
  heute: Datum,
  opt?: { haendler?: string; kategorie_id?: string },
): number[] {
  const haendler = normalisiere(opt?.haendler ?? '');
  const kategorie = opt?.kategorie_id ?? '';
  if (haendler === '' && kategorie === '') return [];
  const passt =
    haendler !== '' ? (x: Eintrag) => normalisiere(x.haendler) === haendler : (x: Eintrag) => x.kategorie_id === kategorie;

  const auswahl = eintraege.filter(
    (x) => inGrundmenge(x) && x.betrag_cent > 0 && alterInTagen(x.datum, heute) <= TAGE_BETRAEGE && passt(x),
  );
  const filter = getippt.trim();
  return [...gruppiere(auswahl, (x) => eingabeAusBetrag(x.betrag_cent), heute).values()]
    .filter((g) => g.eintraege.length >= 2 && g.text.startsWith(filter))
    .map((g): Rangiert => ({ ...g, stufe: 1 }))
    .sort(vergleicheRang)
    .slice(0, HOECHSTENS_BETRAEGE)
    .map((g) => g.juengster.betrag_cent);
}

// ───────────────────────── Schnellvorlagen ─────────────────────────

/**
 * Höchstens 4. Häufigste Kombinationen aus Händler, Kategorie, Teilung und Zahlungsart der letzten 180 Tage,
 * die `person` selbst erfasst und selbst bezahlt hat; je Kombination mindestens 3 Einträge, je Händler höchstens 2.
 */
export function schnellvorlagen(eintraege: readonly Eintrag[], person: Person, heute: Datum, stamm?: Stammdaten): Schnellvorlage[] {
  const auswahl = eintraege.filter(
    (x) =>
      inGrundmenge(x) &&
      x.erfasst_von === person &&
      x.bezahlt_von === person &&
      normalisiere(x.haendler) !== '' &&
      alterInTagen(x.datum, heute) <= TAGE_VORLAGEN,
  );

  const kombination = (x: Eintrag) => {
    const t = teilungVon(x);
    return `${normalisiere(x.haendler)}|${x.kategorie_id}|${t.teil_art}:${t.teil_a}:${t.teil_b}|${x.zahlungsart_id}`;
  };
  const gruppen = new Map<string, Gruppe>();
  for (const x of auswahl) {
    const schluessel = kombination(x);
    const punkte = punkteFuerDatum(x.datum, heute);
    const g = gruppen.get(schluessel);
    if (g === undefined) gruppen.set(schluessel, { schluessel, text: x.haendler.trim(), juengster: x, punkte, eintraege: [x] });
    else {
      g.punkte += punkte;
      g.eintraege.push(x);
      if (istJuenger(x, g.juengster)) {
        g.juengster = x;
        g.text = x.haendler.trim();
      }
    }
  }

  // Rangfolge nach Punkten, dann jüngstem Datum, dann Händler (normalisiert), dann Schlüssel.
  const rangiert = [...gruppen.values()]
    .filter((g) => g.eintraege.length >= MINDESTENS_JE_VORLAGE)
    .map((g): Rangiert => ({ ...g, stufe: 1 }))
    .sort(vergleicheRang);

  const gewaehlt: Rangiert[] = [];
  const jeHaendler = new Map<string, number>();
  for (const g of rangiert) {
    if (gewaehlt.length >= HOECHSTENS_VORLAGEN) break;
    const h = normalisiere(g.juengster.haendler);
    const n = jeHaendler.get(h) ?? 0;
    if (n >= VORLAGEN_JE_HAENDLER) continue;
    jeHaendler.set(h, n + 1);
    gewaehlt.push(g);
  }

  const kategorieName = (id: string) => stamm?.kategorien?.find((k) => k.id === id)?.name ?? id;
  const zahlungsartName = (id: string) => stamm?.zahlungsarten?.find((z) => z.id === id)?.name ?? id;

  return gewaehlt.map((g) => {
    const x = g.juengster;
    const h = normalisiere(x.haendler);
    const geschwister = gewaehlt.filter((o) => o !== g && normalisiere(o.juengster.haendler) === h);
    let text = g.text;
    if (geschwister.length > 0) {
      text += `, ${kategorieName(x.kategorie_id)}`;
      // Gleiche Kategorie: erst die Zahlungsart unterscheidet die Vorlagen.
      if (geschwister.some((o) => o.juengster.kategorie_id === x.kategorie_id)) text += `, ${zahlungsartName(x.zahlungsart_id)}`;
    }
    return {
      schluessel: g.schluessel,
      haendler: g.text,
      text,
      vorbelegung: {
        kategorie_id: istAbgeschaltet(stamm?.kategorien, x.kategorie_id) ? null : x.kategorie_id,
        ...teilungVon(x),
        zahlungsart_id: istAbgeschaltet(stamm?.zahlungsarten, x.zahlungsart_id) ? null : x.zahlungsart_id,
        betrag_cent: ueblicherBetrag(g.eintraege),
      },
    };
  });
}
