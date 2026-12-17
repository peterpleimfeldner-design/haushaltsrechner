/**
 * Generator der erfundenen Testdaten (Teil 4, 4.1 und 4.2).
 *
 * Zufallsteil mit mulberry32: Startwert 20261217 für Juni bis November 2026, 20251217 für 2025.
 * Dazu die festen Sonderfälle s01 bis s30. Ergebnis: die Dateien in `testdaten/erzeugt/`.
 * Neu schreiben: `TESTDATEN_SCHREIBEN=1 npx vitest run --project testdaten`.
 */
import type { Eintrag, Person, TeilArt } from '@haushalt/shared/typen';
import { baueEintrag, type EintragRoh } from './eintrag';
import { erwartet } from './erwartet';
import { sonderfallEintraege, SONDERFAELLE } from './sonderfaelle';
import * as stamm from './stammdaten';
import { mulberry32, type Zufall } from './zufall';
import { abgeschlossen, plusTage, tagNr, tageImMonat } from './zweitrechnung';

export const STARTWERT_2026 = 20261217;
export const STARTWERT_2025 = 20251217;
/** Feste Uhr aller Tests. */
export const JETZT = '2026-12-01T08:00:00Z';
export const HEUTE = '2026-12-01';

interface Haendlerzeile {
  kategorie_id: string;
  haendler: readonly string[];
  /** Anzahl je Monat (von, bis) abhängig vom Monat 1–12. */
  anzahl: (monat: number) => [number, number];
  /** Betrag in Cent, von–bis. */
  betrag: [number, number];
}

const RESTAURANTS = ['Gasthaus Zur Linde', 'Pizzeria Bella Vista', 'Café am Platz'] as const;

/**
 * Händler und Häufigkeit je Monat (Tabelle in Teil 4, 4.2).
 * Abweichung: Gärtnerei Öhlinger fehlt im Zufallsteil, damit die Summe aus s30 (55,20 €) fest bleibt.
 * Die Energie AG kommt 2026 aus der Vorlage (s19) und steht deshalb nicht hier.
 */
const HAENDLER: readonly Haendlerzeile[] = [
  { kategorie_id: 'lebensmittel', haendler: ['Billa'], anzahl: () => [8, 10], betrag: [800, 9500] },
  { kategorie_id: 'lebensmittel', haendler: ['Spar'], anzahl: () => [5, 7], betrag: [600, 8000] },
  { kategorie_id: 'lebensmittel', haendler: ['Hofer'], anzahl: () => [4, 5], betrag: [1500, 12000] },
  { kategorie_id: 'lebensmittel', haendler: ['Bäckerei Hofmann'], anzahl: () => [2, 4], betrag: [250, 1400] },
  { kategorie_id: 'drogerie', haendler: ['dm'], anzahl: () => [2, 3], betrag: [500, 4500] },
  { kategorie_id: 'drogerie', haendler: ['BIPA'], anzahl: () => [1, 2], betrag: [400, 3500] },
  { kategorie_id: 'apotheke', haendler: ['Stadt-Apotheke'], anzahl: () => [1, 2], betrag: [600, 4000] },
  { kategorie_id: 'tanken', haendler: ['OMV'], anzahl: () => [2, 3], betrag: [4500, 9500] },
  { kategorie_id: 'tanken', haendler: ['Turmöl'], anzahl: () => [0, 1], betrag: [4000, 8500] },
  { kategorie_id: 'garten', haendler: ['Bauhaus', 'Lagerhaus'], anzahl: (m) => (m <= 9 ? [1, 3] : [0, 1]), betrag: [800, 25000] },
  { kategorie_id: 'haushalt', haendler: ['IKEA', 'Libro', 'MediaMarkt'], anzahl: () => [0, 2], betrag: [500, 30000] },
  { kategorie_id: 'restaurant', haendler: RESTAURANTS, anzahl: () => [2, 4], betrag: [900, 14000] },
  { kategorie_id: 'urlaub', haendler: ['Hotel Seeblick', 'ÖBB', 'Therme'], anzahl: (m) => (m === 7 || m === 8 ? [3, 5] : [0, 0]), betrag: [3000, 140000] },
  { kategorie_id: 'geschenke', haendler: ['Thalia', 'Blumen Rosenstock'], anzahl: () => [0, 2], betrag: [1500, 12000] },
  { kategorie_id: 'sonstiges', haendler: ['Trafik', 'Post'], anzahl: () => [0, 2], betrag: [300, 3000] },
];

const PLUXEE_MOEGLICH = new Set<string>(['Billa', 'Spar', 'Hofer', 'Bäckerei Hofmann', ...RESTAURANTS]);
const BAR_KLEIN = new Set<string>(['Bäckerei Hofmann', 'Café am Platz', 'Trafik', 'Post']);

