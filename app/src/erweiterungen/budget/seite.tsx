/**
 * Mehr → Budgets (Teil 3, 3.13; Mockup „ZusatzBudgets“). Welle 5, Agent 5A.
 * Oben „Alles zusammen“ (Gesamtbudget), darunter die schon benutzten Kategorien, je mit Feld „im Monat“
 * (leer = kein Budget) und dem Verbrauch des laufenden Monats. Eine Änderung gilt ab dem laufenden Monat;
 * frühere Monate behalten ihr Budget (Zeile mit neuem `ab_monat`).
 */
import { useSignal } from '@preact/signals';
import { leseBetrag, zeigeBetrag } from '@haushalt/shared/geld';
import { BUDGET_GESAMT, type Kategorie } from '@haushalt/shared/typen';
import { budgetFuer, budgetStand, budgetSumme, waehlbareKategorien } from '@haushalt/shared/zusatz/budget';
import type { SeitenProps } from '../../router';
import { heute } from '../../seiten/erfassen/hilfen';
import { erfolgText, fehlerText, Kopf, Laedt, Meldung, type MeldungArt } from '../../seiten/mehr/gemeinsam';
import { MONATE } from '../../seiten/auswertung/ansichten/gemeinsam';
import { prozent } from '../../ui/format';
import { Symbol } from '../../ui/Symbol';
import { speichereBudgets } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { ganzeEuro, GESAMT_NAME, prozentVon } from './logik';
import './budget.css';

/** Budget als Text im Feld: „1.400“ oder „450,50“; kein Budget → leer. */
export function feldText(cent: number | null): string {
  if (cent === null) return '';
  return cent % 100 === 0 ? ganzeEuro(cent) : zeigeBetrag(cent).replace(/ €$/, '');
}

/** Eingabe → Cent; leer = 0 (kein Budget); ungültig oder negativ → `null`. */
export function feldWert(text: string): number | null {
  if (text.trim() === '') return 0;
  const cent = leseBetrag(text);
  if (cent === null || cent < 0 || cent > 9_999_999) return null;
  return cent;
}

interface Zeile {
  schluessel: string;
  name: string;
  symbol: string;
}

export default function Seite(_props: SeitenProps) {
  const meldung = useSignal<{ art: MeldungArt; text: string } | null>(null);
  const fehler = useSignal<Record<string, string>>({});
  const h = heute();
  const monat = h.slice(0, 7);
  const monatsName = MONATE[Number(monat.slice(5, 7)) - 1] ?? monat;
  const eintraege = z.eintraege.value;
  const budgets = z.budgets.value;
  const kategorien: readonly Kategorie[] = z.kategorien.value;

  // Benutzte Kategorien und solche, die schon ein Budget haben (damit man es wieder leeren kann).
  const benutzt = waehlbareKategorien(eintraege, kategorien);
  const mitBudget = kategorien.filter((k) => budgetFuer(budgets, k.id, monat) !== null && !benutzt.includes(k));
  const zeilen: Zeile[] = [
    { schluessel: BUDGET_GESAMT, name: GESAMT_NAME, symbol: 'haus' },
    ...[...benutzt, ...mitBudget].sort((a, b) => a.reihenfolge - b.reihenfolge).map((k) => ({ schluessel: k.id, name: k.name, symbol: k.symbol })),
  ];

  const speichere = async (schluessel: string, text: string) => {
    const wert = feldWert(text);
    if (wert === null) {
      fehler.value = { ...fehler.value, [schluessel]: 'Bitte einen Betrag in Euro eingeben, zum Beispiel 450.' };
      return;
    }
    const { [schluessel]: _weg, ...rest } = fehler.value;
    fehler.value = rest;
    if (wert === (budgetFuer(budgets, schluessel, monat) ?? 0)) return;
    const r = await speichereBudgets([{ kategorie_id: schluessel, ab_monat: monat, monat_cent: wert }]);
    const f = fehlerText(r);
    meldung.value = f ? { art: 'fehler', text: f } : { art: 'gut', text: erfolgText() };
  };

  const gesamt = budgetFuer(budgets, BUDGET_GESAMT, monat);
  const summe = budgetSumme(budgets, monat);

  return (
    <section class="seite mehr budget-seite" aria-labelledby="mehr-titel">
      <Kopf titel="Budgets" />
      <p class="nebentext mehr-satz">
        Beträge im Monat. Eine Änderung gilt ab {monatsName}, frühere Monate behalten ihr Budget.
      </p>
      {meldung.value ? <Meldung art={meldung.value.art}>{meldung.value.text}</Meldung> : null}
      <Laedt>
        <ul class="liste mehr-liste" aria-label="Budgets">
          {zeilen.map((zeile, i) => {
            const stand = budgetStand(eintraege, budgets, zeile.schluessel, monat);
            const id = `budget-feld-${i}`;
            const feldFehler = fehler.value[zeile.schluessel];
            const verbraucht = zeigeBetrag(stand.verbraucht_cent);
            return (
              <li key={zeile.schluessel} class="budget-zeile">
                <span class="mehr-symbol" aria-hidden="true">
                  <Symbol name={zeile.symbol} groesse={20} />
                </span>
                <label class="budget-zeile-name" for={id}>
                  {zeile.name}
                </label>
                <span class="budget-feld">
                  <input
                    key={`${zeile.schluessel}-${stand.budget_cent ?? 0}`}
                    id={id}
                    class="feld-eingabe"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="kein"
                    aria-describedby={`${id}-stand`}
                    aria-invalid={feldFehler ? 'true' : undefined}
                    defaultValue={feldText(stand.budget_cent)}
                    onChange={(e) => void speichere(zeile.schluessel, (e.currentTarget as HTMLInputElement).value)}
                  />
                  <span class="budget-feld-euro" aria-hidden="true">
                    €
                  </span>
                </span>
                {stand.budget_cent !== null ? (
                  <span class="budget-spur" aria-hidden="true">
                    {stand.verbraucht_cent > 0 ? (
                      <span class="budget-fuellung" style={{ '--anteil': prozent(stand.verbraucht_cent, Math.max(stand.budget_cent, stand.verbraucht_cent)) }} />
                    ) : null}
                  </span>
                ) : null}
                <p class="budget-zeile-stand" id={`${id}-stand`}>
                  {stand.budget_cent !== null
                    ? `${i === 0 ? `${monatsName}: ` : ''}${verbraucht} verbraucht, ${prozentVon(stand.verbraucht_cent, stand.budget_cent)} %`
                    : `${verbraucht} in diesem Monat`}
                </p>
                {feldFehler ? (
                  <p class="feld-fehler" role="alert">
                    {feldFehler}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
        {gesamt !== null && summe > 0 && summe !== gesamt ? (
          <p class="nebentext budget-summe">
            Die Budgets der Kategorien ergeben zusammen {ganzeEuro(summe)} €, das Gesamtbudget ist {ganzeEuro(gesamt)} €.
          </p>
        ) : null}
      </Laedt>
    </section>
  );
}
