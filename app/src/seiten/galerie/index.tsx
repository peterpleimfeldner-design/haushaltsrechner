/**
 * Galerie `#/galerie` (nur im Entwicklungsmodus, Teil 3, 3.7): alle Bausteine in allen Zuständen.
 * Oben Umschalter für Aussehen (Theme), Modus und Bewegung; sie setzen `data-thema`, `data-modus`
 * und `data-bewegung` am `<html>` und stellen beim Verlassen den vorherigen Stand wieder her.
 * Alle Daten hier sind erfunden.
 */
import type { Filter, Namen, Person } from '@haushalt/shared/typen';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { THEMEN, type ThemaId } from '../../einstellungen/typen';
import type { SeitenProps } from '../../router';
import {
  Auswahl,
  Balkendiagramm,
  Band,
  Betragsfeld,
  Blatt,
  FilterBlatt,
  FilterLeiste,
  Fortschrittsbalken,
  Gerippe,
  HilfeKnopf,
  Hinweis,
  Knopf,
  Leer,
  Navigation,
  PersonWahl,
  Rangbalken,
  Scheinwerfer,
  Schnellvorlagen,
  Seilzug,
  Sprechblase,
  Stapeldiagramm,
  SYMBOLE,
  Symbol,
  Teilungsbalken,
  TeilungWahl,
  ThemaVorschau,
  Vergleichszeile,
  Vorschlagsliste,
  Zaehler,
  ZahlungsartWahl,
  Zeile,
  ZeitraumBlatt,
  ZeitraumWahl,
  Ziffernblock,
  type Teilung,
  type ZeitraumArt,
} from '../../ui/index';
import type { BausteinName } from './liste';

const NAMEN: Namen = { A: 'Peter', B: 'Sabine' };

const THEMA_NAMEN: Record<ThemaId, string> = {
  enzian: 'Enzian und Marille',
  petrol: 'Petrol und Honig',
  schiefer: 'Schiefer und Kupfer',
  kobalt: 'Kobalt und Zinnober',
};

const KATEGORIEN = [
  { id: 'lebensmittel', name: 'Lebensmittel', symbol: 'korb' },
  { id: 'drogerie', name: 'Drogerie', symbol: 'flasche' },
  { id: 'tanken', name: 'Tanken', symbol: 'zapfsaeule' },
  { id: 'restaurant', name: 'Restaurant', symbol: 'besteck' },
  { id: 'haushalt', name: 'Haushalt', symbol: 'haus' },
];

const ZAHLUNGSARTEN = [
  { id: 'konto', name: 'Konto/Karte', symbol: 'karte', aktiv: true },
  { id: 'bar', name: 'Bar', symbol: 'muenzen', aktiv: true },
  { id: 'pluxee', name: 'Pluxee', symbol: 'gutschein', aktiv: true },
  { id: 'gutschein-alt', name: 'Alter Gutschein', symbol: 'gutschein', aktiv: false },
];

const HAENDLER = ['Billa', 'Bäckerei Brandl', 'Bipa', 'Bauhaus', 'Hofer', 'OMV', 'Spar'];

const LEERER_FILTER: Filter = {
  zeitraum: { art: 'monat', jahr: 2026, monat: 11 },
  kategorien: [],
  bezahlt_von: null,
  zahlungsarten: [],
  haendler: [],
  anlaesse: [],
  text: '',
  status: 'alle',
  betrag_von_cent: null,
  betrag_bis_cent: null,
  erfasst_von: null,
  nur_mit_foto: false,
  geloeschte_zeigen: false,
};

/** Ein Abschnitt je Baustein, Überschrift = Name des Bausteins. */
function Abschnitt({ name, children }: { name: BausteinName; children: ComponentChildren }) {
  const id = `galerie-${name}`;
  return (
    <section class="galerie-abschnitt" aria-labelledby={id}>
      <h2 id={id} class="galerie-name">
        {name}
      </h2>
      <div class="galerie-zustaende">{children}</div>
    </section>
  );
}

/** Ein Zustand mit kurzer Benennung. */
function Zustand({ name, children, breit }: { name: string; children: ComponentChildren; breit?: boolean }) {
  return (
    <div class={breit ? 'galerie-zustand galerie-zustand-breit' : 'galerie-zustand'}>
      <p class="galerie-zustand-name">{name}</p>
      <div class="galerie-zustand-inhalt">{children}</div>
    </div>
  );
}

