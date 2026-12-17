/**
 * Richtwerte für Haushalte in Österreich (Teil 2, 2.13.5). Welle 5, Agent 5E.
 *
 * Die Zahlen sind nicht erfunden: Sie stehen so in den Tabellen der Statistik Austria (Konsumerhebung 2024/25,
 * Erhebung April 2024 bis Mai 2025, Tabellen erstellt am 24.02.2026, abgerufen am 17.12.2026). Wo die
 * Ausgabengruppe der Erhebung nicht zu unserer Kategorie passt, gibt es keinen Richtwert.
 *
 * Bis Peter die gelesene Tabelle bestätigt (P8b), bleibt `RICHTWERTE.werte` leer (`null`): Die App zeigt dann
 * keinen Vergleich, sondern „Die Richtwerte liegen noch nicht vor.“ Bestätigen = `RICHTWERTE_BESTAETIGT` auf
 * `true` setzen (und bei Bedarf die andere Tabelle wählen).
 *
 * Zuordnung (geprüft an der Quelle, COICOP 2018):
 * - lebensmittel ↔ 01 Ernährung, alkoholfreie Getränke
 * - restaurant   ↔ 1111 Restaurant, Café (nur in der Tabelle „alle Haushalte“; nach Haushaltsgröße gibt es
 *                  nur 11 Gastronomie und Beherbergung gemeinsam → dort kein Richtwert)
 * - strom        ↔ 045 Energie (Strom, Gas, Heizöl, feste Brennstoffe, Fernwärme)
 * - tanken       ↔ 0722 Treibstoff, Schmiermittel (nur „alle Haushalte“; nach Haushaltsgröße nur 072 mit
 *                  Service und Reparatur → dort kein Richtwert)
 * - drogerie     ↔ 131 Körperpflege
 * - apotheke     ↔ 0611 Arzneimittel (nur „alle Haushalte“; nach Haushaltsgröße nur 061 samt Sehbehelfen und
 *                  Hörhilfen → dort kein Richtwert)
 * - urlaub       ↔ 098 Urlaubsreisen (Pauschalreisen; einzeln gebuchte Hotels stecken in 112 Beherbergung
 *                  und sind nicht enthalten)
 * - garten, haushalt, geschenke, sonstiges und eigene Kategorien: kein Richtwert.
 *
 * Verbraucherpreisindex: VPI 2020 = 100, Jahresdurchschnitte aus der Pressemitteilung 14093-012/26 vom
 * 19.01.2026, Tabelle 1. Preisbasis 2024 (9 der 14 Erhebungsmonate liegen in 2024). Ab Jänner 2026 hat der
 * VPI eine neue Basis; für 2026 gilt deshalb der jüngste Wert (2025), bis die Tabelle nachgezogen wird.
 */
import { monateVon } from './budget';
import { runde } from '../geld';
import type { Monat, Richtwerte, Zeitraum } from '../typen';

export type { Richtwerte } from '../typen';

const ABGERUFEN = '2026-12-17';

/** VPI 2020 = 100, Jahresdurchschnitte (Statistik Austria, Pressemitteilung 14093-012/26, Tabelle 1). */
const VPI_2020: Richtwerte['vpi'] = [
  { jahr: 2020, index: 100.0 },
  { jahr: 2021, index: 102.8 },
  { jahr: 2022, index: 111.6 },
  { jahr: 2023, index: 120.3 },
  { jahr: 2024, index: 123.8 },
  { jahr: 2025, index: 128.2 },
];

/**
 * Zweipersonenhaushalte: „Monatliche Verbrauchsausgaben der privaten Haushalte – Haushaltsausgaben, nach
 * Haushaltsgröße“ (Tab_2a), Spalte „2 Personen“, Euro je Haushalt und Monat.
 */
export const RICHTWERTE_ZWEI_PERSONEN: Richtwerte = {
  quelle: 'Statistik Austria, Konsumerhebung',
  erhebung: '2024/25',
  url: 'https://www.statistik.at/fileadmin/pages/339/Monatliche_Verbrauchsausgaben_nach_Haushaltsgroesse_.ods',
  abgerufen_am: ABGERUFEN,
  haushalt: 'Haushalte mit 2 Personen',
  preisbasis_jahr: 2024,
  werte: [
    { kategorie_id: 'lebensmittel', bezeichnung_quelle: '01 Ernährung, alkoholfreie Getränke', monat_cent: 50500 },
    { kategorie_id: 'strom', bezeichnung_quelle: '045 Energie', monat_cent: 18500 },
    { kategorie_id: 'drogerie', bezeichnung_quelle: '131 Körperpflege', monat_cent: 10400 },
    { kategorie_id: 'urlaub', bezeichnung_quelle: '098 Urlaubsreisen', monat_cent: 26600 },
  ],
  vpi: VPI_2020,
};

