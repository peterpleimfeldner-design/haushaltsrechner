/**
 * Erfolge, Team-Ziele und Belohnungen (Teil 2, 2.13.6). Welle 5, Agent 5D.
 *
 * Keine Punkte, keine Rangliste. Persönliche Abzeichen zählen nach `erfasst_von` (nicht gelöschte Einträge,
 * ohne `wiederkehrend` und `korrektur`, erfasst bis heute). Team-Ziele ergeben zwei Zeilen (A und B), weil
 * sich beide gegenseitig beschenken. App und Server (`abzeichen_pruefen`) rechnen mit denselben Funktionen.
 *
 * Auslegungen: Ein Monat ohne Einträge unterbricht die Serie nicht und zählt nicht mit. `erreicht_am` ist bei
 * Zählern der Wiener Kalendertag von `erfasst_am` des entscheidenden Eintrags, bei Serien der Abschlusstag,
 * an dem die Serie die Länge erreicht hat, bei `budget_gesamt` der Erste des Folgemonats.
 */
import type { Bestand } from '../bestand';
import { heuteWien, letzterTagImMonat } from '../datum';
import {
  BUDGET_GESAMT,
  type Abrechnung,
  type AbzeichenId,
  type AbzeichenZeile,
  type Datum,
  type Eintrag,
  type Monat,
  type PersoenlichesAbzeichen,
  type Person,
  type TeamZiel,
  type Wunsch,
} from '../typen';
import { budgetFuer, verbrauchImMonat } from './budget';

export interface Serie {
  laenge: number;
  seit_monat: Monat | null;
  laufender_monat_offen: boolean;
}

export interface ErreichtesAbzeichen {
  abzeichen_id: AbzeichenId;
  empfaenger: Person;
  team: boolean;
  erreicht_am: Datum;
}

export interface Fortschritt {
  abzeichen_id: AbzeichenId;
  team: boolean;
  person?: Person;
  ziel: number;
  ist_a: number;
  ist_b: number;
  erreicht: boolean;
}

/** Ziel je persönlichem Abzeichen. */
export const PERSOENLICHE_ZIELE: Record<PersoenlichesAbzeichen, number> = { erstes_foto: 1, eintraege_50: 50, eintraege_250: 250, nachtrag_10: 10 };
/** Mindestens so viele Fotos je Person für `fotos_50`. */
export const FOTOS_JE_PERSON = 10;

// ───────────────────────── Monate und Tage ─────────────────────────

function monatsletzter(monat: Monat): Datum {
  const j = Number(monat.slice(0, 4));
  const m = Number(monat.slice(5, 7));
  return `${monat}-${String(letzterTagImMonat(j, m)).padStart(2, '0')}`;
}

function plusMonat(monat: Monat, n: number): Monat {
  const z = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1 + n;
  return `${Math.floor(z / 12)}-${String((z % 12) + 1).padStart(2, '0')}`;
}

/** Letzter Tag, an dem ein Abschluss den Monat noch pünktlich macht (10. des Folgemonats). */
function frist(monat: Monat): Datum {
  return `${plusMonat(monat, 1)}-10`;
}

/** Wiener Kalendertag eines Zeitpunkts. */
function tagVon(zeitpunkt: string): Datum {
  const d = new Date(zeitpunkt);
  return Number.isNaN(d.getTime()) ? zeitpunkt.slice(0, 10) : heuteWien(d);
}

function monateMitEintraegen(eintraege: readonly Eintrag[], bis: Datum | null): Set<Monat> {
  const s = new Set<Monat>();
  for (const e of eintraege) if (!e.geloescht && (bis === null || e.datum <= bis)) s.add(e.datum.slice(0, 7));
  return s;
}

