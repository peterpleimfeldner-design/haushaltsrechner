/**
 * `FilterBlatt` (Teil 3, 3.7): Blatt mit allen Kriterien des Typs `Filter`: Kategorie (mehrere),
 * Bezahlt von, Zahlungsart (mehrere), Händler (Suchfeld mit Vorschlägen, mehrere), Anlass (mehrere),
 * Text in Notiz, Status, Betrag von/bis; unten „n Einträge zeigen“ und „Zurücksetzen“.
 * `umfang="eintraege"` zeigt zusätzlich „Erfasst von“, „Nur mit Foto“, „Gelöschte zeigen“.
 * Jede Wahl geht sofort als neuer Filter hinaus; die Seite rechnet die Trefferzahl neu.
 */
import { leseBetrag, eingabeAusBetrag } from '@haushalt/shared/geld';
import type { Filter, Namen, Person } from '@haushalt/shared/typen';
import { useEffect, useState } from 'preact/hooks';
import { Auswahl } from './Auswahl';
import { Blatt } from './Blatt';
import { Knopf } from './Knopf';
import { Symbol } from './Symbol';
import { Vorschlagsliste } from './Vorschlagsliste';

export interface FilterBlattProps {
  offen: boolean;
  onSchliessen: () => void;
  umfang: 'auswertung' | 'eintraege';
  filter: Filter;
  onAenderung: (filter: Filter) => void;
  /** Treffer mit dem aktuellen Filter. */
  trefferzahl: number;
  onZeigen: () => void;
  onZuruecksetzen: () => void;
  namen: Namen;
  kategorien: readonly { id: string; name: string }[];
  zahlungsarten: readonly { id: string; name: string }[];
  anlaesse: readonly string[];
  /** Vorschläge für das Händler-Suchfeld (Vorschlags-Engine). */
  haendlerVorschlaege: (anfang: string) => readonly string[];
  onHilfe?: () => void;
}

/** Ein- und Ausschalter mit `role="switch"`. */
function Schalter({ name, an, onWechsel }: { name: string; an: boolean; onWechsel: (an: boolean) => void }) {
  return (
    <button type="button" class="schalter" role="switch" aria-checked={an ? 'true' : 'false'} onClick={() => onWechsel(!an)}>
      <span class="schalter-name">{name}</span>
      <span class="schalter-bahn" aria-hidden="true">
        <span class="schalter-knopf" />
      </span>
    </button>
  );
}

function BetragEingabe({ name, cent, onCent }: { name: string; cent: number | null; onCent: (c: number | null) => void }) {
  const [text, setzeText] = useState(cent === null ? '' : eingabeAusBetrag(cent));
  // Von außen geleert (Zurücksetzen): Feld leeren; unfertige Eingaben bleiben stehen.
  useEffect(() => {
    if (cent === null && leseBetrag(text) !== null) setzeText('');
  }, [cent]);
  return (
    <label class="feld">
      <span class="unsichtbar">{name}</span>
      <input
        class="feld-eingabe"
        inputMode="decimal"
        enterKeyHint="done"
        placeholder={name === 'Betrag von' ? 'von' : 'bis'}
        value={text}
        onInput={(e) => {
          const t = e.currentTarget.value;
          setzeText(t);
          if (t.trim() === '') onCent(null);
          else {
            const c = leseBetrag(t);
            if (c !== null && c >= 0) onCent(c);
          }
        }}
      />
    </label>
  );
}

