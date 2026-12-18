/**
 * B5 Abrechnung (Teil 3, 3.10). Welle 3, Agent 3C.
 *
 * `#/abrechnung`: Vorschau aller offenen Einträge bis zum Stichtag (Standard heute, keine untere Grenze),
 * abschließen (nur mit Netz und ohne Wartendes), danach „Abgeschlossen“ mit Ausgleich und Excel.
 * `#/abrechnung/:id`: eine frühere Abrechnung mit den damaligen Zahlen; die jüngste lässt sich zurücknehmen.
 *
 * Vor dem Abschließen gleicht die Seite ab und vergleicht die Zahlen mit den gezeigten. Weicht etwas ab
 * (hier oder als `ABWEICHUNG` vom Server, auch später aus der Warteschlange), lädt die Vorschau neu.
 */
import { offeneUebertraege, uebertragCent, type AbrechnungsZahlen } from '@haushalt/shared/abrechnung';
import type { Bestand } from '@haushalt/shared/bestand';
import { zeigeDatum } from '@haushalt/shared/datum';
import { vorjahr } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Abrechnung, Eintrag, Namen } from '@haushalt/shared/typen';
import { useEffect, useRef, useState } from 'preact/hooks';
import { haptik } from '../../bewegung/index';
import { aktiveErweiterungen, erweiterungen } from '../../erweiterungen/index';
import { csvAlsBlob, csvFuerEintraege, dateinameAbrechnung, erstelleExcel, excelFuerAbrechnung, gibAus, type Endung } from '../../export/index';
import { geheZu, hashFuer, type SeitenProps } from '../../router';
import { melde } from '../../tipps/index';
import { ANKER } from '../../tour/index';
import { Blatt, Gerippe, HilfeKnopf, Hinweis, Knopf, Leer, Symbol, Teilungsbalken, Zaehler, Zeile } from '../../ui/index';
import { nimmAbrechnungZurueck, schliesseAbrechnungAb, sendeJetzt, setzeAusgeglichen, verwerfeAktion } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { tagMonat, uhrzeit, zeileFuer } from '../pruefen/anzeige';
import { abgeglichenUm, holeStand } from '../pruefen/stand';
import { eintraegeZu, erklaerung, fruehere, gleich, LEER, nachKategorie, richtung, richtungKurz, vorschau } from './rechnung';
import { oeffneHilfe } from '../hilfe/blatt';
import './abrechnung.css';

const TEXT = {
  laedt: 'Aktueller Stand wird geholt.',
  leer: 'Es gibt keine offenen Einträge bis zu diesem Tag.',
  offline: 'Zum Abschließen brauchst du Netz.',
  abweichung: 'Inzwischen ist ein Eintrag dazugekommen. Bitte sieh dir die neue Summe an.',
  fehler: 'Das Abschließen hat nicht geklappt. Es wurde nichts geändert.',
  ausgleich: 'Ausgleich ist überwiesen',
} as const;

function heute(): string {
  return z.aktiveQuelle()?.heute() ?? new Date().toISOString().slice(0, 10);
}

/** Bestand aus dem Zustand, wie der Export ihn braucht. */
function bestandJetzt(): Bestand {
  return {
    eintraege: z.eintraege.value,
    kategorien: z.kategorien.value,
    zahlungsarten: z.zahlungsarten.value,
    filter: z.alleFilter.value,
    abrechnungen: z.abrechnungen.value,
    pruefstand: z.pruefstand.value,
    wiederkehrend: z.wiederkehrend.value,
    einstellungen: z.gemeinsameEinstellungen.value,
    budgets: z.budgets.value,
    anlaesse: z.anlaesse.value,
    abzeichen: z.abzeichen.value,
    wuensche: z.wuensche.value,
    namen: z.namen.value,
    person: z.person.value,
  };
}

function stamm() {
  return { kategorien: z.kategorien.value, zahlungsarten: z.zahlungsarten.value, namen: z.namen.value };
}

function wartendeText(n: number): string {
  return n === 1 ? '1 Eintrag wird noch gesendet. Danach kannst du abschließen.' : `${n} Einträge werden noch gesendet. Danach kannst du abschließen.`;
}

export default function AbrechnungSeite({ params }: SeitenProps) {
  return params['id'] ? <FruehereAbrechnung id={params['id']} /> : <Vorschau />;
}

