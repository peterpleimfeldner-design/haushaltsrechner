/**
 * B3 Einträge (Teil 3, 3.10). Welle 3, Agent 3B.
 * Liste nach Monat mit Monatssummen, nach Datum absteigend. Status „Offen / Alle / Abgerechnet“, Filter über
 * dasselbe `FilterBlatt` wie die Auswertung (Umfang `eintraege`), Suche im Kriterium „Text“, gespeicherte
 * Filter, „Liste als CSV speichern“ (genau die gezeigten Einträge) und „In der Auswertung ansehen“.
 * Zeile nach links wischen löscht (mit „Rückgängig“). Lange Listen zeigen zuerst 300 Zeilen.
 */
import { beschreibeFilter, fruehestesDatum, istLeer, loeseZeitraum, pruefeFilter, wendeFilterAn } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { haendlerVorschlaege } from '@haushalt/shared/vorschlaege';
import type { Eintrag, Filter } from '@haushalt/shared/typen';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { aendereEinstellungen } from '../../einstellungen/index';
import { csvAlsBlob, csvFuerEintraege, dateinameZeitraum, gibAus } from '../../export/index';
import { geheZu, hashFuer, type SeitenProps } from '../../router';
import { melde } from '../../tipps/index';
import { Auswahl } from '../../ui/Auswahl';
import { Blatt } from '../../ui/Blatt';
import { FilterBlatt } from '../../ui/FilterBlatt';
import { FilterLeiste } from '../../ui/FilterLeiste';
import { Gerippe } from '../../ui/Gerippe';
import { HilfeKnopf } from '../../ui/HilfeKnopf';
import { Knopf } from '../../ui/Knopf';
import { Leer } from '../../ui/Leer';
import { Symbol } from '../../ui/Symbol';
import { Zeile } from '../../ui/Zeile';
import { Hinweis, type HinweisArt } from '../../ui/Hinweis';
import { loescheEintrag, neueId, speichereFilter } from '../../zustand/aktionen';
import { anlaesse, eintraege, geladen, gespeicherteFilter, kategorien, namen, stamm, wartende, zahlungsarten } from '../../zustand/index';
import { kriterienDerLeiste, ohneKriterium, gleicherFilter } from './kriterien';
import { nachMonat, sortiereListe, summeCent, warteStand, zeilenDaten, type MonatsGruppe, type ZeilenUmfeld } from './liste';
import { bestandAusZustand, heute } from './umfeld';
import { listenFilter, setzeListenFilter, STANDARD_LISTENFILTER } from './zustand';
import { oeffneHilfe } from '../hilfe/blatt';
import './eintraege.css';

/** So viele Zeilen stehen zuerst im DOM; „Weitere“ hängt je so viele an. */
export const ZEILEN_JE_SCHRITT = 300;
/** So weit (px) muss man eine Zeile nach links wischen. */
const WISCH_SCHWELLE = 80;

interface Meldung {
  art: HinweisArt;
  text: string;
  aktion?: { text: string; onClick: () => void };
}

const STATUS_OPTIONEN = [
  { wert: 'offen', name: 'Offen' },
  { wert: 'alle', name: 'Alle' },
  { wert: 'abgerechnet', name: 'Abgerechnet' },
];

function anzahlText(n: number): string {
  return n === 1 ? '1 Eintrag' : `${n} Einträge`;
}

