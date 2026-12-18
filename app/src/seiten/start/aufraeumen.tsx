/**
 * „Händler aufräumen“ (Rückmeldung 18.12.2026): Bestehende Einträge wie „Amazon Ernst“ oder „Billa Gutschein Franz“
 * bekommen auf Wunsch den Händler „Amazon“ bzw. „Billa“, der Rest wandert in die Notiz. Die Startseite zeigt dazu eine
 * Hinweiszeile; das Blatt listet jeden Vorschlag mit Häkchen. Gespeichert wird über den normalen Weg (Version, Abgleich).
 */
import { aufraeumVorschlaege, type AufraeumVorschlag } from '@haushalt/shared/haendlername';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { useMemo, useState } from 'preact/hooks';
import { istVorfuehrung } from '../../daten/sperre';
import { Blatt } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { speichereEintrag } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { alsEingabe, formularAusEintrag } from '../erfassen/formular';

export const AUFRAEUMEN_WEG_SCHLUESSEL = 'hr.aufraeumen.weg';

/** Vorschläge, die man mit „Nicht ändern“ abgelehnt hat (Eintrags-ID und Händler zu dem Zeitpunkt). */
function abgelehnt(): Set<string> {
  try {
    const roh = localStorage.getItem(AUFRAEUMEN_WEG_SCHLUESSEL);
    return new Set(roh ? (JSON.parse(roh) as string[]) : []);
  } catch {
    return new Set();
  }
}

function lehneAb(v: readonly AufraeumVorschlag[]): void {
  try {
    const s = abgelehnt();
    for (const x of v) s.add(schluessel(x));
    localStorage.setItem(AUFRAEUMEN_WEG_SCHLUESSEL, JSON.stringify([...s]));
  } catch {
    // nur eine Hilfe
  }
}

const schluessel = (v: AufraeumVorschlag) => `${v.eintrag.id}|${v.eintrag.haendler}`;

/** Offene Vorschläge ohne die abgelehnten; in der Vorführung keine. */
export function offeneVorschlaege(): AufraeumVorschlag[] {
  if (istVorfuehrung()) return [];
  const weg = abgelehnt();
  return aufraeumVorschlaege(z.eintraege.value).filter((v) => !weg.has(schluessel(v)));
}

export function AufraeumBlatt({ offen, vorschlaege, onSchliessen }: { offen: boolean; vorschlaege: readonly AufraeumVorschlag[]; onSchliessen: () => void }) {
  const [aus, setzeAus] = useState<Set<string>>(new Set());
  const [laeuft, setzeLaeuft] = useState(false);
  const [fehler, setzeFehler] = useState<string | null>(null);
  const gewaehlt = useMemo(() => vorschlaege.filter((v) => !aus.has(v.eintrag.id)), [vorschlaege, aus]);

  const uebernehmen = async () => {
    setzeLaeuft(true);
    setzeFehler(null);
    let schiefgegangen = 0;
    for (const v of gewaehlt) {
      const f = formularAusEintrag(v.eintrag);
      const r = await speichereEintrag(alsEingabe({ ...f, haendler: v.haendler, notiz: v.notiz }), v.eintrag.version);
      if (!r.ok) schiefgegangen++;
    }
    lehneAb(vorschlaege.filter((v) => aus.has(v.eintrag.id)));
    setzeLaeuft(false);
    if (schiefgegangen > 0) {
      setzeFehler(schiefgegangen === 1 ? 'Ein Eintrag ließ sich nicht ändern.' : `${schiefgegangen} Einträge ließen sich nicht ändern.`);
      return;
    }
    onSchliessen();
  };

  return (
    <Blatt
      offen={offen}
      titel="Händler aufräumen"
      onSchliessen={onSchliessen}
      fuss={
        <div class="aufraeumen-knoepfe">
          <Knopf
            art="neben"
            onClick={() => {
              lehneAb(vorschlaege);
              onSchliessen();
            }}
          >
            Alles lassen
          </Knopf>
          <Knopf art="haupt" breit gesperrt={gewaehlt.length === 0} zustand={laeuft ? 'laedt' : 'normal'} onClick={() => void uebernehmen()}>
            {gewaehlt.length === 1 ? '1 Eintrag ändern' : `${gewaehlt.length} Einträge ändern`}
          </Knopf>
        </div>
      }
    >
      <p class="nebentext">
        Bei diesen Einträgen steht ein Vermerk im Händler. Getrennt zählt die Auswertung alle Einkäufe beim selben Händler
        zusammen, und der Vermerk steht in der Notiz.
      </p>
      <ul class="aufraeumen-liste">
        {vorschlaege.map((v) => {
          const an = !aus.has(v.eintrag.id);
          return (
            <li key={v.eintrag.id}>
              <label class="aufraeumen-zeile">
                <input
                  type="checkbox"
                  checked={an}
                  onChange={() => {
                    const n = new Set(aus);
                    if (an) n.add(v.eintrag.id);
                    else n.delete(v.eintrag.id);
                    setzeAus(n);
                  }}
                />
                <span class="aufraeumen-text">
                  <span class="aufraeumen-alt">
                    {v.eintrag.haendler} · {zeigeBetrag(v.eintrag.betrag_cent)}
                  </span>
                  <span>
                    Händler <strong>{v.haendler}</strong>, Notiz <strong>{v.notiz}</strong>
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {fehler ? (
        <p class="feld-fehler" role="alert">
          {fehler}
        </p>
      ) : null}
    </Blatt>
  );
}
