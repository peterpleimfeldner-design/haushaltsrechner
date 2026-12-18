/**
 * Mehr → Kategorien und Mehr → Zahlungsarten (Teil 3, B7; Mockup „Zahlungsarten“): umsortieren mit
 * „Nach oben“/„Nach unten“, antippen zum Umbenennen und Symbol wählen, Schalter „Verwenden“, neu anlegen.
 * „Sonstiges“ und „Konto/Karte“ lassen sich nicht abschalten.
 */
import { useSignal } from '@preact/signals';
import type { Ergebnis } from '@haushalt/shared/api';
import type { KategorieEingabe, ZahlungsartEingabe } from '@haushalt/shared/typen';
import { KATEGORIE_SONSTIGES, ZAHLUNGSART_KONTO } from '@haushalt/shared/typen';
import { pruefeKategorie, pruefeZahlungsart } from '@haushalt/shared/validierung';
import { Auswahl } from '../../ui/Auswahl';
import { Blatt } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { Leer } from '../../ui/Leer';
import { Symbol } from '../../ui/Symbol';
import { speichereKategorien, speichereZahlungsarten, neueId } from '../../zustand/aktionen';
import { eintraege, kategorien, zahlungsarten } from '../../zustand/index';
import { erfolgText, fehlerText, Kopf, Laedt, Meldung, Schalter, verschiebe, type MeldungArt } from './gemeinsam';
import { TEXT } from './texte';

type Stamm = KategorieEingabe;

export const KATEGORIE_SYMBOLE = ['korb', 'flasche', 'kreuz', 'pille', 'blatt', 'haus', 'blitz', 'zapfsaeule', 'auto', 'besteck', 'koffer', 'geschenk', 'baum', 'herz', 'ticket', 'kleidung', 'tier', 'punkt'];
export const ZAHLUNGSART_SYMBOLE = ['karte', 'schein', 'muenzen', 'gutschein', 'geschenk', 'punkt'];

/** Namen der Symbole für Vorleseprogramme. */
const SYMBOL_NAMEN: Record<string, string> = {
  korb: 'Korb', flasche: 'Tropfen', kreuz: 'Kreuz', pille: 'Tablette', blatt: 'Blatt', haus: 'Haus', blitz: 'Blitz',
  zapfsaeule: 'Zapfsäule', auto: 'Auto', besteck: 'Besteck', koffer: 'Koffer', geschenk: 'Geschenk', baum: 'Tannenbaum', herz: 'Hand mit Herz', ticket: 'Eintrittskarte', kleidung: 'Hemd',
  tier: 'Pfote', punkt: 'Punkt', karte: 'Karte', schein: 'Geldschein', muenzen: 'Münzen', gutschein: 'Gutschein',
};

interface Art {
  titel: string;
  fest: string;
  symbole: string[];
  neu: string;
  satz: string;
  fuss?: string;
  abgeschaltet: string;
  pruefe: (e: Stamm, alle: readonly Stamm[]) => { feld: string; grund: string }[];
  speichere: (liste: Stamm[]) => Promise<Ergebnis<unknown>>;
  /** Wie viele Einträge im laufenden Jahr diese ID nutzen. */
  nutzung: (id: string, jahr: string) => number;
}

const ARTEN: Record<'kategorien' | 'zahlungsarten', Art> = {
  kategorien: {
    titel: TEXT.kategorien,
    fest: KATEGORIE_SONSTIGES,
    symbole: KATEGORIE_SYMBOLE,
    neu: TEXT.neueKategorie,
    satz: TEXT.kategorienSatz,
    abgeschaltet: TEXT.abgeschaltetKategorie,
    pruefe: pruefeKategorie,
    speichere: (l) => speichereKategorien(l),
    nutzung: (id, jahr) => eintraege.value.filter((e) => !e.geloescht && e.kategorie_id === id && e.datum.startsWith(jahr)).length,
  },
  zahlungsarten: {
    titel: TEXT.zahlungsarten,
    fest: ZAHLUNGSART_KONTO,
    symbole: ZAHLUNGSART_SYMBOLE,
    neu: TEXT.neueZahlungsart,
    satz: TEXT.zahlungsartenSatz,
    fuss: TEXT.zahlungsartenFuss,
    abgeschaltet: TEXT.abgeschaltetZahlungsart,
    pruefe: (e, alle) => pruefeZahlungsart(e as ZahlungsartEingabe, alle as ZahlungsartEingabe[]),
    speichere: (l) => speichereZahlungsarten(l as ZahlungsartEingabe[]),
    nutzung: (id, jahr) => eintraege.value.filter((e) => !e.geloescht && e.zahlungsart_id === id && e.datum.startsWith(jahr)).length,
  },
};

function alsEingabe(x: Stamm): Stamm {
  return { id: x.id, name: x.name, symbol: x.symbol, reihenfolge: x.reihenfolge, aktiv: x.aktiv };
}

/** Text zum ersten Fehler am Namen. */
export function namenFehler(fehler: readonly { feld: string; grund: string }[]): string | null {
  const f = fehler.find((x) => x.feld === 'name');
  if (!f) return null;
  if (f.grund === 'leer') return TEXT.nameLeer;
  if (f.grund === 'zu_lang') return TEXT.nameLang;
  if (f.grund === 'doppelt') return TEXT.nameDoppelt;
  return TEXT.ungueltig;
}

