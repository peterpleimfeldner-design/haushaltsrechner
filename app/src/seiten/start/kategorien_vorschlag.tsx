/**
 * „Neue Kategorien“ (Peter, 18.12.2026): legt „Weihnachten & Deko“, „Spenden“ und „Freizeit & Tickets“ an und bucht
 * passende Einträge aus „Sonstiges“ um. Jede Kategorie und jeder Eintrag hat ein Häkchen; Saison-Treffer
 * (Action, Tedi im Dezember) sind nur vorgeschlagen, nicht angehakt. Gespeichert wird über den normalen Weg.
 */
import {
  fehlendeZusatzKategorien,
  kategorieIdFuer,
  listeMitZusatz,
  umbuchVorschlaege,
  type UmbuchVorschlag,
  type ZusatzKategorie,
} from '@haushalt/shared/kategorie_stichworte';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { useState } from 'preact/hooks';
import { istVorfuehrung } from '../../daten/sperre';
import { Blatt } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { Symbol } from '../../ui/Symbol';
import { speichereEintrag, speichereKategorien } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { alsEingabe, formularAusEintrag } from '../erfassen/formular';

export const KATEGORIEN_WEG_SCHLUESSEL = 'hr.kategorien_vorschlag.weg';

interface Weg {
  kategorien: string[];
  eintraege: string[];
}

function leseWeg(): Weg {
  try {
    const roh = localStorage.getItem(KATEGORIEN_WEG_SCHLUESSEL);
    const w = roh ? (JSON.parse(roh) as Partial<Weg>) : {};
    return { kategorien: w.kategorien ?? [], eintraege: w.eintraege ?? [] };
  } catch {
    return { kategorien: [], eintraege: [] };
  }
}

function merkeWeg(kategorien: readonly string[], eintraege: readonly string[]): void {
  try {
    const w = leseWeg();
    localStorage.setItem(
      KATEGORIEN_WEG_SCHLUESSEL,
      JSON.stringify({ kategorien: [...new Set([...w.kategorien, ...kategorien])], eintraege: [...new Set([...w.eintraege, ...eintraege])] }),
    );
  } catch {
    // nur eine Hilfe
  }
}

export interface KategorienVorschlag {
  neu: ZusatzKategorie[];
  umbuchen: UmbuchVorschlag[];
}

/** Was noch vorzuschlagen ist; in der Vorführung nichts. */
export function offenerKategorienVorschlag(): KategorienVorschlag {
  if (istVorfuehrung()) return { neu: [], umbuchen: [] };
  const weg = leseWeg();
  const kat = z.kategorien.value;
  const alle = umbuchVorschlaege(z.eintraege.value);
  // Eine neue Kategorie nur, wenn mindestens ein Eintrag sicher dazu passt; sonst wäre der Vorschlag ohne Anlass.
  const neu = fehlendeZusatzKategorien(kat).filter(
    (k) => !weg.kategorien.includes(k.id) && alle.some((v) => v.kategorie.id === k.id && v.sicherheit === 'sicher' && !weg.eintraege.includes(v.eintrag.id)),
  );
  // Umbuchen nur in Kategorien, die es gibt oder die gerade vorgeschlagen werden.
  const umbuchen = alle.filter(
    (v) => !weg.eintraege.includes(v.eintrag.id) && (kategorieIdFuer(v.kategorie, kat) !== null || neu.some((n) => n.id === v.kategorie.id)),
  );
  return { neu, umbuchen };
}

export function hinweisTextKategorien(v: KategorienVorschlag): string | null {
  if (v.neu.length > 0) return v.neu.length === 1 ? 'Neue Kategorie vorgeschlagen' : `${v.neu.length} neue Kategorien vorgeschlagen`;
  const sicher = v.umbuchen.filter((x) => x.sicherheit === 'sicher').length;
  if (sicher > 0) return sicher === 1 ? 'Umbuchen vorgeschlagen: 1 Eintrag' : `Umbuchen vorgeschlagen: ${sicher} Einträge`;
  return null;
}