function teilung(z: Zufall): { teil_art: TeilArt; teil_a: number; teil_b: number } {
  const r = z.zahl();
  if (r < 0.7) return { teil_art: 'V', teil_a: 1, teil_b: 1 };
  if (r < 0.8) return { teil_art: 'V', teil_a: 1, teil_b: 2 };
  if (r < 0.85) return { teil_art: 'V', teil_a: 2, teil_b: 1 };
  if (r < 0.9) return { teil_art: 'V', teil_a: 1, teil_b: 0 };
  if (r < 0.97) return { teil_art: 'V', teil_a: 0, teil_b: 1 };
  const p = 20 + 5 * z.ganz(0, 12);
  return { teil_art: 'V', teil_a: p, teil_b: 100 - p };
}

/**
 * Abweichung von Teil 4: Mit den dort genannten Anteilen (25 % Pluxee, 30 % und 10 % bar) kämen etwa
 * 17 % Pluxee und 3 % bar heraus statt der verlangten etwa 12 % und 8 %. Die Anteile sind deshalb so
 * gewählt, dass die Gesamtwerte stimmen; die Regeln (welche Händler, unter 20,00 €) bleiben.
 */
function zahlungsart(z: Zufall, haendler: string, kategorie: string, betrag: number): string {
  if (PLUXEE_MOEGLICH.has(haendler) && z.chance(0.18)) return 'pluxee';
  if (BAR_KLEIN.has(haendler) && betrag < 2000 && z.chance(0.7)) return 'bar';
  if (kategorie === 'restaurant' && z.chance(0.25)) return 'bar';
  return 'konto';
}

/**
 * Gleicher Betrag innerhalb von 7 Tagen (sonst entstünden zufällige Duplikate) oder nahe den Suchen
 * „Schon erfasst?“ am 28.11.2026 nach 64,37 € (s17) und 77,77 € (E6: kein Treffer).
 */
function stoert(vorhanden: Eintrag[], datum: string, betrag: number): boolean {
  const t = tagNr(datum);
  if (datum >= '2026-09-29' && datum <= '2026-12-05' && (Math.abs(betrag - 6437) <= 100 || Math.abs(betrag - 7777) <= 100)) return true;
  return vorhanden.some((e) => e.betrag_cent === betrag && Math.abs(tagNr(e.datum) - t) <= 7);
}

function zufallsteil(jahr: number, startwert: number, vorhanden: Eintrag[]): Eintrag[] {
  const z = mulberry32(startwert);
  const faktor = jahr === 2026 ? 100 : 94; // 2025: etwa 6 % niedrigere Beträge
  const neu: EintragRoh[] = [];
  const alle = [...vorhanden];
  let fotoNr = 0;
  for (let monat = 6; monat <= 11; monat++) {
    const tage = tageImMonat(jahr, monat);
    const zeilen: { zeile: Haendlerzeile }[] = [];
    for (const zeile of HAENDLER) {
      const [von, bis] = zeile.anzahl(monat);
      const n = z.ganz(von, bis);
      for (let i = 0; i < n; i++) {
        // Im Vorjahr fällt etwa jeder fünfte Einkauf weg (Teil 4: etwa 200 statt 240 Einträge).
        if (jahr === 2025 && z.chance(0.2)) continue;
        zeilen.push({ zeile });
      }
    }
    for (const { zeile } of zeilen) {
      const haendler = z.waehle(zeile.haendler);
      let datum = '';
      let betrag = 0;
      for (let versuch = 0; versuch < 50; versuch++) {
        datum = `${jahr}-${String(monat).padStart(2, '0')}-${String(z.ganz(1, tage)).padStart(2, '0')}`;
        betrag = Math.floor((z.ganz(zeile.betrag[0], zeile.betrag[1]) * faktor) / 100);
        if (z.chance(0.4)) betrag = Math.floor(betrag / 100) * 100 + z.waehle([99, 49, 90]);
        if (!stoert(alle, datum, betrag)) break;
      }
      const bezahlt_von: Person = z.chance(0.55) ? 'A' : 'B';
      const erfasst_von: Person = z.chance(0.85) ? bezahlt_von : bezahlt_von === 'A' ? 'B' : 'A';
      const t = teilung(z);
      const za = zahlungsart(z, haendler, zeile.kategorie_id, betrag);
      const foto = z.chance(0.25);
      let erfasstTag = plusTage(datum, z.ganz(0, 1));
      if (erfasstTag > `${jahr}-11-30`) erfasstTag = `${jahr}-11-30`;
      const stunde = String(z.ganz(6, 17)).padStart(2, '0');
      const minute = String(z.ganz(0, 59)).padStart(2, '0');
      if (foto) fotoNr += 1;
      const roh: EintragRoh = {
        id: '',
        datum,
        betrag_cent: betrag,
        haendler,
        kategorie_id: zeile.kategorie_id,
        bezahlt_von,
        ...t,
        zahlungsart_id: za,
        quelle: foto ? 'foto' : 'hand',
        beleg_datei_id: foto ? `beleg-${jahr}-${String(fotoNr).padStart(3, '0')}` : '',
        erfasst_von,
        erfasst_am: `${erfasstTag}T${stunde}:${minute}:00Z`,
      };
      neu.push(roh);
      alle.push(baueEintrag(roh));
    }
    if (jahr === 2025) {
      // Strom im Vorjahr (noch ohne Vorlage), etwa 6 % niedriger.
      const datum = `2025-${String(monat).padStart(2, '0')}-05`;
      const roh: EintragRoh = { id: '', datum, betrag_cent: 8366, haendler: 'Energie AG', kategorie_id: 'strom', bezahlt_von: 'A', erfasst_am: `${datum}T07:00:00Z` };
      neu.push(roh);
      alle.push(baueEintrag(roh));
    }
  }
  neu.sort((x, y) => (x.datum + x.erfasst_am! < y.datum + y.erfasst_am! ? -1 : x.datum + x.erfasst_am! > y.datum + y.erfasst_am! ? 1 : 0));
  return neu.map((r, i) => baueEintrag({ ...r, id: `z${jahr}-${String(i + 1).padStart(3, '0')}` }));
}

