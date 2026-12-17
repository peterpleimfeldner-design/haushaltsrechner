/**
 * „Rückblicke“ unter Mehr (Teil 3, 3.13): alle Monate mit Einträgen, der jüngste zuerst; jeder öffnet seinen
 * Rückblick. Welle 5, Agent 5C.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag } from '@haushalt/shared/typen';
import { geheZu, hashFuer, type SeitenProps } from '../../router';
import { Gerippe } from '../../ui/Gerippe';
import { Leer } from '../../ui/Leer';
import { Symbol } from '../../ui/Symbol';
import { eintraege, geladen } from '../../zustand/index';
import { heute, monatTitel } from './hilfen';
import './rueckblick.css';

export interface MonatsZeile {
  monat: string;
  summe_cent: number;
  anzahl: number;
}

/** Monate mit mindestens einem nicht gelöschten Eintrag bis zum laufenden Monat, absteigend. */
export function monatsListe(liste: readonly Eintrag[], heuteDatum: string): MonatsZeile[] {
  const bis = heuteDatum.slice(0, 7);
  const je = new Map<string, MonatsZeile>();
  for (const e of liste) {
    if (e.geloescht) continue;
    const monat = e.datum.slice(0, 7);
    if (monat > bis) continue;
    const z = je.get(monat) ?? { monat, summe_cent: 0, anzahl: 0 };
    z.summe_cent += e.betrag_cent;
    z.anzahl++;
    je.set(monat, z);
  }
  return [...je.values()].sort((a, b) => (a.monat < b.monat ? 1 : -1));
}

export default function RueckblickeSeite(_props: SeitenProps) {
  const tag = heute();
  return (
    <section class="seite rueckblicke">
      <header class="rueckblick-kopf">
        <button type="button" class="symbolknopf" aria-label="Zurück" onClick={() => history.back()}>
          <Symbol name="zurueck" />
        </button>
        <h1>Rückblicke</h1>
        <span />
      </header>
      {!geladen.value ? (
        <Gerippe form="zeilen" anzahl={4} />
      ) : (
        (() => {
          const zeilen = monatsListe(eintraege.value, tag);
          if (zeilen.length === 0) {
            return <Leer symbol="kalender" satz="Noch keine Einträge. Sobald ihr Belege eintragt, steht hier jeder Monat mit seiner Summe." knopf={{ text: 'Ersten Beleg eintragen', onClick: () => geheZu('/erfassen') }} />;
          }
          return (
            <ul class="rueckblicke-liste">
              {zeilen.map((z) => (
                <li key={z.monat}>
                  <a class="rueckblicke-zeile" href={hashFuer('/rueckblick/:monat', { monat: z.monat })}>
                    <span class="rueckblicke-name">
                      <span>{monatTitel(z.monat, tag)}</span>
                      <span class="nebentext">
                        {z.anzahl} {z.anzahl === 1 ? 'Eintrag' : 'Einträge'}
                        {z.monat === tag.slice(0, 7) ? ', läuft noch' : ''}
                      </span>
                    </span>
                    <span class="rueckblicke-betrag">{zeigeBetrag(z.summe_cent)}</span>
                    <Symbol name="vor" groesse={20} />
                  </a>
                </li>
              ))}
            </ul>
          );
        })()
      )}
    </section>
  );
}