/** Frühester Tag, an dem eine gültige Abrechnung den Monat pünktlich abgeschlossen hat; sonst `null`. */
function puenktlichAm(abrechnungen: readonly Abrechnung[], monat: Monat, heute: Datum | null): Datum | null {
  const letzter = monatsletzter(monat);
  const grenze = frist(monat);
  let best: Datum | null = null;
  for (const a of abrechnungen) {
    if (a.status !== 'abgeschlossen' || a.bis_datum < letzter) continue;
    const tag = tagVon(a.abgeschlossen_am);
    if (tag > grenze || (heute !== null && tag > heute)) continue;
    if (best === null || tag < best) best = tag;
  }
  return best;
}

// ───────────────────────── Pünktlich und Serie ─────────────────────────

export function istPuenktlich(abrechnungen: readonly Abrechnung[], eintraege: readonly Eintrag[], monat: Monat): boolean {
  if (!monateMitEintraegen(eintraege, null).has(monat)) return true;
  return puenktlichAm(abrechnungen, monat, null) !== null;
}

export function serie(abrechnungen: readonly Abrechnung[], eintraege: readonly Eintrag[], heute: Datum): Serie {
  const monate = monateMitEintraegen(eintraege, heute);
  const ergebnis: Serie = { laenge: 0, seit_monat: null, laufender_monat_offen: false };
  if (monate.size === 0) return ergebnis;
  const erster = [...monate].sort()[0]!;
  const letzterVoller = plusMonat(heute.slice(0, 7), -1);
  for (let m = letzterVoller; m >= erster; m = plusMonat(m, -1)) {
    if (!monate.has(m)) continue;
    if (puenktlichAm(abrechnungen, m, heute) !== null) {
      ergebnis.laenge++;
      ergebnis.seit_monat = m;
    } else if (m === letzterVoller && heute <= frist(m)) {
      ergebnis.laufender_monat_offen = true;
    } else {
      break;
    }
  }
  return ergebnis;
}

/** Erster Tag, an dem die Serie die Länge `ziel` hatte (über die ganze Geschichte), sonst `null`. */
function serieErreichtAm(abrechnungen: readonly Abrechnung[], eintraege: readonly Eintrag[], heute: Datum, ziel: number): Datum | null {
  const monate = monateMitEintraegen(eintraege, heute);
  if (monate.size === 0) return null;
  const erster = [...monate].sort()[0]!;
  const bis = heute.slice(0, 7);
  let lauf: Datum[] = [];
  let best: Datum | null = null;
  for (let m = erster; m <= bis; m = plusMonat(m, 1)) {
    if (!monate.has(m)) continue;
    const tag = puenktlichAm(abrechnungen, m, heute);
    if (tag === null) {
      lauf = [];
      continue;
    }
    lauf.push(tag);
    if (lauf.length >= ziel) {
      const am = lauf.slice(-ziel).reduce((x, y) => (y > x ? y : x));
      if (best === null || am < best) best = am;
    }
  }
  return best;
}

// ───────────────────────── Abzeichen ─────────────────────────

/** Einträge, die für Abzeichen zählen, nach `erfasst_am` geordnet. */
function zaehlendeEintraege(eintraege: readonly Eintrag[], heute: Datum): { e: Eintrag; tag: Datum }[] {
  return eintraege
    .filter((e) => !e.geloescht && e.quelle !== 'wiederkehrend' && e.quelle !== 'korrektur')
    .map((e) => ({ e, tag: tagVon(e.erfasst_am) }))
    .filter((x) => x.tag <= heute)
    .sort((x, y) => (x.e.erfasst_am < y.e.erfasst_am ? -1 : x.e.erfasst_am > y.e.erfasst_am ? 1 : x.e.id < y.e.id ? -1 : 1));
}

const BEDINGUNG: Record<PersoenlichesAbzeichen, (e: Eintrag) => boolean> = {
  erstes_foto: (e) => e.beleg_datei_id !== '',
  eintraege_50: () => true,
  eintraege_250: () => true,
  nachtrag_10: (e) => e.quelle === 'nachtrag',
};

function persoenlich(liste: readonly { e: Eintrag; tag: Datum }[], id: PersoenlichesAbzeichen, p: Person): { ist: number; am: Datum | null } {
  let ist = 0;
  let am: Datum | null = null;
  for (const x of liste) {
    if (x.e.erfasst_von !== p || !BEDINGUNG[id](x.e)) continue;
    ist++;
    if (ist === PERSOENLICHE_ZIELE[id]) am = x.tag;
  }
  return { ist, am };
}

