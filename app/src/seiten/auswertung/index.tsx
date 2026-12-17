/**
 * B6 – Auswertung (das Haushaltsbuch): Kopf mit Zeitraum, Filter, gespeicherten Filtern, Kennzahlen,
 * Vergleich und Trend; darunter die Ansichten (über `register.ts` eingehängt) und das Export-Menü.
 * Alles rechnet am Handy, auch ohne Netz. Welle 3, Agent 3D.
 */
import { useComputed, useSignal, useSignalEffect } from '@preact/signals';
import { heuteWien } from '@haushalt/shared/datum';
import { fruehestesDatum, loeseZeitraum, wendeFilterAn } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Filter, GespeicherterFilter, ZeitraumWahl as Wahl } from '@haushalt/shared/typen';
import { haendlerVorschlaege, normalisiere } from '@haushalt/shared/vorschlaege';
import { Download } from 'lucide-preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { aktiveErweiterungen, erweiterungen } from '../../erweiterungen/index';
import { geheZu, type SeitenProps } from '../../router';
import { melde } from '../../tipps';
import { ANKER } from '../../tour/anker';
import {
  Auswahl,
  Blatt,
  FilterBlatt,
  FilterLeiste,
  Gerippe,
  HilfeKnopf,
  Knopf,
  Leer,
  Symbol,
  Vergleichszeile,
  ZeitraumBlatt,
  ZeitraumWahl,
} from '../../ui';
import * as z from '../../zustand';
import { ausgabeText, speichereListeAlsCsv, speichereZeitraumAlsCsv, speichereZeitraumAlsExcel } from '../export/speichern';
import type { Ausgabe } from '../../export';
import { FilterChips, SpeichernBlatt, VerwaltenBlatt } from './GespeicherteFilter';
import {
  artVon,
  blaettere,
  filterAusDefinition,
  hatKriterien,
  KEIN_VERGLEICH,
  kopfZahlen,
  kriterienVon,
  nebenzeile,
  ohneKriterium,
  passenderFilter,
  trendSatz,
  vorGesperrt,
  vorschlagName,
  wechsleArt,
  zeitraumName,
  zurueckGesperrt,
  zurueckgesetzt,
  type KopfZahlen,
} from './kopf';
import { ansichtenListe, ladeAnsichten, type AnsichtEintrag } from './register';
import { bestandAusZustand, ladeStand, merkeStand } from './stand';
import type { AnsichtProps } from './vertrag';
import { oeffneHilfe } from '../hilfe/blatt';
import './auswertung.css';

function heuteVonQuelle(): string {
  return z.aktiveQuelle()?.heute() ?? heuteWien(new Date());
}

// ───────────────────────── Kennzahlen ─────────────────────────

export function Kennzahlen({ zahlen }: { zahlen: KopfZahlen }) {
  const k = zahlen.kennzahlen;
  return (
    <section class="kennzahlen" aria-label="Kennzahlen">
      <p class="kennzahlen-summe" data-testid="summe">
        {zeigeBetrag(k.summe_cent)}
      </p>
      <p class="kennzahlen-neben" data-testid="neben">
        {nebenzeile(k)}
      </p>
      {zahlen.vergleiche.map((v) => (
        <Vergleichszeile
          key={v.bezug}
          veraenderung_cent={v.vergleich?.veraenderung_cent ?? null}
          veraenderung_promille={v.vergleich?.veraenderung_promille ?? null}
          bezug={v.bezug}
        />
      ))}
      {/* Nur wenn gar kein Vergleich möglich ist: Neben „weniger als im Monat davor“ läse sich der Satz als Widerspruch. */}
      {zahlen.keinVergleich && zahlen.vergleiche.every((v) => !v.vergleich) ? <p class="vergleich" data-richtung="kein">{KEIN_VERGLEICH}</p> : null}
      <p class="kennzahlen-trend" data-testid="trend">
        {trendSatz(zahlen.trend)}
      </p>
    </section>
  );
}

