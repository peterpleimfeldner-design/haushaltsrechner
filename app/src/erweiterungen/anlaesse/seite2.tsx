/**
 * Seite je Anlass (Teil 3, 3.13): Summe, Kategorien als Rangbalken, wer bezahlt hat (Teilungsbalken) und
 * wer was trägt, „Bezahlt mit“, „In der Auswertung“, „Als CSV“, „Bearbeiten“ und die Einträge.
 */
import { useState } from 'preact/hooks';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag, Namen } from '@haushalt/shared/typen';
import { aendereEinstellungen } from '../../einstellungen/index';
import { gibAus } from '../../export/ausgabe';
import { csvAlsBlob, csvFuerEintraege } from '../../export/csv';
import { geheZu, hashFuer, type SeitenProps } from '../../router';
import { Gerippe } from '../../ui/Gerippe';
import { Knopf } from '../../ui/Knopf';
import { BLATT_SCHLIESSEN_MS } from '../../ui/Blatt';
import { Leer } from '../../ui/Leer';
import { Rangbalken } from '../../ui/Rangbalken';
import { Teilungsbalken } from '../../ui/Teilungsbalken';
import { Zeile } from '../../ui/Zeile';
import { geladen, kategorien, namen, wartende, zahlungsarten } from '../../zustand/index';
import { AnlassBearbeiten } from './bearbeiten';
import { bestandJetzt, Kopf } from './teile';
import { anlassDetail, auswertungsFilter, dateinameAnlass, nebenText } from './uebersicht';

/** „TT.MM.“ */
const kurz = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;

function zeileFuer(e: Eintrag, n: Namen, warten: ReadonlySet<string>) {
  const kategorie = kategorien.value.find((k) => k.id === e.kategorie_id);
  const zId = e.zahlungsart_id || 'konto';
  const za = zId === 'konto' ? undefined : zahlungsarten.value.find((z) => z.id === zId);
  return {
    symbol: kategorie?.symbol ?? 'punkt',
    haendler: e.haendler.trim() !== '' ? e.haendler : (kategorie?.name ?? 'Ohne Händler'),
    datum: kurz(e.datum),
    bezahlt_von_name: n[e.bezahlt_von],
    betrag_cent: e.betrag_cent,
    anteile: { a: e.anteil_a_cent, b: e.anteil_b_cent },
    namen: n,
    status: warten.has(e.id) ? ('wartet' as const) : e.abrechnung_id !== '' ? ('abgerechnet' as const) : ('offen' as const),
    ...(za ? { zahlungsart: { name: za.name, symbol: za.symbol } } : {}),
  };
}

/** „Anteil: Peter 367,20 €, Sabine 367,20 €“ bzw. „Anteil: je 367,20 €“ */
export function anteilSatz(n: Namen, a: number, b: number): string {
  return a === b ? `Anteil: je ${zeigeBetrag(a)}` : `Anteil: ${n.A} ${zeigeBetrag(a)}, ${n.B} ${zeigeBetrag(b)}`;
}