function vergleicheEintraege(x: Eintrag, y: Eintrag): number {
  if (x.datum !== y.datum) return x.datum < y.datum ? -1 : 1;
  return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
}

/** Alle Einträge: Sonderfälle, Zufallsteil, Abrechnungsnummern, `rev` nach Erfassungszeit. */
function alleEintraege(): Eintrag[] {
  const sonder = sonderfallEintraege();
  const z2026 = zufallsteil(2026, STARTWERT_2026, sonder);
  const z2025 = zufallsteil(2025, STARTWERT_2025, [...sonder, ...z2026]);
  const alle = [...sonder, ...z2026, ...z2025];
  for (const e of alle) {
    if (e.geloescht) continue;
    if (e.datum < '2026-01-01') e.abrechnung_id = 'AB0';
    else if (e.datum <= '2026-08-31' && e.id !== 's08') e.abrechnung_id = 'AB1';
  }
  const nachErfassung = [...alle].sort((x, y) => (x.erfasst_am < y.erfasst_am ? -1 : x.erfasst_am > y.erfasst_am ? 1 : x.id < y.id ? -1 : 1));
  nachErfassung.forEach((e, i) => (e.rev = i + 1));
  return alle.sort(vergleicheEintraege);
}

/** Wie der Server die Einträge liefert: eine leere Zahlungsart wird `konto` (s29). */
export function alsGeliefert(eintraege: Eintrag[]): Eintrag[] {
  return eintraege.map((e) => (e.zahlungsart_id === '' ? { ...e, zahlungsart_id: 'konto' } : e));
}

export function erzeugeDaten() {
  const eintraege = alleEintraege();
  const geliefert = alsGeliefert(eintraege);
  return {
    eintraege,
    kategorien: stamm.kategorien(),
    zahlungsarten: stamm.zahlungsarten(),
    filter: stamm.gespeicherteFilter(),
    abrechnungen: stamm.abrechnungen(abgeschlossen(geliefert, 'AB0'), abgeschlossen(geliefert, 'AB1')),
    pruefstand: stamm.pruefstand(),
    wiederkehrend: stamm.wiederkehrend(),
    einstellungen: stamm.einstellungen(),
    budgets: stamm.budgets(),
    anlaesse: stamm.anlaesse(),
    wuensche: stamm.wuensche(),
    abzeichen: stamm.abzeichen(),
    sonderfaelle: SONDERFAELLE,
  };
}

export const DATEINAMEN = [
  'eintraege.json',
  'kategorien.json',
  'zahlungsarten.json',
  'filter.json',
  'abrechnungen.json',
  'pruefstand.json',
  'wiederkehrend.json',
  'einstellungen.json',
  'budgets.json',
  'anlaesse.json',
  'wuensche.json',
  'abzeichen.json',
  'sonderfaelle.json',
  'erwartet.json',
] as const;

function alsText(wert: unknown): string {
  return `${JSON.stringify(wert, null, 2)}\n`;
}

/** Alle Dateien für `testdaten/erzeugt/` als Text (Name → Inhalt). */
export function erzeugeDateien(): Record<(typeof DATEINAMEN)[number], string> {
  const d = erzeugeDaten();
  return {
    'eintraege.json': alsText(d.eintraege),
    'kategorien.json': alsText(d.kategorien),
    'zahlungsarten.json': alsText(d.zahlungsarten),
    'filter.json': alsText(d.filter),
    'abrechnungen.json': alsText(d.abrechnungen),
    'pruefstand.json': alsText(d.pruefstand),
    'wiederkehrend.json': alsText(d.wiederkehrend),
    'einstellungen.json': alsText(d.einstellungen),
    'budgets.json': alsText(d.budgets),
    'anlaesse.json': alsText(d.anlaesse),
    'wuensche.json': alsText(d.wuensche),
    'abzeichen.json': alsText(d.abzeichen),
    'sonderfaelle.json': alsText(d.sonderfaelle),
    'erwartet.json': alsText(erwartet(alsGeliefert(d.eintraege), HEUTE)),
  };
}