function fotos(liste: readonly { e: Eintrag; tag: Datum }[]): { a: number; b: number; am: Datum | null } {
  let a = 0;
  let b = 0;
  let am: Datum | null = null;
  for (const x of liste) {
    if (x.e.beleg_datei_id === '') continue;
    if (x.e.erfasst_von === 'A') a++;
    else b++;
    if (am === null && a + b >= 50 && a >= FOTOS_JE_PERSON && b >= FOTOS_JE_PERSON) am = x.tag;
  }
  return { a, b, am };
}

function kontenStand(bestand: Bestand, heute: Datum): { a: boolean; b: boolean } {
  const grenze = monatsletzter(plusMonat(heute.slice(0, 7), -1));
  const ok = (p: Person) => {
    const d = bestand.pruefstand.find((z) => z.person === p)?.geprueft_bis ?? '';
    return d !== '' && d >= grenze;
  };
  return { a: ok('A'), b: ok('B') };
}

function kontenErreichtAm(bestand: Bestand, heute: Datum): Datum | null {
  const zeilen = bestand.abzeichen.filter((z) => z.abzeichen_id === 'konten_geprueft').map((z) => z.erreicht_am).sort();
  if (zeilen.length > 0) return zeilen[0]!;
  const tag = Number(heute.slice(8, 10));
  if (tag < 1 || tag > 10) return null;
  const k = kontenStand(bestand, heute);
  return k.a && k.b ? heute : null;
}

function budgetAn(bestand: Bestand): boolean {
  return bestand.einstellungen.funktion_budget === 'an';
}

function budgetErreichtAm(bestand: Bestand, heute: Datum): Datum | null {
  if (!budgetAn(bestand)) return null;
  const ab = bestand.budgets.filter((b) => b.kategorie_id === BUDGET_GESAMT).map((b) => b.ab_monat).sort();
  if (ab.length === 0) return null;
  const letzterVoller = plusMonat(heute.slice(0, 7), -1);
  for (let m = ab[0]!; m <= letzterVoller; m = plusMonat(m, 1)) {
    const budget = budgetFuer(bestand.budgets, BUDGET_GESAMT, m);
    if (budget !== null && verbrauchImMonat(bestand.eintraege, BUDGET_GESAMT, m) < budget) return `${plusMonat(m, 1)}-01`;
  }
  return null;
}

function erreichteTeamZiele(bestand: Bestand, heute: Datum, liste: readonly { e: Eintrag; tag: Datum }[]): Map<TeamZiel, Datum> {
  const r = new Map<TeamZiel, Datum>();
  const abschluesse = bestand.abrechnungen.filter((a) => a.status === 'abgeschlossen').map((a) => tagVon(a.abgeschlossen_am)).filter((t) => t <= heute).sort();
  if (abschluesse.length > 0) r.set('erster_abschluss', abschluesse[0]!);
  const s3 = serieErreichtAm(bestand.abrechnungen, bestand.eintraege, heute, 3);
  if (s3) r.set('serie_3', s3);
  const s6 = serieErreichtAm(bestand.abrechnungen, bestand.eintraege, heute, 6);
  if (s6) r.set('serie_6', s6);
  const f = fotos(liste).am;
  if (f) r.set('fotos_50', f);
  const k = kontenErreichtAm(bestand, heute);
  if (k) r.set('konten_geprueft', k);
  const b = budgetErreichtAm(bestand, heute);
  if (b) r.set('budget_gesamt', b);
  return r;
}

const PERSOENLICH: readonly PersoenlichesAbzeichen[] = ['erstes_foto', 'eintraege_50', 'eintraege_250', 'nachtrag_10'];
const TEAM: readonly TeamZiel[] = ['erster_abschluss', 'serie_3', 'serie_6', 'fotos_50', 'konten_geprueft', 'budget_gesamt'];

