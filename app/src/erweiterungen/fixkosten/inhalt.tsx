/**
 * Inhalt der Fixkosten-Übersicht (Teil 3, 3.13): Summe je Monat und Jahr, Anteile im Jahr als
 * Teilungsbalken, darunter jede wiederkehrende Ausgabe mit Betrag, Takt, nächster Fälligkeit und Jahreswert.
 * Gemeinsam für die Seite unter Mehr und die Ansicht in der Auswertung. Welle 5, Agent 5C.
 */
import { zeigeDatum } from '@haushalt/shared/datum';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Kategorie, Namen, Vorlage } from '@haushalt/shared/typen';
import { fixkosten, intervallText } from '@haushalt/shared/zusatz/fixkosten';
import { Leer } from '../../ui/Leer';
import { Symbol } from '../../ui/Symbol';
import { Teilungsbalken } from '../../ui/Teilungsbalken';
import './fixkosten.css';

export const LEER_SATZ =
  'Trage unter „Wiederkehrende Ausgaben“ ein, was regelmäßig gleich hoch ist. Hier siehst du dann, was das im Jahr ausmacht.';

export interface FixkostenInhaltProps {
  vorlagen: readonly Vorlage[];
  kategorien: readonly Kategorie[];
  namen: Namen;
  heute: string;
  /** Öffnet „Mehr → Wiederkehrende Ausgaben“. */
  zuWiederkehrend: () => void;
}

/** Wer trägt es, wenn nur eine Person zahlt: „, nur Peter“. */
function nurText(a: number, b: number, namen: Namen): string {
  if (a !== 0 && b === 0) return `, nur ${namen.A}`;
  if (b !== 0 && a === 0) return `, nur ${namen.B}`;
  return '';
}

export function FixkostenInhalt({ vorlagen, kategorien, namen, heute, zuWiederkehrend }: FixkostenInhaltProps) {
  const f = fixkosten(vorlagen, heute);
  if (f.zeilen.length === 0) {
    return <Leer symbol="kalender" satz={LEER_SATZ} knopf={{ text: 'Wiederkehrende Ausgaben', onClick: zuWiederkehrend }} />;
  }
  const vorlage = new Map(vorlagen.map((v) => [v.id, v]));
  return (
    <div class="fixkosten">
      <div class="fixkosten-summen">
        <p class="fixkosten-summe">
          <span class="fixkosten-zahl">{zeigeBetrag(f.summe_monat_cent)}</span>
          <span class="nebentext">im Monat</span>
        </p>
        <p class="fixkosten-summe fixkosten-summe-jahr">
          <span class="fixkosten-zahl">{zeigeBetrag(f.summe_jahr_cent)}</span>
          <span class="nebentext">im Jahr</span>
        </p>
      </div>
      <div class="fixkosten-anteile">
        <Teilungsbalken a_cent={f.jahr_a_cent} b_cent={f.jahr_b_cent} namen={namen} groesse="gross" />
        <p class="nebentext">Anteile im Jahr</p>
      </div>
      <ul class="fixkosten-liste">
        {f.zeilen.map((z) => {
          const v = vorlage.get(z.vorlage_id)!;
          const symbol = kategorien.find((k) => k.id === z.kategorie_id)?.symbol ?? 'punkt';
          const naechste = z.naechste_faelligkeit === '' ? '' : `, nächste am ${zeigeDatum(z.naechste_faelligkeit).slice(0, 6)}`;
          return (
            <li key={z.vorlage_id} class="fixkosten-zeile">
              <span class="zeile-symbol">
                <Symbol name={symbol} />
              </span>
              <span class="fixkosten-mitte">
                <span class="fixkosten-name">{z.haendler || kategorien.find((k) => k.id === z.kategorie_id)?.name || 'Ohne Namen'}</span>
                <span class="nebentext">
                  {zeigeBetrag(v.betrag_cent)} {intervallText(v.intervall_monate)}
                  {naechste}
                  {nurText(z.jahr_a_cent, z.jahr_b_cent, namen)}
                </span>
              </span>
              <span class="fixkosten-betraege">
                <span class="fixkosten-monat">{zeigeBetrag(z.monat_cent)}</span>
                <span class="nebentext">{zeigeBetrag(z.jahr_cent)} im Jahr</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p class="nebentext">
        Ändern unter{' '}
        <a href="#/mehr/wiederkehrend" onClick={(e) => (e.preventDefault(), zuWiederkehrend())}>
          Mehr, Wiederkehrende Ausgaben
        </a>
        .
      </p>
    </div>
  );
}