/** Eine Monatsgruppe mit Wischen zum Löschen. */
function MonatsListe({
  gruppe,
  zeilen,
  umfeld,
  onWischen,
}: {
  gruppe: MonatsGruppe;
  zeilen: Eintrag[];
  umfeld: ZeilenUmfeld;
  onWischen: (e: Eintrag) => void;
}) {
  const wisch = useRef<{ x: number; y: number; li: HTMLElement; i: number; dx: number; aktiv: boolean } | null>(null);
  const klickSperre = useRef(false);

  const zuruecksetzen = (li: HTMLElement) => {
    li.style.transform = '';
    delete li.dataset.wischen;
  };

  return (
    <section class="monat" aria-label={gruppe.titel}>
      <h2 class="monat-kopf">
        <span class="monat-titel">{gruppe.titel}</span>
        <span class="monat-summe">{zeigeBetrag(gruppe.summe_cent)}</span>
      </h2>
      <ul
        class="liste"
        onPointerDown={(ev) => {
          const li = (ev.target as HTMLElement).closest('li.zeile') as HTMLElement | null;
          if (!li || !ev.currentTarget.contains(li)) return;
          const i = [...ev.currentTarget.children].indexOf(li);
          wisch.current = { x: ev.clientX, y: ev.clientY, li, i, dx: 0, aktiv: false };
        }}
        onPointerMove={(ev) => {
          const w = wisch.current;
          if (!w) return;
          const dx = ev.clientX - w.x;
          const dy = ev.clientY - w.y;
          if (!w.aktiv && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) && dx < 0) w.aktiv = true;
          if (!w.aktiv) return;
          w.dx = Math.min(0, dx);
          w.li.dataset.wischen = 'ja';
          w.li.style.transform = `translateX(${w.dx}px)`;
        }}
        onPointerUp={() => {
          const w = wisch.current;
          wisch.current = null;
          if (!w || !w.aktiv) return;
          klickSperre.current = true;
          setTimeout(() => (klickSperre.current = false), 0);
          zuruecksetzen(w.li);
          const e = zeilen[w.i];
          if (e && w.dx <= -WISCH_SCHWELLE) onWischen(e);
        }}
        onPointerCancel={() => {
          if (wisch.current) zuruecksetzen(wisch.current.li);
          wisch.current = null;
        }}
        onClickCapture={(ev) => {
          // Nach dem Wischen öffnet die Zeile nicht.
          if (klickSperre.current) {
            ev.preventDefault();
            ev.stopPropagation();
          }
        }}
      >
        {zeilen.map((e) => (
          <Zeile key={e.id} {...zeilenDaten(e, umfeld)} href={hashFuer('/eintrag/:id', { id: e.id })} />
        ))}
      </ul>
    </section>
  );
}

function SpeichernBlatt({ offen, vorschlag, onSchliessen, onSpeichern }: { offen: boolean; vorschlag: string; onSchliessen: () => void; onSpeichern: (name: string) => void }) {
  const [name, setzeName] = useState(vorschlag);
  useEffect(() => {
    if (offen) setzeName(vorschlag);
  }, [offen, vorschlag]);
  const gueltig = name.trim() !== '';
  return (
    <Blatt
      offen={offen}
      titel="Filter speichern"
      onSchliessen={onSchliessen}
      fuss={
        <Knopf art="haupt" breit gesperrt={!gueltig} onClick={() => gueltig && onSpeichern(name.trim())}>
          Filter speichern
        </Knopf>
      }
    >
      <p class="nebentext">Gespeichert wird der Zeitraum mit allen Filtern. Ihr seht den Filter beide, auch in der Auswertung.</p>
      <label class="feld">
        <span class="feld-titel">Name</span>
        <input class="feld-eingabe" name="filtername" maxLength={40} enterKeyHint="done" value={name} onInput={(e) => setzeName(e.currentTarget.value)} />
      </label>
    </Blatt>
  );
}