function Umschalter() {
  const html = document.documentElement;
  const [thema, setzeThema] = useState<ThemaId>((html.dataset.thema as ThemaId | undefined) ?? 'enzian');
  const [modus, setzeModus] = useState<'hell' | 'dunkel'>(html.dataset.modus === 'dunkel' ? 'dunkel' : 'hell');
  const [bewegung, setzeBewegung] = useState<'an' | 'aus'>(html.dataset.bewegung === 'aus' ? 'aus' : 'an');

  // Stand beim Öffnen merken und beim Verlassen wiederherstellen.
  useLayoutEffect(() => {
    const vorher = { thema: html.dataset.thema, modus: html.dataset.modus, bewegung: html.dataset.bewegung };
    return () => {
      for (const [k, v] of Object.entries(vorher)) {
        if (v === undefined) delete html.dataset[k];
        else html.dataset[k] = v;
      }
    };
  }, []);

  const wende = (t: ThemaId, m: 'hell' | 'dunkel', b: 'an' | 'aus') => {
    html.dataset.thema = t;
    html.dataset.modus = m;
    html.dataset.bewegung = b;
  };

  return (
    <div class="galerie-umschalter">
      <label class="feld">
        <span class="feld-titel">Aussehen</span>
        <select
          class="feld-eingabe"
          value={thema}
          onChange={(e) => {
            const t = e.currentTarget.value as ThemaId;
            setzeThema(t);
            wende(t, modus, bewegung);
          }}
        >
          {THEMEN.map((t) => (
            <option key={t} value={t}>
              {THEMA_NAMEN[t]}
            </option>
          ))}
        </select>
      </label>
      <Auswahl
        beschriftung="Modus"
        optionen={[
          { wert: 'hell', name: 'Hell' },
          { wert: 'dunkel', name: 'Dunkel' },
        ]}
        gewaehlt={[modus]}
        onWahl={(w) => {
          const m = w[0] === 'dunkel' ? 'dunkel' : 'hell';
          setzeModus(m);
          wende(thema, m, bewegung);
        }}
      />
      <Auswahl
        beschriftung="Bewegung"
        optionen={[
          { wert: 'an', name: 'Bewegung an' },
          { wert: 'aus', name: 'Bewegung aus' },
        ]}
        gewaehlt={[bewegung]}
        onWahl={(w) => {
          const b = w[0] === 'aus' ? 'aus' : 'an';
          setzeBewegung(b);
          wende(thema, modus, b);
        }}
      />
    </div>
  );
}

function KnopfDemo() {
  const [zustand, setzeZustand] = useState<'normal' | 'laedt' | 'bestaetigt'>('normal');
  return (
    <>
      <Zustand name="haupt">
        <Knopf art="haupt" breit>
          Speichern
        </Knopf>
      </Zustand>
      <Zustand name="neben">
        <Knopf art="neben">Abrechnen</Knopf>
      </Zustand>
      <Zustand name="text">
        <Knopf art="text">Zurücksetzen</Knopf>
      </Zustand>
      <Zustand name="gefahr">
        <Knopf art="gefahr">Eintrag löschen</Knopf>
      </Zustand>
      <Zustand name="mit Symbol">
        <Knopf art="neben" symbol="kamera">
          Foto
        </Knopf>
      </Zustand>
      <Zustand name="nur Symbol">
        <Knopf art="text" symbol="schliessen" beschriftung="Schließen" />
      </Zustand>
      <Zustand name="gesperrt">
        <Knopf art="haupt" gesperrt breit>
          Speichern
        </Knopf>
      </Zustand>
      <Zustand name="lädt">
        <Knopf art="haupt" zustand="laedt" breit>
          Speichern
        </Knopf>
      </Zustand>
      <Zustand name="bestätigt (M1)">
        <Knopf art="haupt" zustand="bestaetigt" breit>
          Speichern
        </Knopf>
      </Zustand>
      <Zustand name="Ablauf zum Ausprobieren">
        <Knopf
          art="haupt"
          breit
          zustand={zustand}
          onClick={() => {
            setzeZustand('laedt');
            setTimeout(() => setzeZustand('bestaetigt'), 700);
            setTimeout(() => setzeZustand('normal'), 2200);
          }}
        >
          Speichern
        </Knopf>
      </Zustand>
    </>
  );
}

function AuswahlDemo() {
  const [eine, setzeEine] = useState<string[]>(['lebensmittel']);
  const [mehrere, setzeMehrere] = useState<string[]>(['drogerie', 'tanken']);
  const optionen = KATEGORIEN.map((k) => ({ wert: k.id, name: k.name, symbol: k.symbol }));
  return (
    <>
      <Zustand name="einzeln, zum Wischen" breit>
        <Auswahl beschriftung="Kategorie" optionen={optionen} gewaehlt={eine} onWahl={setzeEine} wischen />
      </Zustand>
      <Zustand name="mehrfach, mit Umbruch" breit>
        <Auswahl beschriftung="Kategorien" beschriftungSichtbar mehrfach optionen={optionen} gewaehlt={mehrere} onWahl={setzeMehrere} />
      </Zustand>
    </>
  );
}

