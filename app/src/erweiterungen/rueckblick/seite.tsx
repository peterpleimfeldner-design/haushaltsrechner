/**
 * Rückblick auf einen Monat (`#/rueckblick/2026-11`, Teil 3, 3.13; Ziel des Links im Kalendertermin).
 * Oben Summe und Zahl der Einträge, Vergleich mit dem Vormonat, größte Kategorie und bis zu drei
 * Auffälligkeiten; darunter „Offen“ mit dem Saldo aller noch nicht abgerechneten Einträge, „Konto geprüft
 * bis“ je Person und den Wegen zu Prüfen und Abrechnen. Beim Öffnen gilt der Monat am Gerät als gesehen.
 * Welle 5, Agent 5C.
 */
import { berechneAbrechnung, standAnzeige, type AbrechnungsZahlen } from '@haushalt/shared/abrechnung';
import { zeigeDatum } from '@haushalt/shared/datum';
import { leererFilter } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag, Kategorie, Namen, Person, Pruefstand } from '@haushalt/shared/typen';
import { AUFFORDERUNG, monatsName, rueckblick, vormonat, type Auffaelligkeit } from '@haushalt/shared/zusatz/rueckblick';
import { useEffect, useState } from 'preact/hooks';
import { aendereEinstellungen, beobachteEinstellungen, leseEinstellungen } from '../../einstellungen/index';
import { geheZu, hashFuer, type SeitenProps } from '../../router';
import { Gerippe } from '../../ui/Gerippe';
import { HilfeKnopf } from '../../ui/HilfeKnopf';
import { Knopf } from '../../ui/Knopf';
import { Leer } from '../../ui/Leer';
import { Seilzug } from '../../ui/Seilzug';
import { Symbol } from '../../ui/Symbol';
import { Teilungsbalken } from '../../ui/Teilungsbalken';
import { Vergleichszeile } from '../../ui/Vergleichszeile';
import { eintraege, geladen, kategorien, namen, pruefstand } from '../../zustand/index';
import { heute, istMonat, monatTitel } from './hilfen';
import { markiereGesehen } from './karte';
import './rueckblick.css';

function kategorieName(id: string, liste: readonly Kategorie[]): string {
  return liste.find((k) => k.id === id)?.name ?? id;
}

/** „20.11.“; ohne Datum „noch nie“. */
function geprueftBis(p: Person, liste: readonly Pruefstand[]): string {
  const d = liste.find((z) => z.person === p)?.geprueft_bis ?? '';
  return d === '' ? 'noch nie' : zeigeDatum(d).slice(0, 6);
}

/** Ein Satz je Auffälligkeit; `null`, wenn der Eintrag nicht mehr da ist. */
export function auffaelligSatz(a: Auffaelligkeit, kat: readonly Kategorie[], liste: readonly Eintrag[]): { text: string; eintrag_id?: string } | null {
  if (a.art === 'kategorie_hoch') {
    return { text: `${kategorieName(a.kategorie_id ?? '', kat)}: ${zeigeBetrag(a.mehr_cent ?? 0)} mehr als im Schnitt der drei Monate davor.` };
  }
  const e = liste.find((x) => x.id === a.eintrag_id);
  if (!e) return null;
  const wer = e.haendler.trim() || kategorieName(e.kategorie_id, kat);
  return { text: `Größter Eintrag: ${wer}, ${zeigeBetrag(e.betrag_cent)} am ${zeigeDatum(e.datum).slice(0, 6)}`, eintrag_id: e.id };
}

function saldoZeile(saldo: number, n: Namen) {
  if (saldo === 0) return <p class="rueckblick-saldo">Ihr seid quitt.</p>;
  const [schuldner, glaeubiger] = saldo > 0 ? (['B', 'A'] as const) : (['A', 'B'] as const);
  return (
    <p class="rueckblick-saldo">
      <strong class={schuldner === 'A' ? 'betrag-a' : 'betrag-b'}>{n[schuldner]}</strong> schuldet{' '}
      <strong class={glaeubiger === 'A' ? 'betrag-a' : 'betrag-b'}>{n[glaeubiger]}</strong>{' '}
      <strong class="rueckblick-saldo-betrag">{zeigeBetrag(Math.abs(saldo))}</strong>
    </p>
  );
}

function Offen({ zahlen, seilzug }: { zahlen: AbrechnungsZahlen; seilzug: boolean }) {
  const n = namen.value;
  const stand = standAnzeige(zahlen, 'A');
  const pruef = pruefstand.value;
  return (
    <section class="rueckblick-offen" aria-labelledby="rueckblick-offen-titel">
      <h2 id="rueckblick-offen-titel">Offen</h2>
      {saldoZeile(zahlen.saldo_cent, n)}
      {zahlen.anzahl > 0 ? (
        seilzug ? (
          <Seilzug auslenkung_promille={stand.auslenkung_promille} namen={n} />
        ) : (
          <Teilungsbalken a_cent={zahlen.anteil_a_cent} b_cent={zahlen.anteil_b_cent} namen={n} groesse="gross" />
        )
      ) : null}
      <p class="nebentext">
        {zahlen.anzahl === 0
          ? 'Keine offenen Einträge.'
          : `aus ${zahlen.anzahl} ${zahlen.anzahl === 1 ? 'offenen Eintrag' : 'offenen Einträgen'}, zusammen ${zeigeBetrag(zahlen.summe_cent)}`}
      </p>
      <p class="rueckblick-geprueft">
        Konto geprüft bis: <strong class="betrag-a">{n.A} {geprueftBis('A', pruef)}</strong>,{' '}
        <strong class="betrag-b">{n.B} {geprueftBis('B', pruef)}</strong>
      </p>
      <p class="nebentext">{AUFFORDERUNG}</p>
      <div class="rueckblick-knoepfe">
        <Knopf art="neben" onClick={() => geheZu('/pruefen')}>
          Konto durchgehen
        </Knopf>
        <Knopf art="haupt" onClick={() => geheZu('/abrechnung')}>
          Abrechnen
        </Knopf>
      </div>
    </section>
  );
}

