/**
 * Mehr → Wiederkehrende Ausgaben (Teil 3, B7): Liste der Vorlagen („Energie AG, 89,00 €, monatlich am 5.,
 * nächste am 05.01.“) und ein Blatt zum Anlegen und Ändern.
 */
import { useSignal } from '@preact/signals';
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import { heuteWien, istGueltigesDatum } from '@haushalt/shared/datum';
import { eingabeAusBetrag, leseBetrag, zeigeBetrag } from '@haushalt/shared/geld';
import type { Intervall, Person, TeilArt, Vorlage, VorlageEingabe } from '@haushalt/shared/typen';
import { KATEGORIE_SONSTIGES, ZAHLUNGSART_KONTO } from '@haushalt/shared/typen';
import { pruefeVorlage } from '@haushalt/shared/validierung';
import { Auswahl } from '../../ui/Auswahl';
import { Blatt } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { Leer } from '../../ui/Leer';
import { PersonWahl } from '../../ui/PersonWahl';
import { Symbol } from '../../ui/Symbol';
import { TeilungWahl } from '../../ui/TeilungWahl';
import { neueId, speichereVorlage } from '../../zustand/aktionen';
import { kategorien, namen, person, wiederkehrend, zahlungsarten } from '../../zustand/index';
import { erfolgText, fehlerText, Kopf, Laedt, Meldung, Schalter, type MeldungArt } from './gemeinsam';
import { INTERVALL_NAMEN, TEXT } from './texte';

interface Entwurf {
  id: string;
  version: number | null;
  haendler: string;
  betrag: string;
  kategorie_id: string;
  bezahlt_von: Person;
  teil_art: TeilArt;
  teil_a: number;
  teil_b: number;
  zahlungsart_id: string;
  intervall_monate: Intervall;
  tag_im_monat: number;
  start_datum: string;
  ende_datum: string;
  aktiv: boolean;
  notiz: string;
}

const INTERVALLE: Intervall[] = [1, 2, 3, 6, 12];

/** „TT.MM.“ */
function kurzDatum(datum: string): string {
  return `${datum.slice(8, 10)}.${datum.slice(5, 7)}.`;
}

/** „Energie AG, 89,00 €, monatlich am 5., nächste am 05.01.“ */
export function vorlagenText(v: Pick<Vorlage, 'haendler' | 'betrag_cent' | 'intervall_monate' | 'tag_im_monat' | 'naechste_faelligkeit' | 'aktiv'>): string {
  const teile = [`${v.haendler}, ${zeigeBetrag(v.betrag_cent)}, ${INTERVALL_NAMEN[v.intervall_monate]} am ${v.tag_im_monat}.`];
  if (!v.aktiv) teile.push(TEXT.pausiert);
  else if (v.naechste_faelligkeit) teile.push(`nächste am ${kurzDatum(v.naechste_faelligkeit)}`);
  return `${teile.join(', ')}`;
}

function ausVorlage(v: Vorlage): Entwurf {
  return {
    id: v.id,
    version: v.version,
    haendler: v.haendler,
    betrag: eingabeAusBetrag(v.betrag_cent),
    kategorie_id: v.kategorie_id,
    bezahlt_von: v.bezahlt_von,
    teil_art: v.teil_art,
    teil_a: v.teil_a,
    teil_b: v.teil_b,
    zahlungsart_id: v.zahlungsart_id || ZAHLUNGSART_KONTO,
    intervall_monate: v.intervall_monate,
    tag_im_monat: v.tag_im_monat,
    start_datum: v.start_datum,
    ende_datum: v.ende_datum,
    aktiv: v.aktiv,
    notiz: v.notiz,
  };
}

function leererEntwurf(): Entwurf {
  const heute = heuteWien(new Date());
  return {
    id: neueId(),
    version: null,
    haendler: '',
    betrag: '',
    kategorie_id: kategorien.value.find((k) => k.aktiv && k.id === 'energie')?.id ?? kategorien.value.find((k) => k.aktiv)?.id ?? KATEGORIE_SONSTIGES,
    bezahlt_von: person.value,
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: ZAHLUNGSART_KONTO,
    intervall_monate: 1,
    tag_im_monat: Number(heute.slice(8, 10)),
    start_datum: heute,
    ende_datum: '',
    aktiv: true,
    notiz: '',
  };
}

