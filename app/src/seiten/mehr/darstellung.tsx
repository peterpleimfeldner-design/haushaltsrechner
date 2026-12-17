/**
 * Mehr → Aussehen (Teil 3, B7 „Darstellung“; Mockup „Aussehen“): vier Vorschauen, Modus, „Bewegung reduzieren“,
 * „Stand als Seilzug zeigen“. Alles gilt nur für dieses Gerät (`hr.einstellungen`). Anker der Tour: `themen`.
 */
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { aendereEinstellungen, beobachteEinstellungen, leseEinstellungen, THEMEN, type Einstellungen, type Modus, type ThemaId } from '../../einstellungen/index';
import { ladeSchriften, SCHRIFT_FEHLT_TEXT, setzeAussehen, THEMA_INFO, wirksamerModus } from '../../thema/index';
import { ANKER } from '../../tour/anker';
import { Auswahl } from '../../ui/Auswahl';
import { ThemaVorschau } from '../../ui/ThemaVorschau';
import { namen } from '../../zustand/index';
import { Kopf, Meldung, Schalter } from './gemeinsam';
import { TEXT } from './texte';

const MODI: { wert: Modus; name: string }[] = [
  { wert: 'system', name: TEXT.modusHandy },
  { wert: 'hell', name: TEXT.modusHell },
  { wert: 'dunkel', name: TEXT.modusDunkel },
];

/** Hat das Handy selbst „Bewegung reduzieren“ an? */
export function handyOhneBewegung(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function Darstellung() {
  const e = useSignal<Einstellungen>(leseEinstellungen());
  const schriftFehlt = useSignal(false);
  useEffect(() => beobachteEinstellungen((neu) => (e.value = neu)), []);

  const handy = handyOhneBewegung();
  const modus = wirksamerModus(e.value.modus);

  const waehleThema = async (thema: ThemaId) => {
    e.value = await setzeAussehen({ thema });
    schriftFehlt.value = !(await ladeSchriften(thema));
  };

  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <Kopf titel={TEXT.aussehen} />
      <div class="mehr-themen" role="group" aria-label={TEXT.aussehen} data-tour={ANKER.themen}>
        {THEMEN.map((t) => (
          <div key={t} class="mehr-thema">
            <ThemaVorschau thema={t} name={THEMA_INFO[t].name} modus={modus} gewaehlt={e.value.thema === t} namen={namen.value} onWahl={(x) => void waehleThema(x)} />
            <p class="nebentext">{THEMA_INFO[t].satz}</p>
          </div>
        ))}
      </div>
      {schriftFehlt.value ? <Meldung art="hinweis">{SCHRIFT_FEHLT_TEXT}</Meldung> : null}

      <Auswahl
        beschriftung={TEXT.modus}
        beschriftungSichtbar
        optionen={MODI.map((m) => ({ wert: m.wert, name: m.name }))}
        gewaehlt={[e.value.modus]}
        onWahl={(w) => {
          if (w[0]) void setzeAussehen({ modus: w[0] as Modus }).then((neu) => (e.value = neu));
        }}
      />

      <div class="mehr-schalterliste">
        <Schalter
          name={TEXT.bewegung}
          satz={handy ? TEXT.bewegungHandy : TEXT.bewegungSatz}
          an={handy || e.value.bewegung_reduzieren}
          gesperrt={handy}
          onWechsel={(an) => void setzeAussehen({ bewegung_reduzieren: an }).then((neu) => (e.value = neu))}
        />
        <Schalter
          name={TEXT.seilzug}
          satz={TEXT.seilzugSatz}
          an={e.value.zusatz.stand_als_seilzug}
          onWechsel={(an) => (e.value = aendereEinstellungen((alt) => ({ ...alt, zusatz: { ...alt.zusatz, stand_als_seilzug: an } })))}
        />
      </div>
      <p class="nebentext mehr-satz">{TEXT.geraet}</p>
    </section>
  );
}
