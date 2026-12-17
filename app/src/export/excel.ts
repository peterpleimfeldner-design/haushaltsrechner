/**
 * Excel-Export (Teil 1, 1.10). Blätter „Einträge“, „Monate“, „Kategorien“, „Zahlungsarten“,
 * bei einer Abrechnung zusätzlich „Abrechnung“. Beträge als Zahl (`#,##0.00`), Datum als Datum.
 *
 * Die Bibliothek `write-excel-file` wird erst beim Export mit `import()` geladen und liegt
 * deshalb in einem eigenen Bündelteil (nicht im ersten Laden der App).
 * Text steht in Textzellen; Excel wertet ihn dort nie als Formel aus (Formelschutz ohne Hochkomma).
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { fruehestesDatum, loeseZeitraum, schritte, vorjahr as vorjahrVon, wendeFilterAn } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Abrechnung, Datum, Eintrag, Filter, Zeitraum } from '@haushalt/shared/typen';
import { eintraegeIm, exportZeilen, nachDatum, spalten, wienerZeit } from './zeilen';

const FORMAT_BETRAG = '#,##0.00';
const FORMAT_DATUM = 'dd.mm.yyyy';
const FORMAT_ZEITPUNKT = 'dd.mm.yyyy hh:mm';
const FORMAT_MONAT = 'mm.yyyy';
const FORMAT_ANTEIL = '0.0%';

/** Zelle mit Zahlformat (Betrag, Datum, Anteil). */
export interface FormatZelle {
  wert: number | Date;
  format: string;
}
export type Zelle = string | number | null | FormatZelle;

export interface Blatt {
  name: string;
  /** Erste Zeile = Kopfzeile. */
  zeilen: Zelle[][];
  breiten: number[];
}

export interface ExcelAuftrag {
  /** Blatt „Einträge“ in dieser Reihenfolge. */
  eintraege: readonly Eintrag[];
  /** Dieselbe Auswahl ein Jahr früher, für die Spalten „Vorjahr“. */
  vorjahr: readonly Eintrag[];
  zeitraum: Zeitraum;
  abrechnung?: Abrechnung;
}

// ───────────────────────── Zellen ─────────────────────────

const betrag = (cent: number): FormatZelle => ({ wert: cent / 100, format: FORMAT_BETRAG });

function tagAlsDatum(datum: Datum): Date {
  return new Date(Date.UTC(Number(datum.slice(0, 4)), Number(datum.slice(5, 7)) - 1, Number(datum.slice(8, 10))));
}

const datum = (d: Datum): FormatZelle => ({ wert: tagAlsDatum(d), format: FORMAT_DATUM });

/** Zeitpunkt in Wiener Ortszeit; Excel kennt keine Zeitzonen. */
function zeitpunkt(iso: string): Zelle {
  const w = wienerZeit(iso);
  if (!w) return null;
  const [h, m] = w.zeit.split(':').map(Number) as [number, number];
  return { wert: new Date(tagAlsDatum(w.datum).getTime() + (h * 60 + m) * 60_000), format: FORMAT_ZEITPUNKT };
}

const vorjahrMonat = (monat: string): string => `${Number(monat.slice(0, 4)) - 1}${monat.slice(4)}`;

function summiere<K>(liste: readonly Eintrag[], schluessel: (e: Eintrag) => K): Map<K, number> {
  const m = new Map<K, number>();
  for (const e of liste) {
    if (e.geloescht) continue;
    const k = schluessel(e);
    m.set(k, (m.get(k) ?? 0) + e.betrag_cent);
  }
  return m;
}

// ───────────────────────── Blätter ─────────────────────────

function blattEintraege(bestand: Bestand, eintraege: readonly Eintrag[]): Blatt {
  const zeilen: Zelle[][] = exportZeilen(eintraege, bestand).map((z, i) => [
    datum(z.datum),
    z.haendler,
    z.kategorie,
    betrag(z.betrag_cent),
    z.bezahlt_von,
    z.zahlungsart,
    z.teilung,
    betrag(z.anteil_a_cent),
    betrag(z.anteil_b_cent),
    z.anlass,
    z.notiz,
    z.abgerechnet === '' ? null : datum(z.abgerechnet),
    z.erfasst_von,
    // Datum und Uhrzeit in einer Zelle, in Wiener Ortszeit.
    zeitpunkt((eintraege[i] as Eintrag).erfasst_am),
  ]);
  return {
    name: 'Einträge',
    zeilen: [spalten(bestand.namen), ...zeilen],
    breiten: [11, 24, 16, 11, 12, 16, 12, 12, 12, 20, 30, 12, 12, 16],
  };
}