export default function EintraegeSeite(_props: SeitenProps) {
  const filter = listenFilter.value;
  const [filterOffen, setzeFilterOffen] = useState(false);
  const [speichernOffen, setzeSpeichernOffen] = useState(false);
  const [suche, setzeSuche] = useState(filter.text.trim() !== '');
  const [grenze, setzeGrenze] = useState(ZEILEN_JE_SCHRITT);
  const [meldung, setzeMeldung] = useState<Meldung | null>(null);
  const suchfeld = useRef<HTMLInputElement>(null);
  const ende = useRef<HTMLDivElement>(null);

  useEffect(() => melde('eintraege_offen'), []);
  useEffect(() => setzeGrenze(ZEILEN_JE_SCHRITT), [filter]);
  useEffect(() => {
    if (suche) suchfeld.current?.focus();
  }, [suche]);

  const tag = heute();
  const alle = eintraege.value;
  const gezeigt = useMemo(() => sortiereListe(wendeFilterAn(alle, filter, tag)), [alle, filter, tag]);
  const gruppen = useMemo(() => nachMonat(gezeigt), [gezeigt]);

  // Mehr Zeilen, sobald das Ende der Liste ins Bild kommt.
  useEffect(() => {
    const ziel = ende.current;
    if (!ziel || typeof IntersectionObserver !== 'function') return;
    const beobachter = new IntersectionObserver((e) => {
      if (e.some((x) => x.isIntersecting)) setzeGrenze((g) => g + ZEILEN_JE_SCHRITT);
    });
    beobachter.observe(ziel);
    return () => beobachter.disconnect();
  }, [gezeigt, grenze]);

  if (!geladen.value) {
    return (
      <section class="seite eintraege">
        <h1>Einträge</h1>
        <Gerippe form="zeilen" anzahl={6} />
      </section>
    );
  }

  const n = namen.value;
  const umfeld: ZeilenUmfeld = { kategorien: kategorien.value, zahlungsarten: zahlungsarten.value, namen: n, warten: warteStand(wartende.value) };
  const kriterien = kriterienDerLeiste(filter, { kategorien: kategorien.value, zahlungsarten: zahlungsarten.value, namen: n, heute: tag });
  const gespeichert = gespeicherteFilter.value;
  const istGespeichert = gespeichert.some((g) => gleicherFilter(g.definition, filter));
  const keineEintraege = alle.every((e) => e.geloescht);
  const istStandard = gleicherFilter(JSON.stringify(STANDARD_LISTENFILTER()), filter);
  const anlassNamen = [...new Set([...anlaesse.value.map((a) => a.name), ...alle.map((e) => e.anlass)].filter((a) => a.trim() !== ''))].sort((a, b) =>
    a.localeCompare(b, 'de'),
  );

  const loesche = async (e: Eintrag) => {
    if (e.abrechnung_id !== '') {
      setzeMeldung({ art: 'hinweis', text: 'Abgerechnete Einträge lassen sich nicht löschen. Öffne den Eintrag, um eine Korrektur zu buchen.' });
      return;
    }
    const r = await loescheEintrag(e.id, e.version, true);
    if (!r.ok) {
      setzeMeldung({ art: 'fehler', text: 'Das Löschen hat nicht geklappt. Bitte noch einmal versuchen.' });
      return;
    }
    setzeMeldung({
      art: 'gut',
      text: 'Gelöscht.',
      aktion: {
        text: 'Rückgängig',
        onClick: () => {
          setzeMeldung(null);
          const jetzt = eintraege.value.find((x) => x.id === e.id);
          if (jetzt) void loescheEintrag(e.id, jetzt.version, false);
        },
      },
    });
  };

  const csvSpeichern = async () => {
    const zeitraum = loeseZeitraum(filter.zeitraum, tag, fruehestesDatum(alle, filter.geloeschte_zeigen));
    const csv = csvFuerEintraege(gezeigt, bestandAusZustand());
    const ergebnis = await gibAus(csvAlsBlob(csv), dateinameZeitraum(zeitraum, 'csv', true));
    if (ergebnis === 'heruntergeladen') setzeMeldung({ art: 'gut', text: 'Liste als CSV gespeichert.' });
  };

  const inAuswertung = () => {
    aendereEinstellungen((alt) => ({ ...alt, auswertung: { ...alt.auswertung, ansicht: 'liste', filter } }));
    geheZu('/auswertung');
  };

  const speichern = async (name: string) => {
    setzeSpeichernOffen(false);
    const r = await speichereFilter({
      id: neueId(),
      name,
      definition: JSON.stringify(filter),
      ansicht: 'liste',
      reihenfolge: gespeichert.reduce((m, g) => Math.max(m, g.reihenfolge), 0) + 1,
      geloescht: false,
    });
    setzeMeldung(r.ok ? { art: 'gut', text: 'Filter gespeichert.' } : { art: 'fehler', text: 'Der Filter wurde nicht gespeichert. Bitte noch einmal versuchen.' });
  };

  // Zeilen bis zur Grenze, gruppenweise.
  let rest = grenze;
  const sichtbar: { gruppe: MonatsGruppe; zeilen: Eintrag[] }[] = [];
  for (const g of gruppen) {
    if (rest <= 0) break;
    const zeilen = g.eintraege.slice(0, rest);
    rest -= zeilen.length;
    sichtbar.push({ gruppe: g, zeilen });
  }
  const mehrDa = gezeigt.length > grenze;

  return (
    <section class="seite eintraege">
      <header class="eintraege-kopf">
        <h1>Einträge</h1>
        <button
          type="button"
          class="symbolknopf"
          aria-label="Suchen"
          aria-expanded={suche ? 'true' : 'false'}
          onClick={() => {
            if (suche && filter.text !== '') setzeListenFilter({ ...filter, text: '' });
            setzeSuche(!suche);
          }}
        >
          <Symbol name="suche" />
        </button>
        <HilfeKnopf onClick={oeffneHilfe} />
      </header>

      {suche ? (
        <div class="suchfeld eintraege-suche">
          <Symbol name="suche" groesse={20} />
          <input
            ref={suchfeld}
            type="search"
            class="feld-eingabe"
            aria-label="Händler, Notiz, Anlass oder Betrag suchen"
            placeholder="Händler, Notiz oder Betrag"
            enterKeyHint="search"
            value={filter.text}
            onInput={(e) => setzeListenFilter({ ...filter, text: e.currentTarget.value })}
          />
        </div>
      ) : null}

      <Auswahl
        beschriftung="Status"
        optionen={STATUS_OPTIONEN}
        gewaehlt={[filter.status]}
        onWahl={(w) => setzeListenFilter({ ...filter, status: (w[0] as Filter['status'] | undefined) ?? filter.status })}
      />

      <FilterLeiste
        kriterien={kriterien}
        onEntfernen={(s) => setzeListenFilter(ohneKriterium(filter, s))}
        onFilter={() => setzeFilterOffen(true)}
        gespeichert={istGespeichert}
        onSpeichern={() => setzeSpeichernOffen(true)}
      />

      {gespeichert.length > 0 ? (
        <div class="eintraege-gespeichert" role="group" aria-label="Gespeicherte Filter">
          {gespeichert.map((g) => (
            <button
              key={g.id}
              type="button"
              class={gleicherFilter(g.definition, filter) ? 'chip chip-aktiv' : 'chip chip-rand'}
              aria-pressed={gleicherFilter(g.definition, filter) ? 'true' : 'false'}
              onClick={() => {
                const f = pruefeFilter(safeJson(g.definition));
                if (f) setzeListenFilter(f);
              }}
            >
              <Symbol name="stern" groesse={16} />
              {g.name}
            </button>
          ))}
        </div>
      ) : null}

      {keineEintraege ? (
        <Leer symbol="liste" satz="Noch keine Einträge." knopf={{ text: 'Ersten Beleg eintragen', onClick: () => geheZu('/erfassen') }} />
      ) : gezeigt.length === 0 ? (
        istStandard ? (
          <Leer symbol="haekchen" satz="Keine offenen Einträge." knopf={{ text: 'Alle zeigen', onClick: () => setzeListenFilter({ ...filter, status: 'alle' }) }} />
        ) : (
          <Leer symbol="filter" satz="Kein Eintrag passt zu diesem Filter." knopf={{ text: 'Filter zurücksetzen', onClick: () => setzeListenFilter(STANDARD_LISTENFILTER()) }} />
        )
      ) : (
        <>
          <p class="liste-summe" aria-live="polite">
            {anzahlText(gezeigt.length)}, {zeigeBetrag(summeCent(gezeigt))}
          </p>
          <div class="eintraege-liste">
            {sichtbar.map(({ gruppe, zeilen }) => (
              <MonatsListe key={gruppe.monat} gruppe={gruppe} zeilen={zeilen} umfeld={umfeld} onWischen={(e) => void loesche(e)} />
            ))}
          </div>
          {mehrDa ? (
            <div ref={ende} class="eintraege-mehr">
              <Knopf art="text" onClick={() => setzeGrenze((g) => g + ZEILEN_JE_SCHRITT)}>
                Weitere Einträge zeigen
              </Knopf>
            </div>
          ) : null}
          <div class="eintraege-aktionen">
            <Knopf art="neben" onClick={() => void csvSpeichern()}>
              Liste als CSV speichern
            </Knopf>
            <Knopf art="neben" symbol="auswertung" onClick={inAuswertung}>
              In der Auswertung ansehen
            </Knopf>
          </div>
        </>
      )}

      <FilterBlatt
        offen={filterOffen}
        onSchliessen={() => setzeFilterOffen(false)}
        umfang="eintraege"
        filter={filter}
        onAenderung={setzeListenFilter}
        trefferzahl={gezeigt.length}
        onZeigen={() => setzeFilterOffen(false)}
        onZuruecksetzen={() => setzeListenFilter(STANDARD_LISTENFILTER())}
        namen={n}
        kategorien={kategorien.value.filter((k) => k.aktiv || filter.kategorien.includes(k.id))}
        zahlungsarten={zahlungsarten.value.filter((z) => z.aktiv || filter.zahlungsarten.includes(z.id))}
        anlaesse={anlassNamen}
        haendlerVorschlaege={(anfang) => haendlerVorschlaege(alle, anfang, tag, { stamm: stamm.value }).map((v) => v.haendler)}
        onHilfe={oeffneHilfe}
      />

      <SpeichernBlatt
        offen={speichernOffen}
        vorschlag={(istLeer(filter) && filter.status === 'alle' ? 'Alle Einträge' : beschreibeFilter(filter, kategorien.value, zahlungsarten.value, n, tag)).slice(0, 40)}
        onSchliessen={() => setzeSpeichernOffen(false)}
        onSpeichern={(name) => void speichern(name)}
      />

      {meldung ? (
        <Hinweis key={meldung.text} art={meldung.art} text={meldung.text} aktion={meldung.aktion} onEnde={() => setzeMeldung(null)} />
      ) : null}
    </section>
  );
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
