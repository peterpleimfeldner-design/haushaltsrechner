/**
 * Testseite für die Tour (TU3): trägt alle Anker aus `tour/anker.ts` und bedient sie wie die echten Bildschirme
 * über `zustand/aktionen` und die aktive Quelle. Bewusst schlicht; die echten Bildschirme prüft TU15 in Welle 4.
 */
import { useState } from 'preact/hooks';
import { findeDuplikate } from '@haushalt/shared/duplikat';
import { leseBetrag, tippeBetrag } from '@haushalt/shared/geld';
import { aendereEinstellungen } from '../../src/einstellungen/index';
import { aktuellerPfad, geheZu } from '../../src/router';
import { ANKER } from '../../src/tour/anker';
import { HilfeKnopf } from '../../src/ui/HilfeKnopf';
import { Vorschlagsliste } from '../../src/ui/Vorschlagsliste';
import { Ziffernblock } from '../../src/ui/Ziffernblock';
import { speichereEintrag, neueId } from '../../src/zustand/aktionen';
import { aktiveQuelle, eintraege, namen, offenerSaldo } from '../../src/zustand/index';

/** Was die Testseite gespeichert hat (zum Prüfen). */
export const protokoll: { gespeichert: number; nichtGespeichert: number; gelesen: number; teilung: string; theme: string } = {
  gespeichert: 0,
  nichtGespeichert: 0,
  gelesen: 0,
  teilung: '1:1',
  theme: '',
};

export function setzeProtokollZurueck(): void {
  Object.assign(protokoll, { gespeichert: 0, nichtGespeichert: 0, gelesen: 0, teilung: '1:1', theme: '' });
}

function Start() {
  return (
    <section>
      <div data-tour={ANKER.saldo}>Stand {offenerSaldo.value.zahlen.saldo_cent}</div>
      <a href="#/erfassen" data-tour={ANKER.plus} onClick={(e) => (e.preventDefault(), geheZu('/erfassen'))}>
        Plus
      </a>
      <HilfeKnopf data-tour={ANKER.hilfe} onClick={() => geheZu('/hilfe')} />
      <button type="button" class="draussen">
        Woanders
      </button>
    </section>
  );
}