/** Prüft den Entwurf; liefert die Eingabe oder Fehler je Feld. */
export function pruefeEntwurf(e: Entwurf): { eingabe: VorlageEingabe | null; fehler: Record<string, string> } {
  const fehler: Record<string, string> = {};
  const betrag = leseBetrag(e.betrag);
  if (betrag === null || betrag <= 0) fehler['betrag'] = TEXT.betragFehlt;
  if (e.haendler.trim() === '') fehler['haendler'] = TEXT.haendlerFehlt;
  if (!istGueltigesDatum(e.start_datum)) fehler['start_datum'] = TEXT.datumFehlt;
  if (e.ende_datum !== '' && !istGueltigesDatum(e.ende_datum)) fehler['ende_datum'] = TEXT.datumFehlt;
  else if (e.ende_datum !== '' && e.ende_datum < e.start_datum) fehler['ende_datum'] = TEXT.bisVorAb;
  if (Object.keys(fehler).length > 0) return { eingabe: null, fehler };
  const eingabe: VorlageEingabe = {
    id: e.id,
    haendler: e.haendler.trim(),
    betrag_cent: betrag!,
    kategorie_id: e.kategorie_id,
    bezahlt_von: e.bezahlt_von,
    teil_art: e.teil_art,
    teil_a: e.teil_a,
    teil_b: e.teil_b,
    zahlungsart_id: e.zahlungsart_id,
    intervall_monate: e.intervall_monate,
    tag_im_monat: e.tag_im_monat,
    start_datum: e.start_datum,
    ende_datum: e.ende_datum,
    aktiv: e.aktiv,
    notiz: e.notiz,
  };
  for (const f of pruefeVorlage(eingabe, kategorien.value, zahlungsarten.value)) fehler[f.feld] = TEXT.ungueltig;
  return Object.keys(fehler).length > 0 ? { eingabe: null, fehler } : { eingabe, fehler };
}

function anteileVon(e: Entwurf): { a: number; b: number } {
  const betrag = leseBetrag(e.betrag);
  if (betrag === null || betrag <= 0) return { a: e.teil_a, b: e.teil_b };
  try {
    return berechneAnteile(betrag, e.bezahlt_von, e.teil_art, e.teil_a, e.teil_b);
  } catch {
    return { a: e.teil_a, b: e.teil_b };
  }
}

