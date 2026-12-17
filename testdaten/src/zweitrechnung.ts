/**
 * Zweite, unabhängige Rechnung (Teil 4, 4.3).
 *
 * Bewusst anders geschrieben als `shared/`: Anteile mit `BigInt` und Restklassen statt `Math.floor`,
 * Kalendertage als fortlaufende Tagesnummern (ohne `Date`), Filter als Liste einzelner Prüfungen.
 * Geschrieben nur nach Teil 2 (2.2, 2.3, 2.5, 2.6, 2.10), ohne Blick in `shared/`.
 * Aus `shared/` kommen nur Typen.
 */
import type { Eintrag, Filter, Person, TeilArt, Zeitraum, ZeitraumWahl } from '@haushalt/shared/typen';

// ───────────────────────── Kalendertage als Tagesnummern ─────────────────────────

/** Tage seit 1970-01-01 nach dem gregorianischen Kalender (Verfahren „days from civil“). */
export function tagNr(datum: string): number {
  let j = Number(datum.slice(0, 4));
  const m = Number(datum.slice(5, 7));
  const t = Number(datum.slice(8, 10));
  if (m <= 2) j -= 1;
  const era = Math.floor(j / 400);
  const jde = j - era * 400;
  const tdj = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + t - 1;
  const tde = jde * 365 + Math.floor(jde / 4) - Math.floor(jde / 100) + tdj;
  return era * 146097 + tde - 719468;
}

/** Umkehrung von `tagNr`. */
export function ausTagNr(n: number): string {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const tde = z - era * 146097;
  const jde = Math.floor((tde - Math.floor(tde / 1460) + Math.floor(tde / 36524) - Math.floor(tde / 146096)) / 365);
  const tdj = tde - (365 * jde + Math.floor(jde / 4) - Math.floor(jde / 100));
  const mp = Math.floor((5 * tdj + 2) / 153);
  const t = tdj - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const j = jde + era * 400 + (m <= 2 ? 1 : 0);
  return datumText(j, m, t);
}