function PersonDemo() {
  const [p, setzeP] = useState<Person | null>('A');
  return (
    <>
      <Zustand name="Peter gewählt">
        <PersonWahl namen={NAMEN} gewaehlt={p} onWahl={setzeP} beschriftung="Bezahlt von" />
      </Zustand>
      <Zustand name="nichts gewählt">
        <PersonWahl namen={NAMEN} gewaehlt={null} onWahl={() => {}} beschriftung="Bezahlt von" />
      </Zustand>
      <Zustand name="Sabine gewählt">
        <PersonWahl namen={NAMEN} gewaehlt="B" onWahl={() => {}} beschriftung="Bezahlt von" />
      </Zustand>
    </>
  );
}

function BetragDemo() {
  const [text, setzeText] = useState('23,4');
  return (
    <>
      <Zustand name="zum Ausprobieren (Tastatur geht auch)">
        <Betragsfeld text={text} onText={setzeText} vorschlaege={[{ cent: 2345 }, { cent: 480 }]} />
      </Zustand>
      <Zustand name="leer">
        <Betragsfeld text="" onText={() => {}} mitZiffernblock={false} />
      </Zustand>
      <Zustand name="teilweise getippt">
        <Betragsfeld text="10" onText={() => {}} mitZiffernblock={false} />
      </Zustand>
      <Zustand name="gefüllt">
        <Betragsfeld text="1234,56" onText={() => {}} mitZiffernblock={false} />
      </Zustand>
      <Zustand name="Gutschrift">
        <Betragsfeld text="4,8" gutschrift onText={() => {}} mitZiffernblock={false} />
      </Zustand>
      <Zustand name="Fehler">
        <Betragsfeld text="" fehler="Bitte einen Betrag eintippen." onText={() => {}} mitZiffernblock={false} />
      </Zustand>
    </>
  );
}

function VorschlagDemo() {
  const [wert, setzeWert] = useState('B');
  const passend = HAENDLER.filter((h) => h.toLowerCase().startsWith(wert.toLowerCase()));
  return (
    <>
      <Zustand name="mit Vorschlägen (zum Ausprobieren)" breit>
        <label class="feld">
          <span class="feld-titel">Händler</span>
          <input class="feld-eingabe" value={wert} enterKeyHint="done" onInput={(e) => setzeWert(e.currentTarget.value)} />
        </label>
        <Vorschlagsliste beschriftung="Vorschläge für Händler" anfang={wert} vorschlaege={passend} onWahl={setzeWert} />
      </Zustand>
      <Zustand name="leer: Zeile verschwindet">
        <Vorschlagsliste beschriftung="Vorschläge für Notiz" anfang="" vorschlaege={[]} onWahl={() => {}} />
        <p class="nebentext">(nichts zu sehen)</p>
      </Zustand>
    </>
  );
}

function TeilungDemo() {
  const [t, setzeT] = useState<Teilung>({ teil_art: 'V', teil_a: 1, teil_b: 1 });
  const betrag = 2340;
  // Nur für die Galerie grob gerechnet; in der App kommen die Anteile aus `berechneAnteile`.
  const a = t.teil_art === 'B' ? t.teil_a : t.teil_a + t.teil_b === 0 ? 0 : Math.round((betrag * t.teil_a) / (t.teil_a + t.teil_b));
  return (
    <Zustand name="zum Ausprobieren" breit>
      <TeilungWahl namen={NAMEN} betrag_cent={betrag} teilung={t} anteile={{ a, b: betrag - a }} onWahl={setzeT} />
    </Zustand>
  );
}

function SeilzugDemo() {
  const [a, setzeA] = useState(306);
  return (
    <>
      {[
        ['quitt', 0],
        ['A vorne (Knoten bei 65 %)', 306],
        ['B vorne', -450],
        ['voll ausgelenkt', 1000],
      ].map(([name, wert]) => (
        <Zustand key={name} name={String(name)}>
          <Seilzug auslenkung_promille={Number(wert)} namen={NAMEN} />
        </Zustand>
      ))}
      <Zustand name="Bewegung M7 (antippen)">
        <Seilzug auslenkung_promille={a} namen={NAMEN} />
        <Knopf art="neben" onClick={() => setzeA(a === 306 ? -200 : 306)}>
          Stand ändern
        </Knopf>
      </Zustand>
    </>
  );
}