export function Wiederkehrend() {
  const entwurf = useSignal<Entwurf | null>(null);
  const fehler = useSignal<Record<string, string>>({});
  const meldung = useSignal<{ art: MeldungArt; text: string } | null>(null);
  const liste = [...wiederkehrend.value].sort((a, b) => Number(b.aktiv) - Number(a.aktiv) || a.haendler.localeCompare(b.haendler, 'de'));
  const symbolVon = (id: string) => kategorien.value.find((k) => k.id === id)?.symbol ?? 'punkt';

  const setze = (teil: Partial<Entwurf>) => {
    entwurf.value = { ...entwurf.value!, ...teil };
  };

  const speichere = async () => {
    const e = entwurf.value;
    if (!e) return;
    const p = pruefeEntwurf(e);
    fehler.value = p.fehler;
    if (!p.eingabe) return;
    const r = await speichereVorlage(p.eingabe, e.version);
    const f = fehlerText(r);
    meldung.value = f ? { art: 'fehler', text: f } : { art: 'gut', text: erfolgText() };
    if (!f) entwurf.value = null;
  };

  const e = entwurf.value;
  const aktiveKategorien = kategorien.value.filter((k) => k.aktiv || k.id === e?.kategorie_id);
  const aktiveZahlungsarten = zahlungsarten.value.filter((z) => z.aktiv || z.id === e?.zahlungsart_id);

  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <Kopf titel={TEXT.wiederkehrend} />
      {meldung.value ? <Meldung art={meldung.value.art}>{meldung.value.text}</Meldung> : null}
      <Laedt>
        {liste.length === 0 ? (
          <Leer symbol="kalender" satz={TEXT.wiederkehrendLeer} />
        ) : (
          <ul class="liste mehr-liste" aria-label={TEXT.wiederkehrend}>
            {liste.map((v) => (
              <li key={v.id} data-aktiv={v.aktiv ? 'ja' : 'nein'}>
                <button type="button" class="mehr-zeile" onClick={() => {
                  fehler.value = {};
                  entwurf.value = ausVorlage(v);
                }}>
                  <span class="mehr-symbol">
                    <Symbol name={symbolVon(v.kategorie_id)} />
                  </span>
                  <span class="mehr-zeile-text">
                    <span class="mehr-zeile-titel">{v.haendler}</span>
                    <span class="nebentext">{vorlagenText(v)}</span>
                  </span>
                  <Symbol name="vor" groesse={20} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div class="mehr-aktionen">
          <Knopf
            art="neben"
            breit
            symbol="plus"
            onClick={() => {
              fehler.value = {};
              entwurf.value = leererEntwurf();
            }}
          >
            {TEXT.neueVorlage}
          </Knopf>
        </div>
      </Laedt>

      <Blatt
        offen={e !== null}
        hoehe="voll"
        titel={e?.version === null ? TEXT.neueVorlage : TEXT.vorlageBearbeiten}
        onSchliessen={() => (entwurf.value = null)}
        fuss={
          <Knopf art="haupt" breit onClick={() => void speichere()}>
            {TEXT.speichern}
          </Knopf>
        }
      >
        {e ? (
          <div class="mehr-formular">
            <label class="feld">
              <span class="feld-titel">{TEXT.haendler}</span>
              <input class="feld-eingabe" type="text" maxLength={60} enterkeyhint="done" value={e.haendler} onInput={(x) => setze({ haendler: (x.target as HTMLInputElement).value })} />
              {fehler.value['haendler'] ? <span class="feld-fehler">{fehler.value['haendler']}</span> : null}
            </label>
            <label class="feld">
              <span class="feld-titel">{TEXT.betrag}</span>
              <input class="feld-eingabe" type="text" inputMode="decimal" enterkeyhint="done" placeholder="0,00" value={e.betrag} onInput={(x) => setze({ betrag: (x.target as HTMLInputElement).value })} />
              {fehler.value['betrag'] ? <span class="feld-fehler">{fehler.value['betrag']}</span> : null}
            </label>
            <label class="feld">
              <span class="feld-titel">{TEXT.kategorie}</span>
              <select class="feld-eingabe" value={e.kategorie_id} onChange={(x) => setze({ kategorie_id: (x.target as HTMLSelectElement).value })}>
                {aktiveKategorien.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
            <PersonWahl beschriftung={TEXT.bezahltVon} namen={namen.value} gewaehlt={e.bezahlt_von} onWahl={(p) => setze({ bezahlt_von: p })} />
            <div class="feld">
              <span class="feld-titel">{TEXT.teilung}</span>
              <TeilungWahl
                namen={namen.value}
                betrag_cent={leseBetrag(e.betrag) ?? 0}
                teilung={{ teil_art: e.teil_art, teil_a: e.teil_a, teil_b: e.teil_b }}
                anteile={anteileVon(e)}
                onWahl={(t) => setze({ teil_art: t.teil_art, teil_a: t.teil_a, teil_b: t.teil_b })}
              />
            </div>
            <Auswahl
              beschriftung={TEXT.wieOft}
              beschriftungSichtbar
              optionen={INTERVALLE.map((i) => ({ wert: String(i), name: INTERVALL_NAMEN[i as 1] }))}
              gewaehlt={[String(e.intervall_monate)]}
              onWahl={(w) => {
                if (w[0]) setze({ intervall_monate: Number(w[0]) as Intervall });
              }}
            />
            <div class="feld-paar">
              <label class="feld">
                <span class="feld-titel">{TEXT.amTag}</span>
                <select class="feld-eingabe" value={String(e.tag_im_monat)} onChange={(x) => setze({ tag_im_monat: Number((x.target as HTMLSelectElement).value) })}>
                  {Array.from({ length: 31 }, (_, i) => (
                    <option key={i} value={String(i + 1)}>
                      {i + 1}.
                    </option>
                  ))}
                </select>
              </label>
              <label class="feld">
                <span class="feld-titel">{TEXT.bezahltMit}</span>
                <select class="feld-eingabe" value={e.zahlungsart_id} onChange={(x) => setze({ zahlungsart_id: (x.target as HTMLSelectElement).value })}>
                  {aktiveZahlungsarten.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div class="feld-paar">
              <label class="feld">
                <span class="feld-titel">{TEXT.ab}</span>
                <input class="feld-eingabe" type="date" value={e.start_datum} onInput={(x) => setze({ start_datum: (x.target as HTMLInputElement).value })} />
                {fehler.value['start_datum'] ? <span class="feld-fehler">{fehler.value['start_datum']}</span> : null}
              </label>
              <label class="feld">
                <span class="feld-titel">{TEXT.bis}</span>
                <input class="feld-eingabe" type="date" value={e.ende_datum} onInput={(x) => setze({ ende_datum: (x.target as HTMLInputElement).value })} />
                {fehler.value['ende_datum'] ? <span class="feld-fehler">{fehler.value['ende_datum']}</span> : null}
              </label>
            </div>
            {e.version !== null ? <Schalter name={TEXT.aktiv} satz={TEXT.aktivSatz} an={e.aktiv} onWechsel={(an) => setze({ aktiv: an })} /> : null}
            {Object.keys(fehler.value).some((k) => !['haendler', 'betrag', 'start_datum', 'ende_datum'].includes(k)) ? (
              <Meldung art="fehler">{TEXT.ungueltig}</Meldung>
            ) : null}
          </div>
        ) : null}
      </Blatt>
    </section>
  );
}
