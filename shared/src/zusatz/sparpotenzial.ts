/**
 * Sparpotenzial aus den eigenen Daten (Teil 2, 2.13.4). Welle 5, Agent 5E.
 *
 * Nur Beobachtungen aus den eigenen Einträgen, keine Kontodaten. Grundmenge: nicht gelöschte Einträge, offen
 * und abgerechnet, Gutschriften negativ. Alle Vergleiche rechnen mit ganzen Cent über Summen (keine
 * gerundeten Mittelwerte in den Bedingungen); gerundete Mittel stehen nur in `daten` für den Satz.
 *
 * Datenmonate: alle vollen Monate vom Monat des frühesten Eintrags bis zum Vormonat von `heute`. Darunter
 * 6 liefert `sparhinweise` nichts.
 */
import type { Bestand } from '../bestand';
import { normalisiereText } from '../filter';
import { runde } from '../geld';
import type { Datum, Eintrag, Monat, Richtwerte, Zeitraum } from '../typen';
import { budgetFuer, monateVon } from './budget';
import { richtwertFuer } from './richtwerte';

export interface Sparhinweis {
  /** z. B. `"ausreisser:restaurant"`. */
  schluessel: string;
  art: 'ausreisser' | 'trend' | 'haendler' | 'richtwert' | 'budget';
  kategorie_id: string;
  je_monat_cent: number;
  daten: Record<string, number | string>;
}

/** Mindestmengen (2.13.4). */
export const MINDEST_MONATE = 6;
export const MINDEST_EINTRAEGE_KATEGORIE = 12;
export const MINDEST_EINKAEUFE_HAENDLER = 5;
/** Unter diesem Betrag je Monat zeigt `waehleHinweis` nichts. */
export const MINDEST_JE_MONAT_CENT = 1000;
/** So viele Monate bleibt ein weggeklickter Hinweis weg (der Monat des Wegklickens zählt mit). */
export const RUHE_MONATE = 3;