function ZaehlerDemo() {
  const [cent, setzeCent] = useState(4354);
  return (
    <>
      <Zustand name="ruhend">
        <span class="galerie-gross">
          <Zaehler cent={10791} />
        </span>
      </Zustand>
      <Zustand name="zählend (antippen)">
        <span class="galerie-gross">
          <Zaehler cent={cent} />
        </span>
        <Knopf art="neben" onClick={() => setzeCent(cent === 4354 ? 10791 : 4354)}>
          Neuer Wert
        </Knopf>
      </Zustand>
    </>
  );
}

function BlattDemo() {
  const [offen, setzeOffen] = useState(false);
  const [voll, setzeVoll] = useState(false);
  return (
    <Zustand name="offen und schließend">
      <div class="galerie-reihe">
        <Knopf art="neben" onClick={() => setzeOffen(true)}>
          Blatt mit Inhaltshöhe
        </Knopf>
        <Knopf art="neben" onClick={() => setzeVoll(true)}>
          Blatt mit voller Höhe
        </Knopf>
      </div>
      <Blatt offen={offen} titel="Notiz" onSchliessen={() => setzeOffen(false)} onHilfe={() => {}} fuss={<Knopf art="haupt" breit onClick={() => setzeOffen(false)}>Speichern</Knopf>}>
        <label class="feld">
          <span class="feld-titel">Notiz</span>
          <input class="feld-eingabe" enterKeyHint="done" />
        </label>
      </Blatt>
      <Blatt offen={voll} titel="Volle Höhe" hoehe="voll" onSchliessen={() => setzeVoll(false)}>
        <p>Dieses Blatt füllt den Bildschirm bis auf einen Streifen oben.</p>
      </Blatt>
    </Zustand>
  );
}

function ZeileDemo() {
  const basis = { symbol: 'korb', haendler: 'Billa', datum: 'Fr 12.12.', bezahlt_von_name: 'Sabine', betrag_cent: 2345, anteile: { a: 1172, b: 1173 }, namen: NAMEN };
  return (
    <Zustand name="offen, abgerechnet, wartet, Fehler, Gutschrift" breit>
      <ul class="liste">
        <Zeile {...basis} status="offen" href="#/galerie" />
        <Zeile {...basis} symbol="besteck" haendler="Gasthaus Zur Linde" betrag_cent={8750} anteile={{ a: 4375, b: 4375 }} status="offen" zahlungsart={{ name: 'Bar', symbol: 'muenzen' }} href="#/galerie" />
        <Zeile {...basis} status="abgerechnet" href="#/galerie" />
        <Zeile {...basis} haendler="Hofer" status="wartet" zahlungsart={{ name: 'Pluxee', symbol: 'gutschein' }} href="#/galerie" />
        <Zeile {...basis} haendler="Spar" status="fehler" href="#/galerie" />
        <Zeile {...basis} haendler="Bipa (Rückgabe)" symbol="flasche" betrag_cent={-480} anteile={{ a: -240, b: -240 }} status="offen" href="#/galerie" />
        <Zeile {...basis} haendler="OMV" symbol="zapfsaeule" betrag_cent={6437} anteile={{ a: 0, b: 6437 }} bezahlt_von_name="Peter" status="offen" aufbauen href="#/galerie" />
      </ul>
    </Zustand>
  );
}

function ZeitraumDemo() {
  const [art, setzeArt] = useState<ZeitraumArt>('monat');
  const [blatt, setzeBlatt] = useState(false);
  return (
    <>
      <Zustand name="Pfeil nach vorn gesperrt" breit>
        <ZeitraumWahl name="November 2026" art={art} onArt={setzeArt} onZurueck={() => {}} onVor={() => {}} vorGesperrt onNameTippen={() => setzeBlatt(true)} />
      </Zustand>
      <Zustand name="beide Pfeile frei" breit>
        <ZeitraumWahl name="3. Quartal 2026" art="quartal" onArt={() => {}} onZurueck={() => {}} onVor={() => {}} vorGesperrt={false} onNameTippen={() => setzeBlatt(true)} />
      </Zustand>
      <ZeitraumBlatt
        offen={blatt}
        onSchliessen={() => setzeBlatt(false)}
        gewaehlt="letztes_quartal"
        onSchnellwahl={() => setzeBlatt(false)}
        von="2026-07-01"
        bis="2026-09-30"
        onBereich={() => setzeBlatt(false)}
      />
    </>
  );
}

