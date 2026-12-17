/**
 * B3a Eintrag ansehen und bearbeiten (`#/eintrag/:id`). Gleiches Blatt wie B2, Titel „Eintrag“.
 * Zustände: offen (ändern, „Löschen“ mit Rückgängig), abgerechnet (gesperrte Felder, „Korrektur buchen“),
 * gelöscht (alles gesperrt, „Wiederherstellen“), Konflikt (beide Fassungen), nicht gesendet (Grund),
 * lädt (Gerippe), unbekannt.
 */
import { useState } from 'preact/hooks';
import { moeglicheDoppelte } from '@haushalt/shared/duplikat';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag } from '@haushalt/shared/typen';
import { geheZu, type SeitenProps } from '../../router';
import { Blatt, Gerippe, Knopf, Leer, Symbol } from '../../ui/index';
import { holeBeleg, korrigiereEintrag, loescheEintrag, loeseKonflikt, neueId, speichereEintrag } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { EintragFormular, type SpeicherErgebnis } from '../erfassen/EintragFormular';
import '../erfassen/erfassen.css';
import { alsEingabe, formularAusEintrag, type Formular } from '../erfassen/formular';
import { hauptseiteDarunter } from '../../ui/herkunft';
import { heute, verlasseBlattSeite, zeigeTag, zeigeZeitpunkt, zielAusHash } from '../erfassen/hilfen';
import { zeigeRueckmeldung } from '../erfassen/rueckmeldung';

const TEXT_ABGERECHNET = 'Dieser Eintrag ist abgerechnet. Betrag, Datum und Teilung lassen sich nicht mehr ändern.';
const TEXT_KORREKTUR =
  'Der alte Eintrag bleibt in der abgeschlossenen Abrechnung. Es entstehen eine Gegenbuchung und ein neuer Eintrag, beide kommen in die nächste Abrechnung.';

function ergebnis(r: { ok: true } | { ok: false; code: string; text?: string; details?: { felder?: { feld: string; grund: string }[] } }): SpeicherErgebnis {
  return r.ok ? { ok: true } : { ok: false, code: r.code, text: r.text, felder: r.details?.felder };
}

/** „Erfasst von Sabine am 16.12. um 18:04, geändert von Peter am 17.12.“ */
export function erfasstText(e: Eintrag, namen: { A: string; B: string }): string {
  const erfasst = zeigeZeitpunkt(e.erfasst_am);
  let text = erfasst ? `Erfasst von ${namen[e.erfasst_von]} am ${erfasst.tag} um ${erfasst.zeit}` : `Erfasst von ${namen[e.erfasst_von]}`;
  const geaendert = zeigeZeitpunkt(e.geaendert_am);
  if (geaendert && e.geaendert_am !== e.erfasst_am && e.version > 1) text += `, geändert von ${namen[e.geaendert_von]} am ${geaendert.tag}`;
  // Das Datum endet schon mit einem Punkt („17.12.“): kein zweiter.
  return text.endsWith('.') ? text : `${text}.`;
}

/**
 * Gegenstück zu „Vielleicht doppelt“: der andere Eintrag des Paars und der später erfasste von beiden
 * (an ihm hängt `kein_duplikat`).
 */
export function doppeltZu(e: Eintrag, alle: readonly Eintrag[]): { anderer: Eintrag; spaeter: Eintrag } | null {
  const paar = moeglicheDoppelte(alle).find(([a, b]) => a.id === e.id || b.id === e.id);
  if (!paar) return null;
  return { anderer: paar[0].id === e.id ? paar[1] : paar[0], spaeter: paar[1] };
}

function alsEintrag(x: unknown): Partial<Eintrag> | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (o['eintrag'] && typeof o['eintrag'] === 'object') return o['eintrag'] as Partial<Eintrag>;
  return o as Partial<Eintrag>;
}

const VERGLEICH: { feld: keyof Eintrag; name: string; zeige: (e: Partial<Eintrag>) => string }[] = [
  { feld: 'betrag_cent', name: 'Betrag', zeige: (e) => (typeof e.betrag_cent === 'number' ? zeigeBetrag(e.betrag_cent) : '') },
  { feld: 'datum', name: 'Datum', zeige: (e) => e.datum ?? '' },
  { feld: 'haendler', name: 'Händler', zeige: (e) => e.haendler ?? '' },
  { feld: 'kategorie_id', name: 'Kategorie', zeige: (e) => z.kategorien.value.find((k) => k.id === e.kategorie_id)?.name ?? e.kategorie_id ?? '' },
  { feld: 'notiz', name: 'Notiz', zeige: (e) => e.notiz ?? '' },
];