// ───────────────────────── Vorschau und Abschließen ─────────────────────────

type Senden = 'ruhe' | 'sendet' | 'fehler' | 'abweichung';

function Vorschau() {
  const [laedt, setzeLaedt] = useState(() => z.netz.value === 'online');
  const [stichtag, setzeStichtag] = useState(heute);
  const [frage, setzeFrage] = useState(false);
  const [senden, setzeSenden] = useState<Senden>('ruhe');
  const [fertigId, setzeFertigId] = useState<string | null>(null);
  const [exportOffen, setzeExportOffen] = useState(false);
  const [meldung, setzeMeldung] = useState<string | null>(null);

  useEffect(() => {
    melde('abrechnung_offen');
    if (z.netz.value !== 'online') return;
    let aktiv = true;
    void holeStand().finally(() => aktiv && setzeLaedt(false));
    return () => {
      aktiv = false;
    };
  }, []);

  // Fehler aus der Warteschlange nach dem lokalen Abschluss (z. B. `ABWEICHUNG` vom Server).
  const fehlerSpaeter = fertigId
    ? z.wartende.value.find((w) => w.aktion === 'abrechnung_abschliessen' && w.bezug === `abrechnung:${fertigId}` && w.zustand === 'fehler')
    : undefined;
  useEffect(() => {
    if (!fehlerSpaeter) return;
    const code = fehlerSpaeter.fehler?.code;
    void (async () => {
      await verwerfeAktion(fehlerSpaeter.op_id);
      setzeFertigId(null);
      if (code === 'ABWEICHUNG') await holeStand();
      setzeSenden(code === 'ABWEICHUNG' ? 'abweichung' : 'fehler');
    })();
  }, [fehlerSpaeter?.op_id]);

  const n = z.namen.value;
  const zahlen = vorschau(z.eintraege.value, stichtag) ?? LEER;
  const vorher = offeneUebertraege(z.abrechnungen.value);
  const gesamt = zahlen.saldo_cent + uebertragCent(vorher);
  const offline = z.netz.value === 'offline';
  const wartend = z.wartende.value.filter((w) => w.zustand !== 'fehler' || w.aktion !== 'abrechnung_abschliessen');

  const schliesseAb = async (gezeigt: AbrechnungsZahlen) => {
    setzeFrage(false);
    setzeSenden('sendet');
    const erreichbar = await holeStand();
    if (!erreichbar) {
      setzeSenden('fehler');
      return;
    }
    const jetzt = vorschau(z.eintraege.value, stichtag);
    if (!jetzt || !gleich(jetzt, gezeigt)) {
      setzeSenden('abweichung');
      return;
    }
    const r = await schliesseAbrechnungAb(stichtag, { anzahl: gezeigt.anzahl, summe_cent: gezeigt.summe_cent, saldo_cent: gezeigt.saldo_cent });
    if (!r.ok) {
      if (r.code === 'ABWEICHUNG') {
        await holeStand();
        setzeSenden('abweichung');
      } else setzeSenden('fehler');
      return;
    }
    haptik('abschliessen');
    setzeSenden('ruhe');
    setzeFertigId(r.daten.abrechnung.id);
  };

  const speichere = async (endung: Endung) => {
    setzeExportOffen(false);
    const bestand = bestandJetzt();
    const liste = eintraegeZu(zahlen.ids, bestand.eintraege).reverse();
    const name = dateinameAbrechnung(stichtag, endung);
    try {
      let blob: Blob;
      if (endung === 'csv') blob = csvAlsBlob(csvFuerEintraege(liste, bestand));
      else {
        const zeitraum = { von: zahlen.von_datum ?? stichtag, bis: stichtag };
        const vj = vorjahr(zeitraum);
        blob = await erstelleExcel(bestand, {
          eintraege: liste,
          vorjahr: bestand.eintraege.filter((e) => !e.geloescht && e.datum >= vj.von && e.datum <= vj.bis),
          zeitraum,
          abrechnung: alsAbrechnung(zahlen, stichtag, bestand.person),
        });
      }
      await gibAus(blob, name);
    } catch {
      setzeMeldung('Die Datei ließ sich nicht erstellen. Bitte versuche es noch einmal.');
    }
  };

  if (fertigId) {
    const a = z.abrechnungen.value.find((x) => x.id === fertigId);
    if (a) return <Abgeschlossen abrechnung={a} />;
  }

  const gesperrtGrund = offline ? TEXT.offline : wartend.length ? wartendeText(wartend.length) : null;

  return (
    <section class="seite abrechnung" aria-labelledby="abrechnung-titel">
      <Kopf titel="Abrechnung" zurueck="/" />
      <div class="abrechnung-stichtag">
        <label for="abrechnung-bis">Alle offenen Einträge bis</label>
        <input
          id="abrechnung-bis"
          class="abrechnung-datum"
          type="date"
          value={stichtag}
          onInput={(e) => {
            const v = (e.currentTarget as HTMLInputElement).value;
            if (v) {
              setzeStichtag(v);
              if (senden === 'abweichung' || senden === 'fehler') setzeSenden('ruhe');
            }
          }}
        />
      </div>

      {offline ? (
        <p class="abrechnung-stand nebentext">
          <Symbol name="offline" groesse={16} />
          <span>{abgeglichenUm.value === null ? 'Stand vom letzten Abgleich' : `Stand von ${uhrzeit(abgeglichenUm.value)}`}</span>
        </p>
      ) : null}

      {laedt || !z.geladen.value ? (
        <div class="abrechnung-laedt">
          <Gerippe form="betrag" />
          <p class="nebentext">{TEXT.laedt}</p>
        </div>
      ) : (
        <>
          {senden === 'abweichung' ? (
            <p class="abrechnung-meldung" role="alert" data-art="hinweis">
              {TEXT.abweichung}
            </p>
          ) : null}
          {zahlen.anzahl === 0 ? (
            <>
              <Leer symbol="haekchen" satz={TEXT.leer} />
              {vorher.length > 0 ? (
                <>
                  <Uebertrag vorher={vorher} eigen_cent={null} />
                  <AusgleichWahl ids={vorher.map((a) => a.id)} gesamt_cent={gesamt} mitnehmen={false} />
                </>
              ) : null}
            </>
          ) : (
            <>
              <Aufstellung zahlen={zahlen} namen={n} zeit="jetzt" anker eintraege={eintraegeZu(zahlen.ids, z.eintraege.value)} />
              {vorher.length > 0 ? <Uebertrag vorher={vorher} eigen_cent={zahlen.saldo_cent} /> : null}
              <div class="abrechnung-aktionen">
                {senden === 'fehler' ? (
                  <div class="abrechnung-meldung" role="alert" data-art="fehler">
                    <p>{TEXT.fehler}</p>
                    <Knopf art="neben" onClick={() => void schliesseAb(zahlen)}>
                      Noch einmal
                    </Knopf>
                  </div>
                ) : null}
                <Knopf
                  art="haupt"
                  breit
                  gesperrt={gesperrtGrund !== null}
                  zustand={senden === 'sendet' ? 'laedt' : 'normal'}
                  onClick={() => setzeFrage(true)}
                >
                  Abrechnung abschließen
                </Knopf>
                {gesperrtGrund ? <p class="nebentext abrechnung-grund">{gesperrtGrund}</p> : null}
                {!offline && wartend.length ? (
                  <Knopf art="text" onClick={() => void sendeJetzt()}>
                    Jetzt senden
                  </Knopf>
                ) : null}
                <Knopf art="text" onClick={() => setzeExportOffen(true)}>
                  Als Excel oder CSV speichern
                </Knopf>
              </div>
            </>
          )}
        </>
      )}

      <FruehereListe />

      <Blatt
        offen={frage}
        titel="Abrechnung abschließen?"
        onSchliessen={() => setzeFrage(false)}
        fuss={
          <div class="abrechnung-blatt-knoepfe">
            <Knopf art="haupt" breit onClick={() => void schliesseAb(zahlen)}>
              Abschließen
            </Knopf>
            <Knopf art="neben" breit onClick={() => setzeFrage(false)}>
              Abbrechen
            </Knopf>
          </div>
        }
      >
        <p>
          {zahlen.anzahl === 1 ? '1 Eintrag' : `${zahlen.anzahl} Einträge`} bis {tagMonat(stichtag)} werden abgeschlossen. Danach lassen sich Betrag,
          Datum und Teilung dieser Einträge nicht mehr ändern.
        </p>
        <p class="nebentext">
          {vorher.length > 0 ? 'Mit dem mitgenommenen Betrag: ' : ''}
          {richtung(gesamt, n)}
          {gesamt !== 0 ? ` ${zeigeBetrag(Math.abs(gesamt))}.` : ''}
        </p>
        <p class="nebentext">Danach wählt ihr: gleich überweisen oder in den nächsten Monat mitnehmen.</p>
      </Blatt>

      <Blatt
        offen={exportOffen}
        titel="Abrechnung speichern"
        onSchliessen={() => setzeExportOffen(false)}
        fuss={
          <div class="abrechnung-blatt-knoepfe">
            <Knopf art="haupt" breit onClick={() => void speichere('xlsx')}>
              Als Excel speichern
            </Knopf>
            <Knopf art="neben" breit onClick={() => void speichere('csv')}>
              Als CSV speichern
            </Knopf>
          </div>
        }
      >
        <p>Die Datei enthält alle {zahlen.anzahl} Einträge dieser Abrechnung. Excel zeigt zusätzlich Summen je Monat und Kategorie.</p>
      </Blatt>

      {meldung ? <Hinweis art="fehler" text={meldung} onEnde={() => setzeMeldung(null)} /> : null}
    </section>
  );
}