// ───────────────────────── Platzhalter ─────────────────────────

function Platzhalter({ name }: { name: string }) {
  return (
    <div class="ansicht-platzhalter" data-testid="ansicht-platzhalter">
      <Symbol name="auswertung" groesse={28} />
      <p>Die Ansicht „{name}“ kommt bald.</p>
    </div>
  );
}

// ───────────────────────── Export-Menü ─────────────────────────

export interface ExportBlattProps {
  offen: boolean;
  onSchliessen: () => void;
  onListeCsv: () => void;
  onZeitraumExcel: () => void;
  onZeitraumCsv: () => void;
  zeitraumText: string;
  anzahl: number;
}

export function ExportBlatt(p: ExportBlattProps) {
  return (
    <Blatt offen={p.offen} titel="Speichern" onSchliessen={p.onSchliessen}>
      <div class="export-knoepfe">
        <Knopf art="haupt" breit onClick={p.onListeCsv}>
          Liste als CSV speichern
        </Knopf>
        <p class="nebentext">
          {p.anzahl === 1 ? '1 Eintrag' : `${p.anzahl} Einträge`}, genau wie gefiltert.
        </p>
        <Knopf art="neben" breit onClick={p.onZeitraumExcel}>
          Zeitraum als Excel speichern
        </Knopf>
        <Knopf art="neben" breit onClick={p.onZeitraumCsv}>
          Zeitraum als CSV speichern
        </Knopf>
        <p class="nebentext">Alle Einträge von {p.zeitraumText}, ohne die übrigen Filter.</p>
      </div>
    </Blatt>
  );
}

// ───────────────────────── Seite ─────────────────────────

type OffenesBlatt = null | 'zeitraum' | 'filter' | 'speichern' | 'verwalten' | 'export';

