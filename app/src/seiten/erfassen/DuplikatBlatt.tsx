/**
 * B2a Duplikat: Blatt in Inhaltshöhe vor dem Speichern. Der sichere Knopf „Nicht speichern“ steht oben und ist
 * der Hauptknopf; „Trotzdem speichern“ setzt `kein_duplikat = true`.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag, Kategorie, Namen } from '@haushalt/shared/typen';
import { ANKER } from '../../tour/anker';
import { Blatt, Knopf, Symbol, Teilungsbalken } from '../../ui/index';
import { zeigeTag } from './hilfen';

export interface DuplikatBlattProps {
  offen: boolean;
  /** Der vorhandene Eintrag mit gleichem Betrag. */
  vorhanden: Eintrag | null;
  /** Was man gerade speichern wollte. */
  neu: { haendler: string; betrag_cent: number; datum: string };
  kategorien: readonly Kategorie[];
  namen: Namen;
  heute: string;
  onNichtSpeichern: () => void;
  onTrotzdem: () => void;
}

export function DuplikatBlatt({ offen, vorhanden, neu, kategorien, namen, heute, onNichtSpeichern, onTrotzdem }: DuplikatBlattProps) {
  const k = vorhanden ? kategorien.find((x) => x.id === vorhanden.kategorie_id) : undefined;
  const wasNeu = `${neu.haendler ? `${neu.haendler}, ` : ''}${zeigeBetrag(neu.betrag_cent)} vom ${neu.datum.slice(8, 10)}.${neu.datum.slice(5, 7)}.`;
  return (
    <Blatt offen={offen} titel="Diesen Betrag gibt es schon" onSchliessen={onNichtSpeichern}>
      <div class="duplikat" data-tour={ANKER.duplikat}>
        <p class="duplikat-warnung">
          <Symbol name="warnung" />
          <span>Du wolltest gerade {wasNeu} speichern.</span>
        </p>
        {vorhanden ? (
          <div class="duplikat-eintrag">
            <Symbol name={k?.symbol ?? 'punkt'} />
            <div class="duplikat-text">
              <strong>{vorhanden.haendler || k?.name || 'Ohne Händler'}</strong>
              <span class="nebentext">
                {zeigeTag(vorhanden.datum, heute)}, erfasst von {namen[vorhanden.erfasst_von]}
              </span>
              <Teilungsbalken a_cent={vorhanden.anteil_a_cent} b_cent={vorhanden.anteil_b_cent} namen={namen} groesse="zeile" />
            </div>
            <span class="betrag-zahl">{zeigeBetrag(vorhanden.betrag_cent)}</span>
          </div>
        ) : null}
        <div class="duplikat-knoepfe">
          <Knopf art="haupt" breit onClick={onNichtSpeichern}>
            Nicht speichern
          </Knopf>
          <Knopf art="neben" breit onClick={onTrotzdem}>
            Trotzdem speichern
          </Knopf>
        </div>
      </div>
    </Blatt>
  );
}