export function FilterBlatt(p: FilterBlattProps) {
  const { filter: f, onAenderung, namen } = p;
  const [suche, setzeSuche] = useState('');
  const setze = (teil: Partial<Filter>) => onAenderung({ ...f, ...teil });
  const personOptionen = [
    { wert: 'A', name: namen.A },
    { wert: 'B', name: namen.B },
  ];
  const vorschlaege = suche.trim() === '' ? [] : p.haendlerVorschlaege(suche).filter((h) => !f.haendler.includes(h));

  return (
    <Blatt
      offen={p.offen}
      titel="Filter"
      hoehe="voll"
      onSchliessen={p.onSchliessen}
      onHilfe={p.onHilfe}
      fuss={
        <div class="filterblatt-fuss">
          <Knopf
            art="text"
            onClick={() => {
              setzeSuche('');
              p.onZuruecksetzen();
            }}
          >
            Zurücksetzen
          </Knopf>
          <Knopf art="haupt" onClick={p.onZeigen}>
            {p.trefferzahl === 1 ? '1 Eintrag zeigen' : `${p.trefferzahl} Einträge zeigen`}
          </Knopf>
        </div>
      }
    >
      <div class="filterblatt">
        <Auswahl
          beschriftung="Kategorie"
          beschriftungSichtbar
          mehrfach
          optionen={p.kategorien.map((k) => ({ wert: k.id, name: k.name }))}
          gewaehlt={f.kategorien}
          onWahl={(w) => setze({ kategorien: w })}
        />
        <Auswahl
          beschriftung="Bezahlt von"
          beschriftungSichtbar
          abwaehlbar
          optionen={personOptionen}
          gewaehlt={f.bezahlt_von ? [f.bezahlt_von] : []}
          onWahl={(w) => setze({ bezahlt_von: (w[0] as Person | undefined) ?? null })}
        />
        <Auswahl
          beschriftung="Bezahlt mit"
          beschriftungSichtbar
          mehrfach
          optionen={p.zahlungsarten.map((z) => ({ wert: z.id, name: z.name }))}
          gewaehlt={f.zahlungsarten}
          onWahl={(w) => setze({ zahlungsarten: w })}
        />
        <div class="feld-gruppe">
          <span class="feld-titel" aria-hidden="true">
            Händler
          </span>
          {f.haendler.length > 0 ? (
            <div class="auswahl" data-anordnung="umbruch">
              {f.haendler.map((h) => (
                <span key={h} class="chip chip-aktiv">
                  {h}
                  <button
                    type="button"
                    class="chip-weg"
                    aria-label={`Händler „${h}“ entfernen`}
                    onClick={() => setze({ haendler: f.haendler.filter((x) => x !== h) })}
                  >
                    <Symbol name="schliessen" groesse={16} />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <div class="suchfeld">
            <Symbol name="suche" groesse={20} />
            <input
              type="search"
              class="feld-eingabe"
              aria-label="Händler suchen"
              placeholder="Händler suchen"
              enterKeyHint="done"
              value={suche}
              onInput={(e) => setzeSuche(e.currentTarget.value)}
            />
          </div>
          <Vorschlagsliste
            beschriftung="Vorschläge für Händler"
            anfang={suche}
            vorschlaege={vorschlaege}
            onWahl={(h) => {
              setze({ haendler: [...f.haendler, h] });
              setzeSuche('');
            }}
          />
        </div>
        {p.anlaesse.length > 0 ? (
          <Auswahl
            beschriftung="Anlass"
            beschriftungSichtbar
            mehrfach
            optionen={p.anlaesse.map((a) => ({ wert: a, name: a }))}
            gewaehlt={f.anlaesse}
            onWahl={(w) => setze({ anlaesse: w })}
          />
        ) : null}
        <label class="feld">
          <span class="feld-titel">Suche in Händler, Notiz, Anlass, Betrag</span>
          <input class="feld-eingabe" enterKeyHint="done" value={f.text} onInput={(e) => setze({ text: e.currentTarget.value })} />
        </label>
        <Auswahl
          beschriftung="Status"
          beschriftungSichtbar
          optionen={[
            { wert: 'alle', name: 'Alle' },
            { wert: 'offen', name: 'Offen' },
            { wert: 'abgerechnet', name: 'Abgerechnet' },
          ]}
          gewaehlt={[f.status]}
          onWahl={(w) => setze({ status: (w[0] as Filter['status'] | undefined) ?? 'alle' })}
        />
        <div class="feld-gruppe">
          <span class="feld-titel" aria-hidden="true">
            Betrag
          </span>
          <div class="feld-paar">
            <BetragEingabe name="Betrag von" cent={f.betrag_von_cent} onCent={(c) => setze({ betrag_von_cent: c })} />
            <BetragEingabe name="Betrag bis" cent={f.betrag_bis_cent} onCent={(c) => setze({ betrag_bis_cent: c })} />
          </div>
        </div>
        {p.umfang === 'eintraege' ? (
          <>
            <Auswahl
              beschriftung="Erfasst von"
              beschriftungSichtbar
              abwaehlbar
              optionen={personOptionen}
              gewaehlt={f.erfasst_von ? [f.erfasst_von] : []}
              onWahl={(w) => setze({ erfasst_von: (w[0] as Person | undefined) ?? null })}
            />
            <Schalter name="Nur mit Foto" an={f.nur_mit_foto} onWechsel={(an) => setze({ nur_mit_foto: an })} />
            <Schalter name="Gelöschte zeigen" an={f.geloeschte_zeigen} onWechsel={(an) => setze({ geloeschte_zeigen: an })} />
          </>
        ) : null}
      </div>
    </Blatt>
  );
}