/**
 * Alle Haushalte (im Schnitt 2,17 Personen): „Monatliche Verbrauchsausgaben der privaten Haushalte in
 * Österreich – Haushaltsausgaben“ (Tab_2a), Spalte „Alle Haushalte, in Euro“. Feiner gegliedert, deshalb
 * auch Restaurant, Tanken und Apotheke.
 */
export const RICHTWERTE_ALLE_HAUSHALTE: Richtwerte = {
  quelle: 'Statistik Austria, Konsumerhebung',
  erhebung: '2024/25',
  url: 'https://www.statistik.at/fileadmin/pages/339/Monatliche_Verbrauchsausgaben_privater_Haushalte.ods',
  abgerufen_am: ABGERUFEN,
  haushalt: 'alle Haushalte (im Schnitt 2,17 Personen)',
  preisbasis_jahr: 2024,
  werte: [
    { kategorie_id: 'lebensmittel', bezeichnung_quelle: '01 Ernährung, alkoholfreie Getränke', monat_cent: 48400 },
    { kategorie_id: 'restaurant', bezeichnung_quelle: '1111 Restaurant, Café', monat_cent: 23500 },
    { kategorie_id: 'strom', bezeichnung_quelle: '045 Energie', monat_cent: 17500 },
    { kategorie_id: 'tanken', bezeichnung_quelle: '0722 Treibstoff, Schmiermittel', monat_cent: 12600 },
    { kategorie_id: 'drogerie', bezeichnung_quelle: '131 Körperpflege', monat_cent: 9400 },
    { kategorie_id: 'apotheke', bezeichnung_quelle: '0611 Arzneimittel', monat_cent: 4650 },
    { kategorie_id: 'urlaub', bezeichnung_quelle: '098 Urlaubsreisen', monat_cent: 21200 },
  ],
  vpi: VPI_2020,
};

/** Peter hat die Tabelle noch nicht bestätigt (P8b). */
export const RICHTWERTE_BESTAETIGT = false;

/** Die Tabelle, mit der die App rechnet. Ohne Bestätigung ohne Werte. */
export const RICHTWERTE: Richtwerte = RICHTWERTE_BESTAETIGT ? RICHTWERTE_ZWEI_PERSONEN : { ...RICHTWERTE_ZWEI_PERSONEN, werte: null };

/** Index in Zehnteln als ganze Zahl; fehlt das Jahr, gilt der jüngste vorhandene. */
function indexZehntel(vpi: Richtwerte['vpi'], jahr: number): number | null {
  if (vpi.length === 0) return null;
  const genau = vpi.find((v) => v.jahr === jahr);
  const v = genau ?? vpi.reduce((a, b) => (b.jahr > a.jahr ? b : a));
  return Math.round(v.index * 10);
}

/** `schluessel` = Kategorie-ID oder `*` (Summe der vergleichbaren Kategorien). */
export function richtwertFuer(r: Richtwerte, schluessel: string, jahr: number): number | null {
  if (!r.werte || r.werte.length === 0) return null;
  let basis: number;
  if (schluessel === '*') {
    basis = r.werte.reduce((s, w) => s + w.monat_cent, 0);
  } else {
    const zeile = r.werte.find((w) => w.kategorie_id === schluessel);
    if (!zeile) return null;
    basis = zeile.monat_cent;
  }
  const jetzt = indexZehntel(r.vpi, jahr);
  const damals = r.vpi.some((v) => v.jahr === r.preisbasis_jahr) ? indexZehntel(r.vpi, r.preisbasis_jahr) : null;
  if (jetzt === null || damals === null || damals < 1) return basis;
  return runde(basis * jetzt, damals);
}

export function richtwertVerlauf(r: Richtwerte, schluessel: string, zeitraum: Zeitraum): { monat: Monat; richtwert_cent: number | null }[] {
  return monateVon(zeitraum).map((monat) => ({ monat, richtwert_cent: richtwertFuer(r, schluessel, Number(monat.slice(0, 4))) }));
}

export function vergleichbareKategorien(r: Richtwerte): string[] {
  return r.werte ? r.werte.map((w) => w.kategorie_id) : [];
}
