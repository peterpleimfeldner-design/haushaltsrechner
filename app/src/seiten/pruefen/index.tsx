/**
 * B4 Prüfen „Schon erfasst?“ (Teil 3, 3.10). Welle 3, Agent 3C.
 *
 * Betrag aus dem Konto eintippen; bei jeder Ziffer sucht `sucheBetrag` (±1 €, 60 Tage zurück, 7 voraus)
 * in der lokalen Kopie. „Nachtragen“ öffnet Erfassen mit Betrag und Datum (`nachtragen.ts`).
 * Betrag und Buchungsdatum liegen außerhalb der Komponente, damit sie den Ausflug nach Erfassen überstehen:
 * nach „Nachtragen“ ist der Betrag leer, das Datum bleibt.
 */
import { signal } from '@preact/signals';
import { sucheBetrag } from '@haushalt/shared/betragssuche';
import { istGueltigesDatum, plusTage } from '@haushalt/shared/datum';
import { betragAusEingabe, tippeBetrag, zeigeBetrag, type Taste } from '@haushalt/shared/geld';
import type { Person } from '@haushalt/shared/typen';
import { useEffect, useState } from 'preact/hooks';
import type { SeitenProps } from '../../router';
import { melde } from '../../tipps/index';
import { ANKER } from '../../tour/index';
import { Band, Betragsfeld, Blatt, Gerippe, HilfeKnopf, Hinweis, Knopf, Symbol, Zeile, Ziffernblock } from '../../ui/index';
import { setzeKontoGeprueft } from '../../zustand/aktionen';
import { aktiveQuelle, eintraege, geladen, kategorien, namen, netz, person, pruefstand, quelle, zahlungsarten } from '../../zustand/index';
import { tagMonat, uhrzeit, zeileFuer } from './anzeige';
import { nachtragenHash } from './nachtragen';
import { abgeglichenUm, holeStand, standVeraltet } from './stand';
import { oeffneHilfe } from '../hilfe/blatt';
import './pruefen.css';

/** Eingabe der Seite; überlebt das Verlassen. */
export const pruefZustand = {
  /** Text des Betragsfelds (Ziffern und Komma). */
  betrag: signal(''),
  /** Buchungsdatum `JJJJ-MM-TT` oder leer (= heute). */
  buchung: signal(''),
};

// Wechselt die Datenquelle (Tour beginnt oder endet, Abmelden), gilt die Eingabe nicht mehr.
let letzteQuelle = quelle.peek();
quelle.subscribe((q) => {
  if (q === letzteQuelle) return;
  letzteQuelle = q;
  pruefZustand.betrag.value = '';
  pruefZustand.buchung.value = '';
});

function heute(): string {
  return aktiveQuelle()?.heute() ?? new Date().toISOString().slice(0, 10);
}

function andere(p: Person): Person {
  return p === 'A' ? 'B' : 'A';
}

interface Meldung {
  art: 'gut' | 'fehler';
  text: string;
}