export default function AnlassSeite({ params }: SeitenProps) {
  const [bearbeiten, setzeBearbeiten] = useState(false);
  const [meldung, setzeMeldung] = useState<string | null>(null);
  const [umbenannt, setzeUmbenannt] = useState<{ von: string; zu: string } | null>(null);
  const param = umbenannt && umbenannt.von === (params.id ?? '') ? umbenannt.zu : (params.id ?? '');
  const bestand = bestandJetzt();
  const d = geladen.value ? anlassDetail(bestand, param) : null;

  if (!geladen.value) {
    return (
      <section class="seite anlass">
        <Kopf titel="Anlass" zurueck="/anlaesse" />
        <Gerippe form="betrag" />
      </section>
    );
  }
  if (!d) {
    return (
      <section class="seite anlass">
        <Kopf titel="Anlass" zurueck="/anlaesse" />
        <Leer symbol="koffer" satz="Diesen Anlass gibt es nicht mehr." knopf={{ text: 'Zu den Anlässen', onClick: () => geheZu('/anlaesse') }} />
      </section>
    );
  }

  const n = namen.value;
  const warten = new Set(wartende.value.map((w) => w.bezug.replace(/^eintrag:/, '')));

  const inAuswertung = () => {
    aendereEinstellungen((e) => ({ ...e, auswertung: { ansicht: 'ueberblick', filter: auswertungsFilter(d) } }));
    geheZu('/auswertung');
  };

  const alsCsv = async () => {
    const zeilen = [...d.eintraege].sort((x, y) => x.datum.localeCompare(y.datum));
    const aus = await gibAus(csvAlsBlob(csvFuerEintraege(zeilen, bestand)), dateinameAnlass(d.name));
    setzeMeldung(aus === 'abgebrochen' ? null : aus === 'geteilt' ? 'Liste geteilt.' : 'Liste gespeichert.');
  };

  return (
    <section class="seite anlass">
      <Kopf titel={d.name} zurueck="/anlaesse" />
      <p class="nebentext anlass-neben">{nebenText(d)}</p>
      <p class="anlass-summe" aria-label={`Summe ${zeigeBetrag(d.summe_cent)}`}>
        {zeigeBetrag(d.summe_cent)}
      </p>

      {d.anzahl === 0 ? (
        <p class="nebentext">Noch kein Eintrag hat diesen Anlass. Beim Erfassen steht er unter „mehr“.</p>
      ) : (
        <>
          <section class="anlass-abschnitt" aria-labelledby="anlass-kategorien">
            <h2 id="anlass-kategorien">Kategorien</h2>
            <Rangbalken
              titel="Kategorien"
              zeilen={d.kategorien.map((k) => ({ schluessel: k.schluessel, name: k.name, betrag_cent: k.betrag_cent }))}
            />
          </section>

          <section class="anlass-abschnitt" aria-labelledby="anlass-bezahlt">
            <h2 id="anlass-bezahlt">Wer hat bezahlt</h2>
            <Teilungsbalken a_cent={d.bezahlt.a} b_cent={d.bezahlt.b} namen={n} groesse="gross" />
            <p class="nebentext">{anteilSatz(n, d.getragen.a, d.getragen.b)}</p>
            <h2 class="anlass-unter">Bezahlt mit</h2>
            <ul class="anlass-bezahlt-mit">
              {d.zahlungsarten.map((z) => (
                <li key={z.schluessel}>
                  <span>{z.name}</span>
                  <span class="anlass-betrag">{zeigeBetrag(z.betrag_cent)}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <div class="anlass-knoepfe">
        {d.anzahl > 0 ? (
          <>
            <Knopf art="neben" symbol="auswertung" onClick={inAuswertung}>
              In der Auswertung
            </Knopf>
            <Knopf art="neben" symbol="liste" onClick={() => void alsCsv()}>
              Als CSV
            </Knopf>
          </>
        ) : null}
        <Knopf art="neben" symbol="einstellungen" onClick={() => setzeBearbeiten(true)}>
          Bearbeiten
        </Knopf>
      </div>
      {meldung ? (
        <p class="nebentext" role="status">
          {meldung}
        </p>
      ) : null}

      {d.anzahl > 0 ? (
        <section class="anlass-abschnitt" aria-labelledby="anlass-eintraege">
          <h2 id="anlass-eintraege">Einträge</h2>
          <ul class="anlass-eintraege">
            {d.eintraege.map((e) => (
              <Zeile key={e.id} {...zeileFuer(e, n, warten)} href={hashFuer('/eintrag/:id', { id: e.id })} />
            ))}
          </ul>
        </section>
      ) : null}

      <AnlassBearbeiten
        offen={bearbeiten}
        start={{ anlass: d.anlass, name: d.name, anzahl: d.anzahl }}
        onSchliessen={() => setzeBearbeiten(false)}
        onGespeichert={(a) => {
          setzeBearbeiten(false);
          if (a.id === param) return;
          // Anlass bisher nur als Text: ab jetzt über die ID. Adresse erst ersetzen, wenn das Blatt zu ist.
          setzeUmbenannt({ von: params.id ?? '', zu: a.id });
          setTimeout(() => geheZu('/anlass/:id', { id: a.id }, { ersetzen: true }), BLATT_SCHLIESSEN_MS + 100);
        }}
      />
    </section>
  );
}