/** Vorschau als Abrechnung für das Blatt „Abrechnung“ im Excel-Export (noch nicht abgeschlossen). */
function alsAbrechnung(zahlen: AbrechnungsZahlen, stichtag: string, person: 'A' | 'B'): Abrechnung {
  return {
    id: 'vorschau',
    von_datum: zahlen.von_datum ?? stichtag,
    bis_datum: stichtag,
    anzahl: zahlen.anzahl,
    summe_cent: zahlen.summe_cent,
    bezahlt_a_cent: zahlen.bezahlt_a_cent,
    bezahlt_b_cent: zahlen.bezahlt_b_cent,
    anteil_a_cent: zahlen.anteil_a_cent,
    anteil_b_cent: zahlen.anteil_b_cent,
    saldo_cent: zahlen.saldo_cent,
    abgeschlossen_von: person,
    abgeschlossen_am: '',
    ausgeglichen_am: '',
    status: 'abgeschlossen',
    rev: 0,
  };
}

// ───────────────────────── Abgeschlossen ─────────────────────────

function Abgeschlossen({ abrechnung: a }: { abrechnung: Abrechnung }) {
  const n = z.namen.value;
  // Die gerade abgeschlossene zählt immer mit, auch wenn sie inzwischen als überwiesen markiert ist.
  const vorher = offeneUebertraege(z.abrechnungen.value, a.id);
  const [mit] = useState(() => vorher.map((x) => x.id));
  const ids = [...mit, a.id];
  const gesamt = z.abrechnungen.value.filter((x) => ids.includes(x.id)).reduce((s, x) => s + x.saldo_cent, 0);
  const satz = gesamt === 0 ? 'Abgeschlossen. Ihr seid quitt.' : `Abgeschlossen. ${richtung(gesamt, n)} ${zeigeBetrag(Math.abs(gesamt))}.`;
  const wartet = z.wartende.value.some((w) => w.bezug === `abrechnung:${a.id}` && w.zustand !== 'fehler');
  const aktiv = aktiveErweiterungen(erweiterungen, z.gemeinsameEinstellungen.value as unknown as Record<string, string>);
  const titel = useRef<HTMLHeadingElement>(null);
  useEffect(() => titel.current?.focus(), []);
  return (
    <section class="seite abrechnung abrechnung-fertig" aria-labelledby="abrechnung-fertig-titel">
      <div class="abrechnung-fertig-zeichen" aria-hidden="true">
        <Symbol name="haekchen" groesse={40} />
      </div>
      <h1 id="abrechnung-fertig-titel" tabIndex={-1} ref={titel}>
        {satz}
      </h1>
      <p class="nebentext">
        {a.anzahl === 1 ? '1 Eintrag' : `${a.anzahl} Einträge`} bis {zeigeDatum(a.bis_datum)}. Diese Einträge sind jetzt abgerechnet.
        {wartet ? ' Der Abschluss wird noch gesendet.' : ''}
      </p>
      {mit.length > 0 ? <Uebertrag vorher={z.abrechnungen.value.filter((x) => mit.includes(x.id))} eigen_cent={a.saldo_cent} /> : null}
      <AusgleichWahl ids={ids} gesamt_cent={gesamt} mitnehmen />
      <ExcelKnopf abrechnung={a} />
      {aktiv.map((e) => (e.nachAbschluss ? <e.nachAbschluss key={e.id} abrechnung_id={a.id} /> : null))}
      <Knopf art="neben" breit onClick={() => geheZu('/')}>
        Zur Startseite
      </Knopf>
    </section>
  );
}