export default function PruefenSeite(_props: SeitenProps) {
  const [meldung, setzeMeldung] = useState<Meldung | null>(null);
  const [datumFuer, setzeDatumFuer] = useState<Person | null>(null);
  const [sendet, setzeSendet] = useState(false);

  useEffect(() => {
    melde('pruefen_offen');
    if (standVeraltet()) void holeStand();
  }, []);

  const text = pruefZustand.betrag.value;
  const buchung = pruefZustand.buchung.value;
  const heuteDatum = heute();
  const bezug = buchung || heuteDatum;
  const cent = betragAusEingabe(text);
  const n = namen.value;
  const ich = person.value;
  const treffer = cent > 0 ? sucheBetrag(eintraege.value, cent, bezug) : [];
  const genaue = treffer.filter((t) => t.genau);
  const aehnliche = treffer.filter((t) => !t.genau);
  const stamm = { kategorien: kategorien.value, zahlungsarten: zahlungsarten.value, namen: n };

  const taste = (t: Taste) => {
    pruefZustand.betrag.value = tippeBetrag(pruefZustand.betrag.value, t);
  };

  const nachtragen = () => {
    const ziel = nachtragenHash(cent, bezug);
    pruefZustand.betrag.value = '';
    pruefZustand.buchung.value = buchung;
    melde('nachgetragen');
    location.hash = ziel;
  };

  const setzeMerker = async (p: Person, datum: string) => {
    setzeSendet(true);
    const r = await setzeKontoGeprueft(p, datum);
    setzeSendet(false);
    setzeMeldung(
      r.ok
        ? { art: 'gut', text: `Gespeichert: ${n[p]} geprüft bis ${tagMonat(datum)}` }
        : { art: 'fehler', text: 'Der Merker wurde nicht gespeichert. Bitte versuche es noch einmal.' },
    );
  };

  const offline = netz.value === 'offline';
  const um = abgeglichenUm.value;
  const meinKnopfDatum = buchung && buchung < heuteDatum ? buchung : heuteDatum;
  const meinKnopfText = meinKnopfDatum === heuteDatum ? `${n[ich]}: bis heute geprüft` : `${n[ich]}: bis ${tagMonat(meinKnopfDatum)} geprüft`;

  return (
    <section class="seite pruefen" aria-labelledby="pruefen-titel">
      <header class="pruefen-kopf">
        <h1 id="pruefen-titel">Schon erfasst?</h1>
        <HilfeKnopf onClick={oeffneHilfe} beschriftung="Hilfe zu „Schon erfasst?“" />
      </header>

      {offline ? (
        <Band
          art="offline"
          text={
            um === null
              ? `Kein Netz. Einträge von ${n[andere(ich)]} seit dem letzten Abgleich fehlen hier vielleicht.`
              : `Kein Netz. Einträge von ${n[andere(ich)]} nach ${uhrzeit(um)} fehlen hier vielleicht.`
          }
        />
      ) : null}

      <div class="pruefstand" role="group" aria-label="Konto geprüft bis">
        {(['A', 'B'] as const).map((p) => {
          const bis = pruefstand.value.find((x) => x.person === p)?.geprueft_bis ?? '';
          return (
            <button key={p} type="button" class="pruefstand-merker" data-person={p} onClick={() => setzeDatumFuer(p)}>
              <span class="pruefstand-name">{n[p]}</span> {bis ? `geprüft bis ${tagMonat(bis)}` : 'noch nie geprüft'}
            </button>
          );
        })}
      </div>
      <Knopf art="text" zustand={sendet ? 'laedt' : 'normal'} gesperrt={!geladen.value} onClick={() => void setzeMerker(ich, meinKnopfDatum)} class="pruefstand-knopf">
        {meinKnopfText}
      </Knopf>

      <div class="pruefen-eingabe">
        <span class="nebentext">Betrag aus dem Konto</span>
        <div class="pruefen-betragzeile">
          <Betragsfeld text={text} onText={(t) => (pruefZustand.betrag.value = t)} mitZiffernblock={false} data-tour={ANKER.betrag} />
          <label class="pruefen-buchung">
            <span aria-hidden="true">
              {buchung ? `Buchung am ${tagMonat(buchung)}` : 'Buchung am …'}
              <Symbol name="aufklappen" groesse={16} />
            </span>
            <input
              type="date"
              aria-label="Buchung am"
              value={buchung}
              onInput={(e) => {
                const v = (e.currentTarget as HTMLInputElement).value;
                pruefZustand.buchung.value = istGueltigesDatum(v) ? v : '';
              }}
            />
          </label>
        </div>
      </div>

      <div class="pruefen-ergebnis" aria-live="polite">
        {!geladen.value ? (
          <div>
            <Gerippe form="zeilen" anzahl={2} />
            <p class="nebentext pruefen-satz">Deine Einträge werden geholt.</p>
          </div>
        ) : cent === 0 ? (
          <p class="pruefen-satz">Tippe einen Betrag aus dem Konto ein. Du siehst sofort, ob er schon erfasst ist.</p>
        ) : treffer.length === 0 ? (
          <p class="pruefen-satz">Kein Eintrag mit diesem Betrag in den letzten 60 Tagen.</p>
        ) : (
          <>
            <h2 class="pruefen-gruppe" data-art="genau" id="pruefen-genau">
              {genaue.length ? <Symbol name="haekchen" groesse={18} /> : null}
              Genau dieser Betrag
            </h2>
            {genaue.length ? (
              <ul class="liste" aria-labelledby="pruefen-genau">
                {genaue.map((t) => {
                  const { key, ...p } = zeileFuer(t.eintrag, stamm, `erfasst von ${n[t.eintrag.erfasst_von]}`);
                  return <Zeile key={key} {...p} />;
                })}
              </ul>
            ) : (
              <p class="pruefen-satz nebentext">Kein Eintrag mit genau {zeigeBetrag(cent)}.</p>
            )}
            <h2 class="pruefen-gruppe" id="pruefen-aehnlich">
              Ähnlich (± 1 €)
            </h2>
            {aehnliche.length ? (
              <ul class="liste" aria-labelledby="pruefen-aehnlich">
                {aehnliche.map((t) => {
                  const { key, ...p } = zeileFuer(t.eintrag, stamm, `erfasst von ${n[t.eintrag.erfasst_von]}`);
                  return <Zeile key={key} {...p} />;
                })}
              </ul>
            ) : (
              <p class="pruefen-satz nebentext">
                Kein weiterer Eintrag zwischen {tagMonat(plusTage(bezug, -60))} und {tagMonat(plusTage(bezug, 7))}.
              </p>
            )}
          </>
        )}
      </div>

      <div class="pruefen-unten">
        {/* Der Knopf steht immer da (ohne Betrag gesperrt): So springen die Ziffern beim Tippen nicht unter dem Finger weg. */}
        {cent > 0 && geladen.value ? (
          <Knopf art={treffer.length ? 'neben' : 'haupt'} breit onClick={nachtragen}>
            {`${treffer.length ? 'Trotzdem nachtragen' : 'Nachtragen'}: ${zeigeBetrag(cent)} am ${tagMonat(bezug)}`}
          </Knopf>
        ) : (
          <Knopf art="neben" breit gesperrt onClick={() => undefined}>
            Nachtragen
          </Knopf>
        )}
        <Ziffernblock text={text} onTaste={taste} />
      </div>

      <DatumBlatt
        person={datumFuer}
        name={datumFuer ? n[datumFuer] : ''}
        start={datumFuer ? pruefstand.value.find((x) => x.person === datumFuer)?.geprueft_bis || heuteDatum : heuteDatum}
        max={heuteDatum}
        onSchliessen={() => setzeDatumFuer(null)}
        onSpeichern={(p, d) => {
          setzeDatumFuer(null);
          void setzeMerker(p, d);
        }}
      />

      {meldung ? <Hinweis art={meldung.art} text={meldung.text} onEnde={() => setzeMeldung(null)} /> : null}
    </section>
  );
}

function DatumBlatt(p: {
  person: Person | null;
  name: string;
  start: string;
  max: string;
  onSchliessen: () => void;
  onSpeichern: (person: Person, datum: string) => void;
}) {
  const [wert, setzeWert] = useState(p.start);
  useEffect(() => setzeWert(p.start), [p.person, p.start]);
  const gueltig = istGueltigesDatum(wert) && wert <= p.max;
  return (
    <Blatt
      offen={p.person !== null}
      titel={`Konto geprüft bis: ${p.name}`}
      onSchliessen={p.onSchliessen}
      fuss={
        <Knopf art="haupt" breit gesperrt={!gueltig} onClick={() => p.person && p.onSpeichern(p.person, wert)}>
          Speichern
        </Knopf>
      }
    >
      <p class="nebentext">Bis zu diesem Tag habt ihr das Konto von {p.name} durchgesehen.</p>
      <label class="feld">
        <span class="feld-titel">Geprüft bis</span>
        <input
          class="feld-eingabe"
          type="date"
          value={wert}
          max={p.max}
          onInput={(e) => setzeWert((e.currentTarget as HTMLInputElement).value)}
        />
      </label>
    </Blatt>
  );
}
