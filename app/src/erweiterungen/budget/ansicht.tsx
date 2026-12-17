/**
 * Ansicht „Budget“ der Auswertung (Teil 3, 3.13). Welle 5, Agent 5A.
 * (1) Für den gewählten Monat je Budget ein Balken mit Marke beim Budget, „Alles zusammen“ zuerst.
 * (2) Tabelle Monat × Budget mit „darüber“ / „darunter“ und Differenz, als Wort und Pfeil.
 * (3) Verlauf mit Budgetlinie: Monatsbalken und das Budget als Stufenlinie, umschaltbar je Budget.
 *
 * Budgets gelten für alle Einträge eines Monats; die übrigen Kriterien des Filters wirken hier nicht.
 * Keine Signalfarbe: über dem Budget zu liegen ist kein Fehler, nur eine Auskunft.
 */
import { fruehestesDatum, loeseZeitraum } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { BUDGET_GESAMT, type Budget, type Kategorie } from '@haushalt/shared/typen';
import { budgetFuer, budgetUebersicht, budgetVerlauf, monateVon, type BudgetMonat } from '@haushalt/shared/zusatz/budget';
import { useMemo, useState } from 'preact/hooks';
import { geheZu } from '../../router';
import { Abschnitt, schrittName } from '../../seiten/auswertung/ansichten/gemeinsam';
import type { AnsichtProps } from '../../seiten/auswertung/vertrag';
import { Auswahl } from '../../ui/Auswahl';
import { Balkendiagramm } from '../../ui/Balkendiagramm';
import { DiagrammRahmen } from '../../ui/DiagrammRahmen';
import { prozent } from '../../ui/format';
import { Leer } from '../../ui/Leer';
import { Symbol } from '../../ui/Symbol';
import { budgetName } from './logik';
import './budget.css';

