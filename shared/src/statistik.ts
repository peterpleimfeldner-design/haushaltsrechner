/** Auswertung (Teil 2, 2.10.3). Welle 1, Agent 1H. Alle Funktionen rufen `wendeFilterAn` selbst auf. */
import type { Schritt } from './filter';
import { fruehestesDatum, loeseZeitraum, monateIm, normalisiereText, schritte, vorjahr, vorperiode, wendeFilterAn } from './filter';
import { runde } from './geld';
import type { Datum, Eintrag, Filter, Zeitraum } from './typen';

export type { Schritt } from './filter';

export type Gruppe = 'kategorie' | 'zahlungsart' | 'haendler' | 'anlass' | 'person_bezahlt';

/** `null`, wenn im Vergleichszeitraum überhaupt kein Eintrag liegt. */
export interface Vergleich {
  zeitraum: Zeitraum;
  summe_cent: number;
  /** Dieser Zeitraum minus Vergleich. */
  veraenderung_cent: number;
  /** `null`, wenn `summe_cent` des Vergleichs ≤ 0. */
  veraenderung_promille: number | null;
}

export interface Kennzahlen {
  zeitraum: Zeitraum;
  summe_cent: number;
  anzahl: number;
  /** Kalendermonate, die der Zeitraum berührt. */
  monate: number;
  durchschnitt_je_monat_cent: number;
  durchschnitt_je_eintrag_cent: number;
  vorperiode: Vergleich | null;
  vorjahr: Vergleich | null;
  groesste_kategorie: { kategorie_id: string; summe_cent: number } | null;
  groesster_eintrag_id: string | null;
}

export interface VerlaufSchritt {
  schluessel: string;
  von: Datum;
  bis: Datum;
  summe_cent: number;
  anzahl: number;
  anteil_a_cent: number;
  anteil_b_cent: number;
  bezahlt_a_cent: number;
  bezahlt_b_cent: number;
  vorjahr_summe_cent: number | null;
  gleitend_cent: number | null;
}

export interface Kreuztabelle {
  spalten: { schluessel: string; von: Datum; bis: Datum; summe_cent: number }[];
  zeilen: { gruppe: string; werte_cent: number[]; summe_cent: number }[];
  uebrige: { werte_cent: number[]; summe_cent: number; anzahl_gruppen: number } | null;
  summe_cent: number;
}

export interface RanglistenZeile {
  /** ID bzw. Händler oder Anlass in der zuletzt verwendeten Schreibweise; `""` = ohne Angabe. */
  gruppe: string;
  summe_cent: number;
  anzahl: number;
  promille: number;
  durchschnitt_je_eintrag_cent: number;
  durchschnitt_je_monat_cent: number;
  vorperiode_cent: number | null;
  vorjahr_cent: number | null;
}

export interface NachPerson {
  bezahlt: { a: number; b: number };
  getragen: { a: number; b: number };
}

export interface Trend {
  richtung: 'mehr' | 'weniger' | 'gleich';
  mittel_neu_cent: number;
  mittel_alt_cent: number;
  veraenderung_cent: number;
  veraenderung_promille: number | null;
  neu: Zeitraum;
  alt: Zeitraum;
}

// ───────────────────────── Grundlagen ─────────────────────────

/** Die Auswertung zählt gelöschte Einträge nie (Teil 2, 2.10.3). */
function ohneGeloeschte(filter: Filter): Filter {
  return filter.geloeschte_zeigen ? { ...filter, geloeschte_zeigen: false } : filter;
}

/** Der aufgelöste Zeitraum des Filters; `alles` beginnt beim frühesten nicht gelöschten Eintrag. */
function zeitraumVon(eintraege: readonly Eintrag[], filter: Filter, heute: Datum): Zeitraum {
  return loeseZeitraum(filter.zeitraum, heute, fruehestesDatum(eintraege));
}

const summeVon = (liste: readonly Eintrag[]): number => liste.reduce((s, e) => s + e.betrag_cent, 0);

/**
 * Sortierte Daten aller nicht gelöschten Einträge, unabhängig vom Filter.
 * Beantwortet schnell: Liegt in einem Zeitraum überhaupt ein Eintrag?
 */
class Datumsindex {
  private readonly daten: Datum[];

  constructor(eintraege: readonly Eintrag[]) {
    this.daten = eintraege.filter((e) => !e.geloescht).map((e) => e.datum);
    this.daten.sort();
  }

  get fruehestes(): Datum | undefined {
    return this.daten[0];
  }

  hat(z: Zeitraum): boolean {
    // Erstes Datum ≥ von suchen.
    let lo = 0;
    let hi = this.daten.length;
    while (lo < hi) {
      const mitte = (lo + hi) >> 1;
      if ((this.daten[mitte] as Datum) < z.von) lo = mitte + 1;
      else hi = mitte;
    }
    const d = this.daten[lo];
    return d !== undefined && d <= z.bis;
  }
}

