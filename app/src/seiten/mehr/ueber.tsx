/**
 * Mehr → Über die App (Teil 3, B7): Fassung, Stand der Daten am Handy, „Alles neu laden“ (nur mit Netz und
 * nur, wenn nichts wartet). Die Gemini-Kosten (Vorschlag V7) werden nicht gebaut (Umsetzungsplan, Frage 9).
 */
import { useSignal } from '@preact/signals';
import { Logo } from '../../avatare/index';
import { Knopf } from '../../ui/Knopf';
import { eintraege, ladeAusQuelle, wartende } from '../../zustand/index';
import { echte } from '../../zustand/start';
import { istOnline, istVorfuehrung, Kopf, Meldung, type MeldungArt } from './gemeinsam';
import { TEXT } from './texte';

/** Fassung aus dem Bau (`VITE_FASSUNG`, z. B. Datum und Commit); sonst ein fester Text. */
export const FASSUNG: string = (import.meta.env['VITE_FASSUNG'] as string | undefined) || (import.meta.env.DEV ? 'Entwicklung' : '1.0');

export function Ueber() {
  const meldung = useSignal<{ art: MeldungArt; text: string } | null>(null);
  const laedt = useSignal(false);
  const anzahl = eintraege.value.filter((e) => !e.geloescht).length;
  const offen = wartende.value.length;
  const online = istOnline();
  const vorfuehrung = istVorfuehrung();
  const gesperrt = !online || offen > 0 || vorfuehrung || laedt.value;

  const neuLaden = async () => {
    const q = echte();
    if (!q) return;
    laedt.value = true;
    try {
      // Die echte Quelle kann voll abgleichen (`seit_rev = 0`); der Vertrag `Datenquelle` nennt die Option nicht.
      const voll = q.gleicheAb as (opt?: { voll?: boolean }) => Promise<void>;
      await voll.call(q, { voll: true });
      await ladeAusQuelle();
      meldung.value = { art: 'gut', text: TEXT.neuGeladen };
    } catch {
      meldung.value = { art: 'fehler', text: TEXT.fehler };
    } finally {
      laedt.value = false;
    }
  };

  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <Kopf titel={TEXT.ueber} />
      <div class="mehr-ueber">
        <Logo groesse={56} schmuck />
        <p class="mehr-zeile-titel">Haushaltsrechner</p>
      </div>
      <dl class="mehr-angaben">
        <div>
          <dt>{TEXT.fassung}</dt>
          <dd>{FASSUNG}</dd>
        </div>
        <div>
          <dt>{TEXT.eintraegeAmHandy}</dt>
          <dd>{anzahl}</dd>
        </div>
        <div>
          <dt>{TEXT.wartendAmHandy}</dt>
          <dd>{offen}</dd>
        </div>
      </dl>
      {vorfuehrung ? <Meldung art="hinweis">{TEXT.quelleVorfuehrung}</Meldung> : null}
      <p class="nebentext mehr-satz">{TEXT.datenschutz}</p>

      <div class="mehr-aktionen">
        <Knopf art="neben" breit symbol="neu_laden" gesperrt={gesperrt} zustand={laedt.value ? 'laedt' : 'normal'} onClick={() => void neuLaden()}>
          {TEXT.neuLaden}
        </Knopf>
        <p class="nebentext">
          {vorfuehrung ? TEXT.vorfuehrung : !online ? TEXT.brauchtNetz : offen > 0 ? TEXT.neuLadenWartet : TEXT.neuLadenSatz}
        </p>
      </div>
      {meldung.value ? <Meldung art={meldung.value.art}>{meldung.value.text}</Meldung> : null}
    </section>
  );
}