export function KategorienBlatt({ offen, vorschlag, onSchliessen }: { offen: boolean; vorschlag: KategorienVorschlag; onSchliessen: () => void }) {
  const [kategorienAn, setzeKategorienAn] = useState<Set<string>>(() => new Set(vorschlag.neu.map((k) => k.id)));
  const [eintraegeAn, setzeEintraegeAn] = useState<Set<string>>(
    () => new Set(vorschlag.umbuchen.filter((v) => v.sicherheit === 'sicher').map((v) => v.eintrag.id)),
  );
  const [laeuft, setzeLaeuft] = useState(false);
  const [fehler, setzeFehler] = useState<string | null>(null);
  const [geoeffnet, setzeGeoeffnet] = useState(vorschlag);
  // Neue Liste beim erneuten Öffnen: Häkchen zurück auf den Vorschlag.
  if (geoeffnet !== vorschlag) {
    setzeGeoeffnet(vorschlag);
    setzeKategorienAn(new Set(vorschlag.neu.map((k) => k.id)));
    setzeEintraegeAn(new Set(vorschlag.umbuchen.filter((v) => v.sicherheit === 'sicher').map((v) => v.eintrag.id)));
  }

  const kategorieGeht = (k: ZusatzKategorie) => kategorieIdFuer(k, z.kategorien.value) !== null || kategorienAn.has(k.id);
  const umbuchbar = vorschlag.umbuchen.filter((v) => kategorieGeht(v.kategorie));
  const gewaehlteEintraege = umbuchbar.filter((v) => eintraegeAn.has(v.eintrag.id));
  const anzahl = [...kategorienAn].length + gewaehlteEintraege.length;

  const schalte = (menge: Set<string>, setze: (s: Set<string>) => void, id: string) => {
    const n = new Set(menge);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setze(n);
  };

  const uebernehmen = async () => {
    setzeLaeuft(true);
    setzeFehler(null);
    const neu = vorschlag.neu.filter((k) => kategorienAn.has(k.id));
    if (neu.length > 0) {
      const r = await speichereKategorien(listeMitZusatz(z.kategorien.value, neu));
      if (!r.ok) {
        setzeLaeuft(false);
        setzeFehler('Die Kategorien ließen sich nicht anlegen. Bitte versuche es noch einmal.');
        return;
      }
    }
    let schief = 0;
    for (const v of gewaehlteEintraege) {
      const id = kategorieIdFuer(v.kategorie, z.kategorien.value) ?? v.kategorie.id;
      const r = await speichereEintrag(alsEingabe({ ...formularAusEintrag(v.eintrag), kategorie_id: id }), v.eintrag.version);
      if (!r.ok) schief++;
    }
    merkeWeg(
      vorschlag.neu.filter((k) => !kategorienAn.has(k.id)).map((k) => k.id),
      vorschlag.umbuchen.filter((v) => !eintraegeAn.has(v.eintrag.id)).map((v) => v.eintrag.id),
    );
    setzeLaeuft(false);
    if (schief > 0) {
      setzeFehler(schief === 1 ? 'Ein Eintrag ließ sich nicht umbuchen.' : `${schief} Einträge ließen sich nicht umbuchen.`);
      return;
    }
    onSchliessen();
  };

  return (
    <Blatt
      offen={offen}
      titel="Kategorien vorschlagen"
      onSchliessen={onSchliessen}
      fuss={
        <div class="aufraeumen-knoepfe">
          <Knopf
            art="neben"
            onClick={() => {
              merkeWeg(
                vorschlag.neu.map((k) => k.id),
                vorschlag.umbuchen.map((v) => v.eintrag.id),
              );
              onSchliessen();
            }}
          >
            Alles lassen
          </Knopf>
          <Knopf art="haupt" breit gesperrt={anzahl === 0} zustand={laeuft ? 'laedt' : 'normal'} onClick={() => void uebernehmen()}>
            Übernehmen
          </Knopf>
        </div>
      }
    >
      {vorschlag.neu.length > 0 ? (
        <>
          <h3 class="aufraeumen-titel">Neue Kategorien</h3>
          <p class="nebentext">Sie kommen vor „Sonstiges“. Umbenennen oder abschalten könnt ihr sie später unter „Mehr“.</p>
          <ul class="aufraeumen-liste">
            {vorschlag.neu.map((k) => (
              <li key={k.id}>
                <label class="aufraeumen-zeile">
                  <input type="checkbox" checked={kategorienAn.has(k.id)} onChange={() => schalte(kategorienAn, setzeKategorienAn, k.id)} />
                  <Symbol name={k.symbol} groesse={20} />
                  <span class="aufraeumen-text">
                    <strong>{k.name}</strong>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {umbuchbar.length > 0 ? (
        <>
          <h3 class="aufraeumen-titel">Aus „Sonstiges“ umbuchen</h3>
          <ul class="aufraeumen-liste">
            {umbuchbar.map((v) => (
              <li key={v.eintrag.id}>
                <label class="aufraeumen-zeile">
                  <input type="checkbox" checked={eintraegeAn.has(v.eintrag.id)} onChange={() => schalte(eintraegeAn, setzeEintraegeAn, v.eintrag.id)} />
                  <span class="aufraeumen-text">
                    <span>
                      {v.eintrag.haendler || 'Ohne Händler'}
                      {v.eintrag.notiz ? ` (${v.eintrag.notiz})` : ''} · {zeigeBetrag(v.eintrag.betrag_cent)}
                    </span>
                    <span class="nebentext">
                      nach <strong>{v.kategorie.name}</strong>
                      {v.sicherheit === 'vielleicht' ? ' – vielleicht, bitte selbst entscheiden' : ''}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {fehler ? (
        <p class="feld-fehler" role="alert">
          {fehler}
        </p>
      ) : null}
    </Blatt>
  );
}
