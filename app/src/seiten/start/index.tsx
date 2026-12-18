/**
 * B1 Start (Teil 3, 3.10). Welle 3, Agent 3B.
 * Oben der Stand aus Sicht der angemeldeten Person („Du bekommst / Du zahlst … / Ihr seid quitt“), darunter
 * der Seilzug (M7) oder, je Gerät abschaltbar, der einfache Teilungsbalken der Anteile. Der Betrag zählt
 * nach einer Änderung hoch (M3); beim bloßen Öffnen bewegt sich nichts. Dann die Hinweiszeilen (nur bei
 * Bedarf, auch die der Zusatzfunktionen) und „Zuletzt“ mit den fünf zuletzt erfassten Einträgen.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { useRef, useState } from 'preact/hooks';
import { Avatar } from '../../avatare/index';
import { aktiveErweiterungen, erweiterungen } from '../../erweiterungen/index';
import { geheZu, hashFuer, type SeitenProps } from '../../router';
import { ANKER } from '../../tour/anker';
import { Band } from '../../ui/Band';
import { Gerippe } from '../../ui/Gerippe';
import { HilfeKnopf } from '../../ui/HilfeKnopf';
import { Knopf } from '../../ui/Knopf';
import { Leer } from '../../ui/Leer';
import { Seilzug } from '../../ui/Seilzug';
import { Symbol } from '../../ui/Symbol';
import { Teilungsbalken } from '../../ui/Teilungsbalken';
import { Zaehler } from '../../ui/Zaehler';
import { Zeile } from '../../ui/Zeile';
import { eintraege, gemeinsameEinstellungen, geladen, gleicheAb, entferneHinweis, hinweise, kategorien, namen, nichtGesendet, offenerSaldo, person, wartende, zahlungsarten } from '../../zustand/index';
import { warteStand, zeilenDaten, zuletztErfasst } from '../eintraege/liste';
import { bestandAusZustand, heute, useGeraeteEinstellungen } from '../eintraege/umfeld';
import { hinweisZeilen, type HinweisZeile } from './hinweise';
import { AufraeumBlatt, offeneVorschlaege } from './aufraeumen';
import { hinweisTextKategorien, KategorienBlatt, offenerKategorienVorschlag, type KategorienVorschlag } from './kategorien_vorschlag';
import { oeffneHilfe } from '../hilfe/blatt';
import './start.css';

function Kopf() {
  const ich = person.value;
  const name = namen.value[ich];
  return (
    <header class="start-kopf">
      <Avatar person={ich} name={name} kennung={gemeinsameEinstellungen.value[ich === 'A' ? 'avatar_A' : 'avatar_B']} groesse={40} />
      <p class="start-hallo">Hallo {name}</p>
      <HilfeKnopf data-tour={ANKER.hilfe} onClick={oeffneHilfe} />
      <a class="symbolknopf" href="#/mehr" aria-label="Mehr">
        <Symbol name="einstellungen" />
      </a>
    </header>
  );
}

function Stand({ seilzug }: { seilzug: boolean }) {
  const { zahlen, stand, uebertrag_cent } = offenerSaldo.value;
  const n = namen.value;
  const andere = n[person.value === 'A' ? 'B' : 'A'];
  const satz =
    stand.richtung === 'quitt'
      ? 'Ihr seid quitt.'
      : stand.richtung === 'bekommt'
        ? `Du bekommst ${zeigeBetrag(stand.betrag_cent)} von ${andere}.`
        : `Du zahlst ${zeigeBetrag(stand.betrag_cent)} an ${andere}.`;
  return (
    <section class="stand" data-tour={ANKER.saldo} aria-labelledby="stand-satz">
      <p id="stand-satz" class="unsichtbar stand-vorlesen" aria-live="polite">
        {satz}
      </p>
      <div class="stand-anzeige" aria-hidden="true" data-richtung={stand.richtung}>
        {stand.richtung === 'quitt' ? (
          <p class="stand-quitt">Ihr seid quitt</p>
        ) : (
          <>
            <p class="stand-satz">{stand.richtung === 'bekommt' ? 'Du bekommst' : 'Du zahlst'}</p>
            <Zaehler cent={stand.betrag_cent} class="stand-betrag" />
            <p class="stand-satz">{stand.richtung === 'bekommt' ? `von ${andere}` : `an ${andere}`}</p>
          </>
        )}
      </div>
      {seilzug ? (
        <div class="stand-seil">
          <Seilzug auslenkung_promille={stand.auslenkung_promille} namen={n} />
        </div>
      ) : (
        <div class="stand-schlicht">
          <Teilungsbalken a_cent={zahlen.anteil_a_cent} b_cent={zahlen.anteil_b_cent} namen={n} groesse="gross" />
        </div>
      )}
      <p class="nebentext stand-neben">
        {zahlen.anzahl === 0
          ? 'Keine offenen Einträge.'
          : `aus ${zahlen.anzahl} ${zahlen.anzahl === 1 ? 'offenen Eintrag' : 'offenen Einträgen'}, zusammen ${zeigeBetrag(zahlen.summe_cent)}`}
      </p>
      {uebertrag_cent !== 0 ? (
        <p class="nebentext stand-neben stand-uebertrag">
          Mitgenommen aus der letzten Abrechnung: {n[uebertrag_cent > 0 ? 'B' : 'A']} zahlt {zeigeBetrag(Math.abs(uebertrag_cent))} an{' '}
          {n[uebertrag_cent > 0 ? 'A' : 'B']}.
        </p>
      ) : null}
      <Knopf art="neben" onClick={() => geheZu('/abrechnung')}>
        Abrechnen
      </Knopf>
    </section>
  );
}

function Hinweise({ zeilen }: { zeilen: HinweisZeile[] }) {
  if (zeilen.length === 0) return null;
  return (
    <ul class="start-hinweise">
      {zeilen.map((z) => (
        <li key={z.id} class="start-hinweis" data-art={z.art}>
          {z.pfad ? (
            <a class="start-hinweis-flaeche" href={z.pfad} onClick={z.onClick}>
              <Symbol name={z.symbol} />
              <span class="start-hinweis-text">{z.text}</span>
              <Symbol name="vor" groesse={20} />
            </a>
          ) : (
            <button type="button" class="start-hinweis-flaeche" onClick={z.onClick}>
              <Symbol name={z.symbol} />
              <span class="start-hinweis-text">{z.text}</span>
            </button>
          )}
          {z.weg ? (
            <button type="button" class="symbolknopf start-hinweis-weg" aria-label="Hinweis ausblenden" onClick={z.weg}>
              <Symbol name="schliessen" groesse={20} />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Zuletzt() {
  const schonDa = useRef<Set<string> | null>(null);
  const liste = zuletztErfasst(eintraege.value, 5);
  // Was beim Öffnen schon da war, baut sich nicht auf; neue Zeilen danach schon (M2).
  if (schonDa.current === null) schonDa.current = new Set(liste.map((e) => e.id));
  const umfeld = { kategorien: kategorien.value, zahlungsarten: zahlungsarten.value, namen: namen.value, warten: warteStand(wartende.value) };
  return (
    <section class="start-zuletzt" aria-labelledby="zuletzt-titel">
      <div class="start-abschnitt-kopf">
        <h2 id="zuletzt-titel">Zuletzt</h2>
        <a href="#/eintraege">Alle ansehen</a>
      </div>
      <ul class="liste">
        {liste.map((e) => {
          const neu = !schonDa.current!.has(e.id);
          if (neu) schonDa.current!.add(e.id);
          return <Zeile key={e.id} {...zeilenDaten(e, umfeld)} href={hashFuer('/eintrag/:id', { id: e.id })} aufbauen={neu} />;
        })}
      </ul>
    </section>
  );
}

export default function StartSeite(_props: SeitenProps) {
  const geraet = useGeraeteEinstellungen();
  const [aufraeumenOffen, setzeAufraeumenOffen] = useState(false);
  // Beim Öffnen des Blatts festhalten, damit die Liste beim Speichern nicht unter dem Finger schrumpft.
  const [aufraeumListe, setzeAufraeumListe] = useState<ReturnType<typeof offeneVorschlaege>>([]);
  const [kategorienOffen, setzeKategorienOffen] = useState(false);
  const [kategorienVorschlag, setzeKategorienVorschlag] = useState<KategorienVorschlag>({ neu: [], umbuchen: [] });

  if (!geladen.value) {
    return (
      <section class="seite start">
        <h1 class="unsichtbar">Start</h1>
        <Gerippe form="betrag" />
        <Gerippe form="zeilen" anzahl={3} />
      </section>
    );
  }

  const fehler = hinweise.value.find((h) => h.art === 'fehler');
  const leer = eintraege.value.every((e) => e.geloescht);
  const karten = aktiveErweiterungen(erweiterungen, gemeinsameEinstellungen.value).flatMap((erw) => erw.startKarten ?? []);
  const zeilen = hinweisZeilen({
    eintraege: eintraege.value,
    hinweise: hinweise.value,
    nichtGesendet: nichtGesendet.value.length,
    karten: karten.length > 0 ? karten.map((k) => k(bestandAusZustand(), heute())) : [],
    entferneHinweis,
  });
  const aufraeumen = offeneVorschlaege();
  const katVorschlag = offenerKategorienVorschlag();
  const katText = hinweisTextKategorien(katVorschlag);
  if (katText) {
    zeilen.unshift({
      id: 'kategorien',
      art: 'aufraeumen',
      symbol: 'funkeln',
      text: katText,
      onClick: () => {
        setzeKategorienVorschlag(katVorschlag);
        setzeKategorienOffen(true);
      },
    });
  }
  if (aufraeumen.length > 0) {
    zeilen.unshift({
      id: 'aufraeumen',
      art: 'aufraeumen',
      symbol: 'funkeln',
      text: aufraeumen.length === 1 ? 'Händler aufräumen: 1 Eintrag' : `Händler aufräumen: ${aufraeumen.length} Einträge`,
      onClick: () => {
        setzeAufraeumListe(aufraeumen);
        setzeAufraeumenOffen(true);
      },
    });
  }

  return (
    <section class="seite start">
      <h1 class="unsichtbar">Start</h1>
      <Kopf />
      {fehler ? (
        <Band
          art="version"
          text={fehler.text}
          aktion={{
            text: 'Noch einmal',
            onClick: () => {
              entferneHinweis(fehler.id);
              void gleicheAb();
            },
          }}
        />
      ) : null}
      {leer ? (
        <Leer
          symbol="plus"
          satz="Noch keine Einträge. Tippe unten auf das Plus und trage deinen ersten Beleg ein."
          knopf={{ text: 'Ersten Beleg eintragen', onClick: () => geheZu('/erfassen') }}
        />
      ) : (
        <>
          <Stand seilzug={geraet.zusatz.stand_als_seilzug} />
          <Hinweise zeilen={zeilen} />
          <Zuletzt />
        </>
      )}
      <KategorienBlatt offen={kategorienOffen} vorschlag={kategorienVorschlag} onSchliessen={() => setzeKategorienOffen(false)} />
      <AufraeumBlatt offen={aufraeumenOffen} vorschlaege={aufraeumListe} onSchliessen={() => setzeAufraeumenOffen(false)} />
    </section>
  );
}