function zwei(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function datumText(j: number, m: number, t: number): string {
  return `${String(j).padStart(4, '0')}-${zwei(m)}-${zwei(t)}`;
}

function istSchaltjahr(j: number): boolean {
  return (j % 4 === 0 && j % 100 !== 0) || j % 400 === 0;
}

export function tageImMonat(j: number, m: number): number {
  return [31, istSchaltjahr(j) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
}

/** Monat als fortlaufende Zahl (Jahr × 12 + Monat − 1). */
function monatNr(datum: string): number {
  return Number(datum.slice(0, 4)) * 12 + Number(datum.slice(5, 7)) - 1;
}

function ersterDesMonats(mnr: number): string {
  return datumText(Math.floor(mnr / 12), (mnr % 12) + 1, 1);
}

function letzterDesMonats(mnr: number): string {
  const j = Math.floor(mnr / 12);
  const m = (mnr % 12) + 1;
  return datumText(j, m, tageImMonat(j, m));
}

export function plusTage(datum: string, n: number): string {
  return ausTagNr(tagNr(datum) + n);
}

// ───────────────────────── Anteile, Saldo, Abrechnung (2.2, 2.3) ─────────────────────────

/**
 * Anteile mit ganzen Zahlen in `BigInt`. Die Person, die nicht bezahlt hat, bekommt
 * `(m·n − (m·n mod s)) / s` (Restklasse abgezogen, dann genau teilbar); wer bezahlt hat, den Rest.
 */
export function anteile(betrag: number, zahler: Person, art: TeilArt, teilA: number, teilB: number): { a: number; b: number } {
  const vorzeichen = betrag < 0 ? -1n : 1n;
  const m = BigInt(Math.abs(betrag));
  if (art === 'B') {
    if (BigInt(teilA) + BigInt(teilB) !== m) throw new Error('Fester Betrag: Teile ergeben nicht den Betrag');
    return { a: Number(vorzeichen * BigInt(teilA)), b: Number(vorzeichen * BigInt(teilB)) };
  }
  const s = BigInt(teilA) + BigInt(teilB);
  if (s < 1n) throw new Error('Verhältnis ohne Teile');
  const n = BigInt(zahler === 'A' ? teilB : teilA);
  const produkt = m * n;
  const q = (produkt - (produkt % s)) / s;
  const andere = vorzeichen * q;
  const eigene = BigInt(betrag) - andere;
  return zahler === 'A' ? { a: Number(eigene), b: Number(andere) } : { a: Number(andere), b: Number(eigene) };
}

/** Saldo-Beitrag: > 0 heißt, B schuldet A. */
export function saldoBeitrag(e: Pick<Eintrag, 'bezahlt_von' | 'anteil_a_cent' | 'anteil_b_cent'>): number {
  return e.bezahlt_von === 'A' ? e.anteil_b_cent : 0 - e.anteil_a_cent;
}

export interface Abrechnungszahlen {
  ids: string[];
  anzahl: number;
  von_datum: string | null;
  summe_cent: number;
  bezahlt_a_cent: number;
  bezahlt_b_cent: number;
  anteil_a_cent: number;
  anteil_b_cent: number;
  saldo_cent: number;
}

/** Zählt die gegebenen Einträge zusammen; die Anteile rechnet die zweite Rechnung selbst. */
export function zaehleZusammen(menge: Eintrag[]): Abrechnungszahlen {
  let summe = 0n;
  let bezahltA = 0n;
  let bezahltB = 0n;
  let anteilA = 0n;
  let anteilB = 0n;
  let saldo = 0n;
  let von: string | null = null;
  for (const e of menge) {
    const { a, b } = anteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
    summe += BigInt(e.betrag_cent);
    if (e.bezahlt_von === 'A') bezahltA += BigInt(e.betrag_cent);
    else bezahltB += BigInt(e.betrag_cent);
    anteilA += BigInt(a);
    anteilB += BigInt(b);
    saldo += BigInt(saldoBeitrag({ bezahlt_von: e.bezahlt_von, anteil_a_cent: a, anteil_b_cent: b }));
    if (von === null || e.datum < von) von = e.datum;
  }
  if (bezahltA + bezahltB !== summe || anteilA + anteilB !== summe || saldo !== bezahltA - anteilA) {
    throw new Error('Zweite Rechnung: Gleichungen der Abrechnung verletzt');
  }
  return {
    ids: menge.map((e) => e.id).sort(),
    anzahl: menge.length,
    von_datum: von,
    summe_cent: Number(summe),
    bezahlt_a_cent: Number(bezahltA),
    bezahlt_b_cent: Number(bezahltB),
    anteil_a_cent: Number(anteilA),
    anteil_b_cent: Number(anteilB),
    saldo_cent: Number(saldo),
  };
}

/** Offene Abrechnung: nicht gelöscht, nicht abgerechnet, Datum bis zum Stichtag. */
export function abrechnung(eintraege: Eintrag[], bis: string): Abrechnungszahlen {
  return zaehleZusammen(eintraege.filter((e) => !e.geloescht && e.abrechnung_id === '' && e.datum <= bis));
}

/** Zahlen einer abgeschlossenen Abrechnung aus den Einträgen mit dieser `abrechnung_id`. */
export function abgeschlossen(eintraege: Eintrag[], id: string): Abrechnungszahlen {
  return zaehleZusammen(eintraege.filter((e) => !e.geloescht && e.abrechnung_id === id));
}

/** Kaufmännisch runden mit ganzen Zahlen: floor((2·|z| + n) / (2·n)) mit dem Vorzeichen von z. */
export function runde(z: number, n: number): number {
  const bz = BigInt(Math.abs(z));
  const bn = BigInt(n);
  const r = Number((2n * bz + bn) / (2n * bn));
  return z < 0 ? 0 - r : r;
}

export function standAnzeige(z: Abrechnungszahlen, person: Person): { richtung: 'bekommt' | 'zahlt' | 'quitt'; betrag_cent: number; auslenkung_promille: number } {
  const roh = runde(z.saldo_cent * 1000, Math.max(Math.abs(z.summe_cent), 1));
  const auslenkung = Math.max(-1000, Math.min(1000, roh));
  const vorne = person === 'A' ? z.saldo_cent : -z.saldo_cent;
  const richtung = vorne > 0 ? 'bekommt' : vorne < 0 ? 'zahlt' : 'quitt';
  return { richtung, betrag_cent: Math.abs(z.saldo_cent), auslenkung_promille: auslenkung };
}

// ───────────────────────── Duplikate und Betragssuche (2.5, 2.6) ─────────────────────────

function verbunden(x: Eintrag, y: Eintrag): boolean {
  return x.korrektur_zu === y.id || y.korrektur_zu === x.id;
}

/** Paare „Vielleicht doppelt“: je Paar `[früher erfasst, später erfasst]`, sortiert. */
export function moeglicheDoppelte(eintraege: Eintrag[]): [string, string][] {
  const aktiv = eintraege.filter((e) => !e.geloescht);
  const paare: [string, string][] = [];
  for (let i = 0; i < aktiv.length; i++) {
    for (let k = i + 1; k < aktiv.length; k++) {
      const x = aktiv[i]!;
      const y = aktiv[k]!;
      if (x.betrag_cent !== y.betrag_cent || verbunden(x, y)) continue;
      if (Math.abs(tagNr(x.datum) - tagNr(y.datum)) > 7) continue;
      const [frueher, spaeter] = x.erfasst_am < y.erfasst_am || (x.erfasst_am === y.erfasst_am && x.id < y.id) ? [x, y] : [y, x];
      if (spaeter.kein_duplikat) continue;
      paare.push([frueher.id, spaeter.id]);
    }
  }
  return paare.sort((p, q) => (p[0] + '|' + p[1] < q[0] + '|' + q[1] ? -1 : 1));
}

export interface Suchtreffer {
  id: string;
  genau: boolean;
  /** Abstand der Beträge ohne Vorzeichen, ohne Vorzeichen. */
  differenz_cent: number;
  /** Abstand der Tage zum Bezugsdatum, ohne Vorzeichen. */
  tage_abstand: number;
}

export function betragssuche(eintraege: Eintrag[], betrag: number, bezug: string): Suchtreffer[] {
  const tb = tagNr(bezug);
  const treffer: (Suchtreffer & { erfasst_am: string })[] = [];
  for (const e of eintraege) {
    if (e.geloescht) continue;
    const diff = Math.abs(Math.abs(e.betrag_cent) - Math.abs(betrag));
    const t = tagNr(e.datum);
    if (diff > 100 || t < tb - 60 || t > tb + 7) continue;
    treffer.push({ id: e.id, genau: diff === 0, differenz_cent: diff, tage_abstand: Math.abs(t - tb), erfasst_am: e.erfasst_am });
  }
  treffer.sort((x, y) => x.differenz_cent - y.differenz_cent || x.tage_abstand - y.tage_abstand || (x.erfasst_am > y.erfasst_am ? -1 : x.erfasst_am < y.erfasst_am ? 1 : 0));
  return treffer.map(({ erfasst_am: _weg, ...rest }) => rest);
}

// ───────────────────────── Zeiträume (2.10.1) ─────────────────────────

export function loeseZeitraum(w: ZeitraumWahl, heute: string, fruehestes?: string): Zeitraum {
  const hm = monatNr(heute);
  const hj = Number(heute.slice(0, 4));
  const quartalStart = hm - (hm % 3);
  switch (w.art) {
    case 'monat': {
      const m = w.jahr * 12 + w.monat - 1;
      return { von: ersterDesMonats(m), bis: letzterDesMonats(m) };
    }
    case 'quartal': {
      const m = w.jahr * 12 + (w.quartal - 1) * 3;
      return { von: ersterDesMonats(m), bis: letzterDesMonats(m + 2) };
    }
    case 'jahr':
      return { von: datumText(w.jahr, 1, 1), bis: datumText(w.jahr, 12, 31) };
    case 'bereich':
      return { von: w.von, bis: w.bis };
    case 'relativ':
      switch (w.was) {
        case 'dieser_monat':
          return { von: ersterDesMonats(hm), bis: heute };
        case 'letzter_monat':
          return { von: ersterDesMonats(hm - 1), bis: letzterDesMonats(hm - 1) };
        case 'dieses_quartal':
          return { von: ersterDesMonats(quartalStart), bis: heute };
        case 'letztes_quartal':
          return { von: ersterDesMonats(quartalStart - 3), bis: letzterDesMonats(quartalStart - 1) };
        case 'dieses_jahr':
          return { von: datumText(hj, 1, 1), bis: heute };
        case 'letztes_jahr':
          return { von: datumText(hj - 1, 1, 1), bis: datumText(hj - 1, 12, 31) };
        case 'letzte_3_monate':
          return { von: ersterDesMonats(hm - 3), bis: letzterDesMonats(hm - 1) };
        case 'letzte_12_monate':
          return { von: ersterDesMonats(hm - 12), bis: letzterDesMonats(hm - 1) };
        case 'alles':
          return { von: fruehestes ?? heute, bis: heute };
      }
  }
}

export function vorperiode(z: Zeitraum): Zeitraum {
  if (z.von.slice(8) === '01') {
    const vm = monatNr(z.von);
    const bm = monatNr(z.bis);
    const anzahl = bm - vm + 1;
    const bj = Number(z.bis.slice(0, 4));
    const bmon = Number(z.bis.slice(5, 7));
    const bt = Number(z.bis.slice(8, 10));
    const warLetzter = bt === tageImMonat(bj, bmon);
    const neu = bm - anzahl;
    const nj = Math.floor(neu / 12);
    const nmon = (neu % 12) + 1;
    const letzter = tageImMonat(nj, nmon);
    return { von: ersterDesMonats(vm - anzahl), bis: datumText(nj, nmon, warLetzter ? letzter : Math.min(bt, letzter)) };
  }
  const n = tagNr(z.bis) - tagNr(z.von) + 1;
  return { von: plusTage(z.von, -n), bis: plusTage(z.von, -1) };
}

function einJahrZurueck(d: string): string {
  const j = Number(d.slice(0, 4)) - 1;
  const rest = d.slice(5) === '02-29' ? '02-28' : d.slice(5);
  return `${String(j).padStart(4, '0')}-${rest}`;
}

export function vorjahr(z: Zeitraum): Zeitraum {
  return { von: einJahrZurueck(z.von), bis: einJahrZurueck(z.bis) };
}

export type Schritt = 'monat' | 'quartal' | 'jahr';

export function schritte(z: Zeitraum, schritt: Schritt): { schluessel: string; von: string; bis: string }[] {
  const aus: { schluessel: string; von: string; bis: string }[] = [];
  const breite = schritt === 'monat' ? 1 : schritt === 'quartal' ? 3 : 12;
  let m = monatNr(z.von);
  m -= m % breite;
  const ende = monatNr(z.bis);
  while (m <= ende) {
    const j = Math.floor(m / 12);
    const schluessel = schritt === 'monat' ? `${j}-${zwei((m % 12) + 1)}` : schritt === 'quartal' ? `${j}-Q${Math.floor((m % 12) / 3) + 1}` : String(j);
    const von = ersterDesMonats(m);
    const bis = letzterDesMonats(m + breite - 1);
    aus.push({ schluessel, von: von < z.von ? z.von : von, bis: bis > z.bis ? z.bis : bis });
    m += breite;
  }
  return aus;
}

// ───────────────────────── Filter (2.10.2) ─────────────────────────

/** Leerzeichen am Rand weg, mehrfache zusammen, klein, Umlaute und Akzente auf den Grundbuchstaben, ß → ss. */
export function normalisiere(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** Liest ein Wort als Betrag in Cent (vereinfachte, eigene Fassung der Regeln aus 2.1); sonst `null`. */
export function wortAlsBetrag(wort: string): number | null {
  const w = wort.replace(/€|eur/g, '');
  let r = /^(\d+)$/.exec(w);
  if (r) return Number(r[1]) * 100;
  r = /^(\d+)[.,](\d{1,2})$/.exec(w);
  if (r) return Number(r[1]) * 100 + Number(r[2]!.padEnd(2, '0'));
  r = /^(\d{1,3})[.,](\d{3})$/.exec(w);
  if (r) return Number(`${r[1]!}${r[2]!}`) * 100;
  r = /^(\d{1,3}(?:\.\d{3})+),(\d{1,2})$/.exec(w) ?? /^(\d{1,3}(?:,\d{3})+)\.(\d{1,2})$/.exec(w);
  if (r) return Number(r[1]!.replace(/[.,]/g, '')) * 100 + Number(r[2]!.padEnd(2, '0'));
  return null;
}

/** Zahlungsart, wie sie geliefert wird: eine leere Zelle gilt als `konto`. */
export function zahlungsartVon(e: Eintrag): string {
  return e.zahlungsart_id === '' ? 'konto' : e.zahlungsart_id;
}

export function fruehestesDatum(eintraege: Eintrag[]): string | undefined {
  let f: string | undefined;
  for (const e of eintraege) if (!e.geloescht && (f === undefined || e.datum < f)) f = e.datum;
  return f;
}

type Pruefung = (e: Eintrag) => boolean;

function pruefungen(f: Filter, z: Zeitraum): Pruefung[] {
  const liste: Pruefung[] = [];
  if (!f.geloeschte_zeigen) liste.push((e) => !e.geloescht);
  liste.push((e) => e.datum >= z.von && e.datum <= z.bis);
  if (f.kategorien.length > 0) {
    const k = new Set(f.kategorien);
    liste.push((e) => k.has(e.kategorie_id));
  }
  if (f.bezahlt_von !== null) liste.push((e) => e.bezahlt_von === f.bezahlt_von);
  if (f.zahlungsarten.length > 0) {
    const za = new Set(f.zahlungsarten);
    liste.push((e) => za.has(zahlungsartVon(e)));
  }
  if (f.haendler.length > 0) {
    const h = new Set(f.haendler.map(normalisiere));
    liste.push((e) => h.has(normalisiere(e.haendler)));
  }
  if (f.anlaesse.length > 0) {
    const a = new Set(f.anlaesse.map(normalisiere));
    liste.push((e) => a.has(normalisiere(e.anlass)));
  }
  const woerter = normalisiere(f.text).split(' ').filter((w) => w !== '');
  for (const w of woerter) {
    const betrag = wortAlsBetrag(w);
    liste.push((e) => normalisiere(`${e.notiz} ${e.haendler} ${e.anlass}`).includes(w) || (betrag !== null && Math.abs(e.betrag_cent) === betrag));
  }
  if (f.status === 'offen') liste.push((e) => e.abrechnung_id === '');
  if (f.status === 'abgerechnet') liste.push((e) => e.abrechnung_id !== '');
  if (f.betrag_von_cent !== null) {
    const von = f.betrag_von_cent;
    liste.push((e) => Math.abs(e.betrag_cent) >= von);
  }
  if (f.betrag_bis_cent !== null) {
    const bis = f.betrag_bis_cent;
    liste.push((e) => Math.abs(e.betrag_cent) <= bis);
  }
  if (f.erfasst_von !== null) liste.push((e) => e.erfasst_von === f.erfasst_von);
  if (f.nur_mit_foto) liste.push((e) => e.beleg_datei_id !== '');
  return liste;
}

export function zeitraumVon(eintraege: Eintrag[], f: Filter, heute: string): Zeitraum {
  return loeseZeitraum(f.zeitraum, heute, fruehestesDatum(eintraege));
}

/** Auswahl nach Filter; `zeitraum` ersetzt den Zeitraum des Filters. Reihenfolge bleibt. */
export function filtere(eintraege: Eintrag[], f: Filter, heute: string, zeitraum?: Zeitraum): Eintrag[] {
  const z = zeitraum ?? zeitraumVon(eintraege, f, heute);
  const liste = pruefungen(f, z);
  const aus: Eintrag[] = [];
  for (const e of eintraege) {
    let passt = true;
    for (const p of liste) {
      if (!p(e)) {
        passt = false;
        break;
      }
    }
    if (passt) aus.push(e);
  }
  return aus;
}

// ───────────────────────── Auswertung (2.10.3) ─────────────────────────

function summe(menge: Eintrag[]): number {
  let s = 0n;
  for (const e of menge) s += BigInt(e.betrag_cent);
  return Number(s);
}

/** Gibt es im Zeitraum überhaupt einen nicht gelöschten Eintrag (ohne Filter)? */
function hatEintraege(eintraege: Eintrag[], z: Zeitraum): boolean {
  return eintraege.some((e) => !e.geloescht && e.datum >= z.von && e.datum <= z.bis);
}

function monateIm(z: Zeitraum): number {
  return monatNr(z.bis) - monatNr(z.von) + 1;
}

export interface Vergleich {
  zeitraum: Zeitraum;
  summe_cent: number;
  veraenderung_cent: number;
  veraenderung_promille: number | null;
}

function vergleich(eintraege: Eintrag[], f: Filter, heute: string, eigene: number, z: Zeitraum): Vergleich | null {
  if (!hatEintraege(eintraege, z)) return null;
  const s = summe(filtere(eintraege, f, heute, z));
  const v = eigene - s;
  return { zeitraum: z, summe_cent: s, veraenderung_cent: v, veraenderung_promille: s > 0 ? runde(v * 1000, s) : null };
}

export type Gruppe = 'kategorie' | 'zahlungsart' | 'haendler' | 'anlass' | 'person_bezahlt';

function gruppenSchluessel(e: Eintrag, g: Gruppe): string {
  switch (g) {
    case 'kategorie':
      return e.kategorie_id;
    case 'zahlungsart':
      return zahlungsartVon(e);
    case 'haendler':
      return normalisiere(e.haendler);
    case 'anlass':
      return normalisiere(e.anlass);
    case 'person_bezahlt':
      return e.bezahlt_von;
  }
}

/** Anzeigename je Gruppe: bei Händler und Anlass die Schreibweise des jüngsten Eintrags. */
function anzeigeNamen(menge: Eintrag[], g: Gruppe): Map<string, string> {
  const namen = new Map<string, { text: string; datum: string; erfasst: string }>();
  for (const e of menge) {
    const k = gruppenSchluessel(e, g);
    const text = g === 'haendler' ? e.haendler.trim() : g === 'anlass' ? e.anlass.trim() : k;
    const bisher = namen.get(k);
    if (!bisher || e.datum > bisher.datum || (e.datum === bisher.datum && e.erfasst_am > bisher.erfasst)) {
      namen.set(k, { text: k === '' ? '' : text, datum: e.datum, erfasst: e.erfasst_am });
    }
  }
  return new Map([...namen].map(([k, v]) => [k, v.text]));
}

function vergleicheText(x: string, y: string): number {
  return x < y ? -1 : x > y ? 1 : 0;
}

function bodenTeilung(z: number, n: number): number {
  const bz = BigInt(z);
  const bn = BigInt(n);
  const q = bz / bn;
  return Number(bz % bn !== 0n && bz < 0n ? q - 1n : q);
}

export interface Ranglistenzeile {
  gruppe: string;
  summe_cent: number;
  anzahl: number;
  promille: number;
  durchschnitt_je_eintrag_cent: number;
  durchschnitt_je_monat_cent: number;
  vorperiode_cent: number | null;
  vorjahr_cent: number | null;
}

export function rangliste(eintraege: Eintrag[], f: Filter, heute: string, g: Gruppe, hoechstens?: number): Ranglistenzeile[] {
  const z = zeitraumVon(eintraege, f, heute);
  const menge = filtere(eintraege, f, heute, z);
  const gesamt = summe(menge);
  const monate = monateIm(z);
  const vp = vorperiode(z);
  const vj = vorjahr(z);
  const mengeVp = hatEintraege(eintraege, vp) ? filtere(eintraege, f, heute, vp) : null;
  const mengeVj = hatEintraege(eintraege, vj) ? filtere(eintraege, f, heute, vj) : null;
  const namen = anzeigeNamen(menge, g);
  const gruppen = new Map<string, Eintrag[]>();
  for (const e of menge) {
    const k = gruppenSchluessel(e, g);
    const liste = gruppen.get(k) ?? [];
    liste.push(e);
    gruppen.set(k, liste);
  }
  const zeilen: Ranglistenzeile[] = [];
  for (const [k, liste] of gruppen) {
    const s = summe(liste);
    const ausVergleich = (m: Eintrag[] | null) => (m === null ? null : summe(m.filter((e) => gruppenSchluessel(e, g) === k)));
    zeilen.push({
      gruppe: namen.get(k) ?? k,
      summe_cent: s,
      anzahl: liste.length,
      promille: gesamt > 0 ? bodenTeilung(s * 1000, gesamt) : 0,
      durchschnitt_je_eintrag_cent: runde(s, liste.length),
      durchschnitt_je_monat_cent: runde(s, monate),
      vorperiode_cent: ausVergleich(mengeVp),
      vorjahr_cent: ausVergleich(mengeVj),
    });
  }
  zeilen.sort((x, y) => y.summe_cent - x.summe_cent || vergleicheText(x.gruppe, y.gruppe));
  return hoechstens === undefined ? zeilen : zeilen.slice(0, hoechstens);
}

export function kennzahlen(eintraege: Eintrag[], f: Filter, heute: string) {
  const z = zeitraumVon(eintraege, f, heute);
  const menge = filtere(eintraege, f, heute, z);
  const s = summe(menge);
  const monate = monateIm(z);
  const kat = rangliste(eintraege, f, heute, 'kategorie')[0];
  let groesster: Eintrag | null = null;
  for (const e of menge) {
    if (
      groesster === null ||
      e.betrag_cent > groesster.betrag_cent ||
      (e.betrag_cent === groesster.betrag_cent && (e.datum < groesster.datum || (e.datum === groesster.datum && e.id < groesster.id)))
    ) {
      groesster = e;
    }
  }
  return {
    zeitraum: z,
    summe_cent: s,
    anzahl: menge.length,
    monate,
    durchschnitt_je_monat_cent: runde(s, monate),
    durchschnitt_je_eintrag_cent: menge.length > 0 ? runde(s, menge.length) : 0,
    vorperiode: vergleich(eintraege, f, heute, s, vorperiode(z)),
    vorjahr: vergleich(eintraege, f, heute, s, vorjahr(z)),
    groesste_kategorie: kat ? { kategorie_id: kat.gruppe, summe_cent: kat.summe_cent } : null,
    groesster_eintrag_id: groesster ? groesster.id : null,
  };
}

export function verlauf(eintraege: Eintrag[], f: Filter, heute: string, schritt: Schritt) {
  const z = zeitraumVon(eintraege, f, heute);
  const zeilen = schritte(z, schritt).map((st) => {
    const menge = filtere(eintraege, f, heute, { von: st.von, bis: st.bis });
    let anteilA = 0;
    let anteilB = 0;
    let bezahltA = 0;
    let bezahltB = 0;
    for (const e of menge) {
      const t = anteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
      anteilA += t.a;
      anteilB += t.b;
      if (e.bezahlt_von === 'A') bezahltA += e.betrag_cent;
      else bezahltB += e.betrag_cent;
    }
    const vj = vorjahr({ von: st.von, bis: st.bis });
    return {
      schluessel: st.schluessel,
      von: st.von,
      bis: st.bis,
      summe_cent: summe(menge),
      anzahl: menge.length,
      anteil_a_cent: anteilA,
      anteil_b_cent: anteilB,
      bezahlt_a_cent: bezahltA,
      bezahlt_b_cent: bezahltB,
      vorjahr_summe_cent: hatEintraege(eintraege, vj) ? summe(filtere(eintraege, f, heute, vj)) : null,
      gleitend_cent: null as number | null,
    };
  });
  for (let i = 2; i < zeilen.length; i++) {
    zeilen[i]!.gleitend_cent = runde(zeilen[i]!.summe_cent + zeilen[i - 1]!.summe_cent + zeilen[i - 2]!.summe_cent, 3);
  }
  return zeilen;
}

export function kreuztabelle(eintraege: Eintrag[], f: Filter, heute: string, schritt: Schritt, g: Gruppe, hoechstens = 5) {
  const z = zeitraumVon(eintraege, f, heute);
  const st = schritte(z, schritt);
  const menge = filtere(eintraege, f, heute, z);
  const reihen = rangliste(eintraege, f, heute, g);
  const namen = anzeigeNamen(menge, g);
  const nameZuSchluessel = new Map([...namen].map(([k, v]) => [v, k]));
  const werte = (schluessel: Set<string>) =>
    st.map((s) => summe(menge.filter((e) => e.datum >= s.von && e.datum <= s.bis && schluessel.has(gruppenSchluessel(e, g)))));
  const oben = reihen.slice(0, hoechstens);
  const rest = reihen.slice(hoechstens);
  const zeilen = oben.map((r) => ({ gruppe: r.gruppe, werte_cent: werte(new Set([nameZuSchluessel.get(r.gruppe) ?? r.gruppe])), summe_cent: r.summe_cent }));
  const restSchluessel = new Set(rest.map((r) => nameZuSchluessel.get(r.gruppe) ?? r.gruppe));
  return {
    spalten: st.map((s, i) => ({ schluessel: s.schluessel, von: s.von, bis: s.bis, summe_cent: werte(new Set(reihen.map((r) => nameZuSchluessel.get(r.gruppe) ?? r.gruppe)))[i]! })),
    zeilen,
    uebrige: rest.length === 0 ? null : { werte_cent: werte(restSchluessel), summe_cent: rest.reduce((s, r) => s + r.summe_cent, 0), anzahl_gruppen: rest.length },
    summe_cent: summe(menge),
  };
}

export function nachPerson(eintraege: Eintrag[], f: Filter, heute: string) {
  const aus = { bezahlt: { a: 0, b: 0 }, getragen: { a: 0, b: 0 } };
  for (const e of filtere(eintraege, f, heute)) {
    if (e.bezahlt_von === 'A') aus.bezahlt.a += e.betrag_cent;
    else aus.bezahlt.b += e.betrag_cent;
    const t = anteile(e.betrag_cent, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
    aus.getragen.a += t.a;
    aus.getragen.b += t.b;
  }
  return aus;
}

export function trend(eintraege: Eintrag[], f: Filter, heute: string) {
  const hm = monatNr(heute);
  const neu: Zeitraum = { von: ersterDesMonats(hm - 3), bis: letzterDesMonats(hm - 1) };
  const alt: Zeitraum = { von: ersterDesMonats(hm - 6), bis: letzterDesMonats(hm - 4) };
  const frueh = fruehestesDatum(eintraege);
  if (frueh === undefined || frueh > alt.von) return null;
  const mittelNeu = runde(summe(filtere(eintraege, f, heute, neu)), 3);
  const mittelAlt = runde(summe(filtere(eintraege, f, heute, alt)), 3);
  const v = mittelNeu - mittelAlt;
  const gleich = (mittelNeu === 0 && mittelAlt === 0) || Math.abs(v) * 20 < Math.abs(mittelAlt);
  return {
    richtung: gleich ? 'gleich' : v > 0 ? 'mehr' : 'weniger',
    mittel_neu_cent: mittelNeu,
    mittel_alt_cent: mittelAlt,
    veraenderung_cent: v,
    veraenderung_promille: mittelAlt > 0 ? runde(v * 1000, mittelAlt) : null,
    neu,
    alt,
  };
}

export interface ZahlungsartSumme {
  ids: string[];
  anzahl: number;
  summe_cent: number;
  bezahlt_a_cent: number;
  bezahlt_b_cent: number;
}

/** Summen je Zahlungsart über alle nicht gelöschten Einträge im Zeitraum (offen und abgerechnet). */
export function zahlungsartSummen(eintraege: Eintrag[], z: Zeitraum): Record<string, ZahlungsartSumme> {
  const aus: Record<string, ZahlungsartSumme> = {};
  for (const e of eintraege) {
    if (e.geloescht || e.datum < z.von || e.datum > z.bis) continue;
    const k = zahlungsartVon(e);
    const s = (aus[k] ??= { ids: [], anzahl: 0, summe_cent: 0, bezahlt_a_cent: 0, bezahlt_b_cent: 0 });
    s.ids.push(e.id);
    s.anzahl += 1;
    s.summe_cent += e.betrag_cent;
    if (e.bezahlt_von === 'A') s.bezahlt_a_cent += e.betrag_cent;
    else s.bezahlt_b_cent += e.betrag_cent;
  }
  return aus;
}