function FilterDemo() {
  const [offen, setzeOffen] = useState(false);
  const [filter, setzeFilter] = useState<Filter>(LEERER_FILTER);
  const [umfang, setzeUmfang] = useState<'auswertung' | 'eintraege'>('eintraege');
  const treffer = 58 - 7 * (filter.kategorien.length + filter.zahlungsarten.length + filter.haendler.length) - (filter.bezahlt_von ? 20 : 0);
  return (
    <Zustand name="Trefferzahl folgt jeder Wahl">
      <div class="galerie-reihe">
        <Knopf
          art="neben"
          onClick={() => {
            setzeUmfang('eintraege');
            setzeOffen(true);
          }}
        >
          Filter für Einträge
        </Knopf>
        <Knopf
          art="neben"
          onClick={() => {
            setzeUmfang('auswertung');
            setzeOffen(true);
          }}
        >
          Filter für Auswertung
        </Knopf>
      </div>
      <FilterBlatt
        offen={offen}
        onSchliessen={() => setzeOffen(false)}
        umfang={umfang}
        filter={filter}
        onAenderung={setzeFilter}
        trefferzahl={Math.max(0, treffer)}
        onZeigen={() => setzeOffen(false)}
        onZuruecksetzen={() => setzeFilter(LEERER_FILTER)}
        namen={NAMEN}
        kategorien={KATEGORIEN}
        zahlungsarten={ZAHLUNGSARTEN.filter((z) => z.aktiv)}
        anlaesse={['Weihnachten 2026', 'Urlaub Kroatien 2026']}
        haendlerVorschlaege={(anfang) => HAENDLER.filter((h) => h.toLowerCase().startsWith(anfang.toLowerCase()))}
      />
    </Zustand>
  );
}

function FilterLeisteDemo() {
  return (
    <>
      <Zustand name="leer" breit>
        <FilterLeiste kriterien={[]} onEntfernen={() => {}} onFilter={() => {}} gespeichert={false} onSpeichern={() => {}} />
      </Zustand>
      <Zustand name="mit Kriterien" breit>
        <FilterLeiste kriterien={[{ schluessel: 'zahlungsarten', text: 'Bar, Pluxee' }]} onEntfernen={() => {}} onFilter={() => {}} gespeichert={false} onSpeichern={() => {}} />
      </Zustand>
      <Zustand name="gespeichert" breit>
        <FilterLeiste kriterien={[{ schluessel: 'kategorien', text: 'Lebensmittel' }]} onEntfernen={() => {}} onFilter={() => {}} gespeichert onSpeichern={() => {}} />
      </Zustand>
    </>
  );
}

function HinweisDemo() {
  const [zaehler, setzeZaehler] = useState(0);
  return (
    <>
      <Zustand name="gut">
        <div class="galerie-buehne galerie-buehne-flach">
          <Hinweis key={zaehler} art="gut" text="Gespeichert." aktion={{ text: 'Rückgängig', onClick: () => {} }} onEnde={() => {}} dauer_ms={86_400_000} />
        </div>
      </Zustand>
      <Zustand name="Hinweis">
        <div class="galerie-buehne galerie-buehne-flach">
          <Hinweis art="hinweis" text="Diesen Betrag gibt es schon." onEnde={() => {}} dauer_ms={86_400_000} />
        </div>
      </Zustand>
      <Zustand name="Fehler">
        <div class="galerie-buehne galerie-buehne-flach">
          <Hinweis art="fehler" text="Nicht gesendet. Die App versucht es später noch einmal." onEnde={() => {}} dauer_ms={86_400_000} />
        </div>
        <Knopf art="text" onClick={() => setzeZaehler(zaehler + 1)}>
          Neu zeigen
        </Knopf>
      </Zustand>
    </>
  );
}

function SprechblaseDemo() {
  return (
    <>
      <Zustand name="unten am Ziel">
        <div class="galerie-buehne">
          <Sprechblase titel="Der Stand" text="Hier siehst du, wer wem wie viel schuldet." lage="unten" knoepfe={[{ text: 'Weiter', onClick: () => {} }, { text: 'Tour beenden', onClick: () => {} }]} />
        </div>
      </Zustand>
      <Zustand name="oben am Ziel">
        <div class="galerie-buehne">
          <Sprechblase titel="Neuer Eintrag" text="Mit Plus erfasst du eine Ausgabe." lage="oben" knoepfe={[{ text: 'Verstanden', onClick: () => {} }]} />
        </div>
      </Zustand>
    </>
  );
}

