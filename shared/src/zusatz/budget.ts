/** Budget (Teil 2, 2.13.1). Welle 5, Agent 5A. */
import { nichtUmgesetzt } from '../nicht-umgesetzt';
import type { Budget, Eintrag, Kategorie, Monat, Zeitraum } from '../typen';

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
export function budgetFuer(_budgets: readonly Budget[], _schluessel: string, _monat: Monat): number | null {
  return nichtUmgesetzt('budgetFuer');
}

export function budgetStand(_eintraege: readonly Eintrag[], _budgets: readonly Budget[], _schluessel: string, _monat: Monat): BudgetStand {
  return nichtUmgesetzt('budgetStand');
}

export function budgetVerlauf(
  _eintraege: readonly Eintrag[],
  _budgets: readonly Budget[],
  _schluessel: string,
  _zeitraum: Zeitraum,
): BudgetMonat[] {
  return nichtUmgesetzt('budgetVerlauf');
}

/** `*` zuerst, dann Kategorien mit Budget. */
export function budgetUebersicht(
  _eintraege: readonly Eintrag[],
  _budgets: readonly Budget[],
  _kategorien: readonly Kategorie[],
  _monat: Monat,
): { schluessel: string; stand: BudgetStand }[] {
  return nichtUmgesetzt('budgetUebersicht');
}

/** Nur Kategorien mit mindestens einem nicht gelöschten Eintrag. */
export function waehlbareKategorien(_eintraege: readonly Eintrag[], _kategorien: readonly Kategorie[]): Kategorie[] {
  return nichtUmgesetzt('waehlbareKategorien');
}