function vergleiche(summe: number, vergleichsSumme: number, zeitraum: Zeitraum): Vergleich {
  const veraenderung = summe - vergleichsSumme;
  return {
    zeitraum,
    summe_cent: vergleichsSumme,
    veraenderung_cent: veraenderung,
    veraenderung_promille: vergleichsSumme > 0 ? runde(veraenderung * 1000, vergleichsSumme) : null,
  };
}

/** Index des Schritts, in den ein Datum fällt (die Schritte sind lückenlos und aufsteigend). */
function schrittIndex(grenzen: readonly { von: Datum; bis: Datum }[], datum: Datum): number {
  let lo = 0;
  let hi = grenzen.length - 1;
  while (lo < hi) {
    const mitte = (lo + hi) >> 1;
    if ((grenzen[mitte] as { bis: Datum }).bis < datum) lo = mitte + 1;
    else hi = mitte;
  }
  return lo;
}

/**
 * Ordnet Einträge einer Gruppe zu. Händler und Anlass werden über `normalisiere` verglichen;
 * angezeigt wird die zuletzt verwendete Schreibweise (jüngstes Datum, dann jüngste Erfassung).
 */
class Gruppierung {
  private readonly anzeige = new Map<string, { text: string; datum: Datum; erfasst_am: string }>();

  constructor(private readonly gruppe: Gruppe) {}

  schluessel(e: Eintrag): string {
    switch (this.gruppe) {
      case 'kategorie':
        return e.kategorie_id;
      case 'zahlungsart':
        return e.zahlungsart_id;
      case 'person_bezahlt':
        return e.bezahlt_von;
      case 'haendler':
      case 'anlass': {
        const text = this.gruppe === 'haendler' ? e.haendler : e.anlass;
        const s = normalisiereText(text);
        const bisher = this.anzeige.get(s);
        if (!bisher || e.datum > bisher.datum || (e.datum === bisher.datum && e.erfasst_am > bisher.erfasst_am)) {
          this.anzeige.set(s, { text: s === '' ? '' : text.trim(), datum: e.datum, erfasst_am: e.erfasst_am });
        }
        return s;
      }
    }
  }

  /** Schlüssel ohne Anzeige-Merker (für Vergleichszeiträume). */
  nurSchluessel(e: Eintrag): string {
    if (this.gruppe === 'haendler') return normalisiereText(e.haendler);
    if (this.gruppe === 'anlass') return normalisiereText(e.anlass);
    return this.schluessel(e);
  }

  zeige(schluessel: string): string {
    return this.anzeige.get(schluessel)?.text ?? schluessel;
  }
}

function summenJeGruppe(liste: readonly Eintrag[], schluessel: (e: Eintrag) => string): Map<string, number> {
  const summen = new Map<string, number>();
  for (const e of liste) {
    const k = schluessel(e);
    summen.set(k, (summen.get(k) ?? 0) + e.betrag_cent);
  }
  return summen;
}

/** Summe absteigend, dann Gruppe aufsteigend (eindeutige Reihenfolge). */
function nachSumme<T extends { gruppe: string; summe_cent: number }>(a: T, b: T): number {
  if (a.summe_cent !== b.summe_cent) return b.summe_cent - a.summe_cent;
  return a.gruppe < b.gruppe ? -1 : a.gruppe > b.gruppe ? 1 : 0;
}

// ───────────────────────── Funktionen ─────────────────────────

export function kennzahlen(eintraege: readonly Eintrag[], filter: Filter, heute: Datum): Kennzahlen {
  const f = ohneGeloeschte(filter);
  const index = new Datumsindex(eintraege);
  const zeitraum = zeitraumVon(eintraege, f, heute);
  const auswahl = wendeFilterAn(eintraege, f, heute, zeitraum);
  const summe = summeVon(auswahl);
  const anzahl = auswahl.length;
  const monate = monateIm(zeitraum);

  const vergleich = (z: Zeitraum): Vergleich | null =>
    index.hat(z) ? vergleiche(summe, summeVon(wendeFilterAn(eintraege, f, heute, z)), z) : null;

  let groessteKategorie: { kategorie_id: string; summe_cent: number } | null = null;
  for (const [kategorie_id, summe_cent] of summenJeGruppe(auswahl, (e) => e.kategorie_id)) {
    if (
      !groessteKategorie ||
      summe_cent > groessteKategorie.summe_cent ||
      (summe_cent === groessteKategorie.summe_cent && kategorie_id < groessteKategorie.kategorie_id)
    ) {
      groessteKategorie = { kategorie_id, summe_cent };
    }
  }

  let groesster: Eintrag | null = null;
  for (const e of auswahl) if (!groesster || e.betrag_cent > groesster.betrag_cent) groesster = e;

  return {
    zeitraum,
    summe_cent: summe,
    anzahl,
    monate,
    durchschnitt_je_monat_cent: runde(summe, monate),
    durchschnitt_je_eintrag_cent: anzahl > 0 ? runde(summe, anzahl) : 0,
    vorperiode: vergleich(vorperiode(zeitraum)),
    vorjahr: vergleich(vorjahr(zeitraum)),
    groesste_kategorie: groessteKategorie,
    groesster_eintrag_id: groesster?.id ?? null,
  };
}

