/**
 * Seite „Daten speichern“ (`#/export`): einen Zeitraum wählen und alle Einträge darin als Excel oder CSV
 * speichern (Teil 1, 1.10). Startet mit dem Zeitraum der Auswertung. Welle 3, Agent 3D.
 */
import { heuteWien } from '@haushalt/shared/datum';
import { fruehestesDatum, loeseZeitraum } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { ZeitraumWahl as Wahl } from '@haushalt/shared/typen';
import { useState } from 'preact/hooks';
import type { Ausgabe } from '../../export';
import { eintraegeIm } from '../../export/zeilen';
import { geheZu, type SeitenProps } from '../../router';
import { Gerippe, HilfeKnopf, Knopf, Leer, ZeitraumBlatt, ZeitraumWahl } from '../../ui';
import * as z from '../../zustand';
import { artVon, blaettere, vorGesperrt, wechsleArt, zeitraumName, zurueckGesperrt } from '../auswertung/kopf';
import { bestandAusZustand, ladeStand } from '../auswertung/stand';
import { ausgabeText, speichereZeitraumAlsCsv, speichereZeitraumAlsExcel } from './speichern';
import '../auswertung/auswertung.css';
import './export.css';

export default function ExportSeite(_props: SeitenProps) {
  const heute = z.aktiveQuelle()?.heute() ?? heuteWien(new Date());
  const [wahl, setzeWahl] = useState<Wahl>(() => ladeStand().filter.zeitraum);
  const [blattOffen, setzeBlattOffen] = useState(false);
  const [laeuft, setzeLaeuft] = useState<null | 'excel' | 'csv'>(null);
  const [meldung, setzeMeldung] = useState<string | null>(null);

  const fruehestes = fruehestesDatum(z.eintraege.value);
  const zeitraum = loeseZeitraum(wahl, heute, fruehestes);
  const bestand = bestandAusZustand();
  const im = eintraegeIm(bestand, zeitraum);
  const summe = im.reduce((s, e) => s + e.betrag_cent, 0);

  const speichere = async (art: 'excel' | 'csv') => {
    setzeLaeuft(art);
    setzeMeldung(null);
    let a: Ausgabe | 'fehler';
    try {
      a = art === 'excel' ? await speichereZeitraumAlsExcel(bestand, zeitraum) : await speichereZeitraumAlsCsv(bestand, zeitraum);
    } catch {
      a = 'fehler';
    }
    setzeLaeuft(null);
    setzeMeldung(ausgabeText(a));
  };

  return (
    <section class="seite export-seite">
      <div class="auswertung-titelzeile">
        <h1>Daten speichern</h1>
        <HilfeKnopf onClick={() => geheZu('/hilfe/:thema', { thema: 'export' })} />
      </div>
      <p class="nebentext">Speichere alle Einträge eines Zeitraums als Datei, zum Beispiel für Excel oder für eure Unterlagen.</p>

      <ZeitraumWahl
        name={zeitraumName(wahl)}
        art={artVon(wahl)}
        onArt={(art) => {
          setzeWahl(wechsleArt(wahl, art, heute, fruehestes));
          if (art === 'eigen') setzeBlattOffen(true);
        }}
        onZurueck={() => setzeWahl(blaettere(wahl, -1, heute))}
        onVor={() => setzeWahl(blaettere(wahl, 1, heute))}
        vorGesperrt={vorGesperrt(wahl, heute)}
        zurueckGesperrt={zurueckGesperrt(wahl)}
        onNameTippen={() => setzeBlattOffen(true)}
      />

      {!z.geladen.value && z.eintraege.value.length === 0 ? (
        <>
          <p class="nebentext">Deine Einträge werden geholt.</p>
          <Gerippe form="zeilen" anzahl={2} />
        </>
      ) : im.length === 0 ? (
        <Leer symbol="kalender" satz="In diesem Zeitraum gibt es keine Einträge." />
      ) : (
        <>
          <p data-testid="export-umfang">
            {im.length === 1 ? '1 Eintrag' : `${im.length} Einträge`}, zusammen {zeigeBetrag(summe)}
          </p>
          <Knopf art="haupt" breit zustand={laeuft === 'excel' ? 'laedt' : 'normal'} onClick={() => void speichere('excel')}>
            Zeitraum als Excel speichern
          </Knopf>
          <Knopf art="neben" breit zustand={laeuft === 'csv' ? 'laedt' : 'normal'} onClick={() => void speichere('csv')}>
            Zeitraum als CSV speichern
          </Knopf>
          <p class="nebentext">Die Excel-Datei enthält auch Summen je Monat, Kategorie und Zahlungsart.</p>
        </>
      )}

      {meldung ? (
        <p class="auswertung-meldung" role="status">
          {meldung}
        </p>
      ) : null}

      <ZeitraumBlatt
        offen={blattOffen}
        onSchliessen={() => setzeBlattOffen(false)}
        gewaehlt={wahl.art === 'relativ' ? wahl.was : null}
        onSchnellwahl={(was) => {
          setzeWahl({ art: 'relativ', was });
          setzeBlattOffen(false);
        }}
        von={zeitraum.von}
        bis={zeitraum.bis}
        onBereich={(von, bis) => {
          setzeWahl({ art: 'bereich', von, bis });
          setzeBlattOffen(false);
        }}
      />
    </section>
  );
}
