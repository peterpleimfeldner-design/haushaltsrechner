/**
 * Budget: Hinweise auf der Startseite und im Erfassen-Blatt (Teil 3, 3.13). Welle 5, Agent 5A.
 * Eigener Bündelteil: `index.ts` lädt ihn erst, wenn der Schalter `funktion_budget` an ist.
 *
 * Der Hinweis ist sanft: nie rot, nie eine Sperre. Je Budget, Monat und Stufe erscheint die Zeile auf der
 * Startseite einmal; nach dem Wegtippen merkt sich das Gerät den Schlüssel (`zusatz.budget_gezeigt`).
 */
import { signal } from '@preact/signals';
import type { Bestand } from '@haushalt/shared/bestand';
import { BUDGET_GESAMT, type Eintrag, type Kategorie } from '@haushalt/shared/typen';
import { budgetFuer, budgetUebersicht, stufeVon, verbrauchImMonat, type BudgetStand, type BudgetStufe } from '@haushalt/shared/zusatz/budget';
import { aendereEinstellungen, leseEinstellungen } from '../../einstellungen/index';
import type { EintragEntwurf, Karte } from '../index';

export const GESAMT_NAME = 'Alles zusammen';

/** Ganze Euro mit Tausenderpunkt, abgerundet: 61240 → „612“. */
export function ganzeEuro(cent: number): string {
  const euro = Math.floor(Math.abs(cent) / 100);
  return `${cent < 0 ? '−' : ''}${String(euro).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/** Prozent ohne Kommastelle, abgerundet. */
export function prozentVon(verbraucht_cent: number, budget_cent: number): number {
  return Math.floor((verbraucht_cent * 100) / budget_cent);
}

export function budgetName(schluessel: string, kategorien: readonly Kategorie[]): string {
  if (schluessel === BUDGET_GESAMT) return GESAMT_NAME;
  return kategorien.find((k) => k.id === schluessel)?.name ?? schluessel;
}

function klammer(verbraucht_cent: number, budget_cent: number): string {
  return `(${ganzeEuro(verbraucht_cent)} von ${ganzeEuro(budget_cent)} €)`;
}

/** Über dem Budget, sichtbar in ganzen Euro (612 von 600 €). Gleich viel heißt „erreicht“. */
export function ueberschritten(verbraucht_cent: number, budget_cent: number): boolean {
  return Math.floor(verbraucht_cent / 100) > Math.floor(budget_cent / 100);
}

/** Satz der Startseite. */
export function startSatz(schluessel: string, name: string, stand: BudgetStand): string {
  const budget = stand.budget_cent ?? 0;
  const k = klammer(stand.verbraucht_cent, budget);
  if (stand.stufe === 'voll' && ueberschritten(stand.verbraucht_cent, budget)) {
    const zahlen = `${ganzeEuro(stand.verbraucht_cent)} von ${ganzeEuro(budget)} €`;
    return schluessel === BUDGET_GESAMT ? `Gesamtbudget für diesen Monat überschritten: ${zahlen}.` : `Monatsbudget für ${name} überschritten: ${zahlen}.`;
  }
  if (stand.stufe === 'voll') {
    return schluessel === BUDGET_GESAMT ? `Das Gesamtbudget für diesen Monat ist erreicht ${k}.` : `Das Monatsbudget für ${name} ist erreicht ${k}.`;
  }
  const p = prozentVon(stand.verbraucht_cent, budget);
  return schluessel === BUDGET_GESAMT ? `${GESAMT_NAME}: ${p} % des Monatsbudgets sind verbraucht ${k}.` : `${name}: ${p} % des Monatsbudgets sind verbraucht ${k}.`;
}

/** Satz im Erfassen-Blatt, wenn dieser Eintrag eine Stufe überschreitet. */
export function erfassenSatz(schluessel: string, name: string, verbraucht_cent: number, budget_cent: number, stufe: BudgetStufe): string {
  const k = klammer(verbraucht_cent, budget_cent);
  const wessen = schluessel === BUDGET_GESAMT ? 'des Gesamtbudgets' : `des Budgets für ${name}`;
  if (stufe === 'voll' && ueberschritten(verbraucht_cent, budget_cent)) {
    return schluessel === BUDGET_GESAMT
      ? `Mit diesem Eintrag ist das Gesamtbudget überschritten ${k}.`
      : `Mit diesem Eintrag ist das Budget für ${name} überschritten ${k}.`;
  }
  if (stufe === 'voll') {
    return schluessel === BUDGET_GESAMT ? `Mit diesem Eintrag ist das Gesamtbudget erreicht ${k}.` : `Mit diesem Eintrag ist das Budget für ${name} erreicht ${k}.`;
  }
  return `Mit diesem Eintrag sind ${prozentVon(verbraucht_cent, budget_cent)} % ${wessen} verbraucht ${k}.`;
}

export function merkerSchluessel(schluessel: string, monat: string, stufe: BudgetStufe): string {
  return `${schluessel}|${monat}|${stufe}`;
}

/**
 * Die eine Hinweiszeile für die Startseite: das erste Budget (Gesamt zuerst) mit Stufe 80 % oder voll,
 * dessen Schlüssel noch nicht gemerkt ist. `weg` bekommt den Merker-Schlüssel.
 */
export function budgetKarte(bestand: Bestand, heute: string, gezeigt: readonly string[], weg: (merker: string) => void): Karte | null {
  const monat = heute.slice(0, 7);
  for (const { schluessel, stand } of budgetUebersicht(bestand.eintraege, bestand.budgets, bestand.kategorien, monat)) {
    if (stand.stufe !== 'achtzig' && stand.stufe !== 'voll') continue;
    const merker = merkerSchluessel(schluessel, monat, stand.stufe);
    if (gezeigt.includes(merker)) continue;
    return {
      id: `budget-${merker}`,
      text: startSatz(schluessel, budgetName(schluessel, bestand.kategorien), stand),
      symbol: 'info',
      pfad: '/budgets',
      weg: () => weg(merker),
    };
  }
  return null;
}

const RANG: Record<BudgetStufe, number> = { kein: 0, ok: 1, achtzig: 2, voll: 3 };

/**
 * Satz unter dem Betrag im Erfassen-Blatt, wenn dieser Eintrag beim Budget seiner Kategorie oder beim
 * Gesamtbudget eine Stufe überschreitet. Beim Ändern zählt der alte Stand des Eintrags nicht doppelt.
 * Bei zwei Treffern gewinnt die höhere Stufe, bei Gleichstand die Kategorie.
 */
export function budgetHinweis(entwurf: EintragEntwurf, bestand: Bestand, heute: string): string | null {
  const betrag = entwurf.betrag_cent;
  if (typeof betrag !== 'number' || !Number.isFinite(betrag) || betrag === 0) return null;
  const datum = entwurf.datum && /^\d{4}-\d{2}-\d{2}$/.test(entwurf.datum) ? entwurf.datum : heute;
  const monat = datum.slice(0, 7);
  const vorher: readonly Eintrag[] = bestand.eintraege;
  const ohneAlten = entwurf.id ? vorher.filter((e) => e.id !== entwurf.id) : vorher;
  const neu = { datum, betrag_cent: betrag, kategorie_id: entwurf.kategorie_id ?? '', geloescht: false } as Eintrag;
  const nachher = [...ohneAlten, neu];

  const schluessel = [entwurf.kategorie_id, BUDGET_GESAMT].filter((s): s is string => !!s);
  let bester: { satz: string; rang: number } | null = null;
  for (const s of schluessel) {
    const budget = budgetFuer(bestand.budgets, s, monat);
    if (budget === null) continue;
    const alt = stufeVon(verbrauchImMonat(vorher, s, monat), budget);
    const verbraucht = verbrauchImMonat(nachher, s, monat);
    const jetzt = stufeVon(verbraucht, budget);
    if (RANG[jetzt] <= RANG[alt] || RANG[jetzt] < RANG.achtzig) continue;
    if (bester && bester.rang >= RANG[jetzt]) continue;
    bester = { satz: erfassenSatz(s, budgetName(s, bestand.kategorien), verbraucht, budget, jetzt), rang: RANG[jetzt] };
  }
  return bester?.satz ?? null;
}

// ───────────── Merker am Gerät ─────────────

/** Zählt bei jedem Wegtippen hoch, damit die Startseite neu zeichnet. */
const merkerStand = signal(0);

export function merkeGezeigt(merker: string): void {
  aendereEinstellungen((alt) => {
    if (alt.zusatz.budget_gezeigt.includes(merker)) return alt;
    // Nur die jüngsten Merker behalten; alte Monate kommen nicht wieder.
    const budget_gezeigt = [...alt.zusatz.budget_gezeigt, merker].slice(-120);
    return { ...alt, zusatz: { ...alt.zusatz, budget_gezeigt } };
  });
  merkerStand.value += 1;
}

/** Startkarte mit den Merkern dieses Geräts. */
export function startKarte(bestand: Bestand, heute: string): Karte | null {
  void merkerStand.value;
  return budgetKarte(bestand, heute, leseEinstellungen().zusatz.budget_gezeigt, merkeGezeigt);
}
