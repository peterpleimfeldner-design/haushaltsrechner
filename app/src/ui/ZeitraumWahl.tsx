/**
 * `ZeitraumWahl` (Teil 3, 3.7): Zeile „‹ November 2026 ›“ mit Blättern, darunter die Art (Monat,
 * Quartal, Jahr, eigen). Antippen des Namens öffnet das `ZeitraumBlatt` mit Schnellwahl und Von/Bis.
 * Der Pfeil nach vorn ist gesperrt, wenn der Zeitraum in der Zukunft läge.
 * Den Namen und das Blättern rechnet die Seite (`shared/filter`); der Baustein zeigt nur.
 */
import type { Datum, RelativerZeitraum } from '@haushalt/shared/typen';
import { useEffect, useState } from 'preact/hooks';
import { Auswahl } from './Auswahl';
import { Blatt } from './Blatt';
import { Knopf } from './Knopf';
import { Symbol } from './Symbol';

export type ZeitraumArt = 'monat' | 'quartal' | 'jahr' | 'eigen';

const ARTEN: readonly { wert: ZeitraumArt; name: string }[] = [
  { wert: 'monat', name: 'Monat' },
  { wert: 'quartal', name: 'Quartal' },
  { wert: 'jahr', name: 'Jahr' },
  { wert: 'eigen', name: 'eigen' },
];

export interface ZeitraumWahlProps {
  /** z. B. „November 2026“, „3. Quartal 2026“. */
  name: string;
  art: ZeitraumArt;
  onArt: (art: ZeitraumArt) => void;
  onZurueck: () => void;
  onVor: () => void;
  vorGesperrt: boolean;
  zurueckGesperrt?: boolean;
  onNameTippen: () => void;
}

export function ZeitraumWahl({ name, art, onArt, onZurueck, onVor, vorGesperrt, zurueckGesperrt = false, onNameTippen }: ZeitraumWahlProps) {
  return (
    <div class="zeitraumwahl">
      <div class="zeitraumwahl-zeile">
        <button type="button" class="symbolknopf" aria-label="Zeitraum davor" disabled={zurueckGesperrt} onClick={onZurueck}>
          <Symbol name="zurueck" />
        </button>
        <button type="button" class="zeitraumwahl-name" aria-label={`${name}, Zeitraum wählen`} aria-haspopup="dialog" onClick={onNameTippen}>
          {name}
          <Symbol name="aufklappen" groesse={18} />
        </button>
        <button type="button" class="symbolknopf" aria-label="Zeitraum danach" disabled={vorGesperrt} onClick={onVor}>
          <Symbol name="vor" />
        </button>
      </div>
      <Auswahl
        beschriftung="Art des Zeitraums"
        optionen={ARTEN}
        gewaehlt={[art]}
        onWahl={(w) => {
          const neu = w[0];
          if (neu) onArt(neu as ZeitraumArt);
        }}
      />
    </div>
  );
}

const SCHNELLWAHL: readonly { wert: RelativerZeitraum; name: string }[] = [
  { wert: 'dieser_monat', name: 'Dieser Monat' },
  { wert: 'letzter_monat', name: 'Letzter Monat' },
  { wert: 'dieses_quartal', name: 'Dieses Quartal' },
  { wert: 'letztes_quartal', name: 'Letztes Quartal' },
  { wert: 'dieses_jahr', name: 'Dieses Jahr' },
  { wert: 'letztes_jahr', name: 'Letztes Jahr' },
  { wert: 'letzte_3_monate', name: 'Letzte 3 Monate' },
  { wert: 'letzte_12_monate', name: 'Letzte 12 Monate' },
  { wert: 'alles', name: 'Alles' },
];

export interface ZeitraumBlattProps {
  offen: boolean;
  onSchliessen: () => void;
  gewaehlt: RelativerZeitraum | null;
  onSchnellwahl: (was: RelativerZeitraum) => void;
  von: Datum;
  bis: Datum;
  onBereich: (von: Datum, bis: Datum) => void;
}

export function ZeitraumBlatt({ offen, onSchliessen, gewaehlt, onSchnellwahl, von, bis, onBereich }: ZeitraumBlattProps) {
  const [eigenVon, setzeEigenVon] = useState(von);
  const [eigenBis, setzeEigenBis] = useState(bis);
  useEffect(() => {
    setzeEigenVon(von);
    setzeEigenBis(bis);
  }, [von, bis, offen]);
  const gueltig = eigenVon !== '' && eigenBis !== '' && eigenVon <= eigenBis;
  return (
    <Blatt
      offen={offen}
      titel="Zeitraum"
      onSchliessen={onSchliessen}
      fuss={
        <Knopf art="haupt" breit gesperrt={!gueltig} onClick={() => onBereich(eigenVon, eigenBis)}>
          Zeitraum übernehmen
        </Knopf>
      }
    >
      <Auswahl
        beschriftung="Schnellwahl"
        optionen={SCHNELLWAHL}
        gewaehlt={gewaehlt ? [gewaehlt] : []}
        onWahl={(w) => {
          const neu = w[0];
          if (neu) onSchnellwahl(neu as RelativerZeitraum);
        }}
      />
      <h3 class="feld-gruppe-titel">Eigener Zeitraum</h3>
      <div class="feld-paar">
        <label class="feld">
          <span class="feld-titel">Von</span>
          <input class="feld-eingabe" type="date" value={eigenVon} max={eigenBis || undefined} onInput={(e) => setzeEigenVon(e.currentTarget.value)} />
        </label>
        <label class="feld">
          <span class="feld-titel">Bis</span>
          <input class="feld-eingabe" type="date" value={eigenBis} min={eigenVon || undefined} onInput={(e) => setzeEigenBis(e.currentTarget.value)} />
        </label>
      </div>
    </Blatt>
  );
}