function blattMonate(bestand: Bestand, a: ExcelAuftrag): Blatt {
  const liste = a.eintraege.filter((e) => !e.geloescht);
  const summe = summiere(liste, (e) => e.datum.slice(0, 7));
  const anteilA = new Map<string, number>();
  const anteilB = new Map<string, number>();
  for (const e of liste) {
    const m = e.datum.slice(0, 7);
    anteilA.set(m, (anteilA.get(m) ?? 0) + e.anteil_a_cent);
    anteilB.set(m, (anteilB.get(m) ?? 0) + e.anteil_b_cent);
  }
  const vorjahr = summiere(a.vorjahr, (e) => e.datum.slice(0, 7));
  const zeilen: Zelle[][] = schritte(a.zeitraum, 'monat').map(({ schluessel }) => {
    const vj = vorjahr.get(vorjahrMonat(schluessel));
    return [
      { wert: tagAlsDatum(`${schluessel}-01`), format: FORMAT_MONAT },
      betrag(summe.get(schluessel) ?? 0),
      betrag(anteilA.get(schluessel) ?? 0),
      betrag(anteilB.get(schluessel) ?? 0),
      vj === undefined ? null : betrag(vj),
    ];
  });
  return {
    name: 'Monate',
    zeilen: [['Monat', 'Summe', `Anteil ${bestand.namen.A}`, `Anteil ${bestand.namen.B}`, 'Vorjahr'], ...zeilen],
    breiten: [10, 12, 12, 12, 12],
  };
}

function blattKategorien(bestand: Bestand, a: ExcelAuftrag): Blatt {
  const namen = new Map(bestand.kategorien.map((k) => [k.id, k.name]));
  const summe = summiere(a.eintraege, (e) => e.kategorie_id);
  const vorjahr = summiere(a.vorjahr, (e) => e.kategorie_id);
  const gesamt = [...summe.values()].reduce((s, x) => s + x, 0);
  const zeilen: Zelle[][] = [...summe.entries()]
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .map(([id, cent]) => {
      const vj = vorjahr.get(id);
      return [
        namen.get(id) ?? id,
        betrag(cent),
        gesamt > 0 ? { wert: cent / gesamt, format: FORMAT_ANTEIL } : null,
        vj === undefined ? null : betrag(vj),
      ];
    });
  return {
    name: 'Kategorien',
    zeilen: [['Kategorie', 'Summe', 'Anteil', 'Vorjahr'], ...zeilen],
    breiten: [20, 12, 9, 12],
  };
}

function blattZahlungsarten(bestand: Bestand, a: ExcelAuftrag): Blatt {
  const namen = new Map(bestand.zahlungsarten.map((z) => [z.id, z.name]));
  const summe = summiere(a.eintraege, (e) => e.zahlungsart_id);
  const vonA = summiere(
    a.eintraege.filter((e) => e.bezahlt_von === 'A'),
    (e) => e.zahlungsart_id,
  );
  const vonB = summiere(
    a.eintraege.filter((e) => e.bezahlt_von === 'B'),
    (e) => e.zahlungsart_id,
  );
  const zeilen: Zelle[][] = [...summe.entries()]
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .map(([id, cent]) => [namen.get(id) ?? id, betrag(cent), betrag(vonA.get(id) ?? 0), betrag(vonB.get(id) ?? 0)]);
  return {
    name: 'Zahlungsarten',
    zeilen: [
      ['Zahlungsart', 'Summe', `Bezahlt von ${bestand.namen.A}`, `Bezahlt von ${bestand.namen.B}`],
      ...zeilen,
    ],
    breiten: [20, 12, 16, 16],
  };
}

function blattAbrechnung(bestand: Bestand, ab: Abrechnung): Blatt {
  const { A, B } = bestand.namen;
  const ergebnis =
    ab.saldo_cent > 0
      ? `${B} zahlt ${A} ${zeigeBetrag(ab.saldo_cent)}`
      : ab.saldo_cent < 0
        ? `${A} zahlt ${B} ${zeigeBetrag(-ab.saldo_cent)}`
        : 'Ihr seid quitt';
  const zeilen: Zelle[][] = [
    ['Erster Beleg', datum(ab.von_datum)],
    ['Stichtag', datum(ab.bis_datum)],
    ['Einträge', ab.anzahl],
    ['Summe', betrag(ab.summe_cent)],
    [`Bezahlt von ${A}`, betrag(ab.bezahlt_a_cent)],
    [`Bezahlt von ${B}`, betrag(ab.bezahlt_b_cent)],
    [`Anteil ${A}`, betrag(ab.anteil_a_cent)],
    [`Anteil ${B}`, betrag(ab.anteil_b_cent)],
    ['Ausgleich', betrag(Math.abs(ab.saldo_cent))],
    ['Ergebnis', ergebnis],
    ['Abgeschlossen von', bestand.namen[ab.abgeschlossen_von] ?? ab.abgeschlossen_von],
    ['Abgeschlossen am', zeitpunkt(ab.abgeschlossen_am)],
    ['Ausgeglichen am', ab.ausgeglichen_am === '' ? 'noch nicht' : datum(ab.ausgeglichen_am)],
  ];
  return { name: 'Abrechnung', zeilen: [['Angabe', 'Wert'], ...zeilen], breiten: [22, 30] };
}