export function Stammliste({ was }: { was: 'kategorien' | 'zahlungsarten' }) {
  const art = ARTEN[was];
  const roh = was === 'kategorien' ? kategorien.value : zahlungsarten.value;
  const liste = roh.map(alsEingabe);
  const meldung = useSignal<{ art: MeldungArt; text: string } | null>(null);
  const bearbeitet = useSignal<Stamm | null>(null);
  const istNeu = useSignal(false);
  const feldFehler = useSignal<string | null>(null);
  const jahr = String(new Date().getFullYear());

  const sende = async (neu: Stamm[]) => {
    const e = await art.speichere(neu);
    const f = fehlerText(e);
    meldung.value = f ? { art: 'fehler', text: f } : { art: 'gut', text: erfolgText() };
    return !f;
  };

  const schalte = (i: number, an: boolean) => {
    const neu = liste.map((x, k) => (k === i ? { ...x, aktiv: an } : x));
    const fehler = art.pruefe(neu[i]!, neu);
    if (fehler.length) {
      meldung.value = { art: 'fehler', text: namenFehler(fehler) ?? TEXT.ungueltig };
      return;
    }
    void sende(neu);
  };

  const ruecke = (i: number, schritt: -1 | 1) => void sende(verschiebe(liste, i, schritt));

  const oeffne = (x: Stamm | null) => {
    feldFehler.value = null;
    istNeu.value = x === null;
    bearbeitet.value = x ?? { id: neueId(), name: '', symbol: art.symbole[0]!, reihenfolge: liste.length, aktiv: true };
  };

  const speichereBlatt = async () => {
    const b = bearbeitet.value;
    if (!b) return;
    const kandidat = { ...b, name: b.name.trim() };
    const neu = istNeu.value ? [...liste, kandidat] : liste.map((x) => (x.id === b.id ? kandidat : x));
    const fehler = namenFehler(art.pruefe(kandidat, neu));
    if (fehler) {
      feldFehler.value = fehler;
      return;
    }
    if (await sende(neu)) bearbeitet.value = null;
  };

  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <Kopf titel={art.titel} />
      <p class="nebentext mehr-satz">{art.satz}</p>
      {meldung.value ? <Meldung art={meldung.value.art}>{meldung.value.text}</Meldung> : null}
      <Laedt>
        {liste.length === 0 ? (
          <Leer symbol={art.symbole[0]!} satz={TEXT.leerStamm} />
        ) : (
          <ul class="liste mehr-liste" aria-label={art.titel}>
            {liste.map((x, i) => {
              const fest = x.id === art.fest;
              const unterzeile = fest ? TEXT.bleibtAn : !x.aktiv ? art.abgeschaltet : TEXT.eintraegeImJahr(art.nutzung(x.id, jahr));
              return (
                <li key={x.id} class="mehr-stamm" data-aktiv={x.aktiv ? 'ja' : 'nein'}>
                  <button type="button" class="mehr-stamm-name" onClick={() => oeffne(x)} aria-label={`${x.name} bearbeiten`}>
                    <span class="mehr-symbol">
                      <Symbol name={x.symbol} />
                    </span>
                    <span class="mehr-zeile-text">
                      <span class="mehr-zeile-titel">{x.name}</span>
                      <span class="nebentext">{unterzeile}</span>
                    </span>
                  </button>
                  <Schalter name={`${TEXT.verwenden}: ${x.name}`} an={x.aktiv} gesperrt={fest} onWechsel={(an) => schalte(i, an)} />
                  <span class="mehr-reihe">
                    <button type="button" class="symbolknopf" aria-label={`${TEXT.nachOben}: ${x.name}`} disabled={i === 0} onClick={() => ruecke(i, -1)}>
                      <Symbol name="mehr" groesse={20} />
                    </button>
                    <button
                      type="button"
                      class="symbolknopf"
                      aria-label={`${TEXT.nachUnten}: ${x.name}`}
                      disabled={i === liste.length - 1}
                      onClick={() => ruecke(i, 1)}
                    >
                      <Symbol name="weniger" groesse={20} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <div class="mehr-aktionen">
          <Knopf art="neben" breit symbol="plus" onClick={() => oeffne(null)}>
            {art.neu}
          </Knopf>
        </div>
        {art.fuss ? <p class="nebentext mehr-satz">{art.fuss}</p> : null}
      </Laedt>

      <Blatt
        offen={bearbeitet.value !== null}
        titel={istNeu.value ? art.neu : TEXT.bearbeiten}
        onSchliessen={() => (bearbeitet.value = null)}
        fuss={
          <Knopf art="haupt" breit onClick={() => void speichereBlatt()}>
            {TEXT.speichern}
          </Knopf>
        }
      >
        {bearbeitet.value ? (
          <div class="mehr-formular">
            <label class="feld">
              <span class="feld-titel">{TEXT.name}</span>
              <input
                class="feld-eingabe"
                type="text"
                maxLength={30}
                enterkeyhint="done"
                value={bearbeitet.value.name}
                aria-invalid={feldFehler.value ? 'true' : undefined}
                onInput={(e) => {
                  bearbeitet.value = { ...bearbeitet.value!, name: (e.target as HTMLInputElement).value };
                  feldFehler.value = null;
                }}
              />
              {feldFehler.value ? <span class="feld-fehler">{feldFehler.value}</span> : null}
            </label>
            <Auswahl
              beschriftung={TEXT.symbol}
              beschriftungSichtbar
              optionen={art.symbole.map((s) => ({ wert: s, name: '', symbol: s, zusatz: SYMBOL_NAMEN[s] ?? s }))}
              gewaehlt={[bearbeitet.value.symbol]}
              onWahl={(w) => {
                if (w[0]) bearbeitet.value = { ...bearbeitet.value!, symbol: w[0] };
              }}
            />
          </div>
        ) : null}
      </Blatt>
    </section>
  );
}