/** Persönliches Abzeichen: eine Zeile; Team-Ziel: zwei (A und B). */
export function abzeichen(bestand: Bestand, heute: Datum): ErreichtesAbzeichen[] {
  const liste = zaehlendeEintraege(bestand.eintraege, heute);
  const r: ErreichtesAbzeichen[] = [];
  for (const p of ['A', 'B'] as const) {
    for (const id of PERSOENLICH) {
      const { am } = persoenlich(liste, id, p);
      if (am) r.push({ abzeichen_id: id, empfaenger: p, team: false, erreicht_am: am });
    }
  }
  const team = erreichteTeamZiele(bestand, heute, liste);
  for (const id of TEAM) {
    const am = team.get(id);
    if (!am) continue;
    r.push({ abzeichen_id: id, empfaenger: 'A', team: true, erreicht_am: am });
    r.push({ abzeichen_id: id, empfaenger: 'B', team: true, erreicht_am: am });
  }
  return r;
}

export function fortschritt(bestand: Bestand, heute: Datum): Fortschritt[] {
  const liste = zaehlendeEintraege(bestand.eintraege, heute);
  const r: Fortschritt[] = [];
  for (const p of ['A', 'B'] as const) {
    for (const id of PERSOENLICH) {
      const { ist, am } = persoenlich(liste, id, p);
      const ziel = PERSOENLICHE_ZIELE[id];
      r.push({ abzeichen_id: id, team: false, person: p, ziel, ist_a: p === 'A' ? ist : 0, ist_b: p === 'B' ? ist : 0, erreicht: am !== null });
    }
  }
  const team = erreichteTeamZiele(bestand, heute, liste);
  const s = serie(bestand.abrechnungen, bestand.eintraege, heute);
  const f = fotos(liste);
  const k = kontenStand(bestand, heute);
  r.push({ abzeichen_id: 'erster_abschluss', team: true, ziel: 1, ist_a: team.has('erster_abschluss') ? 1 : 0, ist_b: 0, erreicht: team.has('erster_abschluss') });
  r.push({ abzeichen_id: 'serie_3', team: true, ziel: 3, ist_a: s.laenge, ist_b: 0, erreicht: team.has('serie_3') });
  r.push({ abzeichen_id: 'serie_6', team: true, ziel: 6, ist_a: s.laenge, ist_b: 0, erreicht: team.has('serie_6') });
  r.push({ abzeichen_id: 'fotos_50', team: true, ziel: 50, ist_a: f.a, ist_b: f.b, erreicht: team.has('fotos_50') });
  r.push({ abzeichen_id: 'konten_geprueft', team: true, ziel: 2, ist_a: k.a ? 1 : 0, ist_b: k.b ? 1 : 0, erreicht: team.has('konten_geprueft') });
  if (budgetAn(bestand)) {
    const monat = heute.slice(0, 7);
    const budget = budgetFuer(bestand.budgets, BUDGET_GESAMT, monat);
    if (budget !== null) {
      r.push({
        abzeichen_id: 'budget_gesamt', team: true, ziel: budget, ist_a: verbrauchImMonat(bestand.eintraege, BUDGET_GESAMT, monat), ist_b: 0,
        erreicht: team.has('budget_gesamt'),
      });
    }
  }
  return r;
}

// ───────────────────────── Wünsche ─────────────────────────

function gleich(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');
}

/** Aktive Wünsche der Person, die nicht in einer offenen Belohnung stecken; sind alle vergeben, wieder alle aktiven. */
export function ziehbareWuensche(wuensche: readonly Wunsch[], abzeichen_zeilen: readonly AbzeichenZeile[], person: Person): Wunsch[] {
  const aktiv = wuensche.filter((w) => w.person === person && !w.geloescht);
  const offen = abzeichen_zeilen.filter((z) => z.empfaenger === person && z.status === 'offen').map((z) => z.wunsch_text);
  const frei = aktiv.filter((w) => !offen.some((t) => gleich(t, w.text)));
  return frei.length > 0 ? frei : aktiv;
}
