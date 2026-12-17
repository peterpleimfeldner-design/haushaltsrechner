/**
 * Fest eingebaute Sonderfälle s01 bis s30 (Teil 4, 4.2). Alle Daten sind erfunden.
 * Wo Teil 4 Zahler oder Kategorie nicht nennt, steht die Wahl im Kommentar.
 */
import type { Eintrag } from '@haushalt/shared/typen';
import { baueEintrag, type EintragRoh } from './eintrag';

export interface Sonderfall {
  id: string;
  fall: string;
  /** Einträge, die zum Fall gehören (s07 ist eine Abrechnung und hat keinen eigenen Eintrag). */
  eintrag_ids: string[];
}

export const ANLASS_KAERNTEN = 'Urlaub Kärnten 2026';

const roh: EintragRoh[] = [
  { id: 's01', datum: '2026-09-14', betrag_cent: 10000, haendler: 'Hofer', kategorie_id: 'lebensmittel', bezahlt_von: 'A', teil_a: 1, teil_b: 2 },
  { id: 's02', datum: '2026-07-03', betrag_cent: 1890, haendler: 'BIPA', kategorie_id: 'drogerie', bezahlt_von: 'B', teil_a: 0, teil_b: 1 },
  { id: 's03', datum: '2026-10-08', betrag_cent: 2735, haendler: 'Stadt-Apotheke', kategorie_id: 'apotheke', bezahlt_von: 'A', teil_a: 0, teil_b: 1 },
  // s04: derselbe Bon zweimal erfasst; beide Male hat A bezahlt, s04b hat B erfasst.
  { id: 's04a', datum: '2026-11-21', betrag_cent: 4780, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A', erfasst_von: 'A' },
  { id: 's04b', datum: '2026-11-23', betrag_cent: 4780, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A', erfasst_von: 'B' },
  { id: 's05a', datum: '2026-10-02', betrag_cent: 6000, haendler: 'OMV', kategorie_id: 'tanken', bezahlt_von: 'A' },
  { id: 's05b', datum: '2026-10-06', betrag_cent: 6000, haendler: 'OMV', kategorie_id: 'tanken', bezahlt_von: 'A', kein_duplikat: true },
  { id: 's06a', datum: '2026-09-01', betrag_cent: 1249, haendler: 'Spar', kategorie_id: 'lebensmittel', bezahlt_von: 'B' },
  { id: 's06b', datum: '2026-09-09', betrag_cent: 1249, haendler: 'Spar', kategorie_id: 'lebensmittel', bezahlt_von: 'B' },
  { id: 's08', datum: '2026-08-20', betrag_cent: 3640, haendler: 'Lagerhaus', kategorie_id: 'garten', bezahlt_von: 'A', erfasst_am: '2026-09-15T10:00:00Z' },
  { id: 's09', datum: '2026-10-15', betrag_cent: 500, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A', geloescht: true },
  { id: 's10', datum: '2026-07-18', betrag_cent: 14900, haendler: 'Bauhaus', kategorie_id: 'garten', bezahlt_von: 'A' },
  { id: 's10s', datum: '2026-10-10', betrag_cent: -14900, haendler: 'Bauhaus', kategorie_id: 'garten', bezahlt_von: 'A', quelle: 'korrektur', korrektur_zu: 's10' },
  { id: 's10n', datum: '2026-10-10', betrag_cent: 13900, haendler: 'Bauhaus', kategorie_id: 'garten', bezahlt_von: 'A', quelle: 'korrektur', korrektur_zu: 's10', erfasst_am: '2026-10-10T10:00:01Z' },
  { id: 's11', datum: '2026-11-05', betrag_cent: -2501, haendler: 'Bauhaus', kategorie_id: 'garten', bezahlt_von: 'A', notiz: 'Rückgabe' },
  { id: 's12', datum: '2026-11-14', betrag_cent: 8750, haendler: 'Gasthaus Zur Linde', kategorie_id: 'restaurant', bezahlt_von: 'B', teil_art: 'B', teil_a: 5000, teil_b: 3750 },
  { id: 's13', datum: '2026-08-08', betrag_cent: 136800, haendler: 'Hotel Seeblick', kategorie_id: 'urlaub', bezahlt_von: 'B', anlass: ANLASS_KAERNTEN },
  { id: 's14', datum: '2026-10-25', betrag_cent: 2130, haendler: 'Spar', kategorie_id: 'lebensmittel', bezahlt_von: 'A' },
  { id: 's15', datum: '2026-11-12', betrag_cent: 5900, haendler: '@home Möbel', kategorie_id: 'haushalt', bezahlt_von: 'A', notiz: '-10 % Rabatt' },
  { id: 's16', datum: '2026-06-06', betrag_cent: 4320, haendler: 'Gärtnerei Öhlinger', kategorie_id: 'garten', bezahlt_von: 'A' },
  { id: 's17a', datum: '2026-11-27', betrag_cent: 6437, haendler: 'OMV', kategorie_id: 'tanken', bezahlt_von: 'A' },
  { id: 's17b', datum: '2026-11-25', betrag_cent: 6490, haendler: 'Spar', kategorie_id: 'lebensmittel', bezahlt_von: 'B' },
  { id: 's17c', datum: '2026-11-26', betrag_cent: 6540, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A' },
  // s18: Händler frei erfunden.
  { id: 's18', datum: '2026-06-22', betrag_cent: 3100, haendler: 'Tierbedarf Pfote', kategorie_id: 'haustier', bezahlt_von: 'A' },
  ...['06', '07', '08', '09', '10', '11'].map(
    (m): EintragRoh => ({
      id: `w-strom-2026-${m}-05`,
      datum: `2026-${m}-05`,
      betrag_cent: 8900,
      haendler: 'Energie AG',
      kategorie_id: 'strom',
      bezahlt_von: 'A',
      quelle: 'wiederkehrend',
      wiederkehrend_id: 'strom',
      erfasst_am: `2026-${m}-05T06:00:00Z`,
    }),
  ),
  { id: 's20a', datum: '2025-06-01', betrag_cent: 3350, haendler: 'Spar', kategorie_id: 'lebensmittel', bezahlt_von: 'B' },
  { id: 's20b', datum: '2025-11-30', betrag_cent: 2715, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A' },
  { id: 's21', datum: '2026-11-17', betrag_cent: 3840, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'B', zahlungsart_id: 'pluxee' },
  { id: 's22', datum: '2026-11-19', betrag_cent: 2500, haendler: 'Spar', kategorie_id: 'lebensmittel', bezahlt_von: 'A', teil_a: 1, teil_b: 2, zahlungsart_id: 'pluxee' },
  { id: 's23', datum: '2026-11-20', betrag_cent: 980, haendler: 'Café am Platz', kategorie_id: 'restaurant', bezahlt_von: 'A', zahlungsart_id: 'bar' },
  ...(
    [
      ['s24a', '2026-10-02'],
      ['s24b', '2026-10-16'],
      ['s24c', '2026-10-30'],
      ['s24d', '2026-11-06'],
      ['s24e', '2026-11-13'],
      ['s24f', '2026-11-27'],
    ] as const
  ).map(([id, datum]): EintragRoh => ({ id, datum, betrag_cent: 480, haendler: 'Bäckerei Brandl', kategorie_id: 'lebensmittel', bezahlt_von: 'A', zahlungsart_id: 'bar' })),
  { id: 's25a', datum: '2026-06-10', betrag_cent: 1240, haendler: 'Drogerie Maier', kategorie_id: 'drogerie', bezahlt_von: 'B' },
  { id: 's25b', datum: '2026-07-08', betrag_cent: 890, haendler: 'Drogerie Maier', kategorie_id: 'drogerie', bezahlt_von: 'B' },
  { id: 's25c', datum: '2026-08-12', betrag_cent: 2110, haendler: 'Drogerie Maier', kategorie_id: 'drogerie', bezahlt_von: 'B' },
  { id: 's25d', datum: '2026-10-14', betrag_cent: 1560, haendler: 'Drogerie Maier', kategorie_id: 'drogerie', bezahlt_von: 'B', teil_a: 0, teil_b: 1, zahlungsart_id: 'bar' },
  { id: 's25e', datum: '2026-11-11', betrag_cent: 995, haendler: 'Drogerie Maier', kategorie_id: 'drogerie', bezahlt_von: 'B', teil_a: 0, teil_b: 1, zahlungsart_id: 'bar' },
  // s26: Zahler frei gewählt (OMV A, Gasthaus B, Spar A).
  { id: 's26b', datum: '2026-08-05', betrag_cent: 7120, haendler: 'OMV', kategorie_id: 'tanken', bezahlt_von: 'A', anlass: ANLASS_KAERNTEN },
  { id: 's26c', datum: '2026-08-09', betrag_cent: 6450, haendler: 'Gasthaus Zur Linde', kategorie_id: 'restaurant', bezahlt_von: 'B', anlass: ANLASS_KAERNTEN },
  { id: 's26d', datum: '2026-08-10', betrag_cent: 2330, haendler: 'Spar', kategorie_id: 'lebensmittel', bezahlt_von: 'A', anlass: ANLASS_KAERNTEN },
  // s27: Zahler frei gewählt (A, B, A).
  { id: 's27a', datum: '2026-09-12', betrag_cent: 3400, haendler: 'Blumen Rosenstock', kategorie_id: 'geschenke', bezahlt_von: 'A', notiz: 'Geburtstag Oma' },
  { id: 's27b', datum: '2026-09-14', betrag_cent: 2290, haendler: 'Thalia', kategorie_id: 'geschenke', bezahlt_von: 'B', notiz: 'Geburtstag Oma' },
  { id: 's27c', datum: '2026-09-20', betrag_cent: 11800, haendler: 'Gasthaus Zur Linde', kategorie_id: 'restaurant', bezahlt_von: 'A', notiz: 'Essen Geburtstag Oma' },
  { id: 's28', datum: '2026-06-03', betrag_cent: 5000, haendler: 'Lagerhaus', kategorie_id: 'garten', bezahlt_von: 'B', zahlungsart_id: 'za-lagerhaus' },
  // s29: Die Zelle `zahlungsart_id` ist im Sheet leer. eintraege.json zeigt den Stand im Sheet (leer);
  // geliefert wird `konto` (siehe `alsGeliefert` in generator.ts).
  { id: 's29', datum: '2026-06-04', betrag_cent: 650, haendler: 'Trafik', kategorie_id: 'sonstiges', bezahlt_von: 'A', zahlungsart_id: '' },
  { id: 's30', datum: '2026-06-02', betrag_cent: 1200, haendler: 'gärtnerei öhlinger', kategorie_id: 'garten', bezahlt_von: 'B' },
];

export const SONDERFAELLE: readonly Sonderfall[] = [
  { id: 's01', fall: '⅓-Teilung mit Rest-Cent', eintrag_ids: ['s01'] },
  { id: 's02', fall: 'nur Sabine, selbst bezahlt', eintrag_ids: ['s02'] },
  { id: 's03', fall: 'nur Sabine, Peter legt aus', eintrag_ids: ['s03'] },
  { id: 's04', fall: 'Duplikat', eintrag_ids: ['s04a', 's04b'] },
  { id: 's05', fall: 'bestätigt kein Duplikat', eintrag_ids: ['s05a', 's05b'] },
  { id: 's06', fall: 'knapp kein Duplikat (8 Tage)', eintrag_ids: ['s06a', 's06b'] },
  { id: 's07', fall: 'abgeschlossene Abrechnung AB1 (abrechnungen.json, Zahlen in erwartet.json)', eintrag_ids: [] },
  { id: 's08', fall: 'spät nachgetragen, offen vor dem Stichtag von AB1', eintrag_ids: ['s08'] },
  { id: 's09', fall: 'gelöscht', eintrag_ids: ['s09'] },
  { id: 's10', fall: 'Korrektur eines abgerechneten Eintrags', eintrag_ids: ['s10', 's10s', 's10n'] },
  { id: 's11', fall: 'Gutschrift', eintrag_ids: ['s11'] },
  { id: 's12', fall: 'fester Betrag', eintrag_ids: ['s12'] },
  { id: 's13', fall: 'großer Betrag', eintrag_ids: ['s13'] },
  { id: 's14', fall: 'Tag der Zeitumstellung', eintrag_ids: ['s14'] },
  { id: 's15', fall: 'Formelschutz', eintrag_ids: ['s15'] },
  { id: 's16', fall: 'Umlaute', eintrag_ids: ['s16'] },
  { id: 's17', fall: 'Betragssuche 64,37 am 28.11.', eintrag_ids: ['s17a', 's17b', 's17c'] },
  { id: 's18', fall: 'abgeschaltete Kategorie „Haustier“', eintrag_ids: ['s18'] },
  { id: 's19', fall: 'wiederkehrend (Strom)', eintrag_ids: ['06', '07', '08', '09', '10', '11'].map((m) => `w-strom-2026-${m}-05`) },
  { id: 's20', fall: 'Grenzen des Vorjahreszeitraums', eintrag_ids: ['s20a', 's20b'] },
  { id: 's21', fall: 'Pluxee, B zahlt', eintrag_ids: ['s21'] },
  { id: 's22', fall: 'Pluxee, A zahlt, ⅓', eintrag_ids: ['s22'] },
  { id: 's23', fall: 'Bar', eintrag_ids: ['s23'] },
  { id: 's24', fall: 'Schnellvorlage mit üblichem Betrag (Bäckerei Brandl)', eintrag_ids: ['s24a', 's24b', 's24c', 's24d', 's24e', 's24f'] },
  { id: 's25', fall: 'Gewohnheit ändert sich (Drogerie Maier)', eintrag_ids: ['s25a', 's25b', 's25c', 's25d', 's25e'] },
  { id: 's26', fall: 'Anlass quer über Kategorien (s26a ist s13)', eintrag_ids: ['s13', 's26b', 's26c', 's26d'] },
  { id: 's27', fall: 'Freitext in Notiz', eintrag_ids: ['s27a', 's27b', 's27c'] },
  { id: 's28', fall: 'abgeschaltete Zahlungsart', eintrag_ids: ['s28'] },
  { id: 's29', fall: 'leere Zahlungsart (alter Stand)', eintrag_ids: ['s29'] },
  { id: 's30', fall: 'zwei Schreibweisen eines Händlers', eintrag_ids: ['s30', 's16'] },
];

export function sonderfallEintraege(): Eintrag[] {
  return roh.map(baueEintrag);
}