/** Alle Blätter als reine Daten (ohne Bibliothek, gut prüfbar). */
export function excelBlaetter(bestand: Bestand, auftrag: ExcelAuftrag): Blatt[] {
  const blaetter = [
    blattEintraege(bestand, auftrag.eintraege),
    blattMonate(bestand, auftrag),
    blattKategorien(bestand, auftrag),
    blattZahlungsarten(bestand, auftrag),
  ];
  if (auftrag.abrechnung) blaetter.push(blattAbrechnung(bestand, auftrag.abrechnung));
  return blaetter;
}

// ───────────────────────── Datei ─────────────────────────

/** Baut die XLSX-Datei; lädt die Bibliothek erst jetzt. */
export async function erstelleExcel(bestand: Bestand, auftrag: ExcelAuftrag): Promise<Blob> {
  const { default: schreibeXlsx } = await import('write-excel-file/browser');
  const blaetter = excelBlaetter(bestand, auftrag).map((b) => ({
    sheet: b.name,
    stickyRowsCount: 1,
    columns: b.breiten.map((width) => ({ width })),
    data: b.zeilen.map((zeile, i) =>
      zeile.map((z) => {
        if (z === null) return null;
        if (typeof z === 'string') return { value: z, type: String, ...(i === 0 ? { fontWeight: 'bold' as const } : {}) };
        if (typeof z === 'number') return { value: z, type: Number };
        return z.wert instanceof Date
          ? { value: z.wert, type: Date, format: z.format }
          : { value: z.wert, type: Number, format: z.format };
      }),
    ),
  }));
  // Ohne Worker: die Inhaltsrichtlinie der App erlaubt keine Worker aus `blob:`-Adressen.
  return schreibeXlsx(blaetter, { worker: false }).toBlob();
}

/** Alle nicht gelöschten Einträge eines Zeitraums. */
export function excelFuerZeitraum(bestand: Bestand, zeitraum: Zeitraum): Promise<Blob> {
  return erstelleExcel(bestand, {
    eintraege: eintraegeIm(bestand, zeitraum),
    vorjahr: eintraegeIm(bestand, vorjahrVon(zeitraum)),
    zeitraum,
  });
}

/**
 * Gefilterte Auswahl aus Auswertung oder Einträge-Liste.
 * `gezeigt`: die Einträge in der gezeigten Reihenfolge; fehlt sie, gilt der Filter nach Datum.
 */
export function excelFuerFilter(
  bestand: Bestand,
  filter: Filter,
  heute: Datum,
  gezeigt?: readonly Eintrag[],
): Promise<Blob> {
  const zeitraum = loeseZeitraum(filter.zeitraum, heute, fruehestesDatum(bestand.eintraege));
  const ohneGeloeschte: Filter = { ...filter, geloeschte_zeigen: false };
  return erstelleExcel(bestand, {
    eintraege: gezeigt ?? nachDatum(wendeFilterAn(bestand.eintraege, filter, heute, zeitraum)),
    vorjahr: wendeFilterAn(bestand.eintraege, ohneGeloeschte, heute, vorjahrVon(zeitraum)),
    zeitraum,
  });
}

/** Eine abgeschlossene Abrechnung mit ihren Einträgen und dem Blatt „Abrechnung“. */
export function excelFuerAbrechnung(bestand: Bestand, abrechnung: Abrechnung): Promise<Blob> {
  const zeitraum = { von: abrechnung.von_datum, bis: abrechnung.bis_datum };
  return erstelleExcel(bestand, {
    eintraege: nachDatum(bestand.eintraege.filter((e) => e.abrechnung_id === abrechnung.id && !e.geloescht)),
    vorjahr: eintraegeIm(bestand, vorjahrVon(zeitraum)),
    zeitraum,
    abrechnung,
  });
}