export function verlauf(eintraege: readonly Eintrag[], filter: Filter, heute: Datum, schritt: Schritt): VerlaufSchritt[] {
  const f = ohneGeloeschte(filter);
  const index = new Datumsindex(eintraege);
  const zeitraum = zeitraumVon(eintraege, f, heute);
  const teile = schritte(zeitraum, schritt);
  const ergebnis: VerlaufSchritt[] = teile.map((t) => ({
    schluessel: t.schluessel,
    von: t.von,
    bis: t.bis,
    summe_cent: 0,
    anzahl: 0,
    anteil_a_cent: 0,
    anteil_b_cent: 0,
    bezahlt_a_cent: 0,
    bezahlt_b_cent: 0,
    vorjahr_summe_cent: null,
    gleitend_cent: null,
  }));

  for (const e of wendeFilterAn(eintraege, f, heute, zeitraum)) {
    const s = ergebnis[schrittIndex(teile, e.datum)] as VerlaufSchritt;
    s.summe_cent += e.betrag_cent;
    s.anzahl++;
    s.anteil_a_cent += e.anteil_a_cent;
    s.anteil_b_cent += e.anteil_b_cent;
    if (e.bezahlt_von === 'A') s.bezahlt_a_cent += e.betrag_cent;
    else s.bezahlt_b_cent += e.betrag_cent;
  }

  // Vorjahr je Schritt: ein Durchgang über das ganze Vorjahresfenster, dann nach Schritten verteilen.
  const vorjahre = teile.map((t) => vorjahr(t));
  const erstes = vorjahre[0];
  const letztes = vorjahre[vorjahre.length - 1];
  if (erstes && letztes) {
    const summen = vorjahre.map(() => 0);
    for (const e of wendeFilterAn(eintraege, f, heute, { von: erstes.von, bis: letztes.bis })) {
      const i = schrittIndex(vorjahre, e.datum);
      const z = vorjahre[i] as Zeitraum;
      if (e.datum >= z.von && e.datum <= z.bis) summen[i] = (summen[i] as number) + e.betrag_cent;
    }
    vorjahre.forEach((z, i) => {
      (ergebnis[i] as VerlaufSchritt).vorjahr_summe_cent = index.hat(z) ? (summen[i] as number) : null;
    });
  }

  for (let i = 2; i < ergebnis.length; i++) {
    const drei = (ergebnis[i] as VerlaufSchritt).summe_cent + (ergebnis[i - 1] as VerlaufSchritt).summe_cent + (ergebnis[i - 2] as VerlaufSchritt).summe_cent;
    (ergebnis[i] as VerlaufSchritt).gleitend_cent = runde(drei, 3);
  }
  return ergebnis;
}

export function kreuztabelle(
  eintraege: readonly Eintrag[],
  filter: Filter,
  heute: Datum,
  schritt: Schritt,
  gruppe: Gruppe,
  hoechstens = 5,
): Kreuztabelle {
  const f = ohneGeloeschte(filter);
  const zeitraum = zeitraumVon(eintraege, f, heute);
  const teile = schritte(zeitraum, schritt);
  const gruppierung = new Gruppierung(gruppe);
  const leer = () => teile.map(() => 0);

  const spalten = teile.map((t) => ({ schluessel: t.schluessel, von: t.von, bis: t.bis, summe_cent: 0 }));
  const zeilen = new Map<string, number[]>();
  let gesamt = 0;
  for (const e of wendeFilterAn(eintraege, f, heute, zeitraum)) {
    const i = schrittIndex(teile, e.datum);
    const k = gruppierung.schluessel(e);
    let werte = zeilen.get(k);
    if (!werte) zeilen.set(k, (werte = leer()));
    werte[i] = (werte[i] as number) + e.betrag_cent;
    (spalten[i] as { summe_cent: number }).summe_cent += e.betrag_cent;
    gesamt += e.betrag_cent;
  }

  const alle = [...zeilen].map(([k, werte_cent]) => ({
    gruppe: gruppierung.zeige(k),
    werte_cent,
    summe_cent: werte_cent.reduce((s, w) => s + w, 0),
  }));
  alle.sort(nachSumme);
  const grenze = Math.max(0, hoechstens);
  const eigene = alle.slice(0, grenze);
  const rest = alle.slice(grenze);
  let uebrige: Kreuztabelle['uebrige'] = null;
  if (rest.length > 0) {
    const werte_cent = leer();
    for (const z of rest) z.werte_cent.forEach((w, i) => (werte_cent[i] = (werte_cent[i] as number) + w));
    uebrige = { werte_cent, summe_cent: rest.reduce((s, z) => s + z.summe_cent, 0), anzahl_gruppen: rest.length };
  }
  return { spalten, zeilen: eigene, uebrige, summe_cent: gesamt };
}