function plusMonate(monat: Monat, n: number): Monat {
  const i = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

function abstand(von: Monat, bis: Monat): number {
  return Number(bis.slice(0, 4)) * 12 + Number(bis.slice(5, 7)) - (Number(von.slice(0, 4)) * 12 + Number(von.slice(5, 7)));
}

function gueltige(eintraege: readonly Eintrag[]): Eintrag[] {
  return eintraege.filter((e) => !e.geloescht);
}

function ersterMonat(eintraege: readonly Eintrag[]): Monat | null {
  let erster: string | null = null;
  for (const e of eintraege) if (!e.geloescht && (erster === null || e.datum < erster)) erster = e.datum;
  return erster === null ? null : erster.slice(0, 7);
}

/** Summen je Monat für eine Kategorie oder `*`. */
function summenJeMonat(eintraege: readonly Eintrag[], kategorie_id: string): Map<Monat, number> {
  const m = new Map<Monat, number>();
  for (const e of eintraege) {
    if (e.geloescht) continue;
    if (kategorie_id !== '*' && e.kategorie_id !== kategorie_id) continue;
    const monat = e.datum.slice(0, 7);
    m.set(monat, (m.get(monat) ?? 0) + e.betrag_cent);
  }
  return m;
}

function summeUeber(summen: Map<Monat, number>, monate: readonly Monat[]): number {
  return monate.reduce((s, m) => s + (summen.get(m) ?? 0), 0);
}

/** Monate `von` … `bis` (beide eingeschlossen). */
function monateZwischen(von: Monat, bis: Monat): Monat[] {
  const liste: Monat[] = [];
  for (let m = von; m <= bis; m = plusMonate(m, 1)) liste.push(m);
  return liste;
}

/** Volle Monate mit Daten, höchstens `anzahl`, endend im Vormonat von `heute`. */
function letzteVolleMonate(eintraege: readonly Eintrag[], heute: Datum, anzahl: number): Monat[] {
  const erster = ersterMonat(eintraege);
  if (!erster) return [];
  const letzter = plusMonate(heute.slice(0, 7), -1);
  if (erster > letzter) return [];
  const von = abstand(erster, letzter) + 1 > anzahl ? plusMonate(letzter, -(anzahl - 1)) : erster;
  return monateZwischen(von, letzter);
}

/** Letzte 12 volle Monate, mindestens 6; sonst `null`. */
export function eigenerDurchschnitt(eintraege: readonly Eintrag[], kategorie_id: string, heute: Datum): { mittel_cent: number; monate: number } | null {
  const monate = letzteVolleMonate(eintraege, heute, 12);
  if (monate.length < MINDEST_MONATE) return null;
  const summe = summeUeber(summenJeMonat(eintraege, kategorie_id), monate);
  return { mittel_cent: runde(summe, monate.length), monate: monate.length };
}

/**
 * Monate des Zeitraums, die mindestens 30 % und 30,00 € über dem Mittel der 6 Monate davor liegen. Liegen vor
 * einem Monat weniger als 6 Datenmonate, zählen die vorhandenen (mindestens 3).
 */
export function ausreisserMonate(
  eintraege: readonly Eintrag[],
  kategorie_id: string,
  zeitraum: Zeitraum,
): { monat: Monat; summe_cent: number; mittel_cent: number }[] {
  const erster = ersterMonat(eintraege);
  if (!erster) return [];
  const summen = summenJeMonat(eintraege, kategorie_id);
  const liste: { monat: Monat; summe_cent: number; mittel_cent: number }[] = [];
  for (const monat of monateVon(zeitraum)) {
    const davor = monateZwischen(plusMonate(monat, -6), plusMonate(monat, -1)).filter((m) => m >= erster);
    if (davor.length < 3) continue;
    const summe = summen.get(monat) ?? 0;
    const summe_davor = summeUeber(summen, davor);
    const n = davor.length;
    if (summe_davor <= 0) continue;
    // summe ≥ 1,3 · mittel  und  summe − mittel ≥ 30,00 €, ohne Kommazahlen.
    if (summe * n * 10 >= summe_davor * 13 && summe * n - summe_davor >= 3000 * n) {
      liste.push({ monat, summe_cent: summe, mittel_cent: runde(summe_davor, n) });
    }
  }
  return liste;
}

/** Händlername zum Anzeigen: die häufigste Schreibweise, bei Gleichstand die zuerst gesehene. */
function anzeigeName(namen: readonly string[]): string {
  const zaehler = new Map<string, number>();
  for (const n of namen) zaehler.set(n, (zaehler.get(n) ?? 0) + 1);
  let bester = namen[0] ?? '';
  for (const [n, z] of zaehler) if (z > (zaehler.get(bester) ?? 0)) bester = n;
  return bester;
}

function haendlerHinweis(eintraege: readonly Eintrag[], kategorie_id: string, monate12: readonly Monat[]): Sparhinweis | null {
  const gruppen = new Map<string, { namen: string[]; summe: number; anzahl: number }>();
  const menge = new Set(monate12);
  for (const e of eintraege) {
    if (e.kategorie_id !== kategorie_id || e.betrag_cent <= 0 || !menge.has(e.datum.slice(0, 7))) continue;
    const name = e.haendler.trim();
    if (!name) continue;
    const schluessel = normalisiereText(name);
    const g = gruppen.get(schluessel) ?? { namen: [], summe: 0, anzahl: 0 };
    g.namen.push(name);
    g.summe += e.betrag_cent;
    g.anzahl += 1;
    gruppen.set(schluessel, g);
  }
  const genug = [...gruppen.values()].filter((g) => g.anzahl >= MINDEST_EINKAEUFE_HAENDLER);
  if (genug.length < 2) return null;
  // Höchster und niedrigster Durchschnitt je Einkauf (Vergleich über Kreuzprodukte, ohne Kommazahlen).
  let hoch = genug[0]!;
  let tief = genug[0]!;
  for (const g of genug) {
    if (g.summe * hoch.anzahl > hoch.summe * g.anzahl) hoch = g;
    if (g.summe * tief.anzahl < tief.summe * g.anzahl) tief = g;
  }
  if (hoch === tief || tief.summe <= 0) return null;
  const links = hoch.summe * tief.anzahl; // Schnitt hoch · n_h · n_t
  const rechts = tief.summe * hoch.anzahl; // Schnitt tief · n_h · n_t
  if (links * 100 < rechts * 125 || links - rechts < 500 * hoch.anzahl * tief.anzahl) return null;
  const schnitt_hoch = runde(hoch.summe, hoch.anzahl);
  const schnitt_tief = runde(tief.summe, tief.anzahl);
  return {
    schluessel: `haendler:${kategorie_id}`,
    art: 'haendler',
    kategorie_id,
    // (Unterschied je Einkauf × Einkäufe beim teureren Händler) / 12, über die genauen Summen.
    je_monat_cent: Math.floor((links - rechts) / (tief.anzahl * 12)),
    daten: {
      haendler_hoch: anzeigeName(hoch.namen),
      schnitt_hoch_cent: schnitt_hoch,
      haendler_tief: anzeigeName(tief.namen),
      schnitt_tief_cent: schnitt_tief,
      einkaeufe_hoch: hoch.anzahl,
    },
  };
}

/** Alle Kandidaten, sortiert nach `je_monat_cent` absteigend. */
export function sparhinweise(eintraege: readonly Eintrag[], bestand: Bestand, richtwerte: Richtwerte, heute: Datum): Sparhinweis[] {
  const liste = gueltige(eintraege);
  const monate12 = letzteVolleMonate(liste, heute, 12);
  if (monate12.length < MINDEST_MONATE) return [];
  const letzter = monate12.at(-1)!;
  const monate6 = monate12.slice(-6);
  const menge6 = new Set(monate6);

  // Kategorien mit mindestens 12 Einträgen in den letzten 6 vollen Monaten.
  const anzahl = new Map<string, number>();
  for (const e of liste) if (menge6.has(e.datum.slice(0, 7))) anzahl.set(e.kategorie_id, (anzahl.get(e.kategorie_id) ?? 0) + 1);
  const kategorien = [...anzahl].filter(([, z]) => z >= MINDEST_EINTRAEGE_KATEGORIE).map(([k]) => k).sort();

  const richtwerteAn = bestand.einstellungen.richtwerte === 'an' && richtwerte.werte !== null;
  const budgetAn = bestand.einstellungen.funktion_budget === 'an';
  const kandidaten: Sparhinweis[] = [];

  for (const k of kategorien) {
    const summen = summenJeMonat(liste, k);

    // Ausreißer im letzten vollen Monat.
    const aus = ausreisserMonate(liste, k, { von: `${letzter}-01`, bis: `${letzter}-28` })[0];
    if (aus) {
      const mehr = aus.summe_cent - aus.mittel_cent;
      kandidaten.push({
        schluessel: `ausreisser:${k}`,
        art: 'ausreisser',
        kategorie_id: k,
        je_monat_cent: Math.floor(mehr / 6),
        daten: { monat: aus.monat, summe_cent: aus.summe_cent, mittel_cent: aus.mittel_cent, mehr_cent: mehr },
      });
    }

    // Trend: letzte 3 volle Monate gegen die 3 davor.
    const neu = monate12.slice(-3);
    const alt = monate12.slice(-6, -3);
    if (alt.length === 3) {
      const s_neu = summeUeber(summen, neu);
      const s_alt = summeUeber(summen, alt);
      if (s_alt > 0 && s_neu * 100 >= s_alt * 115 && s_neu - s_alt >= 3000 * 3) {
        const neu_cent = runde(s_neu, 3);
        const alt_cent = runde(s_alt, 3);
        kandidaten.push({ schluessel: `trend:${k}`, art: 'trend', kategorie_id: k, je_monat_cent: neu_cent - alt_cent, daten: { neu_cent, alt_cent } });
      }
    }

    // Händler derselben Kategorie.
    const h = haendlerHinweis(liste, k, monate12);
    if (h) kandidaten.push(h);

    // Richtwert (nur eingeschaltet und mit Werten).
    if (richtwerteAn) {
      const rw = richtwertFuer(richtwerte, k, Number(letzter.slice(0, 4)));
      if (rw !== null && rw > 0) {
        const summe = summeUeber(summen, monate12);
        const n = monate12.length;
        if (summe * 10 >= rw * 12 * n) {
          const mittel = runde(summe, n);
          kandidaten.push({
            schluessel: `richtwert:${k}`,
            art: 'richtwert',
            kategorie_id: k,
            je_monat_cent: mittel - rw,
            daten: { mittel_cent: mittel, richtwert_cent: rw, mehr_cent: mittel - rw },
          });
        }
      }
    }

    // Budget (nur eingeschaltet): in mindestens 3 der letzten 6 Monate darüber.
    if (budgetAn) {
      let mitBudget = 0;
      let darueber = 0;
      let ueberSumme = 0;
      for (const m of monate6) {
        const b = budgetFuer(bestand.budgets, k, m);
        if (b === null) continue;
        mitBudget += 1;
        const v = summen.get(m) ?? 0;
        if (v > b) {
          darueber += 1;
          ueberSumme += v - b;
        }
      }
      if (darueber >= 3) {
        kandidaten.push({
          schluessel: `budget:${k}`,
          art: 'budget',
          kategorie_id: k,
          je_monat_cent: Math.floor(ueberSumme / darueber),
          daten: { monate_darueber: darueber, monate: mitBudget },
        });
      }
    }
  }

  return kandidaten.sort((a, b) => b.je_monat_cent - a.je_monat_cent || a.schluessel.localeCompare(b.schluessel));
}

/** Höchstens einer je Monat. */
export function waehleHinweis(
  kandidaten: readonly Sparhinweis[],
  weggeklickt: readonly { schluessel: string; monat: Monat }[],
  monat: Monat,
): Sparhinweis | null {
  // In diesem Monat schon einen weggeklickt: kein neuer.
  if (weggeklickt.some((w) => w.monat === monat)) return null;
  const ruhig = (h: Sparhinweis) =>
    weggeklickt.some((w) => w.schluessel === h.schluessel && w.monat <= monat && abstand(w.monat, monat) < RUHE_MONATE);
  let bester: Sparhinweis | null = null;
  for (const h of kandidaten) {
    if (h.je_monat_cent < MINDEST_JE_MONAT_CENT || ruhig(h)) continue;
    if (!bester || h.je_monat_cent > bester.je_monat_cent) bester = h;
  }
  return bester;
}
