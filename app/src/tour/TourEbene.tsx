/**
 * Oberfläche der Tour (Teil 3, 3.11): Band „Vorführung“ mit „Überspringen“ (oder „Beenden“ ohne Tour),
 * Scheinwerfer auf dem Ziel und Sprechblase mit Titel, Text, „Weiter“ und „Zurück“.
 * Die Hülle zeigt `<TourEbene />` einmal über allen Bildschirmen (Zusammenbau, Welle 4).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Band } from '../ui/Band';
import { Scheinwerfer } from '../ui/Scheinwerfer';
import { Sprechblase, type Rechteck } from '../ui/Sprechblase';
import { fokussierbare } from '../ui/tastatur';
import { SCHRITTE } from './schritte';
import { aktuellerSchritt, beende, bleibeBeiBeispieldaten, bereit, fragtBeenden, freieVorfuehrung, laeuft, nichtBeenden, schrittNr, schrittText, weiter, zurueck, ziel } from './index';
import './tour.css';

export const BAND_TEXT = 'Vorführung mit erfundenen Daten. Eure echten Einträge bleiben unberührt.';

function rechteck(el: HTMLElement | null): Rechteck | undefined {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, breite: r.width, hoehe: r.height };
}

export function TourEbene() {
  const tour = laeuft.value;
  const frei = freieVorfuehrung.value;
  const istBereit = bereit.value;
  const el = ziel.value;
  const nr = schrittNr.value;
  const schritt = aktuellerSchritt.value;
  const frage = fragtBeenden.value;
  const blase = useRef<HTMLDivElement>(null);
  const [, setzeTakt] = useState(0);

  // Lage neu messen, wenn sich das Fenster ändert.
  useEffect(() => {
    if (!tour) return;
    const neu = () => setzeTakt((t) => t + 1);
    window.addEventListener('resize', neu);
    window.addEventListener('scroll', neu, true);
    // Blätter fahren herein (M4): Das Ziel bewegt sich ohne Scroll-Ereignis, also nach Ende neu messen.
    document.addEventListener('animationend', neu, true);
    document.addEventListener('transitionend', neu, true);
    return () => {
      window.removeEventListener('resize', neu);
      window.removeEventListener('scroll', neu, true);
      document.removeEventListener('animationend', neu, true);
      document.removeEventListener('transitionend', neu, true);
    };
  }, [tour]);

  // Fokus auf das Ziel, sonst auf die Sprechblase (Vorleseprogramme hören den Dialog).
  useEffect(() => {
    if (!tour || !istBereit) return;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'center' });
    setzeTakt((t) => t + 1);
    // Sicherheitsnetz, falls kein Ereignis kommt (z. B. Bewegung aus, Übergang ohne Ende-Ereignis).
    const uhren = [120, 300, 600, 1200].map((ms) => setTimeout(() => setzeTakt((t) => t + 1), ms));
    const imZiel = el ? (el.tabIndex >= 0 && el.matches('button, a, input, [tabindex]') ? el : fokussierbare(el)[0]) : undefined;
    const ersatz = blase.current ? fokussierbare(blase.current)[0] : undefined;
    (frage ? ersatz : (imZiel ?? ersatz))?.focus();
    return () => uhren.forEach(clearTimeout);
  }, [tour, istBereit, el, nr, frage]);

  if (!tour && !frei) return null;

  const gesamt = SCHRITTE.length;
  const bandText = tour ? `Schritt ${nr + 1} von ${gesamt}. ${BAND_TEXT}` : BAND_TEXT;
  const r = rechteck(el);
  const knoepfe = frage
    ? [
        { text: 'Tour beenden', onClick: () => void beende() },
        { text: 'Weitermachen', onClick: nichtBeenden },
      ]
    : nr === gesamt - 1
      ? [
          { text: 'Weiter umsehen', onClick: () => void bleibeBeiBeispieldaten() },
          { text: schritt.knopf ?? 'Eigene Daten', onClick: () => void weiter() },
        ]
      : [{ text: schritt.knopf ?? 'Weiter', onClick: () => void weiter() }, ...(nr > 0 ? [{ text: 'Zurück', onClick: () => void zurueck() }] : [])];

  return (
    <div class="tour-ebene" data-laeuft={tour ? 'ja' : 'nein'}>
      <div class="tour-band">
        <Band art="vorfuehrung" text={bandText} aktion={{ text: tour ? 'Überspringen' : 'Beenden', onClick: () => void beende() }} />
      </div>
      {tour ? <Scheinwerfer ziel={istBereit && r && !frage ? r : null} /> : null}
      {tour && istBereit ? (
        <div ref={blase} class={r && !frage ? 'tour-blase' : 'tour-blase tour-blase-mitte'} data-schritt={schritt.id}>
          <Sprechblase
            titel={frage ? 'Tour beenden?' : schritt.titel}
            text={frage ? 'Danach siehst du wieder eure eigenen Daten.' : schrittText(schritt)}
            ziel={frage ? undefined : r}
            lage={schritt.lage ?? 'auto'}
            knoepfe={knoepfe}
            onSchliessen={() => void zurueck()}
          />
        </div>
      ) : null}
    </div>
  );
}