function Ausgleich({ abrechnung: a }: { abrechnung: Abrechnung }) {
  const an = a.ausgeglichen_am !== '';
  if (a.status !== 'abgeschlossen') return null;
  return (
    <div class="abrechnung-ausgleich">
      <button
        type="button"
        class="schalter"
        role="switch"
        aria-checked={an ? 'true' : 'false'}
        onClick={() => void setzeAusgeglichen(a.id, an ? '' : heute())}
      >
        <span class="schalter-name">{TEXT.ausgleich}</span>
        <span class="schalter-bahn" aria-hidden="true">
          <span class="schalter-knopf" />
        </span>
      </button>
      {an ? (
        <p class="nebentext">Überwiesen am {zeigeDatum(a.ausgeglichen_am)}.</p>
      ) : a.saldo_cent !== 0 ? (
        <p class="nebentext">Noch nicht überwiesen. Der Betrag zählt im Stand mit und kommt zur nächsten Abrechnung dazu.</p>
      ) : null}
    </div>
  );
}

/** „Mitgenommen aus …“ und, wenn es eigene Einträge gibt, „Zusammen …“. */
function Uebertrag({ vorher, eigen_cent }: { vorher: readonly Abrechnung[]; eigen_cent: number | null }) {
  const n = z.namen.value;
  const ue = uebertragCent(vorher);
  const woher = vorher.length === 1 ? `der Abrechnung bis ${zeigeDatum(vorher[0]!.bis_datum)}` : `${vorher.length} früheren Abrechnungen`;
  const gesamt = ue + (eigen_cent ?? 0);
  return (
    <div class="abrechnung-uebertrag">
      <p>
        Mitgenommen aus {woher}: {richtung(ue, n)} {zeigeBetrag(Math.abs(ue))}.
      </p>
      {eigen_cent !== null ? (
        <p class="abrechnung-uebertrag-gesamt">
          Zusammen: {richtung(gesamt, n)}
          {gesamt !== 0 ? ` ${zeigeBetrag(Math.abs(gesamt))}` : ''}.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Wahl nach dem Abschluss (Peter, 18.12.2026): überweisen und auf null stellen, oder in den nächsten Monat
 * mitnehmen. „Überwiesen“ markiert alle genannten Abrechnungen als ausgeglichen; „Mitnehmen“ lässt sie offen.
 */
function AusgleichWahl({ ids, gesamt_cent, mitnehmen }: { ids: readonly string[]; gesamt_cent: number; mitnehmen: boolean }) {
  const [lage, setzeLage] = useState<'wahl' | 'mitgenommen' | 'sendet'>('wahl');
  const [fehler, setzeFehler] = useState(false);
  const n = z.namen.value;
  const liste = z.abrechnungen.value.filter((a) => ids.includes(a.id));
  const offen = liste.filter((a) => a.ausgeglichen_am === '');
  const betrag = zeigeBetrag(Math.abs(gesamt_cent));

  const ueberwiesen = async () => {
    setzeLage('sendet');
    setzeFehler(false);
    const tag = heute();
    let gut = true;
    for (const a of offen) {
      const r = await setzeAusgeglichen(a.id, tag);
      if (!r.ok) gut = false;
    }
    setzeLage('wahl');
    if (gut) haptik('abschliessen');
    else setzeFehler(true);
  };

  if (liste.length > 0 && offen.length === 0) {
    const tag = liste.map((a) => a.ausgeglichen_am).sort().at(-1) ?? '';
    return (
      <div class="abrechnung-ausgleich" data-lage="ueberwiesen">
        <p>
          <strong>Überwiesen am {zeigeDatum(tag)}.</strong> Ihr steht wieder bei null.
        </p>
      </div>
    );
  }
  if (lage === 'mitgenommen') {
    return (
      <div class="abrechnung-ausgleich" data-lage="mitgenommen">
        <p>
          <strong>Mitgenommen.</strong> Die {betrag} bleiben offen. Sie zählen im Stand auf der Startseite mit und kommen zur nächsten
          Abrechnung dazu.
        </p>
        <Knopf art="text" onClick={() => setzeLage('wahl')}>
          Doch gleich überweisen
        </Knopf>
      </div>
    );
  }
  return (
    <div class="abrechnung-ausgleich" data-lage="wahl">
      {gesamt_cent === 0 ? (
        <p>Die Beträge gleichen sich aus. Es muss niemand etwas überweisen.</p>
      ) : (
        <p>
          {richtung(gesamt_cent, n)} {betrag}. Gleich überweisen oder in den nächsten Monat mitnehmen?
        </p>
      )}
      <Knopf art="haupt" breit zustand={lage === 'sendet' ? 'laedt' : 'normal'} onClick={() => void ueberwiesen()}>
        {gesamt_cent === 0 ? 'Als erledigt markieren' : 'Überwiesen, Stand auf null'}
      </Knopf>
      {mitnehmen && gesamt_cent !== 0 ? (
        <Knopf art="neben" breit onClick={() => setzeLage('mitgenommen')}>
          In den nächsten Monat mitnehmen
        </Knopf>
      ) : null}
      {fehler ? (
        <p class="abrechnung-meldung" role="alert" data-art="fehler">
          Das Speichern hat nicht geklappt. Bitte tippe noch einmal auf „Überwiesen“.
        </p>
      ) : null}
    </div>
  );
}

function ExcelKnopf({ abrechnung: a }: { abrechnung: Abrechnung }) {
  const [fehler, setzeFehler] = useState(false);
  return (
    <>
      <Knopf
        art="neben"
        breit
        symbol="liste"
        onClick={async () => {
          try {
            const blob = await excelFuerAbrechnung(bestandJetzt(), a);
            await gibAus(blob, dateinameAbrechnung(a.bis_datum, 'xlsx'));
          } catch {
            setzeFehler(true);
          }
        }}
      >
        Als Excel speichern
      </Knopf>
      {fehler ? <Hinweis art="fehler" text="Die Datei ließ sich nicht erstellen. Bitte versuche es noch einmal." onEnde={() => setzeFehler(false)} /> : null}
    </>
  );
}

// ───────────────────────── Frühere Abrechnungen ─────────────────────────

function FruehereListe() {
  const liste = fruehere(z.abrechnungen.value);
  if (!liste.length) return null;
  const n = z.namen.value;
  return (
    <section class="abrechnung-frueher" aria-labelledby="abrechnung-frueher-titel">
      <h2 id="abrechnung-frueher-titel">Frühere Abrechnungen</h2>
      <ul class="liste" aria-label="Frühere Abrechnungen">
        {liste.map((a) => (
          <li key={a.id} class="abrechnung-frueher-zeile">
            <a href={hashFuer('/abrechnung/:id', { id: a.id })}>
              <span>bis {zeigeDatum(a.bis_datum)}</span>
              <span class="abrechnung-frueher-betrag">
                {richtungKurz(a.saldo_cent, n)}
                {a.ausgeglichen_am ? (
                  <Symbol name="haekchen" groesse={18} beschriftung="ausgeglichen" class="abrechnung-haken" />
                ) : a.saldo_cent !== 0 ? (
                  <span class="abrechnung-mitgenommen">mitgenommen</span>
                ) : null}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FruehereAbrechnung({ id }: { id: string }) {
  const [frage, setzeFrage] = useState(false);
  const [fehler, setzeFehler] = useState<string | null>(null);
  const [sendet, setzeSendet] = useState(false);

  if (!z.geladen.value) {
    return (
      <section class="seite abrechnung">
        <Kopf titel="Abrechnung" zurueck="/abrechnung" />
        <Gerippe form="betrag" />
        <p class="nebentext">{TEXT.laedt}</p>
      </section>
    );
  }
  const a = z.abrechnungen.value.find((x) => x.id === id);
  if (!a) {
    return (
      <section class="seite abrechnung">
        <Kopf titel="Abrechnung" zurueck="/abrechnung" />
        <Leer symbol="info" satz="Diese Abrechnung gibt es nicht mehr." knopf={{ text: 'Zur Abrechnung', onClick: () => geheZu('/abrechnung') }} />
      </section>
    );
  }
  const n = z.namen.value;
  const juengste = fruehere(z.abrechnungen.value)[0]?.id === a.id;
  const offline = z.netz.value === 'offline';
  const zurueckGrund =
    a.ausgeglichen_am !== ''
      ? 'Zum Zurücknehmen zuerst „Ausgleich ist überwiesen“ ausschalten.'
      : offline
        ? 'Zum Zurücknehmen brauchst du Netz.'
        : null;
  const liste: Eintrag[] = z.eintraege.value.filter((e) => e.abrechnung_id === a.id && !e.geloescht).sort((x, y) => y.datum.localeCompare(x.datum));

  const nimmZurueck = async () => {
    setzeFrage(false);
    setzeSendet(true);
    const r = await nimmAbrechnungZurueck(a.id);
    setzeSendet(false);
    if (r.ok) geheZu('/abrechnung');
    else setzeFehler('Das Zurücknehmen hat nicht geklappt. Es wurde nichts geändert.');
  };

  return (
    <section class="seite abrechnung" aria-labelledby="abrechnung-titel">
      <Kopf titel={`Abrechnung bis ${zeigeDatum(a.bis_datum)}`} zurueck="/abrechnung" />
      <p class="nebentext">
        {a.status === 'zurueckgenommen'
          ? 'Zurückgenommen. Die Einträge sind wieder offen.'
          : `Abgeschlossen am ${a.abgeschlossen_am ? zeigeDatum(a.abgeschlossen_am.slice(0, 10)) : '–'} von ${n[a.abgeschlossen_von]}.`}
      </p>
      <Aufstellung zahlen={a} namen={n} zeit="damals" eintraege={liste} />
      <Ausgleich abrechnung={a} />
      <ExcelKnopf abrechnung={a} />
      {juengste && a.status === 'abgeschlossen' ? (
        <div class="abrechnung-aktionen">
          <Knopf art="gefahr" breit gesperrt={zurueckGrund !== null} zustand={sendet ? 'laedt' : 'normal'} onClick={() => setzeFrage(true)}>
            Abschluss zurücknehmen
          </Knopf>
          {zurueckGrund ? <p class="nebentext abrechnung-grund">{zurueckGrund}</p> : null}
        </div>
      ) : null}
      {fehler ? (
        <p class="abrechnung-meldung" role="alert" data-art="fehler">
          {fehler}
        </p>
      ) : null}
      <Blatt
        offen={frage}
        titel="Abschluss zurücknehmen?"
        onSchliessen={() => setzeFrage(false)}
        fuss={
          <div class="abrechnung-blatt-knoepfe">
            <Knopf art="gefahr" breit onClick={() => void nimmZurueck()}>
              Zurücknehmen
            </Knopf>
            <Knopf art="neben" breit onClick={() => setzeFrage(false)}>
              Abbrechen
            </Knopf>
          </div>
        }
      >
        <p>
          Die Abrechnung bis {tagMonat(a.bis_datum)} wird zurückgenommen. Ihre {a.anzahl} Einträge sind danach wieder offen und lassen sich ändern.
        </p>
      </Blatt>
    </section>
  );
}

// ───────────────────────── Bausteine der Seite ─────────────────────────

function Kopf({ titel, zurueck }: { titel: string; zurueck: string }) {
  return (
    <header class="abrechnung-kopf">
      <a class="symbolknopf" href={hashFuer(zurueck)} aria-label="Zurück">
        <Symbol name="zurueck" />
      </a>
      <h1 id="abrechnung-titel">{titel}</h1>
      <HilfeKnopf onClick={oeffneHilfe} beschriftung="Hilfe zur Abrechnung" />
    </header>
  );
}

type Zahlen = Pick<AbrechnungsZahlen, 'anzahl' | 'summe_cent' | 'bezahlt_a_cent' | 'bezahlt_b_cent' | 'anteil_a_cent' | 'anteil_b_cent' | 'saldo_cent'>;

function Aufstellung({ zahlen, namen: n, zeit, anker = false, eintraege }: { zahlen: Zahlen; namen: Namen; zeit: 'jetzt' | 'damals'; anker?: boolean; eintraege: Eintrag[] }) {
  const [offen, setzeOffen] = useState<'eintraege' | 'kategorie' | null>(null);
  const betrag = (cent: number) => zeigeBetrag(cent);
  const gruppen = offen === 'kategorie' ? nachKategorie(eintraege, z.kategorien.value) : [];
  const s = stamm();
  return (
    <>
      <div class="abrechnung-ergebnis" data-tour={anker ? ANKER.ergebnis : undefined}>
        <p class="abrechnung-richtung">{richtung(zahlen.saldo_cent, n, zeit)}</p>
        <p class="abrechnung-saldo" data-feld="saldo">
          <Zaehler cent={Math.abs(zahlen.saldo_cent)} />
        </p>
        <dl class="abrechnung-aufstellung">
          <div class="abrechnung-reihe abrechnung-summe">
            <dt data-feld="anzahl">{zahlen.anzahl === 1 ? '1 Eintrag' : `${zahlen.anzahl} Einträge`}</dt>
            <dd data-feld="summe">{betrag(zahlen.summe_cent)}</dd>
          </div>
          <div class="abrechnung-reihe" data-person="A">
            <dt>
              <span class="abrechnung-art">Bezahlt</span> {n.A}
            </dt>
            <dd data-feld="bezahlt_a">{betrag(zahlen.bezahlt_a_cent)}</dd>
          </div>
          <div class="abrechnung-reihe" data-person="B">
            <dt>
              <span class="abrechnung-art" aria-hidden="true" /> <span class="unsichtbar">Bezahlt</span> {n.B}
            </dt>
            <dd data-feld="bezahlt_b">{betrag(zahlen.bezahlt_b_cent)}</dd>
          </div>
          <div class="abrechnung-reihe" data-person="A">
            <dt>
              <span class="abrechnung-art">Anteil</span> {n.A}
            </dt>
            <dd data-feld="anteil_a">{betrag(zahlen.anteil_a_cent)}</dd>
          </div>
          <div class="abrechnung-reihe" data-person="B">
            <dt>
              <span class="abrechnung-art" aria-hidden="true" /> <span class="unsichtbar">Anteil</span> {n.B}
            </dt>
            <dd data-feld="anteil_b">{betrag(zahlen.anteil_b_cent)}</dd>
          </div>
        </dl>
        <Teilungsbalken a_cent={zahlen.anteil_a_cent} b_cent={zahlen.anteil_b_cent} namen={n} groesse="gross" aufbauen={zeit === 'jetzt'} />
        <p class="nebentext">{erklaerung(zahlen, n)}</p>
      </div>

      <div class="abrechnung-aufklapp">
        <button type="button" class="abrechnung-aufklapp-knopf" aria-expanded={offen === 'eintraege'} onClick={() => setzeOffen(offen === 'eintraege' ? null : 'eintraege')}>
          <span>Einträge ansehen ({eintraege.length})</span>
          <Symbol name={offen === 'eintraege' ? 'aufklappen' : 'vor'} groesse={20} />
        </button>
        {offen === 'eintraege' ? (
          <ul class="liste" aria-label="Einträge der Abrechnung">
            {eintraege.map((e) => {
              const { key, ...p } = zeileFuer(e, s);
              return <Zeile key={key} {...p} />;
            })}
          </ul>
        ) : null}
        <button type="button" class="abrechnung-aufklapp-knopf" aria-expanded={offen === 'kategorie'} onClick={() => setzeOffen(offen === 'kategorie' ? null : 'kategorie')}>
          <span>Nach Kategorie</span>
          <Symbol name={offen === 'kategorie' ? 'aufklappen' : 'vor'} groesse={20} />
        </button>
        {offen === 'kategorie' ? (
          <table class="tabelle abrechnung-kategorien">
            <caption class="unsichtbar">Summen je Kategorie</caption>
            <thead>
              <tr>
                <th scope="col">Kategorie</th>
                <th scope="col">Summe</th>
                <th scope="col">{n.A}</th>
                <th scope="col">{n.B}</th>
              </tr>
            </thead>
            <tbody>
              {gruppen.map((g) => (
                <tr key={g.id}>
                  <th scope="row">
                    {g.name} <span class="nebentext">({g.anzahl})</span>
                  </th>
                  <td>{betrag(g.summe_cent)}</td>
                  <td>{betrag(g.anteil_a_cent)}</td>
                  <td>{betrag(g.anteil_b_cent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>
    </>
  );
}
