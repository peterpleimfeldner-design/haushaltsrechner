/**
 * Erfundene Beispieldaten der Vorführung (Teil 3, 3.11). Welle 2, Agent 2G.
 *
 * Etwa drei Monate eines Haushalts zu zweit, berechnet aus dem heutigen Datum: eine feste Liste von Mustern
 * mit Abstand in Tagen, kein Zufall. Gleiches Datum ergibt gleiche Daten. Gerechnet wird mit der gemeinsamen
 * Logik aus `shared/` (Anteile, Abrechnung, Termine). Die Daten sind unabhängig von `testdaten/`.
 */
import { berechneAbrechnung } from '@haushalt/shared/abrechnung';
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import type { Bestand } from '@haushalt/shared/bestand';
import { letzterTagImMonat, plusTage } from '@haushalt/shared/datum';
import {
  EINSTELLUNGEN_STANDARD,
  START_KATEGORIEN,
  START_ZAHLUNGSARTEN,
  type Abrechnung,
  type Anlass,
  type Datum,
  type Eintrag,
  type Filter,
  type GespeicherterFilter,
  type Namen,
  type Person,
  type Vorlage,
} from '@haushalt/shared/typen';
import { faelligeTermine, naechsteFaelligkeit } from '@haushalt/shared/wiederkehrend';

/** Namen, wenn niemand angemeldet ist (Tour vor der ersten Anmeldung). */
export const NAMEN_OHNE_ANMELDUNG: Namen = { A: 'Max', B: 'Anna' };

/** Was die gespielte Belegauslesung aus dem gezeichneten Beispielbon „liest“. */
export const BEISPIELBON = { haendler: 'Billa', betrag_cent: 2345, kategorie_id: 'lebensmittel' } as const;

/** Betrag für den Tour-Schritt „Schon erfasst?“ (64,37 €, steht genau einmal offen im Buch). */
export const PRUEF_BETRAG_CENT = 6437;

/** Feste Zahl der Beispiel-Einträge (57 aus Mustern, 3 wiederkehrende Stromrechnungen). */
export const ANZAHL_BEISPIEL_EINTRAEGE = 60;

/** Name des Anlasses in den Beispieldaten. */
export const BEISPIEL_ANLASS = 'Wochenende Salzkammergut';

/** Feste IDs. Eigenes Präfix, damit sie nie mit IDs aus Tests oder echten Geräten zusammenfallen. */
const ID_PRAEFIX = 'd0f0e000-0000-4000-8000-';
const ID_ABRECHNUNG = `${ID_PRAEFIX}a00000000001`;
const ID_ANLASS = `${ID_PRAEFIX}b00000000001`;
const ID_STROM = `${ID_PRAEFIX}c00000000001`;

/** `andere` = die Person, die gerade nicht angemeldet ist (für das Duplikat-Gegenstück). */
type Wer = Person | 'andere';

interface Muster {
  /** Tage vor heute. */
  tage: number;
  betrag: number;
  haendler: string;
  kategorie: string;
  von: Wer;
  teil?: [number, number];
  zahlung?: 'konto' | 'bar' | 'pluxee';
  anlass?: boolean;
  notiz?: string;
}

/**
 * Die Muster. Jeder Betrag kommt nur einmal vor, damit ohne Absicht kein „Vielleicht doppelt“ entsteht.
 * Ausnahme mit Absicht: Billa 23,45 € vor zwei Tagen ist das Gegenstück zum Beispielbon.
 */