function SymbolDemo() {
  return (
    <Zustand name="feste Liste" breit>
      <ul class="galerie-symbole">
        {Object.keys(SYMBOLE).map((n) => (
          <li key={n}>
            <Symbol name={n} />
            <span class="nebentext">{n}</span>
          </li>
        ))}
      </ul>
    </Zustand>
  );
}

const VERLAUF = [
  { schluessel: '2025-12', name: 'Dez', langname: 'Dezember 2025', wert_cent: 41280, vorjahr_cent: 39000 },
  { schluessel: '2026-01', name: 'Jan', langname: 'Jänner 2026', wert_cent: 33500, vorjahr_cent: 35000 },
  { schluessel: '2026-02', name: 'Feb', langname: 'Februar 2026', wert_cent: 32000, vorjahr_cent: 30000 },
  { schluessel: '2026-03', name: 'Mär', langname: 'März 2026', wert_cent: 38100, vorjahr_cent: 36000 },
  { schluessel: '2026-04', name: 'Apr', langname: 'April 2026', wert_cent: 35000, vorjahr_cent: 34000 },
  { schluessel: '2026-05', name: 'Mai', langname: 'Mai 2026', wert_cent: 0, vorjahr_cent: 33000 },
  { schluessel: '2026-06', name: 'Jun', langname: 'Juni 2026', wert_cent: 36500, vorjahr_cent: 35500 },
  { schluessel: '2026-07', name: 'Jul', langname: 'Juli 2026', wert_cent: -1500, vorjahr_cent: 34800 },
  { schluessel: '2026-08', name: 'Aug', langname: 'August 2026', wert_cent: 39000, vorjahr_cent: 42000 },
  { schluessel: '2026-09', name: 'Sep', langname: 'September 2026', wert_cent: 41050, vorjahr_cent: 40480 },
];

function DiagrammDemo() {
  const [gewaehlt, setzeGewaehlt] = useState('2026-09');
  const n = VERLAUF.length;
  return (
    <Zustand name="Vorjahr, Linien, gewählter, leerer und negativer Schritt" breit>
      <Balkendiagramm
        titel="Lebensmittel je Monat"
        schritte={VERLAUF}
        mitVorjahr
        gewaehlt={gewaehlt}
        onWahl={setzeGewaehlt}
        linien={[
          { art: 'budget', name: 'Budget (Stufen)', werte_cent: VERLAUF.map((_, i) => (i < 6 ? 38000 : 40000)) },
          { art: 'schnitt', name: 'Euer Schnitt', werte_cent: Array<number>(n).fill(37264) },
          { art: 'richtwert', name: 'Richtwert', werte_cent: Array<number>(n).fill(52000) },
          { art: 'mittel', name: 'Gleitendes Mittel', werte_cent: VERLAUF.map((_, i) => (i < 2 ? null : 34000 + i * 300)) },
        ]}
      />
    </Zustand>
  );
}

function StapelDemo() {
  const [gewaehlt, setzeGewaehlt] = useState<string | undefined>(undefined);
  return (
    <Zustand name="Tonstufen, gewählter Teil (Legende antippen)" breit>
      <Stapeldiagramm
        titel="Kategorien je Monat"
        spalten={[
          { schluessel: '2026-09', name: 'Sep', langname: 'September 2026' },
          { schluessel: '2026-10', name: 'Okt', langname: 'Oktober 2026' },
          { schluessel: '2026-11', name: 'Nov', langname: 'November 2026' },
        ]}
        gruppen={[
          { schluessel: 'lebensmittel', name: 'Lebensmittel', werte_cent: [41050, 39000, 37200] },
          { schluessel: 'restaurant', name: 'Restaurant', werte_cent: [14000, 9600, 12300] },
          { schluessel: 'tanken', name: 'Tanken', werte_cent: [9800, 11200, 8700] },
          { schluessel: 'drogerie', name: 'Drogerie', werte_cent: [4200, 3900, 5100] },
          { schluessel: 'uebrige', name: 'Übrige', werte_cent: [6100, 4400, 7300] },
        ]}
        gewaehlt={gewaehlt}
        onWahl={(g) => setzeGewaehlt(g === gewaehlt ? undefined : g)}
      />
    </Zustand>
  );
}

