/**
 * B8 Hilfe (Teil 3, 3.10): `#/hilfe` mit Tour, „Mit Beispieldaten ausprobieren“, allen Themen und den
 * Schaltern für Tipps; `#/hilfe/:thema` mit dem Thema und „Zeig es mir“. Welle 3, Agent 3G.
 * Braucht kein Netz. Im Vorführmodus heißt „Tour starten“ „Tour neu beginnen“.
 */
import { useState } from 'preact/hooks';
import type { SeitenProps } from '../../router';
import { leseEinstellungen } from '../../einstellungen/index';
import { schalteTippsAus, zeigeTippsWieder } from '../../tipps/index';
import { probiereAus, starte } from '../../tour/index';
import { Knopf } from '../../ui/Knopf';
import { Symbol } from '../../ui/Symbol';
import { quellenArt } from '../../zustand/index';
import { findeThema, HILFE_THEMEN, type HilfeThema } from './texte';
import './hilfe.css';

function Kopf({ titel, zurueck }: { titel: string; zurueck: string }) {
  return (
    <header class="hilfe-kopf">
      <a class="hilfe-zurueck" href={zurueck} aria-label="Zurück">
        <Symbol name="zurueck" />
      </a>
      <h1 class="hilfe-titel">{titel}</h1>
    </header>
  );
}

export function ThemaSeite({ thema }: { thema: HilfeThema }) {
  return (
    <section class="seite hilfe" aria-labelledby="hilfe-thema-titel">
      <header class="hilfe-kopf">
        <a class="hilfe-zurueck" href="#/hilfe" aria-label="Alle Hilfethemen">
          <Symbol name="zurueck" />
        </a>
        <h1 class="hilfe-titel" id="hilfe-thema-titel">
          {thema.titel}
        </h1>
      </header>
      <div class="hilfe-text">
        {thema.absaetze.map((a) => (
          <p key={a}>{a}</p>
        ))}
      </div>
      <Knopf art="haupt" breit onClick={() => void starte(thema.tour_schritt)}>
        Zeig es mir
      </Knopf>
      <p class="hilfe-hinweis">Die Tour nimmt erfundene Daten. Eure echten Einträge bleiben unberührt.</p>
    </section>
  );
}

function Uebersicht() {
  const [tippsAus, setzeTippsAus] = useState(() => leseEinstellungen().tipps.aus);
  const [wieder, setzeWieder] = useState(false);
  const inVorfuehrung = quellenArt.value === 'vorfuehrung';
  return (
    <section class="seite hilfe">
      <Kopf titel="Hilfe" zurueck="#/" />
      <div class="hilfe-tour">
        <Knopf art="haupt" breit onClick={() => void starte()}>
          {inVorfuehrung ? 'Tour neu beginnen' : 'Tour starten (2 Minuten)'}
        </Knopf>
        {inVorfuehrung ? null : (
          <Knopf art="text" breit onClick={() => void probiereAus()}>
            Mit Beispieldaten ausprobieren
          </Knopf>
        )}
      </div>
      <ul class="hilfe-liste" aria-label="Hilfethemen">
        {HILFE_THEMEN.map((t) => (
          <li key={t.id}>
            <a class="hilfe-eintrag" href={`#/hilfe/${t.id}`}>
              <span>{t.titel}</span>
              <Symbol name="vor" />
            </a>
          </li>
        ))}
      </ul>
      <div class="hilfe-tipps">
        <Knopf
          art="text"
          zustand={wieder ? 'bestaetigt' : 'normal'}
          onClick={() => {
            zeigeTippsWieder();
            setzeWieder(true);
          }}
        >
          {wieder ? 'Tipps werden wieder gezeigt' : 'Tipps wieder zeigen'}
        </Knopf>
        <label class="hilfe-schalter">
          <span>Tipps ausschalten</span>
          <input
            type="checkbox"
            role="switch"
            checked={tippsAus}
            onChange={(e) => {
              const aus = (e.currentTarget as HTMLInputElement).checked;
              schalteTippsAus(aus);
              setzeTippsAus(aus);
            }}
          />
        </label>
      </div>
    </section>
  );
}

export default function HilfeSeite({ params }: SeitenProps) {
  const id = params['thema'];
  if (id) {
    const thema = findeThema(id);
    if (thema) return <ThemaSeite thema={thema} />;
    return (
      <section class="seite hilfe">
        <Kopf titel="Hilfe" zurueck="#/hilfe" />
        <p>Dieses Hilfethema gibt es nicht.</p>
        <a href="#/hilfe">Alle Hilfethemen</a>
      </section>
    );
  }
  return <Uebersicht />;
}
