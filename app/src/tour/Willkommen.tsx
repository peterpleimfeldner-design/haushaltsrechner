/**
 * Blatt „Willkommen“ beim ersten Start auf diesem Gerät (Teil 3, 3.11, „Wann sie erscheint“ 1).
 * Erscheint, solange `einstellungen.tour.gesehen_version` leer oder kleiner als `TOUR_VERSION` ist.
 * „Später“ und Schließen setzen den Merker; das Ende der Tour auch.
 * Die Hülle zeigt `<Willkommen />` über der Startseite, sobald jemand angemeldet ist (Welle 4).
 */
import { useState } from 'preact/hooks';
import { Blatt, nachDemSchliessen } from '../ui/Blatt';
import { Knopf } from '../ui/Knopf';
import { sollWillkommenZeigen, spaeter, starte } from './index';
import './tour.css';

export const WILLKOMMEN_TEXT = 'Sollen wir dir die App in zwei Minuten zeigen? Wir nehmen dafür erfundene Daten.';

export function Willkommen() {
  const [offen, setzeOffen] = useState(() => sollWillkommenZeigen());
  const spaeterTippen = () => {
    spaeter();
    setzeOffen(false);
  };
  return (
    <Blatt offen={offen} titel="Willkommen" onSchliessen={spaeterTippen}>
      <p class="willkommen-text">{WILLKOMMEN_TEXT}</p>
      <div class="willkommen-knoepfe">
        <Knopf
          art="haupt"
          breit
          onClick={() => {
            setzeOffen(false);
            nachDemSchliessen(() => void starte());
          }}
        >
          Tour starten
        </Knopf>
        <Knopf art="text" breit onClick={spaeterTippen}>
          Später
        </Knopf>
      </div>
    </Blatt>
  );
}