export default function GalerieSeite(_props: SeitenProps) {
  const [thema, setzeThema] = useState<ThemaId>('enzian');
  const [zahlungsart, setzeZahlungsart] = useState('konto');
  return (
    <section class="seite galerie">
      <h1>Galerie</h1>
      <p class="nebentext">Alle Bausteine in allen Zuständen. Die Daten sind erfunden.</p>
      <Umschalter />

      <Abschnitt name="Knopf">
        <KnopfDemo />
      </Abschnitt>
      <Abschnitt name="Auswahl">
        <AuswahlDemo />
      </Abschnitt>
      <Abschnitt name="PersonWahl">
        <PersonDemo />
      </Abschnitt>
      <Abschnitt name="Betragsfeld">
        <BetragDemo />
      </Abschnitt>
      <Abschnitt name="Ziffernblock">
        <Zustand name="nach einem Komma: Komma-Taste gesperrt">
          <Ziffernblock text="4," onTaste={() => {}} />
        </Zustand>
        <Zustand name="mit Betragsvorschlägen">
          <Ziffernblock text="" onTaste={() => {}} vorschlaege={[{ cent: 2345 }]} onVorschlag={() => {}} />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Vorschlagsliste">
        <VorschlagDemo />
      </Abschnitt>
      <Abschnitt name="Schnellvorlagen">
        <Zustand name="mit Vorlagen" breit>
          <Schnellvorlagen
            vorlagen={[
              { schluessel: 'billa', text: 'Billa' },
              { schluessel: 'baeckerei', text: 'Bäckerei 4,80 €' },
              { schluessel: 'dm', text: 'dm' },
              { schluessel: 'omv', text: 'OMV' },
            ]}
            onWahl={() => {}}
          />
        </Zustand>
        <Zustand name="ohne Vorlage: fehlt">
          <Schnellvorlagen vorlagen={[]} onWahl={() => {}} />
          <p class="nebentext">(nichts zu sehen)</p>
        </Zustand>
      </Abschnitt>
      <Abschnitt name="ZahlungsartWahl">
        <Zustand name="Konto/Karte zuerst" breit>
          <ZahlungsartWahl arten={ZAHLUNGSARTEN} gewaehlt={zahlungsart} onWahl={setzeZahlungsart} />
        </Zustand>
        <Zustand name="alter Eintrag mit abgeschalteter Zahlungsart" breit>
          <ZahlungsartWahl arten={ZAHLUNGSARTEN} gewaehlt="gutschein-alt" onWahl={() => {}} />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Teilungsbalken">
        <Zustand name="groß, halbe-halbe">
          <Teilungsbalken a_cent={1170} b_cent={1170} namen={NAMEN} groesse="gross" />
        </Zustand>
        <Zustand name="groß, ⅓ zu ⅔, mit Aufbau (M2)">
          <Teilungsbalken a_cent={782} b_cent={1563} namen={NAMEN} groesse="gross" aufbauen />
        </Zustand>
        <Zustand name="1:0">
          <Teilungsbalken a_cent={2340} b_cent={0} namen={NAMEN} groesse="gross" />
        </Zustand>
        <Zustand name="0:1">
          <Teilungsbalken a_cent={0} b_cent={2340} namen={NAMEN} groesse="gross" />
        </Zustand>
        <Zustand name="Zeile">
          <Teilungsbalken a_cent={1172} b_cent={1173} namen={NAMEN} groesse="zeile" />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="TeilungWahl">
        <TeilungDemo />
      </Abschnitt>
      <Abschnitt name="Seilzug">
        <SeilzugDemo />
      </Abschnitt>
      <Abschnitt name="Fortschrittsbalken">
        <Zustand name="leer">
          <Fortschrittsbalken wert={0} ziel={45000} beschriftung="Lebensmittel im Dezember" />
        </Zustand>
        <Zustand name="teilweise">
          <Fortschrittsbalken wert={36200} ziel={45000} beschriftung="Lebensmittel im Dezember" />
        </Zustand>
        <Zustand name="erreicht">
          <Fortschrittsbalken wert={47000} ziel={45000} beschriftung="Lebensmittel im Dezember" />
        </Zustand>
        <Zustand name="Team-Ziel mit zwei Beiträgen">
          <Fortschrittsbalken wert={30000} ziel={50000} beitraege={{ a: 12000, b: 18000 }} namen={NAMEN} beschriftung="Urlaubskasse" />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Zaehler">
        <ZaehlerDemo />
      </Abschnitt>
      <Abschnitt name="Blatt">
        <BlattDemo />
      </Abschnitt>
      <Abschnitt name="Zeile">
        <ZeileDemo />
      </Abschnitt>
      <Abschnitt name="ZeitraumWahl">
        <ZeitraumDemo />
      </Abschnitt>
      <Abschnitt name="FilterBlatt">
        <FilterDemo />
      </Abschnitt>
      <Abschnitt name="FilterLeiste">
        <FilterLeisteDemo />
      </Abschnitt>
      <Abschnitt name="Hinweis">
        <HinweisDemo />
      </Abschnitt>
      <Abschnitt name="Band">
        <Zustand name="offline" breit>
          <Band art="offline" text="Kein Netz. Deine Einträge bleiben am Handy und werden später gesendet." />
        </Zustand>
        <Zustand name="wartet auf Senden" breit>
          <Band art="wartet" text="2 Einträge werden noch gesendet." />
        </Zustand>
        <Zustand name="neue Version" breit>
          <Band art="version" text="Eine neue Version ist da." aktion={{ text: 'Neu laden', onClick: () => {} }} />
        </Zustand>
        <Zustand name="Vorführung" breit>
          <Band art="vorfuehrung" text="Vorführung mit erfundenen Daten. Eure echten Einträge bleiben unberührt." aktion={{ text: 'Beenden', onClick: () => {} }} />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Leer">
        <Zustand name="Liste ohne Einträge">
          <Leer symbol="liste" satz="Noch keine Einträge in diesem Monat." knopf={{ text: 'Eintrag erfassen', onClick: () => {} }} />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Gerippe">
        <Zustand name="Liste">
          <Gerippe form="zeilen" anzahl={3} />
        </Zustand>
        <Zustand name="Stand">
          <Gerippe form="betrag" />
        </Zustand>
        <Zustand name="Diagramm">
          <Gerippe form="diagramm" anzahl={8} />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Navigation">
        {(['start', 'eintraege', 'auswertung'] as const).map((p) => (
          <Zustand key={p} name={`aktiv: ${p === 'start' ? 'Start' : p === 'eintraege' ? 'Einträge' : 'Auswertung'}`} breit>
            <div class="galerie-buehne galerie-buehne-flach">
              <Navigation aktiv={p} />
            </div>
          </Zustand>
        ))}
      </Abschnitt>
      <Abschnitt name="Balkendiagramm">
        <DiagrammDemo />
      </Abschnitt>
      <Abschnitt name="Stapeldiagramm">
        <StapelDemo />
      </Abschnitt>
      <Abschnitt name="Rangbalken">
        <Zustand name="mit Vergleichspfeil und Differenz" breit>
          <Rangbalken
            titel="Händler"
            zeilen={[
              { schluessel: 'billa', name: 'Billa', betrag_cent: 41250, vergleich_cent: 2310 },
              { schluessel: 'hofer', name: 'Hofer', betrag_cent: 22080, vergleich_cent: -1500 },
              { schluessel: 'spar', name: 'Spar', betrag_cent: 9870, vergleich_cent: 0 },
              { schluessel: 'bipa', name: 'Bipa', betrag_cent: 5120 },
            ]}
          />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Vergleichszeile">
        <Zustand name="mehr" breit>
          <Vergleichszeile veraenderung_cent={21205} veraenderung_promille={57} bezug="im Quartal davor" />
        </Zustand>
        <Zustand name="weniger" breit>
          <Vergleichszeile veraenderung_cent={-8010} veraenderung_promille={-20} bezug="im Monat davor" />
        </Zustand>
        <Zustand name="gleich" breit>
          <Vergleichszeile veraenderung_cent={0} veraenderung_promille={0} bezug="im Jahr davor" />
        </Zustand>
        <Zustand name="kein Vergleich möglich" breit>
          <Vergleichszeile veraenderung_cent={null} veraenderung_promille={null} bezug="im Jahr davor" />
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Sprechblase">
        <SprechblaseDemo />
      </Abschnitt>
      <Abschnitt name="Scheinwerfer">
        <Zustand name="Ziel ausgeschnitten" breit>
          <div class="galerie-buehne galerie-buehne-scheinwerfer">
            <Knopf art="neben">Abrechnen</Knopf>
            <Scheinwerfer ziel={{ x: 16, y: 16, breite: 120, hoehe: 48 }} />
          </div>
        </Zustand>
      </Abschnitt>
      <Abschnitt name="ThemaVorschau">
        <div class="galerie-themen">
          {THEMEN.map((t) => (
            <ThemaVorschau key={t} thema={t} name={THEMA_NAMEN[t]} modus="hell" gewaehlt={t === thema} namen={NAMEN} onWahl={setzeThema} />
          ))}
        </div>
      </Abschnitt>
      <Abschnitt name="HilfeKnopf">
        <Zustand name="in der Titelzeile">
          <div class="galerie-titelzeile">
            <span class="galerie-titel">Einträge</span>
            <HilfeKnopf onClick={() => {}} />
          </div>
        </Zustand>
      </Abschnitt>
      <Abschnitt name="Symbol">
        <SymbolDemo />
      </Abschnitt>
    </section>
  );
}