const MUSTER: readonly Muster[] = [
  { tage: 1, betrag: 4218, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 2, betrag: BEISPIELBON.betrag_cent, haendler: BEISPIELBON.haendler, kategorie: 'lebensmittel', von: 'andere' },
  { tage: 3, betrag: 1290, haendler: 'Bäckerei Hofbauer', kategorie: 'lebensmittel', von: 'B', zahlung: 'bar' },
  { tage: 4, betrag: 3675, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 5, betrag: 1899, haendler: 'dm', kategorie: 'drogerie', von: 'B', zahlung: 'pluxee' },
  { tage: 6, betrag: PRUEF_BETRAG_CENT, haendler: 'Hofer', kategorie: 'lebensmittel', von: 'A', notiz: 'Großeinkauf' },
  { tage: 7, betrag: 5540, haendler: 'OMV', kategorie: 'tanken', von: 'A' },
  { tage: 8, betrag: 3120, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 10, betrag: 4680, haendler: 'Gasthaus Hirsch', kategorie: 'restaurant', von: 'B' },
  { tage: 11, betrag: 2790, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 12, betrag: 1475, haendler: 'Apotheke', kategorie: 'apotheke', von: 'A', teil: [1, 0], notiz: 'Nur für mich' },
  { tage: 13, betrag: 2260, haendler: 'Hofer', kategorie: 'lebensmittel', von: 'B', zahlung: 'pluxee' },
  { tage: 14, betrag: 8935, haendler: 'Bauhaus', kategorie: 'haushalt', von: 'A', notiz: 'Glühbirnen, Silikon' },
  { tage: 15, betrag: 3850, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 17, betrag: 980, haendler: 'Bäckerei Hofbauer', kategorie: 'lebensmittel', von: 'B', zahlung: 'bar' },
  { tage: 18, betrag: 5210, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 19, betrag: 2412, haendler: 'dm', kategorie: 'drogerie', von: 'A' },
  { tage: 21, betrag: 6105, haendler: 'OMV', kategorie: 'tanken', von: 'B' },
  { tage: 22, betrag: 4490, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 24, betrag: 3385, haendler: 'Hofer', kategorie: 'lebensmittel', von: 'B', zahlung: 'pluxee' },
  { tage: 25, betrag: 1150, haendler: 'Bäckerei Hofbauer', kategorie: 'lebensmittel', von: 'A', zahlung: 'bar' },
  { tage: 26, betrag: 2975, haendler: 'Lagerhaus', kategorie: 'garten', von: 'A', teil: [2, 1], notiz: 'Blumenerde' },
  { tage: 28, betrag: 5730, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 29, betrag: 4125, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 31, betrag: 7260, haendler: 'Gasthaus Hirsch', kategorie: 'restaurant', von: 'A' },
  { tage: 33, betrag: 2640, haendler: 'Hofer', kategorie: 'lebensmittel', von: 'B', zahlung: 'pluxee' },
  { tage: 34, betrag: 1745, haendler: 'dm', kategorie: 'drogerie', von: 'B', zahlung: 'pluxee' },
  { tage: 36, betrag: 3995, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 37, betrag: 5890, haendler: 'OMV', kategorie: 'tanken', von: 'A' },
  { tage: 39, betrag: 1320, haendler: 'Bäckerei Hofbauer', kategorie: 'lebensmittel', von: 'B', zahlung: 'bar' },
  { tage: 40, betrag: 4815, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 42, betrag: 12990, haendler: 'Bauhaus', kategorie: 'haushalt', von: 'B', notiz: 'Duschvorhang, Regal' },
  { tage: 44, betrag: 3540, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 45, betrag: 2885, haendler: 'Hofer', kategorie: 'lebensmittel', von: 'B', zahlung: 'pluxee' },
  { tage: 47, betrag: 2150, haendler: 'Apotheke', kategorie: 'apotheke', von: 'B' },
  { tage: 48, betrag: 4370, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 50, betrag: 31800, haendler: 'Hotel Seeblick', kategorie: 'urlaub', von: 'A', anlass: true, notiz: 'Zwei Nächte' },
  { tage: 51, betrag: 6840, haendler: 'Gasthaus am See', kategorie: 'restaurant', von: 'B', anlass: true },
  { tage: 51, betrag: 5960, haendler: 'OMV', kategorie: 'tanken', von: 'A', anlass: true },
  { tage: 52, betrag: 1260, haendler: 'Café am Markt', kategorie: 'restaurant', von: 'B', zahlung: 'bar', anlass: true },
  { tage: 54, betrag: 4255, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 55, betrag: 3110, haendler: 'Hofer', kategorie: 'lebensmittel', von: 'B', zahlung: 'pluxee' },
  { tage: 57, betrag: 1080, haendler: 'Bäckerei Hofbauer', kategorie: 'lebensmittel', von: 'A', zahlung: 'bar' },
  { tage: 58, betrag: 5675, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 60, betrag: 2295, haendler: 'dm', kategorie: 'drogerie', von: 'A' },
  { tage: 62, betrag: 3870, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 63, betrag: 6240, haendler: 'OMV', kategorie: 'tanken', von: 'B' },
  { tage: 65, betrag: 2715, haendler: 'Hofer', kategorie: 'lebensmittel', von: 'B', zahlung: 'pluxee' },
  { tage: 66, betrag: 4590, haendler: 'Gasthaus Hirsch', kategorie: 'restaurant', von: 'A' },
  { tage: 68, betrag: 4945, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 70, betrag: 3330, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 72, betrag: 1410, haendler: 'Bäckerei Hofbauer', kategorie: 'lebensmittel', von: 'B', zahlung: 'bar' },
  { tage: 73, betrag: 1965, haendler: 'Lagerhaus', kategorie: 'garten', von: 'B', notiz: 'Vogelfutter' },
  { tage: 75, betrag: 2840, haendler: 'Hofer', kategorie: 'lebensmittel', von: 'B', zahlung: 'pluxee' },
  { tage: 77, betrag: 4060, haendler: 'Billa', kategorie: 'lebensmittel', von: 'A' },
  { tage: 79, betrag: 3255, haendler: 'Spar', kategorie: 'lebensmittel', von: 'B' },
  { tage: 82, betrag: 5115, haendler: 'OMV', kategorie: 'tanken', von: 'A' },
];

