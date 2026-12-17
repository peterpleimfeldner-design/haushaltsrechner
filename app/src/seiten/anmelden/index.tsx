/**
 * B0 Anmelden (Teil 3, 3.10). Welle 3, Agent 3E.
 *
 * Zustände: lädt (Gerippe, bis Google bereit ist), offline, kein Zugriff (mit „Anderes Konto wählen“), Fehler,
 * gedrosselt. „Erst einmal ansehen“ startet die Tour im Vorführmodus ohne Anmeldung und ohne Netzaufruf.
 * Ist eine Sitzung gespeichert, erscheint der Bildschirm nie: Er leitet sofort zur Startseite weiter.
 */
import { useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { ladeGis, leseSitzung } from '../../anmeldung/index';
import { Logo } from '../../avatare/index';
import { konfig } from '../../konfig';
import { istLokaleAdresse } from './lokal';
import { geraetOnline } from '../../pwa/registrierung';
import { geheZu, type SeitenProps } from '../../router';
import { starte } from '../../tour/index';
import { Gerippe } from '../../ui/Gerippe';
import { Knopf } from '../../ui/Knopf';
import { anmeldungNoetig } from '../../zustand/index';
import { meldeAnUndStarte, zugriff } from '../../zustand/start';
import { TEXT } from './texte';
import './anmelden.css';

/**
 * Nur unter `vite dev` gegen einen Server auf diesem Rechner (`VITE_API_URL` auf 127.0.0.1 oder localhost,
 * gleich welcher Port): Anmeldung mit `dev:A` / `dev:B` ohne Google. Im Bau ist `DEV` falsch, der Teil fällt weg.
 */
const LOKALER_SERVER = import.meta.env.DEV && istLokaleAdresse(konfig.apiUrl);

type Lage = 'laedt' | 'bereit' | 'meldet_an' | 'fehler' | 'kein_zugriff' | 'gedrosselt' | 'nicht_eingerichtet';

/** Zeichnet den Knopf von Google in `element`; `beiToken` bekommt das ID-Token. */
async function zeichneKnopf(element: HTMLElement, beiToken: (token: string) => void): Promise<void> {
  const id = await ladeGis();
  id.initialize({
    client_id: konfig.googleClientId,
    callback: (a) => {
      if (a?.credential) beiToken(a.credential);
    },
    use_fedcm_for_prompt: true,
  });
  const dunkel = document.documentElement.getAttribute('data-modus') === 'dunkel';
  element.replaceChildren();
  id.renderButton(element, {
    type: 'standard',
    theme: dunkel ? 'outline' : 'filled_black',
    size: 'large',
    text: 'signin_with',
    shape: 'rectangular',
    logo_alignment: 'left',
    locale: 'de',
    width: Math.max(200, Math.min(400, Math.round(element.clientWidth || 320))),
  });
}

export default function AnmeldenSeite(_props: SeitenProps) {
  const lage = useSignal<Lage>(konfig.googleClientId ? 'laedt' : 'nicht_eingerichtet');
  const versuch = useSignal(0);
  const vorfuehrungFehler = useSignal(false);
  const knopfFlaeche = useRef<HTMLDivElement>(null);

  // Mit gespeicherter Sitzung gibt es hier nichts zu tun.
  useEffect(() => {
    // Hat der Server die Sitzung abgelehnt („Neu anmelden“ im Band), bleibt man hier und meldet sich an.
    if (leseSitzung() && zugriff.value !== 'kein_zugriff' && !anmeldungNoetig.value) geheZu('/', {}, { ersetzen: true });
  }, []);

  // Zustand der Anmeldung aus `zustand/start` übernehmen (z. B. `NICHT_ERLAUBT` aus dem Klienten).
  useSignalEffect(() => {
    if (zugriff.value === 'kein_zugriff') lage.value = 'kein_zugriff';
  });

  const online = geraetOnline.value;

  useEffect(() => {
    if (!online || !konfig.googleClientId) return;
    if (lage.peek() === 'kein_zugriff' || lage.peek() === 'gedrosselt') return;
    const flaeche = knopfFlaeche.current;
    if (!flaeche) return;
    let aktuell = true;
    lage.value = 'laedt';
    zeichneKnopf(flaeche, async (token) => {
      if (!aktuell) return;
      lage.value = 'meldet_an';
      const e = await meldeAnUndStarte(token);
      if (!aktuell) return;
      if (e.ok) {
        geheZu('/', {}, { ersetzen: true });
        return;
      }
      if (e.code === 'NICHT_ERLAUBT') lage.value = 'kein_zugriff';
      else if (e.code === 'NICHT_ANGEMELDET' && e.details?.['grund'] === 'DROSSEL') lage.value = 'gedrosselt';
      else lage.value = 'fehler';
    })
      .then(() => {
        if (aktuell && lage.peek() === 'laedt') lage.value = 'bereit';
      })
      .catch(() => {
        if (aktuell) lage.value = 'fehler';
      });
    return () => {
      aktuell = false;
    };
  }, [online, versuch.value]);

  const nochmal = () => {
    lage.value = 'laedt';
    versuch.value += 1;
  };

  const ansehen = async () => {
    vorfuehrungFehler.value = false;
    try {
      await starte();
    } catch {
      vorfuehrungFehler.value = true;
    }
  };

  const l = lage.value;
  const knopfSichtbar = online && (l === 'laedt' || l === 'bereit' || l === 'meldet_an');

  return (
    <section class="seite anmelden" aria-labelledby="anmelden-titel">
      <div class="anmelden-kopf">
        <Logo groesse={72} schmuck />
        <h1 id="anmelden-titel">Haushaltsrechner</h1>
        <p class="anmelden-satz">{TEXT.satz}</p>
      </div>

      <div class="anmelden-fuss">
        {!online ? (
          <p class="anmelden-meldung" role="status" data-art="offline">
            {TEXT.offline}
          </p>
        ) : null}

        {online && l === 'kein_zugriff' ? (
          <div class="anmelden-meldung" role="alert" data-art="kein_zugriff">
            <p>{TEXT.keinZugriff}</p>
            <Knopf art="neben" breit onClick={() => { zugriff.value = 'abgemeldet'; nochmal(); }}>
              {TEXT.anderesKonto}
            </Knopf>
          </div>
        ) : null}

        {online && l === 'fehler' ? (
          <div class="anmelden-meldung" role="alert" data-art="fehler">
            <p>{TEXT.fehler}</p>
            <Knopf art="neben" breit onClick={nochmal}>
              {TEXT.nochmal}
            </Knopf>
          </div>
        ) : null}

        {online && l === 'gedrosselt' ? (
          <div class="anmelden-meldung" role="alert" data-art="gedrosselt">
            <p>{TEXT.gedrosselt}</p>
            <Knopf art="neben" breit onClick={nochmal}>
              {TEXT.nochmal}
            </Knopf>
          </div>
        ) : null}

        {l === 'nicht_eingerichtet' ? (
          <p class="anmelden-meldung" role="status" data-art="nicht_eingerichtet">
            {TEXT.nichtEingerichtet}
          </p>
        ) : null}

        {knopfSichtbar ? (
          <div class="anmelden-google" aria-busy={l === 'laedt' || l === 'meldet_an' ? 'true' : undefined}>
            {l === 'laedt' ? <Gerippe form="betrag" /> : null}
            {l === 'meldet_an' ? (
              <p class="nebentext" role="status">
                {TEXT.meldetAn}
              </p>
            ) : null}
            <div ref={knopfFlaeche} class="anmelden-knopf" data-sichtbar={l === 'bereit' ? 'ja' : 'nein'} />
          </div>
        ) : null}

        <p class="nebentext">{TEXT.nurZwei}</p>

        {LOKALER_SERVER ? (
          <div class="anmelden-entwicklung">
            <p class="nebentext">Lokaler Server (nur Entwicklung):</p>
            {(['A', 'B'] as const).map((p) => (
              <Knopf
                key={p}
                art="neben"
                breit
                onClick={async () => {
                  const e = await meldeAnUndStarte(`dev:${p}`);
                  if (e.ok) geheZu('/', {}, { ersetzen: true });
                  else lage.value = e.code === 'NICHT_ERLAUBT' ? 'kein_zugriff' : 'fehler';
                }}
              >
                {`Als ${p} anmelden`}
              </Knopf>
            ))}
          </div>
        ) : null}

        <div class="anmelden-ansehen">
          <button type="button" class="textknopf" onClick={() => void ansehen()}>
            {TEXT.ansehen}
          </button>
          <p class="nebentext">{TEXT.ansehenSatz}</p>
          {vorfuehrungFehler.value ? (
            <p class="anmelden-meldung" role="alert" data-art="vorfuehrung">
              {TEXT.vorfuehrungFehler}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