function Erfassen() {
  const [text, setzeText] = useState('');
  const [haendler, setzeHaendler] = useState('');
  const [teil, setzeTeil] = useState<[number, number]>([1, 1]);
  const [liest, setzeLiest] = useState(false);
  const [warnung, setzeWarnung] = useState<string | null>(null);
  const n = namen.value;

  const speichere = async (trotzdem: boolean) => {
    const betrag = leseBetrag(text);
    if (betrag === null || betrag === 0) return;
    const quelle = aktiveQuelle();
    const datum = quelle?.heute() ?? '2026-12-17';
    if (!trotzdem) {
      const d = findeDuplikate({ id: 'neu', datum, betrag_cent: betrag }, eintraege.value);
      if (d.length > 0) {
        setzeWarnung(`Diesen Betrag gibt es schon: ${d[0]!.haendler}`);
        return;
      }
    }
    const r = await speichereEintrag(
      {
        id: neueId(),
        datum,
        betrag_cent: betrag,
        haendler,
        kategorie_id: 'lebensmittel',
        bezahlt_von: 'A',
        teil_art: 'V',
        teil_a: teil[0],
        teil_b: teil[1],
        zahlungsart_id: 'konto',
        anlass: '',
        notiz: '',
        beleg_datei_id: '',
        quelle: 'hand',
        kein_duplikat: trotzdem,
      },
      null,
    );
    if (r.ok) {
      protokoll.gespeichert++;
      geheZu('/', {}, { ersetzen: true });
    }
  };

  return (
    <section>
      <div data-tour={ANKER.schnellvorlagen}>
        <button type="button" onClick={() => setzeHaendler('Billa')}>
          Billa
        </button>
      </div>
      <output class="betrag-anzeige">{text}</output>
      <Ziffernblock data-tour={ANKER.ziffernblock} text={text} onTaste={(t) => setzeText((alt) => tippeBetrag(alt, t))} />
      <div data-tour={ANKER.haendler}>
        <input aria-label="Händler" value={haendler} onInput={(e) => setzeHaendler((e.currentTarget as HTMLInputElement).value)} />
      </div>
      {haendler.length >= 1 && haendler !== 'Billa' ? (
        <Vorschlagsliste beschriftung="Vorschläge für Händler" anfang={haendler} vorschlaege={['Billa', 'Bäckerei Hofbauer']} onWahl={setzeHaendler} />
      ) : null}
      <div data-tour={ANKER.teilung}>
        <button type="button" onClick={() => (setzeTeil([1, 2]), (protokoll.teilung = '1:2'))}>
          ⅓ {n.A}, ⅔ {n.B}
        </button>
      </div>
      <div data-tour={ANKER.zahlungsart}>
        <button type="button">Pluxee</button>
      </div>
      <div data-tour={ANKER.foto}>
        <button type="button" onClick={(e) => ((e.currentTarget.nextElementSibling as HTMLInputElement).click())}>
          Foto
        </button>
        <input
          type="file"
          hidden
          onChange={async (e) => {
            const datei = (e.currentTarget as HTMLInputElement).files?.[0];
            const q = aktiveQuelle();
            if (!datei || !q) return;
            setzeLiest(true);
            const a = await q.leseBeleg(datei, neueId());
            protokoll.gelesen++;
            setzeLiest(false);
            if (a.vorschlag) {
              setzeText(String(a.vorschlag.betrag_cent! / 100).replace('.', ','));
              setzeHaendler(a.vorschlag.haendler ?? '');
            }
          }}
        />
        {liest ? <p>Beleg wird gelesen.</p> : null}
      </div>
      <button type="button" data-tour={ANKER.speichern} onClick={() => void speichere(false)}>
        Speichern
      </button>
      {warnung ? (
        <div data-tour={ANKER.duplikat} role="alertdialog">
          <p>{warnung}</p>
          <button type="button" onClick={() => void speichere(true)}>
            Trotzdem speichern
          </button>
          <button type="button" onClick={() => (setzeWarnung(null), protokoll.nichtGespeichert++)}>
            Nicht speichern
          </button>
        </div>
      ) : null}
    </section>
  );
}

function Pruefen() {
  const [wert, setzeWert] = useState('');
  const cent = leseBetrag(wert);
  const treffer = cent ? eintraege.value.filter((e) => e.betrag_cent === cent) : [];
  return (
    <section>
      <div data-tour={ANKER.betrag}>
        <input aria-label="Betrag" value={wert} onInput={(e) => setzeWert((e.currentTarget as HTMLInputElement).value)} />
      </div>
      {treffer.length > 0 ? <p class="treffer">Schon erfasst: {treffer[0]!.haendler}</p> : null}
    </section>
  );
}

export function Testseite() {
  const pfad = aktuellerPfad.value;
  if (pfad === '/') return <Start />;
  if (pfad === '/erfassen') return <Erfassen />;
  if (pfad === '/pruefen') return <Pruefen />;
  if (pfad === '/abrechnung') return <div data-tour={ANKER.ergebnis}>Ergebnis</div>;
  if (pfad === '/auswertung')
    return (
      <div data-tour={ANKER.filter}>
        <button type="button">Lebensmittel dieses Jahr</button>
      </div>
    );
  if (pfad === '/mehr/darstellung')
    return (
      <div data-tour={ANKER.themen}>
        <button
          type="button"
          onClick={() => {
            aendereEinstellungen((e) => ({ ...e, thema: 'kobalt' }));
            protokoll.theme = 'kobalt';
          }}
        >
          Kobalt
        </button>
      </div>
    );
  return <div class="andere-seite">{pfad}</div>;
}
