/**
 * Budget (Teil 2, 2.13.1). Welle 5, Agent 5A.
 *
 * Gesamtbudget (Schlüssel `*`) und Budgets je Kategorie, beide freiwillig. Für einen Monat gilt die Zeile mit
 * dem größten `ab_monat ≤ Monat`; so behalten frühere Monate ihr altes Budget. Grundmenge: nicht gelöschte
 * Einträge, offen und abgerechnet; Gutschriften (negativ) senken den Verbrauch. Alles in ganzen Cent.
 */
import { BUDGET_GESAMT, type Budget, type Eintrag, type Kategorie, type Monat, type Zeitraum } from '../typen';

export type BudgetStufe = 'kein' | 'ok' | 'achtzig' | 'voll';

export interface BudgetStand {
  budget_cent: number | null;
  verbraucht_cent: number;
  rest_cent: number | null;
  promille: number | null;
  stufe: BudgetStufe;
}

export interface BudgetMonat {
  monat: Monat;
  budget_cent: number | null;
  verbraucht_cent: number;
  /** verbraucht − budget; > 0 = darüber. */
  differenz_cent: number | null;
}

/** Jüngste Zeile mit `ab_monat ≤ monat`; 0 oder keine Zeile → `null`. `schluessel` = Kategorie-ID oder `*`. */
export function budgetFuer(budgets: readonly Budget[], schluessel: string, monat: Monat): number | null {
  let treffer: Budget | null = null;
  for (const b of budgets) {
    if (b.kategorie_id !== schluessel || b.ab_monat > monat) continue;
    if (!treffer || b.ab_monat > treffer.ab_monat || (b.ab_monat === treffer.ab_monat && b.rev >= treffer.rev)) treffer = b;
  }
  return treffer && treffer.monat_cent > 0 ? treffer.monat_cent : null;
}

/** Verbrauch eines Monats für `*` (alle Einträge) oder eine Kategorie. */
export function verbrauchImMonat(eintraege: readonly Eintrag[], schluessel: string, monat: Monat): number {
  let summe = 0;
  for (const e of eintraege) {
    if (e.geloescht || !e.datum.startsWith(monat)) continue;
    if (schluessel !== BUDGET_GESAMT && e.kategorie_id !== schluessel) continue;
    summe += e.betrag_cent;
  }
  return summe;
}

/** Stufe ohne Kommazahlen: `voll` ab 100 %, `achtzig` ab 80 %. */
export function stufeVon(verbraucht_cent: number, budget_cent: number | null): BudgetStufe {
  if (budget_cent === null) return 'kein';
  if (verbraucht_cent >= budget_cent) return 'voll';
  if (verbraucht_cent * 10 >= budget_cent * 8) return 'achtzig';
  return 'ok';
}

export function budgetStand(eintraege: readonly Eintrag[], budgets: readonly Budget[], schluessel: string, monat: Monat): BudgetStand {
  const budget_cent = budgetFuer(budgets, schluessel, monat);
  const verbraucht_cent = verbrauchImMonat(eintraege, schluessel, monat);
  return {
    budget_cent,
    verbraucht_cent,
    rest_cent: budget_cent === null ? null : budget_cent - verbraucht_cent,
    promille: budget_cent === null ? null : Math.floor((verbraucht_cent * 1000) / budget_cent),
    stufe: stufeVon(verbraucht_cent, budget_cent),
  };
}

/** Alle Monate (`JJJJ-MM`), die der Zeitraum berührt. */
export function monateVon(zeitraum: Zeitraum): Monat[] {
  let j = Number(zeitraum.von.slice(0, 4));
  let m = Number(zeitraum.von.slice(5, 7));
  const ende = zeitraum.bis.slice(0, 7);
  const liste: Monat[] = [];
  for (;;) {
    const monat = `${j}-${String(m).padStart(2, '0')}`;
    if (monat > ende) break;
    liste.push(monat);
    m += 1;
    if (m > 12) {
      m = 1;
      j += 1;
    }
  }
  return liste;
}

/** Je Monat des Zeitraums (immer der ganze Monat) Budget, Verbrauch und Differenz. */
export function budgetVerlauf(
  eintraege: readonly Eintrag[],
  budgets: readonly Budget[],
  schluessel: string,
  zeitraum: Zeitraum,
): BudgetMonat[] {
  return monateVon(zeitraum).map((monat) => {
    const budget_cent = budgetFuer(budgets, schluessel, monat);
    const verbraucht_cent = verbrauchImMonat(eintraege, schluessel, monat);
    return { monat, budget_cent, verbraucht_cent, differenz_cent: budget_cent === null ? null : verbraucht_cent - budget_cent };
  });
}

/** `*` zuerst, dann Kategorien mit Budget (in ihrer Reihenfolge). */
export function budgetUebersicht(
  eintraege: readonly Eintrag[],
  budgets: readonly Budget[],
  kategorien: readonly Kategorie[],
  monat: Monat,
): { schluessel: string; stand: BudgetStand }[] {
  const liste: { schluessel: string; stand: BudgetStand }[] = [];
  if (budgetFuer(budgets, BUDGET_GESAMT, monat) !== null) liste.push({ schluessel: BUDGET_GESAMT, stand: budgetStand(eintraege, budgets, BUDGET_GESAMT, monat) });
  for (const k of [...kategorien].sort((a, b) => a.reihenfolge - b.reihenfolge)) {
    if (budgetFuer(budgets, k.id, monat) === null) continue;
    liste.push({ schluessel: k.id, stand: budgetStand(eintraege, budgets, k.id, monat) });
  }
  return liste;
}

/** Summe der Kategorie-Budgets eines Monats (ohne `*`). */
export function budgetSumme(budgets: readonly Budget[], monat: Monat): number {
  const schluessel = new Set(budgets.map((b) => b.kategorie_id).filter((s) => s !== BUDGET_GESAMT));
  let summe = 0;
  for (const s of schluessel) summe += budgetFuer(budgets, s, monat) ?? 0;
  return summe;
}

/** Nur Kategorien mit mindestens einem nicht gelöschten Eintrag. */
export function waehlbareKategorien(eintraege: readonly Eintrag[], kategorien: readonly Kategorie[]): Kategorie[] {
  const benutzt = new Set(eintraege.filter((e) => !e.geloescht).map((e) => e.kategorie_id));
  return kategorien.filter((k) => benutzt.has(k.id)).sort((a, b) => a.reihenfolge - b.reihenfolge);
}