export function rangliste(
  eintraege: readonly Eintrag[],
  filter: Filter,
  heute: Datum,
  gruppe: Gruppe,
  hoechstens?: number,
): RanglistenZeile[] {
  const f = ohneGeloeschte(filter);
  const index = new Datumsindex(eintraege);
  const zeitraum = zeitraumVon(eintraege, f, heute);
  const monate = monateIm(zeitraum);
  const gruppierung = new Gruppierung(gruppe);

  const summen = new Map<string, { summe: number; anzahl: number }>();
  let gesamt = 0;
  for (const e of wendeFilterAn(eintraege, f, heute, zeitraum)) {
    const k = gruppierung.schluessel(e);
    const s = summen.get(k) ?? { summe: 0, anzahl: 0 };
    s.summe += e.betrag_cent;
    s.anzahl++;
    summen.set(k, s);
    gesamt += e.betrag_cent;
  }

  const vergleichsSummen = (z: Zeitraum): Map<string, number> | null =>
    index.hat(z) ? summenJeGruppe(wendeFilterAn(eintraege, f, heute, z), (e) => gruppierung.nurSchluessel(e)) : null;
  const vp = vergleichsSummen(vorperiode(zeitraum));
  const vj = vergleichsSummen(vorjahr(zeitraum));

  const zeilen: RanglistenZeile[] = [...summen].map(([k, { summe, anzahl }]) => ({
    gruppe: gruppierung.zeige(k),
    summe_cent: summe,
    anzahl,
    // Nur für die Balkenlänge: Mit Gutschriften in anderen Gruppen kann der Anteil über 1000 liegen; dann voller Balken.
    promille: gesamt > 0 && summe > 0 ? Math.min(1000, Math.floor((summe * 1000) / gesamt)) : 0,
    durchschnitt_je_eintrag_cent: runde(summe, anzahl),
    durchschnitt_je_monat_cent: runde(summe, monate),
    vorperiode_cent: vp ? (vp.get(k) ?? 0) : null,
    vorjahr_cent: vj ? (vj.get(k) ?? 0) : null,
  }));
  zeilen.sort(nachSumme);
  return hoechstens === undefined ? zeilen : zeilen.slice(0, Math.max(0, hoechstens));
}

export function nachPerson(eintraege: readonly Eintrag[], filter: Filter, heute: Datum): NachPerson {
  const f = ohneGeloeschte(filter);
  const ergebnis: NachPerson = { bezahlt: { a: 0, b: 0 }, getragen: { a: 0, b: 0 } };
  for (const e of wendeFilterAn(eintraege, f, heute, zeitraumVon(eintraege, f, heute))) {
    if (e.bezahlt_von === 'A') ergebnis.bezahlt.a += e.betrag_cent;
    else ergebnis.bezahlt.b += e.betrag_cent;
    ergebnis.getragen.a += e.anteil_a_cent;
    ergebnis.getragen.b += e.anteil_b_cent;
  }
  return ergebnis;
}

export function trend(eintraege: readonly Eintrag[], filter: Filter, heute: Datum): Trend | null {
  const f = ohneGeloeschte(filter);
  const neu = loeseZeitraum({ art: 'relativ', was: 'letzte_3_monate' }, heute);
  const alt = vorperiode(neu);
  const fruehestes = new Datumsindex(eintraege).fruehestes;
  if (fruehestes === undefined || fruehestes > alt.von) return null;

  const summeNeu = summeVon(wendeFilterAn(eintraege, f, heute, neu));
  const summeAlt = summeVon(wendeFilterAn(eintraege, f, heute, alt));
  const differenz = summeNeu - summeAlt;
  // Die Richtung entscheidet auf den ungerundeten Summen (ein Drittel davon sind die Mittel).
  const gleich = Math.abs(differenz) * 20 < Math.abs(summeAlt) || (summeNeu === 0 && summeAlt === 0);
  return {
    richtung: gleich ? 'gleich' : differenz > 0 ? 'mehr' : 'weniger',
    mittel_neu_cent: runde(summeNeu, 3),
    mittel_alt_cent: runde(summeAlt, 3),
    veraenderung_cent: runde(differenz, 3),
    veraenderung_promille: summeAlt > 0 ? runde(differenz * 1000, summeAlt) : null,
    neu,
    alt,
  };
}