/** Monat `JJJJ-MM` plus `n` Monate. */
function plusMonate(monat: string, n: number): string {
  const i = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1 + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

/** Gewählter Monat (letzter Monat des Zeitraums, höchstens der laufende) und die Monate für Tabelle und Verlauf. */
export function budgetMonate(p: Pick<AnsichtProps, 'eintraege' | 'filter' | 'heute'>): { monat: string; monate: string[] } {
  const zeitraum = loeseZeitraum(p.filter.zeitraum, p.heute, fruehestesDatum(p.eintraege));
  const jetzt = p.heute.slice(0, 7);
  const imZeitraum = monateVon(zeitraum).filter((m) => m <= jetzt);
  const monat = imZeitraum.at(-1) ?? jetzt;
  if (imZeitraum.length <= 1) return { monat, monate: Array.from({ length: 12 }, (_, i) => plusMonate(monat, i - 11)) };
  return { monat, monate: imZeitraum.slice(-24) };
}

/** Schlüssel mit Budget in mindestens einem der Monate: `*` zuerst, dann Kategorien in ihrer Reihenfolge. */
export function budgetSchluessel(budgets: readonly Budget[], kategorien: readonly Kategorie[], monate: readonly string[]): string[] {
  const hat = (s: string) => monate.some((m) => budgetFuer(budgets, s, m) !== null);
  const liste = hat(BUDGET_GESAMT) ? [BUDGET_GESAMT] : [];
  const bekannt = new Set(kategorien.map((k) => k.id));
  for (const k of [...kategorien].sort((a, b) => a.reihenfolge - b.reihenfolge)) if (hat(k.id)) liste.push(k.id);
  // Budget einer Kategorie, die es nicht mehr gibt: trotzdem zeigen.
  for (const s of new Set(budgets.map((b) => b.kategorie_id))) if (s !== BUDGET_GESAMT && !bekannt.has(s) && hat(s)) liste.push(s);
  return liste;
}

/** „darüber“ / „darunter“ / „genau“ mit Pfeil und Betrag. */
export function Abweichung({ differenz_cent }: { differenz_cent: number | null }) {
  if (differenz_cent === null) return <span class="budget-ohne">–</span>;
  if (differenz_cent === 0) {
    return (
      <span class="budget-abweichung" data-richtung="genau">
        <Symbol name="gleich" groesse={16} />
        genau
      </span>
    );
  }
  const darueber = differenz_cent > 0;
  return (
    <span class="budget-abweichung" data-richtung={darueber ? 'darueber' : 'darunter'}>
      <Symbol name={darueber ? 'mehr' : 'weniger'} groesse={16} />
      {darueber ? 'darüber' : 'darunter'} {zeigeBetrag(Math.abs(differenz_cent))}
    </span>
  );
}

function MonatsBalken({ monat, p }: { monat: string; p: AnsichtProps }) {
  const { bestand, eintraege } = p;
  const zeilen = budgetUebersicht(eintraege, bestand.budgets, bestand.kategorien, monat);
  const titel = `Budgets im ${schrittName(monat).langname}`;
  if (zeilen.length === 0) return <p class="nebentext">Für {schrittName(monat).langname} gibt es kein Budget.</p>;
  const grafik = (
    <ul class="budget-rang" aria-label={titel}>
      {zeilen.map(({ schluessel, stand }) => {
        const budget = stand.budget_cent ?? 0;
        const basis = Math.max(budget, stand.verbraucht_cent, 1);
        return (
          <li key={schluessel} class="budget-rang-zeile">
            <span class="budget-rang-kopf">
              <span class="budget-rang-name">{budgetName(schluessel, bestand.kategorien)}</span>
              <span class="budget-zahl">
                {zeigeBetrag(stand.verbraucht_cent)} von {zeigeBetrag(budget)}
              </span>
            </span>
            <span class="budget-spur" aria-hidden="true">
              {stand.verbraucht_cent > 0 ? <span class="budget-fuellung" style={{ '--anteil': prozent(stand.verbraucht_cent, basis) }} /> : null}
              <span class="budget-marke" style={{ '--marke': prozent(budget, basis) }} />
            </span>
            <Abweichung differenz_cent={stand.verbraucht_cent - budget} />
          </li>
        );
      })}
    </ul>
  );
  const tabelle = (
    <table class="tabelle">
      <caption>{titel}</caption>
      <thead>
        <tr>
          <th scope="col">Budget</th>
          <th scope="col">Verbraucht</th>
          <th scope="col">Budget</th>
          <th scope="col">Abweichung</th>
        </tr>
      </thead>
      <tbody>
        {zeilen.map(({ schluessel, stand }) => (
          <tr key={schluessel}>
            <th scope="row">{budgetName(schluessel, bestand.kategorien)}</th>
            <td>{zeigeBetrag(stand.verbraucht_cent)}</td>
            <td>{zeigeBetrag(stand.budget_cent ?? 0)}</td>
            <td>
              <Abweichung differenz_cent={stand.verbraucht_cent - (stand.budget_cent ?? 0)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return <DiagrammRahmen titel={titel} grafik={grafik} tabelle={tabelle} />;
}

function MonatsTabelle({ monate, schluessel, p }: { monate: readonly string[]; schluessel: readonly string[]; p: AnsichtProps }) {
  const { bestand, eintraege } = p;
  const verlaeufe = new Map<string, BudgetMonat[]>(
    schluessel.map((s) => [s, budgetVerlauf(eintraege, bestand.budgets, s, { von: `${monate[0]}-01`, bis: `${monate.at(-1)}-28` })]),
  );
  return (
    <div class="diagramm-tabelle ansicht-tabelle-fest">
      <table class="tabelle budget-tabelle">
        <caption>Je Monat über oder unter dem Budget</caption>
        <thead>
          <tr>
            <th scope="col">Monat</th>
            {schluessel.map((s) => (
              <th scope="col" key={s}>
                {budgetName(s, bestand.kategorien)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...monate].reverse().map((m) => (
            <tr key={m}>
              <th scope="row">{schrittName(m).langname}</th>
              {schluessel.map((s) => {
                const zeile = verlaeufe.get(s)!.find((x) => x.monat === m);
                return (
                  <td key={s}>
                    <Abweichung differenz_cent={zeile?.differenz_cent ?? null} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Verlauf({ monate, schluessel, monat, p }: { monate: readonly string[]; schluessel: readonly string[]; monat: string; p: AnsichtProps }) {
  const { bestand, eintraege } = p;
  const [wahl, setzeWahl] = useState(schluessel[0]!);
  const aktiv = schluessel.includes(wahl) ? wahl : schluessel[0]!;
  const verlauf = useMemo(
    () => budgetVerlauf(eintraege, bestand.budgets, aktiv, { von: `${monate[0]}-01`, bis: `${monate.at(-1)}-28` }),
    [eintraege, bestand.budgets, aktiv, monate],
  );
  const name = budgetName(aktiv, bestand.kategorien);
  const mitBudget = verlauf.filter((m) => m.differenz_cent !== null);
  const darueber = mitBudget.filter((m) => (m.differenz_cent ?? 0) > 0).length;
  return (
    <>
      {schluessel.length > 1 ? (
        <div class="ansicht-schalter">
          <Auswahl
            beschriftung="Budget wählen"
            optionen={schluessel.map((s) => ({ wert: s, name: budgetName(s, bestand.kategorien) }))}
            gewaehlt={[aktiv]}
            onWahl={(w) => w[0] && setzeWahl(w[0])}
          />
        </div>
      ) : null}
      <Balkendiagramm
        titel={`${name}: Ausgaben je Monat und Budget`}
        schritte={verlauf.map((m) => ({ schluessel: m.monat, ...schrittName(m.monat), wert_cent: m.verbraucht_cent }))}
        linien={[{ art: 'budget', name: 'Budget', werte_cent: verlauf.map((m) => m.budget_cent) }]}
        gewaehlt={monat}
        onWahl={(s) => p.setzeZeitraum({ art: 'monat', jahr: Number(s.slice(0, 4)), monat: Number(s.slice(5, 7)) })}
      />
      {mitBudget.length > 0 ? (
        <p class="nebentext budget-satz">
          {name}: in {darueber} von {mitBudget.length} {mitBudget.length === 1 ? 'Monat' : 'Monaten'} über dem Budget.
        </p>
      ) : null}
    </>
  );
}

export function BudgetAnsicht(p: AnsichtProps) {
  const { monat, monate } = budgetMonate(p);
  const schluessel = budgetSchluessel(p.bestand.budgets, p.bestand.kategorien, [...monate, monat]);
  if (schluessel.length === 0) {
    return (
      <Leer
        symbol="muenzen"
        satz="Es gibt noch kein Budget. Unter „Mehr“ und „Budgets“ legt ihr fest, wie viel ihr im Monat ausgeben wollt."
        knopf={{ text: 'Budgets festlegen', onClick: () => geheZu('/budgets') }}
      />
    );
  }
  return (
    <div class="ansicht budget-ansicht" data-ansicht="budget">
      <Abschnitt>
        <MonatsBalken monat={monat} p={p} />
      </Abschnitt>
      <Abschnitt titel="Verlauf mit Budgetlinie">
        <Verlauf monate={monate} schluessel={schluessel} monat={monat} p={p} />
      </Abschnitt>
      <Abschnitt titel="Über oder unter dem Budget">
        <MonatsTabelle monate={monate} schluessel={schluessel} p={p} />
      </Abschnitt>
    </div>
  );
}
