/**
 * Mehr → Nicht gesendet (Teil 3, B7): Aktionen im Zustand `fehler`. Je Aktion: was, warum, „Bearbeiten“
 * (bzw. „Noch einmal senden“ oder die Wahl der Fassung bei einem Konflikt) und „Verwerfen“.
 * `ZU_GROSS`: Das Foto ist zu groß; es bleibt nur „Verwerfen“ und neu fotografieren.
 */
import { useSignal } from '@preact/signals';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { WarteAktion } from '../../daten/quelle';
import { geheZu } from '../../router';
import { Knopf } from '../../ui/Knopf';
import { Leer } from '../../ui/Leer';
import { loeseKonflikt, verwerfeAktion, wiederholeAktion } from '../../zustand/aktionen';
import { konflikte, nichtGesendet } from '../../zustand/index';
import { Kopf, Meldung } from './gemeinsam';
import { TEXT } from './texte';

type Roh = Record<string, unknown>;

/** Was die Aktion tun sollte, in einem Satz. */
export function wasText(w: Pick<WarteAktion, 'aktion' | 'daten'>): string {
  const d = (w.daten ?? {}) as Roh;
  const eintrag = (d['eintrag'] ?? d['neu'] ?? {}) as Roh;
  const beschreibung = () => {
    const teile: string[] = [];
    if (typeof eintrag['haendler'] === 'string' && eintrag['haendler']) teile.push(eintrag['haendler']);
    if (typeof eintrag['betrag_cent'] === 'number') teile.push(zeigeBetrag(eintrag['betrag_cent']));
    return teile.length ? `: ${teile.join(', ')}` : '';
  };
  switch (w.aktion) {
    case 'eintrag_speichern':
      return d['basis_version'] === null ? `Neuer Eintrag${beschreibung()}` : `Geänderter Eintrag${beschreibung()}`;
    case 'eintrag_loeschen':
      return d['geloescht'] === false ? 'Eintrag wiederherstellen' : 'Eintrag löschen';
    case 'eintrag_korrigieren':
      return `Korrektur eines abgerechneten Eintrags${beschreibung()}`;
    case 'beleg_auslesen':
      return 'Foto eines Belegs';
    case 'kategorien_speichern':
      return 'Änderung an den Kategorien';
    case 'zahlungsarten_speichern':
      return 'Änderung an den Zahlungsarten';
    case 'filter_speichern':
      return 'Gespeicherter Filter';
    case 'einstellungen_speichern':
      return 'Änderung an den gemeinsamen Einstellungen';
    case 'konto_geprueft_setzen':
      return '„Konto geprüft bis“';
    case 'wiederkehrend_speichern':
      return 'Wiederkehrende Ausgabe';
    case 'abrechnung_abschliessen':
      return 'Abrechnung abschließen';
    case 'abrechnung_ausgeglichen':
      return 'Abrechnung als ausgeglichen markieren';
    case 'abrechnung_zuruecknehmen':
      return 'Abrechnung zurücknehmen';
    default:
      return 'Änderung';
  }
}

/** Warum die Aktion nicht angenommen wurde, mit dem, was man tun kann. */
export function warumText(code: string | undefined, text?: string): string {
  switch (code) {
    case 'ZU_GROSS':
      return 'Das Foto ist zu groß zum Senden (mehr als 3 MB). Verwirf es und fotografiere den Beleg noch einmal.';
    case 'KONFLIKT':
      return 'Jemand hat das inzwischen anders geändert. Wähle, welche Fassung gilt.';
    case 'GESPERRT':
      return 'Der Eintrag ist schon abgerechnet. Betrag, Datum und Teilung lassen sich nicht mehr ändern.';
    case 'NICHT_GEFUNDEN':
      return 'Das gibt es im Haushaltsbuch nicht mehr.';
    case 'ABWEICHUNG':
      return 'Die Zahlen haben sich inzwischen geändert. Bitte die Abrechnung neu ansehen.';
    case 'UNGUELTIG':
      return text ? `Eine Angabe passt nicht: ${text}` : 'Eine Angabe passt nicht.';
    default:
      return text || 'Das Haushaltsbuch hat die Änderung nicht angenommen.';
  }
}

function eintragId(w: WarteAktion): string | null {
  const d = (w.daten ?? {}) as Roh;
  const e = d['eintrag'] as Roh | undefined;
  if (typeof e?.['id'] === 'string') return e['id'];
  if (typeof d['id'] === 'string' && w.aktion === 'eintrag_loeschen') return d['id'];
  if (typeof d['original_id'] === 'string') return d['original_id'];
  return null;
}

export function NichtGesendet() {
  const meldung = useSignal<string | null>(null);
  const liste = nichtGesendet.value;
  const konfliktIds = new Set(konflikte.value.map((k) => k.op_id));

  const verwirf = async (op_id: string) => {
    await verwerfeAktion(op_id);
    meldung.value = TEXT.verworfen;
  };

  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <Kopf titel={TEXT.nichtGesendet} />
      {meldung.value ? <Meldung art="gut">{meldung.value}</Meldung> : null}
      {liste.length === 0 ? (
        <Leer symbol="haekchen" satz={TEXT.nichtGesendetLeer} />
      ) : (
        <>
          <p class="nebentext mehr-satz">{TEXT.nichtGesendetSatz}</p>
          <ul class="liste mehr-liste" aria-label={TEXT.nichtGesendet}>
            {liste.map((w) => {
              const code = w.fehler?.code;
              const id = eintragId(w);
              const konflikt = code === 'KONFLIKT' && konfliktIds.has(w.op_id);
              return (
                <li key={w.op_id} class="mehr-fehler" data-code={code}>
                  <p class="mehr-zeile-titel">{wasText(w)}</p>
                  <p class="nebentext">{warumText(code, w.fehler?.text)}</p>
                  <div class="mehr-knoepfe">
                    {konflikt ? (
                      <>
                        <Knopf art="neben" onClick={() => void loeseKonflikt(w.op_id, 'meine')}>
                          {TEXT.meineFassung}
                        </Knopf>
                        <Knopf art="neben" onClick={() => void loeseKonflikt(w.op_id, 'andere')}>
                          {TEXT.andereFassung}
                        </Knopf>
                      </>
                    ) : code === 'ZU_GROSS' ? null : w.aktion.startsWith('eintrag_') && id && code !== 'NICHT_GEFUNDEN' ? (
                      <Knopf art="neben" onClick={() => geheZu('/eintrag/:id', { id })}>
                        {TEXT.bearbeiten}
                      </Knopf>
                    ) : (
                      <Knopf art="neben" onClick={() => void wiederholeAktion(w.op_id)}>
                        {TEXT.nochmalSenden}
                      </Knopf>
                    )}
                    <Knopf art="gefahr" onClick={() => void verwirf(w.op_id)}>
                      {TEXT.verwerfen}
                    </Knopf>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
