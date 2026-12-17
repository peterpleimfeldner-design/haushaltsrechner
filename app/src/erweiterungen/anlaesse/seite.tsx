/** Mehr → Anlässe (Teil 3, 3.13): Liste mit Summe, Zeitraum und Zahl der Einträge, auch Anlässe nur als Text. */
import { useState } from 'preact/hooks';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { geheZu, hashFuer, type SeitenProps } from '../../router';
import { Gerippe } from '../../ui/Gerippe';
import { Knopf } from '../../ui/Knopf';
import { Leer } from '../../ui/Leer';
import { geladen } from '../../zustand/index';
import { AnlassBearbeiten } from './bearbeiten';
import { bestandJetzt, Kopf } from './teile';
import { anlassListe, nebenText } from './uebersicht';

export default function AnlaesseSeite(_props: SeitenProps) {
  const [neuOffen, setzeNeuOffen] = useState(false);
  const liste = anlassListe(bestandJetzt());

  return (
    <section class="seite anlaesse">
      <Kopf titel="Anlässe" zurueck="/mehr" />
      {!geladen.value ? (
        <Gerippe form="zeilen" anzahl={4} />
      ) : liste.length === 0 ? (
        <Leer
          symbol="koffer"
          satz="Gebt Einträgen einen Anlass wie „Urlaub Kroatien 2026“. Hier seht ihr dann, was er insgesamt gekostet hat."
          knopf={{ text: 'Neuer Anlass', onClick: () => setzeNeuOffen(true) }}
        />
      ) : (
        <>
          <p class="nebentext anlaesse-satz">Einträge mit demselben Anlass, über alle Kategorien zusammengezählt.</p>
          <ul class="anlass-liste">
            {liste.map((z) => (
              <li key={z.schluessel}>
                <a class="anlass-zeile" href={hashFuer('/anlass/:id', { id: z.param })}>
                  <span class="anlass-zeile-text">
                    <span class="anlass-zeile-name">{z.name}</span>
                    <span class="nebentext">{nebenText(z)}</span>
                  </span>
                  <span class="anlass-zeile-betrag">{zeigeBetrag(z.summe_cent)}</span>
                </a>
              </li>
            ))}
          </ul>
          <Knopf art="neben" symbol="plus" onClick={() => setzeNeuOffen(true)}>
            Neuer Anlass
          </Knopf>
        </>
      )}
      <AnlassBearbeiten
        offen={neuOffen}
        start={{ anlass: null, name: '', anzahl: 0 }}
        onSchliessen={() => setzeNeuOffen(false)}
        onGespeichert={(a) => {
          setzeNeuOffen(false);
          geheZu('/anlass/:id', { id: a.id });
        }}
      />
    </section>
  );
}