export default function AuswertungSeite(_props: SeitenProps) {
  const start = useMemo(ladeStand, []);
  const filter = useSignal<Filter>(start.filter);
  const ansicht = useSignal<string>(start.ansicht);
  const [blatt, setzeBlatt] = useState<OffenesBlatt>(null);
  const [gebaut, setzeGebaut] = useState<readonly AnsichtEintrag[]>([]);
  const [meldung, setzeMeldung] = useState<string | null>(null);
  const heute = heuteVonQuelle();

  useEffect(() => {
    melde('auswertung_offen');
    let aktuell = true;
    void ladeAnsichten().then((a) => aktuell && setzeGebaut(a));
    return () => {
      aktuell = false;
    };
  }, []);

  // Stand am Gerät merken: sofort bei jeder Änderung (nicht über useSignalEffect, das bis nach dem Zeichnen wartet).
  const merke = () => merkeStand({ filter: filter.value, ansicht: ansicht.value });
  useEffect(merke, []);
  const waehleAnsicht = (id: string) => {
    ansicht.value = id;
    merke();
  };

  // Tipp „filter-stern“: sobald ein Kriterium aktiv ist.
  const aktivKriterien = useComputed(() => hatKriterien(filter.value));
  useSignalEffect(() => {
    if (aktivKriterien.value) melde('filter_aktiv');
  });

  const zahlen = useComputed(() => kopfZahlen(z.eintraege.value, filter.value, heute));
  const stamm = { kategorien: z.kategorien.value, zahlungsarten: z.zahlungsarten.value, namen: z.namen.value };
  const f = filter.value;
  const kriterien = kriterienVon(f, stamm);
  const gespeichert = z.gespeicherteFilter.value;
  const aktivId = passenderFilter(gespeichert, f);
  const fruehestes = fruehestesDatum(z.eintraege.value);

  const zusatz = aktiveErweiterungen(erweiterungen, z.gemeinsameEinstellungen.value as unknown as Record<string, string>);
  const liste = ansichtenListe(
    gebaut,
    zusatz.flatMap((e) => e.auswertungAnsichten ?? []),
  );
  const gewaehlt = liste.find((a) => a.id === ansicht.value) ?? liste[0]!;
  const karten = zusatz.flatMap((e) => e.auswertungKarten ?? []);

  const setzeFilter = (neu: Filter) => {
    filter.value = { ...neu, geloeschte_zeigen: false };
    merke();
  };
  const setzeZeitraum = (zeitraum: Wahl) => setzeFilter({ ...filter.value, zeitraum });

  const ansichtProps: AnsichtProps = {
    eintraege: z.eintraege.value,
    bestand: bestandAusZustand(),
    filter: f,
    heute,
    setzeFilter,
    setzeZeitraum,
    oeffneEintrag: (id) => geheZu('/eintrag/:id', { id }),
  };

  const anwenden = (g: GespeicherterFilter) => {
    const neu = filterAusDefinition(g.definition);
    if (!neu) {
      setzeMeldung('Dieser Filter lässt sich nicht lesen.');
      return;
    }
    setzeFilter(neu);
    if (liste.some((a) => a.id === g.ansicht)) waehleAnsicht(g.ansicht);
  };

  const zeitraum = zahlen.value.kennzahlen.zeitraum;
  const exportiere = async (art: 'liste' | 'excel' | 'csv') => {
    setzeBlatt(null);
    let a: Ausgabe | 'fehler';
    try {
      const b = bestandAusZustand();
      a =
        art === 'liste'
          ? await speichereListeAlsCsv(b, f, heute)
          : art === 'excel'
            ? await speichereZeitraumAlsExcel(b, zeitraum)
            : await speichereZeitraumAlsCsv(b, zeitraum);
    } catch {
      a = 'fehler';
    }
    setzeMeldung(ausgabeText(a));
  };

  const trefferzahl = useMemo(
    () => (blatt === 'filter' ? wendeFilterAn(z.eintraege.value, f, heute, loeseZeitraum(f.zeitraum, heute, fruehestes)).length : 0),
    [blatt, f, z.eintraege.value],
  );

  const anlaesse = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of z.eintraege.value) if (e.anlass.trim() && !e.geloescht) m.set(normalisiere(e.anlass), e.anlass.trim());
    return [...m.values()].sort((a, b) => a.localeCompare(b, 'de'));
  }, [z.eintraege.value]);

  const k = zahlen.value.kennzahlen;
  const leer = k.anzahl === 0;
  const Ansicht = gewaehlt.ansicht;

  return (
    <section class="seite auswertung">
      <div class="auswertung-titelzeile">
        <h1>Auswertung</h1>
        <HilfeKnopf onClick={oeffneHilfe} />
        <button type="button" class="symbolknopf" aria-label="Speichern als Datei" aria-haspopup="dialog" onClick={() => setzeBlatt('export')}>
          {/* Symbol „Herunterladen“ fehlt in ui/Symbol (Bedarf an 1D gemeldet). */}
          <Download size={24} strokeWidth={2} class="symbol" aria-hidden="true" focusable="false" />
        </button>
      </div>

      <ZeitraumWahl
        name={zeitraumName(f.zeitraum)}
        art={artVon(f.zeitraum)}
        onArt={(art) => {
          setzeZeitraum(wechsleArt(f.zeitraum, art, heute, fruehestes));
          if (art === 'eigen') setzeBlatt('zeitraum');
        }}
        onZurueck={() => setzeZeitraum(blaettere(f.zeitraum, -1, heute))}
        onVor={() => setzeZeitraum(blaettere(f.zeitraum, 1, heute))}
        vorGesperrt={vorGesperrt(f.zeitraum, heute)}
        zurueckGesperrt={zurueckGesperrt(f.zeitraum)}
        onNameTippen={() => setzeBlatt('zeitraum')}
      />

      <div class="auswertung-filter" data-tour={ANKER.filter}>
        <FilterLeiste
          kriterien={kriterien}
          onEntfernen={(s) => setzeFilter(ohneKriterium(f, s))}
          onFilter={() => setzeBlatt('filter')}
          gespeichert={aktivId !== null}
          onSpeichern={() => setzeBlatt(aktivId ? 'verwalten' : 'speichern')}
        />
        <FilterChips filter={gespeichert} aktiv={aktivId} onAnwenden={anwenden} onVerwalten={() => setzeBlatt('verwalten')} />
      </div>

      {meldung ? (
        <p class="auswertung-meldung" role="status">
          {meldung}
        </p>
      ) : null}

      {!z.geladen.value && z.eintraege.value.length === 0 ? (
        <>
          <p class="nebentext">Deine Einträge werden geholt.</p>
          <Gerippe form="diagramm" />
        </>
      ) : leer ? (
        <Leer
          symbol="auswertung"
          satz="Zu diesem Zeitraum und Filter gibt es keine Einträge."
          knopf={hatKriterien(f) ? { text: 'Filter zurücksetzen', onClick: () => setzeFilter(zurueckgesetzt(f)) } : undefined}
        />
      ) : (
        <>
          <Kennzahlen zahlen={zahlen.value} />
          {karten.map((Karte, i) => (
            <Karte key={i} {...ansichtProps} />
          ))}
          <Auswahl
            beschriftung="Ansicht"
            wischen
            optionen={liste.map((a) => ({ wert: a.id, name: a.name }))}
            gewaehlt={[gewaehlt.id]}
            onWahl={(w) => {
              if (w[0]) waehleAnsicht(w[0]);
            }}
          />
          <div class="auswertung-ansicht">{Ansicht ? <Ansicht {...ansichtProps} /> : <Platzhalter name={gewaehlt.name} />}</div>
        </>
      )}

      <ZeitraumBlatt
        offen={blatt === 'zeitraum'}
        onSchliessen={() => setzeBlatt(null)}
        gewaehlt={f.zeitraum.art === 'relativ' ? f.zeitraum.was : null}
        onSchnellwahl={(was) => {
          setzeZeitraum({ art: 'relativ', was });
          setzeBlatt(null);
        }}
        von={k.zeitraum.von}
        bis={k.zeitraum.bis}
        onBereich={(von, bis) => {
          setzeZeitraum({ art: 'bereich', von, bis });
          setzeBlatt(null);
        }}
      />
      <FilterBlatt
        offen={blatt === 'filter'}
        onSchliessen={() => setzeBlatt(null)}
        umfang="auswertung"
        filter={f}
        onAenderung={setzeFilter}
        trefferzahl={trefferzahl}
        onZeigen={() => setzeBlatt(null)}
        onZuruecksetzen={() => setzeFilter(zurueckgesetzt(f))}
        namen={z.namen.value}
        kategorien={z.kategorien.value.filter((x) => x.aktiv || f.kategorien.includes(x.id))}
        zahlungsarten={z.zahlungsarten.value.filter((x) => x.aktiv || f.zahlungsarten.includes(x.id))}
        anlaesse={anlaesse}
        haendlerVorschlaege={(anfang) => haendlerVorschlaege(z.eintraege.value, anfang, heute, { stamm: z.stamm.value }).map((v) => v.haendler)}
      />
      <SpeichernBlatt
        offen={blatt === 'speichern'}
        onSchliessen={() => setzeBlatt(null)}
        vorschlag={vorschlagName(f, stamm)}
        filter={f}
        ansicht={gewaehlt.id}
        reihenfolge={Math.max(0, ...gespeichert.map((g) => g.reihenfolge))}
      />
      <VerwaltenBlatt offen={blatt === 'verwalten'} onSchliessen={() => setzeBlatt(null)} filter={gespeichert} aktuell={f} ansicht={gewaehlt.id} />
      <ExportBlatt
        offen={blatt === 'export'}
        onSchliessen={() => setzeBlatt(null)}
        onListeCsv={() => void exportiere('liste')}
        onZeitraumExcel={() => void exportiere('excel')}
        onZeitraumCsv={() => void exportiere('csv')}
        zeitraumText={zeitraumName(f.zeitraum)}
        anzahl={k.anzahl}
      />
    </section>
  );
}