function zurAuswertung(monat: string): void {
  const zeitraum = { art: 'monat' as const, jahr: Number(monat.slice(0, 4)), monat: Number(monat.slice(5, 7)) };
  aendereEinstellungen((e) => ({ ...e, auswertung: { ansicht: 'ueberblick', filter: leererFilter(zeitraum) } }));
  geheZu('/auswertung');
}

function Kopf({ titel }: { titel: string }) {
  return (
    <header class="rueckblick-kopf">
      <button type="button" class="symbolknopf" aria-label="Zurück" onClick={() => history.back()}>
        <Symbol name="zurueck" />
      </button>
      <h1>{titel}</h1>
      <HilfeKnopf onClick={() => geheZu('/hilfe/zusatzfunktionen')} />
    </header>
  );
}

export default function RueckblickSeite({ params }: SeitenProps) {
  const monat = params['monat'];
  const [seilzug, setzeSeilzug] = useState(() => leseEinstellungen().zusatz.stand_als_seilzug);
  useEffect(() => beobachteEinstellungen((e) => setzeSeilzug(e.zusatz.stand_als_seilzug)), []);
  useEffect(() => {
    if (istMonat(monat)) markiereGesehen(monat);
  }, [monat]);

  const tag = heute();
  if (!istMonat(monat)) {
    return (
      <section class="seite rueckblick">
        <Kopf titel="Rückblick" />
        <Leer symbol="kalender" satz="Diesen Monat gibt es nicht. Alle Rückblicke findest du unter „Mehr“." knopf={{ text: 'Zu den Rückblicken', onClick: () => geheZu('/rueckblicke') }} />
      </section>
    );
  }
  const titel = `Dein ${monatTitel(monat, tag)}`;
  if (!geladen.value) {
    return (
      <section class="seite rueckblick">
        <Kopf titel={titel} />
        <Gerippe form="betrag" />
        <Gerippe form="zeilen" anzahl={3} />
      </section>
    );
  }

  const liste = eintraege.value;
  const kat = kategorien.value;
  const r = rueckblick(liste, kat, monat, tag);
  let offen: AbrechnungsZahlen;
  try {
    offen = berechneAbrechnung(liste, tag);
  } catch {
    offen = { ids: [], anzahl: 0, von_datum: null, summe_cent: 0, bezahlt_a_cent: 0, bezahlt_b_cent: 0, anteil_a_cent: 0, anteil_b_cent: 0, saldo_cent: 0 };
  }
  const saetze = r.auffaellig.map((a) => auffaelligSatz(a, kat, liste)).filter((s) => s !== null);
  const laufend = monat === tag.slice(0, 7);

  return (
    <section class="seite rueckblick">
      <Kopf titel={titel} />
      <div class="rueckblick-monat">
        <p class="rueckblick-summe">{zeigeBetrag(r.summe_cent)}</p>
        <p class="nebentext">
          {r.anzahl === 0 ? 'Keine Einträge' : `${r.anzahl} ${r.anzahl === 1 ? 'Eintrag' : 'Einträge'}`}
          {laufend ? ', der Monat läuft noch' : ''}
        </p>
        {r.anzahl > 0 ? (
          <>
            {r.vormonat ? (
              <Vergleichszeile
                veraenderung_cent={r.vormonat.veraenderung_cent}
                veraenderung_promille={r.vormonat.veraenderung_promille}
                bezug={`im ${monatsName(vormonat(monat))}`}
              />
            ) : null}
            {r.groesste_kategorie ? (
              <p>
                Größte Kategorie: {kategorieName(r.groesste_kategorie.kategorie_id, kat)} mit {zeigeBetrag(r.groesste_kategorie.summe_cent)}.
              </p>
            ) : null}
            {saetze.length > 0 ? (
              <ul class="rueckblick-auffaellig" aria-label="Aufgefallen">
                {saetze.map((s) => (
                  <li key={s.text}>{s.eintrag_id ? <a href={hashFuer('/eintrag/:id', { id: s.eintrag_id })}>{s.text}</a> : s.text}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </div>
      <Offen zahlen={offen} seilzug={seilzug} />
      <div class="rueckblick-fuss">
        <Knopf art="text" onClick={() => zurAuswertung(monat)}>
          In der Auswertung ansehen
        </Knopf>
        <a href="#/rueckblicke">Frühere Rückblicke</a>
      </div>
    </section>
  );
}