/** Stromrechnung, monatlich am 5., je zur Hälfte, zahlt A. */
const STROM = { haendler: 'Energie AG', betrag_cent: 8900, tag_im_monat: 5 } as const;

const zweistellig = (n: number) => String(n).padStart(2, '0');

/** Zeitpunkt am Abend des Belegtags (UTC), Minuten je Eintrag verschieden, aber fest. */
function erfasstAm(datum: Datum, nr: number): string {
  return `${datum}T${zweistellig(8 + (nr % 10))}:${zweistellig((nr * 7) % 60)}:00Z`;
}

function filterDefinition(teil: Partial<Filter>): string {
  const leer: Filter = {
    zeitraum: { art: 'relativ', was: 'dieses_jahr' },
    kategorien: [],
    bezahlt_von: null,
    zahlungsarten: [],
    haendler: [],
    anlaesse: [],
    text: '',
    status: 'alle',
    betrag_von_cent: null,
    betrag_bis_cent: null,
    erfasst_von: null,
    nur_mit_foto: false,
    geloeschte_zeigen: false,
  };
  return JSON.stringify({ ...leer, ...teil });
}

/** Stichtag der früheren Abrechnung: Monatsende des Monats, in dem `heute − 45 Tage` liegt. */
function stichtag(heute: Datum): Datum {
  const tag = plusTage(heute, -45);
  const jahr = Number(tag.slice(0, 4));
  const monat = Number(tag.slice(5, 7));
  return `${tag.slice(0, 8)}${zweistellig(letzterTagImMonat(jahr, monat))}`;
}

export interface BeispielOptionen {
  namen: Namen;
  person: Person;
}