export default function EintragSeite({ params }: SeitenProps) {
  const id = params['id'] ?? '';
  const [offen, setzeOffen] = useState(true);
  const [korrekturFrage, setzeKorrekturFrage] = useState(false);
  const [korrekturForm, setzeKorrekturForm] = useState<Formular | null>(null);
  const [foto, setzeFoto] = useState<string | null | 'laedt' | 'fehlt'>(null);
  const [aktion, setzeAktion] = useState<string | null>(null);
  // Zurück dorthin, woher man kam (Start, Prüfen, Auswertung, Anlass …); ohne Herkunft in die Liste.
  const [ziel] = useState(() => zielAusHash(hauptseiteDarunter('/eintraege')));

  const schliesse = () => {
    setzeOffen(false);
    setzeKorrekturForm(null);
    setzeKorrekturFrage(false);
    verlasseBlattSeite(ziel, `/eintrag/${id}`);
  };

  const e = z.eintraege.value.find((x) => x.id === id);
  const namen = z.namen.value;

  if (!e) {
    return (
      <Blatt offen={offen} titel="Eintrag" hoehe="voll" onSchliessen={schliesse}>
        {z.geladen.value ? (
          <Leer symbol="liste" satz="Diesen Eintrag gibt es nicht mehr." knopf={{ text: 'Zu den Einträgen', onClick: schliesse }} />
        ) : (
          <Gerippe form="zeilen" anzahl={3} />
        )}
      </Blatt>
    );
  }

  const abgerechnet = e.abrechnung_id !== '';
  const konflikt = z.konflikte.value.find((k) => k.bezug === `eintrag:${e.id}`);
  const nichtGesendet = z.nichtGesendet.value.find((w) => w.bezug === `eintrag:${e.id}`);

  const zeigeFoto = async () => {
    setzeFoto('laedt');
    const blob = await holeBeleg(e.beleg_datei_id);
    if (!blob) {
      setzeFoto('fehlt');
      return;
    }
    try {
      setzeFoto(URL.createObjectURL(blob));
    } catch {
      setzeFoto('fehlt');
    }
  };

  const loesche = async () => {
    setzeAktion('loeschen');
    const r = await loescheEintrag(e.id, e.version, true);
    setzeAktion(null);
    if (!r.ok) {
      zeigeRueckmeldung('fehler', r.code === 'VORFUEHRUNG' ? 'Das geht in der Vorführung nicht.' : 'Nicht gelöscht. Bitte versuche es noch einmal.');
      return;
    }
    zeigeRueckmeldung('gut', 'Gelöscht.', {
      text: 'Rückgängig',
      onClick: () => void loescheEintrag(r.daten.eintrag.id, r.daten.eintrag.version, false),
    });
    schliesse();
  };

  const stelleWiederHer = async () => {
    setzeAktion('wiederherstellen');
    const r = await loescheEintrag(e.id, e.version, false);
    setzeAktion(null);
    if (r.ok) zeigeRueckmeldung('gut', 'Wiederhergestellt.');
    else zeigeRueckmeldung('fehler', 'Nicht wiederhergestellt. Bitte versuche es noch einmal.');
  };

  const nurStornieren = async () => {
    setzeAktion('storno');
    const r = await korrigiereEintrag(e.id, null);
    setzeAktion(null);
    setzeKorrekturFrage(false);
    if (r.ok) {
      zeigeRueckmeldung('gut', 'Storniert. Die Gegenbuchung kommt in die nächste Abrechnung.');
      schliesse();
    } else zeigeRueckmeldung('fehler', korrekturFehler(r.code));
  };

  const fotoTeil =
    e.beleg_datei_id !== '' ? (
      <div class="eintrag-beleg">
        {typeof foto === 'string' && foto !== 'laedt' && foto !== 'fehlt' ? (
          <img class="eintrag-foto" src={foto} alt="Foto des Belegs" />
        ) : (
          <Knopf art="neben" symbol="kamera" zustand={foto === 'laedt' ? 'laedt' : 'normal'} onClick={() => void zeigeFoto()}>
            Foto ansehen
          </Knopf>
        )}
        {foto === 'fehlt' ? <p class="feld-fehler">Das Foto lässt sich gerade nicht laden. Ohne Netz kommt es später.</p> : null}
      </div>
    ) : null;

  const doppelt = doppeltZu(e, z.eintraege.value);
  const behalteBeide = async () => {
    if (!doppelt) return;
    setzeAktion('beide');
    const sp = doppelt.spaeter;
    const r = await speichereEintrag(alsEingabe({ ...formularAusEintrag(sp), kein_duplikat: true }), sp.version);
    setzeAktion(null);
    if (r.ok) zeigeRueckmeldung('gut', 'Gespeichert: nicht doppelt.');
    else zeigeRueckmeldung('fehler', r.text ?? 'Das hat nicht geklappt. Bitte noch einmal versuchen.');
  };

  const oben = (
    <>
      {doppelt ? (
        <div class="eintrag-hinweis eintrag-doppelt" data-testid="doppelt">
          <Symbol name="warnung" groesse={18} />
          <div>
            <p>
              Vielleicht doppelt: Es gibt noch einen Eintrag über <span class="betrag-zahl">{zeigeBetrag(doppelt.anderer.betrag_cent)}</span>
              {doppelt.anderer.haendler ? ` bei ${doppelt.anderer.haendler}` : ''}, {zeigeTag(doppelt.anderer.datum, heute())}, erfasst von{' '}
              {namen[doppelt.anderer.erfasst_von]}. Ist einer zu viel, lösche ihn.
            </p>
            <div class="eintrag-doppelt-knoepfe">
              <Knopf art="text" onClick={() => geheZu('/eintrag/:id', { id: doppelt.anderer.id }, { ersetzen: true })}>
                Anderen ansehen
              </Knopf>
              <Knopf art="text" zustand={aktion === 'beide' ? 'laedt' : 'normal'} onClick={() => void behalteBeide()}>
                Beide stimmen
              </Knopf>
            </div>
          </div>
        </div>
      ) : null}
      {abgerechnet ? (
        <p class="eintrag-hinweis">
          <Symbol name="schloss" groesse={18} />
          {TEXT_ABGERECHNET}
        </p>
      ) : null}
      {nichtGesendet ? (
        <p class="eintrag-hinweis" role="alert">
          <Symbol name="fehler" groesse={18} />
          Nicht gesendet: {nichtGesendet.fehler?.text ?? 'Der Server hat die Änderung abgelehnt.'}
        </p>
      ) : null}
      {fotoTeil}
    </>
  );

  const unten = (
    <>
      <p class="eintrag-meta">{erfasstText(e, namen)}</p>
      {abgerechnet ? (
        <Knopf art="neben" breit onClick={() => setzeKorrekturFrage(true)}>
          Korrektur buchen
        </Knopf>
      ) : (
        <Knopf art="gefahr" breit beschriftung="Eintrag löschen" zustand={aktion === 'loeschen' ? 'laedt' : 'normal'} onClick={() => void loesche()}>
          Löschen
        </Knopf>
      )}
    </>
  );

  // ───── Gelöscht: alles gesperrt ─────
  if (e.geloescht) {
    return (
      <Blatt offen={offen} titel="Eintrag" hoehe="voll" onSchliessen={schliesse}>
        <div class="erfassen">
          <p class="eintrag-hinweis">
            <Symbol name="info" groesse={18} />
            Dieser Eintrag ist gelöscht und zählt nicht mehr.
          </p>
          <p>
            <strong>{e.haendler || z.kategorien.value.find((k) => k.id === e.kategorie_id)?.name}</strong>, {zeigeTag(e.datum, heute())},{' '}
            <span class="betrag-zahl">{zeigeBetrag(e.betrag_cent)}</span>
          </p>
          <p class="eintrag-meta">{erfasstText(e, namen)}</p>
          <Knopf art="haupt" breit zustand={aktion === 'wiederherstellen' ? 'laedt' : 'normal'} onClick={() => void stelleWiederHer()}>
            Wiederherstellen
          </Knopf>
        </div>
      </Blatt>
    );
  }

  const andere = konflikt ? alsEintrag(konflikt.andere) : null;
  const meine = konflikt ? alsEintrag(konflikt.meine) : null;
  const andererName = namen[e.geaendert_von === z.person.value ? (z.person.value === 'A' ? 'B' : 'A') : e.geaendert_von];

  return (
    <>
      <EintragFormular
        key={`${e.id}:${e.version}`}
        offen={offen && !korrekturForm}
        titel="Eintrag"
        art="bearbeiten"
        start={formularAusEintrag(e)}
        gesperrt={abgerechnet}
        oben={oben}
        unten={unten}
        onSpeichern={async (f) => ergebnis(await speichereEintrag(alsEingabe(f), e.version))}
        onFertig={() => {
          const alt = e;
          zeigeRueckmeldung('gut', 'Gespeichert.', {
            text: 'Rückgängig',
            onClick: () => {
              const jetzt = z.eintraege.value.find((x) => x.id === alt.id);
              if (jetzt) void speichereEintrag(alsEingabe(formularAusEintrag(alt)), jetzt.version);
            },
          });
          schliesse();
        }}
        onAbbrechen={schliesse}
      />

      <Blatt offen={korrekturFrage} titel="Korrektur buchen" onSchliessen={() => setzeKorrekturFrage(false)}>
        <p>{TEXT_KORREKTUR}</p>
        <div class="duplikat-knoepfe">
          <Knopf
            art="haupt"
            breit
            onClick={() => {
              setzeKorrekturFrage(false);
              setzeKorrekturForm({ ...formularAusEintrag(e), id: neueId(), quelle: 'korrektur', kein_duplikat: true, angefasst: [] });
            }}
          >
            Werte ändern
          </Knopf>
          <Knopf art="neben" breit zustand={aktion === 'storno' ? 'laedt' : 'normal'} onClick={() => void nurStornieren()}>
            Nur stornieren
          </Knopf>
        </div>
      </Blatt>

      {korrekturForm ? (
        <EintragFormular
          offen
          titel="Korrektur"
          art="korrektur"
          start={korrekturForm}
          speichernText="Korrektur speichern"
          oben={<p class="eintrag-hinweis">{TEXT_KORREKTUR}</p>}
          onSpeichern={async (f) => {
            const r = await korrigiereEintrag(e.id, { ...alsEingabe(f), quelle: 'korrektur', kein_duplikat: true });
            if (r.ok) return { ok: true };
            return { ok: false, code: r.code, text: korrekturFehler(r.code), felder: r.details?.felder };
          }}
          onFertig={() => {
            zeigeRueckmeldung('gut', 'Korrektur gebucht. Sie kommt in die nächste Abrechnung.');
            schliesse();
          }}
          onAbbrechen={() => setzeKorrekturForm(null)}
        />
      ) : null}

      <Blatt offen={konflikt !== undefined} titel={`${andererName} hat diesen Eintrag inzwischen geändert.`} onSchliessen={() => {}}>
        {konflikt ? (
          <div class="duplikat">
            <dl class="eintrag-vergleich">
              <dt />
              <dd>
                <strong>Deine Fassung</strong>
              </dd>
              <dd>
                <strong>Fassung von {andererName}</strong>
              </dd>
              {VERGLEICH.map((v) => {
                const a = meine ? v.zeige(meine) : '';
                const b = andere ? v.zeige(andere) : '';
                const anders = a !== b ? 'ja' : undefined;
                return [
                  <dt key={`${v.feld}-n`}>{v.name}</dt>,
                  <dd key={`${v.feld}-a`} data-anders={anders}>
                    {a}
                  </dd>,
                  <dd key={`${v.feld}-b`} data-anders={anders}>
                    {b}
                  </dd>,
                ];
              })}
            </dl>
            <div class="duplikat-knoepfe">
              <Knopf art="haupt" breit onClick={() => void loeseKonflikt(konflikt.op_id, 'meine')}>
                Meine Fassung speichern
              </Knopf>
              <Knopf art="neben" breit onClick={() => void loeseKonflikt(konflikt.op_id, 'andere')}>
                {`${andererName}s Fassung behalten`}
              </Knopf>
            </div>
          </div>
        ) : null}
      </Blatt>
    </>
  );
}

function korrekturFehler(code: string): string {
  if (code === 'VORFUEHRUNG') return 'Das geht in der Vorführung nicht.';
  if (code === 'UNGUELTIG') return 'Dieser Eintrag hat schon eine Korrektur oder ist nicht abgerechnet.';
  return 'Die Korrektur ist nicht gebucht. Bitte versuche es noch einmal.';
}