/** Der ganze Bestand der Vorführung zum Tag `heute`. Alle Zeilen haben `rev = 1`. */
export function beispielBestand(heute: Datum, opt: BeispielOptionen): Bestand {
  const rev = 1;
  const anfang = plusTage(heute, -90);
  const stammZeit = `${anfang}T08:00:00Z`;
  const andere: Person = opt.person === 'A' ? 'B' : 'A';

  const eintraege: Eintrag[] = MUSTER.map((m, i) => {
    const datum = plusTage(heute, -m.tage);
    const von: Person = m.von === 'andere' ? andere : m.von;
    const [teil_a, teil_b] = m.teil ?? [1, 1];
    const anteile = berechneAnteile(m.betrag, von, 'V', teil_a, teil_b);
    const zeit = erfasstAm(datum, i);
    return {
      id: `${ID_PRAEFIX}${String(i + 1).padStart(12, '0')}`,
      datum,
      betrag_cent: m.betrag,
      haendler: m.haendler,
      kategorie_id: m.kategorie,
      bezahlt_von: von,
      teil_art: 'V',
      teil_a,
      teil_b,
      zahlungsart_id: m.zahlung ?? 'konto',
      anlass: m.anlass ? BEISPIEL_ANLASS : '',
      notiz: m.notiz ?? '',
      beleg_datei_id: '',
      quelle: 'hand',
      kein_duplikat: false,
      anteil_a_cent: anteile.a,
      anteil_b_cent: anteile.b,
      wiederkehrend_id: '',
      korrektur_zu: '',
      abrechnung_id: '',
      geloescht: false,
      erfasst_von: von,
      erfasst_am: zeit,
      geaendert_von: von,
      geaendert_am: zeit,
      version: 1,
      rev,
    };
  });

  // Wiederkehrende Stromrechnung: genau die letzten drei Fälligkeiten bis heute.
  const probe = { intervall_monate: 1 as const, tag_im_monat: STROM.tag_im_monat, start_datum: plusTage(heute, -130), ende_datum: '' as const };
  const termine = faelligeTermine(probe, heute).slice(-3);
  const vorlageOhneFaelligkeit = { ...probe, start_datum: termine[0]! };
  const vorlage: Vorlage = {
    id: ID_STROM,
    haendler: STROM.haendler,
    betrag_cent: STROM.betrag_cent,
    kategorie_id: 'strom',
    bezahlt_von: 'A',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    intervall_monate: 1,
    tag_im_monat: STROM.tag_im_monat,
    start_datum: termine[0]!,
    ende_datum: '',
    aktiv: true,
    notiz: 'Abschlag',
    naechste_faelligkeit: naechsteFaelligkeit(vorlageOhneFaelligkeit, termine[termine.length - 1]!),
    geaendert_von: 'A',
    geaendert_am: stammZeit,
    version: 1,
    rev,
  };
  const stromAnteile = berechneAnteile(STROM.betrag_cent, 'A', 'V', 1, 1);
  for (const datum of termine) {
    const zeit = `${datum}T06:00:00Z`;
    eintraege.push({
      id: `w-${ID_STROM}-${datum}`,
      datum,
      betrag_cent: STROM.betrag_cent,
      haendler: STROM.haendler,
      kategorie_id: 'strom',
      bezahlt_von: 'A',
      teil_art: 'V',
      teil_a: 1,
      teil_b: 1,
      zahlungsart_id: 'konto',
      anlass: '',
      notiz: 'Abschlag',
      beleg_datei_id: '',
      quelle: 'wiederkehrend',
      kein_duplikat: true,
      anteil_a_cent: stromAnteile.a,
      anteil_b_cent: stromAnteile.b,
      wiederkehrend_id: ID_STROM,
      korrektur_zu: '',
      abrechnung_id: '',
      geloescht: false,
      erfasst_von: 'A',
      erfasst_am: zeit,
      geaendert_von: 'A',
      geaendert_am: zeit,
      version: 1,
      rev,
    });
  }
  eintraege.sort((x, y) => (x.datum < y.datum ? -1 : x.datum > y.datum ? 1 : x.id < y.id ? -1 : 1));

  // Frühere Abrechnung über alles bis zum Stichtag, gerechnet mit der gemeinsamen Logik.
  const bis = stichtag(heute);
  const zahlen = berechneAbrechnung(eintraege, bis);
  const ausgeglichen = plusTage(bis, 3);
  const abrechnung: Abrechnung = {
    id: ID_ABRECHNUNG,
    von_datum: zahlen.von_datum ?? bis,
    bis_datum: bis,
    anzahl: zahlen.anzahl,
    summe_cent: zahlen.summe_cent,
    bezahlt_a_cent: zahlen.bezahlt_a_cent,
    bezahlt_b_cent: zahlen.bezahlt_b_cent,
    anteil_a_cent: zahlen.anteil_a_cent,
    anteil_b_cent: zahlen.anteil_b_cent,
    saldo_cent: zahlen.saldo_cent,
    abgeschlossen_von: 'A',
    abgeschlossen_am: `${plusTage(bis, 1)}T17:30:00Z`,
    ausgeglichen_am: ausgeglichen <= heute ? ausgeglichen : '',
    status: 'abgeschlossen',
    rev,
  };
  const abgerechnet = new Set(zahlen.ids);
  for (const e of eintraege) if (abgerechnet.has(e.id)) e.abrechnung_id = ID_ABRECHNUNG;

  const anlassTage = MUSTER.filter((m) => m.anlass).map((m) => m.tage);
  const anlass: Anlass = {
    id: ID_ANLASS,
    name: BEISPIEL_ANLASS,
    von_datum: plusTage(heute, -Math.max(...anlassTage)),
    bis_datum: plusTage(heute, -Math.min(...anlassTage)),
    vorschlagen: false,
    abgeschlossen: true,
    geloescht: false,
    geaendert_von: 'B',
    geaendert_am: stammZeit,
    rev,
  };

  const filter: GespeicherterFilter[] = [
    { id: 'f-monat', name: 'Dieser Monat', definition: filterDefinition({ zeitraum: { art: 'relativ', was: 'dieser_monat' } }), ansicht: 'ueberblick' },
    { id: 'f-lebensmittel-jahr', name: 'Lebensmittel dieses Jahr', definition: filterDefinition({ kategorien: ['lebensmittel'] }), ansicht: 'verlauf' },
    { id: 'f-pluxee-jahr', name: 'Mit Pluxee bezahlt, dieses Jahr', definition: filterDefinition({ zahlungsarten: ['pluxee'] }), ansicht: 'liste' },
  ].map((f, i) => ({ ...f, reihenfolge: i + 1, geloescht: false, geaendert_von: 'A', geaendert_am: stammZeit, rev }));

  // Budgets aus den Beispieldaten: etwas über dem Monatsschnitt, auf 50 € gerundet (zeigt Balken und Hinweise).
  const monate = [...new Set(eintraege.map((e) => e.datum.slice(0, 7)))].sort();
  const schnitt = (nur?: string) =>
    eintraege.filter((e) => !nur || e.kategorie_id === nur).reduce((s, e) => s + e.betrag_cent, 0) / Math.max(1, monate.length);
  const aufrunden = (cent: number) => Math.max(5000, Math.ceil((cent * 1.15) / 5000) * 5000);
  const budgets = [
    { kategorie_id: '*', monat_cent: aufrunden(schnitt()) },
    { kategorie_id: 'lebensmittel', monat_cent: aufrunden(schnitt('lebensmittel')) },
  ].map((b) => ({ ...b, ab_monat: monate[0]!, geaendert_von: 'A' as const, geaendert_am: stammZeit, rev }));

  return {
    eintraege,
    kategorien: START_KATEGORIEN.map((k, i) => ({ ...k, reihenfolge: i + 1, aktiv: true, geaendert_am: stammZeit, rev })),
    zahlungsarten: START_ZAHLUNGSARTEN.map((z, i) => ({ ...z, reihenfolge: i + 1, aktiv: true, geaendert_am: stammZeit, rev })),
    filter,
    abrechnungen: [abrechnung],
    pruefstand: [
      { person: 'A', geprueft_bis: bis, geaendert_von: 'A', geaendert_am: abrechnung.abgeschlossen_am, rev },
      { person: 'B', geprueft_bis: bis, geaendert_von: 'B', geaendert_am: abrechnung.abgeschlossen_am, rev },
    ],
    wiederkehrend: [vorlage],
    // In der Vorführung ist alles eingeschaltet, damit man jede Funktion ansehen kann.
    einstellungen: { ...EINSTELLUNGEN_STANDARD, funktion_budget: 'an', richtwerte: 'an' },
    budgets,
    anlaesse: [anlass],
    abzeichen: [],
    wuensche: [],
    namen: { ...opt.namen },
    person: opt.person,
  };
}
