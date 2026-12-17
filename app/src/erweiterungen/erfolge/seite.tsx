/**
 * Seite „Erfolge“ (`#/erfolge`, Teil 3, 3.13). Welle 5, Agent 5D.
 * Gemeinsam (Serie und offene Team-Ziele mit gemeinsamem Balken), deine Abzeichen, die Abzeichen des Partners,
 * Aufmerksamkeiten und die eigene Wunschliste in Kurzform. Ruhig: keine Punkte, keine Rangliste, kein Sieger.
 * Beim Öffnen gelten alle Abzeichen auf diesem Gerät als gemeldet.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import type { Ergebnis } from '@haushalt/shared/api';
import type { AbzeichenId, AbzeichenZeile, Namen, Person, Wunsch } from '@haushalt/shared/typen';
import { abzeichen as erreichte, fortschritt, serie, type Fortschritt } from '@haushalt/shared/zusatz/erfolge';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { geheZu, type SeitenProps } from '../../router';
import { Fortschrittsbalken } from '../../ui/Fortschrittsbalken';
import { Gerippe } from '../../ui/Gerippe';
import { Knopf } from '../../ui/Knopf';
import { Symbol } from '../../ui/Symbol';
import { loeseBelohnungEin, waehleBelohnung } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { SerieKreise } from './feier';
import { Kopf } from './kopf';
import { bestandJetzt, heute, markiereGemeldet, pruefeFehlende } from './logik';
import { ABZEICHEN, MONATE, andere, kurzesDatum, serieSatz } from './texte';
import './erfolge.css';

const zahl = (n: number) => String(n);

function Bereich({ id, titel, aktion, children }: { id: string; titel: string; aktion?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="erfolge-bereich" aria-labelledby={id}>
      <div class="erfolge-bereich-kopf">
        <h2 id={id}>{titel}</h2>
        {aktion}
      </div>
      {children}
    </section>
  );
}

// ───────────────────────── Gemeinsam ─────────────────────────

function TeamZiel({ f, n }: { f: Fortschritt; n: Namen }) {
  const name = ABZEICHEN[f.abzeichen_id].name;
  switch (f.abzeichen_id) {
    case 'fotos_50': {
      const rest = Math.max(0, f.ziel - f.ist_a - f.ist_b);
      const fehlt = (['A', 'B'] as const).filter((p) => (p === 'A' ? f.ist_a : f.ist_b) < 10);
      return (
        <div class="erfolge-ziel">
          <Fortschrittsbalken wert={f.ist_a + f.ist_b} ziel={f.ziel} beschriftung={name} beitraege={{ a: f.ist_a, b: f.ist_b }} namen={n} zeige={zahl} />
          <p class="erfolge-beitraege">
            <span class="betrag-a">{n.A} {f.ist_a}</span>, <span class="betrag-b">{n.B} {f.ist_b}</span>, noch {rest}
          </p>
          {rest === 0 && fehlt.length > 0 ? <p class="nebentext">Jede Person braucht mindestens 10 eigene.</p> : null}
        </div>
      );
    }
    case 'konten_geprueft':
      return (
        <div class="erfolge-ziel">
          <Fortschrittsbalken wert={f.ist_a + f.ist_b} ziel={2} beschriftung={name} beitraege={{ a: f.ist_a, b: f.ist_b }} namen={n} zeige={zahl} />
          <p class="nebentext">
            {n.A}: {f.ist_a ? 'geprüft' : 'noch offen'}, {n.B}: {f.ist_b ? 'geprüft' : 'noch offen'}. Zählt vom 1. bis zum 10. eines Monats.
          </p>
        </div>
      );
    case 'budget_gesamt':
      return (
        <div class="erfolge-ziel">
          <Fortschrittsbalken wert={f.ist_a} ziel={f.ziel} beschriftung={`${name}, dieser Monat`} />
        </div>
      );
    case 'serie_3':
    case 'serie_6':
      return (
        <div class="erfolge-ziel">
          <Fortschrittsbalken wert={Math.min(f.ist_a, f.ziel)} ziel={f.ziel} beschriftung={name} zeige={(x) => `${x} ${x === 1 ? 'Monat' : 'Monate'}`} />
        </div>
      );
    default:
      return <p class="nebentext">{name}: noch offen.</p>;
  }
}

function Gemeinsam({ b, tag, liste }: { b: Bestand; tag: string; liste: Fortschritt[] }) {
  const s = serie(b.abrechnungen, b.eintraege, tag);
  const monat = Number(tag.slice(5, 7));
  const offen = liste.filter((f) => f.team && !f.erreicht);
  // Von den Serien nur die nächste zeigen.
  const ziele = offen.filter((f) => f.abzeichen_id !== 'serie_6' || !offen.some((x) => x.abzeichen_id === 'serie_3'));
  return (
    <Bereich id="erfolge-gemeinsam" titel="Gemeinsam">
      <div class="erfolge-serie">
        <SerieKreise laenge={s.laenge} alle />
        <p>{s.laenge > 0 ? `${serieSatz(s.laenge)}.` : serieSatz(0)}</p>
        {s.laufender_monat_offen ? (
          <p class="nebentext">
            Der {MONATE[(monat + 10) % 12]} zählt mit, wenn ihr bis 10. {MONATE[monat - 1]} abschließt.
          </p>
        ) : null}
      </div>
      {ziele.map((f) => (
        <TeamZiel key={f.abzeichen_id} f={f} n={b.namen} />
      ))}
    </Bereich>
  );
}

// ───────────────────────── Abzeichen ─────────────────────────

interface Kachel {
  id: AbzeichenId;
  team: boolean;
  erreicht_am: string | null;
  ist: number;
  ziel: number;
}

function Kreis({ k, person }: { k: Kachel; person: Person }) {
  const Bild = ABZEICHEN[k.id].symbol;
  const art = k.erreicht_am === null ? 'offen' : k.team ? 'team' : person === 'A' ? 'a' : 'b';
  return (
    <span class="erfolge-kreis" data-art={art} aria-hidden="true">
      <Bild size={26} strokeWidth={2} />
    </span>
  );
}

function Kacheln({ person, kacheln }: { person: Person; kacheln: Kachel[] }) {
  return (
    <ul class="erfolge-kacheln">
      {kacheln.map((k) => (
        <li key={k.id} class="erfolge-kachel" data-erreicht={k.erreicht_am !== null ? 'ja' : 'nein'}>
          <Kreis k={k} person={person} />
          <strong>{ABZEICHEN[k.id].name}</strong>
          <span class="nebentext">
            {k.erreicht_am !== null
              ? `${k.team ? 'gemeinsam, ' : ''}am ${kurzesDatum(k.erreicht_am)}`
              : k.ziel > 1
                ? `${k.ist} von ${k.ziel}`
                : 'noch offen'}
          </span>
        </li>
      ))}
    </ul>
  );
}

function kachelnFuer(p: Person, b: Bestand, tag: string, liste: Fortschritt[], mitTeam: boolean): Kachel[] {
  const berechnet = erreichte(b, tag);
  const datum = (id: AbzeichenId): string | null =>
    b.abzeichen.find((r) => r.abzeichen_id === id && r.empfaenger === p)?.erreicht_am ??
    berechnet.find((r) => r.abzeichen_id === id && r.empfaenger === p)?.erreicht_am ??
    null;
  const eigene: Kachel[] = liste
    .filter((f) => !f.team && f.person === p)
    .map((f) => ({ id: f.abzeichen_id, team: false, erreicht_am: datum(f.abzeichen_id), ist: p === 'A' ? f.ist_a : f.ist_b, ziel: f.ziel }));
  if (!mitTeam) return eigene;
  const team: Kachel[] = liste
    .filter((f) => f.team && datum(f.abzeichen_id) !== null)
    .map((f) => ({ id: f.abzeichen_id, team: true, erreicht_am: datum(f.abzeichen_id), ist: f.ziel, ziel: f.ziel }));
  return [...team, ...eigene];
}

// ───────────────────────── Aufmerksamkeiten ─────────────────────────

function Fehler({ e }: { e: Ergebnis<unknown> | null }) {
  if (!e || e.ok) return null;
  return (
    <p class="feld-fehler" role="alert">
      {e.code === 'NETZ' ? 'Ohne Netz. Es wird gesendet, sobald das Handy wieder online ist.' : e.text ?? 'Das hat nicht geklappt. Bitte noch einmal.'}
    </p>
  );
}

function Wahl({ r, meine, partner }: { r: AbzeichenZeile; meine: Wunsch[]; partner: string }) {
  const [ergebnis, setzeErgebnis] = useState<Ergebnis<unknown> | null>(null);
  const [laeuft, setzeLaeuft] = useState(false);
  const waehle = async (wunsch_id: string) => {
    setzeLaeuft(true);
    setzeErgebnis(await waehleBelohnung(r.id, wunsch_id));
    setzeLaeuft(false);
  };
  return (
    <div class="erfolge-wahl">
      <p>
        Für „{ABZEICHEN[r.abzeichen_id].name}“ erfüllt dir {partner} einen Wunsch. Tipp einen an oder lass die App ziehen.
      </p>
      {meine.length === 0 ? (
        <>
          <p>Trag zuerst einen Wunsch ein.</p>
          <Knopf art="neben" onClick={() => geheZu('/wunschliste')}>
            Zur Wunschliste
          </Knopf>
        </>
      ) : (
        <div class="erfolge-wahl-knoepfe">
          {meine.map((w) => (
            <button key={w.id} type="button" class="erfolge-chip" disabled={laeuft} onClick={() => void waehle(w.id)}>
              {w.text}
            </button>
          ))}
          <Knopf art="neben" symbol="funkeln" gesperrt={laeuft} onClick={() => void waehle('zufall')}>
            Überraschung
          </Knopf>
        </div>
      )}
      <Fehler e={ergebnis} />
    </div>
  );
}

function Einloesen({ r, partner }: { r: AbzeichenZeile; partner: string }) {
  const [frage, setzeFrage] = useState(false);
  const [ergebnis, setzeErgebnis] = useState<Ergebnis<unknown> | null>(null);
  if (!frage) {
    return (
      <Knopf art="neben" onClick={() => setzeFrage(true)}>
        Eingelöst
      </Knopf>
    );
  }
  return (
    <div class="erfolge-rueckfrage" role="group" aria-label="Einlösen bestätigen">
      <p>
        Hat {partner} „{r.wunsch_text}“ erfüllt?
      </p>
      <div class="erfolge-wahl-knoepfe">
        <Knopf
          art="haupt"
          onClick={async () => {
            const e = await loeseBelohnungEin(r.id);
            setzeErgebnis(e);
            if (e.ok) setzeFrage(false);
          }}
        >
          Ja, eingelöst
        </Knopf>
        <Knopf art="text" onClick={() => setzeFrage(false)}>
          Abbrechen
        </Knopf>
      </div>
      <Fehler e={ergebnis} />
    </div>
  );
}

const REIHENFOLGE: Record<string, number> = { wahl: 0, offen: 1, wartet: 2, eingeloest: 3 };

function Aufmerksamkeiten({ b }: { b: Bestand }) {
  const ich = b.person;
  const n = b.namen;
  const meine = b.wuensche.filter((w) => w.person === ich && !w.geloescht);
  const art = (r: AbzeichenZeile) => (r.status === 'wunsch_fehlt' ? (r.empfaenger === ich ? 'wahl' : 'wartet') : r.status);
  const zeilen = b.abzeichen
    .filter((r) => r.status !== 'ohne')
    .sort((x, y) => REIHENFOLGE[art(x)]! - REIHENFOLGE[art(y)]! || (x.geaendert_am < y.geaendert_am ? 1 : -1));
  return (
    <Bereich id="erfolge-aufmerksamkeiten" titel="Aufmerksamkeiten">
      {zeilen.length === 0 ? (
        <p class="nebentext">Bekommt jemand von euch ein Abzeichen, erfüllt der andere einen Wunsch von dessen Wunschliste.</p>
      ) : (
        <ul class="erfolge-liste">
          {zeilen.map((r) => {
            const e = r.empfaenger;
            const schenkt = andere(e);
            const name = ABZEICHEN[r.abzeichen_id].name;
            return (
              <li key={r.id} class="erfolge-belohnung" data-status={r.status}>
                <span class={`erfolge-belohnung-zeichen ${e === 'A' ? 'betrag-a' : 'betrag-b'}`}>
                  <Symbol name={r.status === 'eingeloest' ? 'haekchen' : 'geschenk'} />
                </span>
                <div class="erfolge-belohnung-text">
                  {r.status === 'wunsch_fehlt' ? (
                    e === ich ? (
                      <Wahl r={r} meine={meine} partner={n[schenkt]} />
                    ) : (
                      <>
                        <p>{n[e]} wählt noch einen Wunsch.</p>
                        <p class="nebentext">für „{name}“</p>
                      </>
                    )
                  ) : (
                    <>
                      <p>
                        {n[e]} bekommt von {n[schenkt]}: <strong>{r.wunsch_text}</strong>
                      </p>
                      <p class="nebentext">
                        für „{name}“, {r.status === 'offen' ? 'offen' : `eingelöst am ${kurzesDatum(r.eingeloest_am)}`}
                      </p>
                    </>
                  )}
                </div>
                {r.status === 'offen' && e === ich ? <Einloesen r={r} partner={n[schenkt]} /> : null}
              </li>
            );
          })}
        </ul>
      )}
    </Bereich>
  );
}

function WunschKurz({ b }: { b: Bestand }) {
  const meine = b.wuensche.filter((w) => w.person === b.person && !w.geloescht);
  const status = (w: Wunsch): string => {
    const r = b.abzeichen.filter((x) => x.empfaenger === b.person && x.wunsch_text === w.text);
    if (r.some((x) => x.status === 'offen')) return 'gewählt, offen';
    if (r.some((x) => x.status === 'eingeloest')) return 'eingelöst';
    return '';
  };
  return (
    <Bereich
      id="erfolge-wunschliste"
      titel="Deine Wunschliste"
      aktion={
        <Knopf art="text" onClick={() => geheZu('/wunschliste')}>
          Bearbeiten
        </Knopf>
      }
    >
      {meine.length === 0 ? (
        <p class="nebentext">Noch keine Wünsche eingetragen.</p>
      ) : (
        <ul class="erfolge-wunschzeilen">
          {meine.map((w) => (
            <li key={w.id}>
              <span>{w.text}</span>
              <span class="nebentext">{status(w)}</span>
            </li>
          ))}
        </ul>
      )}
    </Bereich>
  );
}

export default function ErfolgeSeite(_props: SeitenProps) {
  const zeilen = z.abzeichen.value;
  useEffect(() => {
    markiereGemeldet(zeilen.map((r) => r.id));
  }, [zeilen]);
  useEffect(() => {
    void pruefeFehlende();
  }, []);

  if (!z.geladen.value) {
    return (
      <section class="seite erfolge">
        <Kopf titel="Erfolge" />
        <Gerippe form="zeilen" anzahl={4} />
      </section>
    );
  }
  const b = bestandJetzt();
  const tag = heute();
  const liste = fortschritt(b, tag);
  const partner = andere(b.person);
  const belohnungen = b.einstellungen.funktion_belohnungen === 'an';
  return (
    <section class="seite erfolge">
      <Kopf titel="Erfolge" />
      <Gemeinsam b={b} tag={tag} liste={liste} />
      <Bereich id="erfolge-meine" titel="Deine Abzeichen">
        <Kacheln person={b.person} kacheln={kachelnFuer(b.person, b, tag, liste, true)} />
      </Bereich>
      <Bereich id="erfolge-partner" titel={`Abzeichen von ${b.namen[partner]}`}>
        <Kacheln person={partner} kacheln={kachelnFuer(partner, b, tag, liste, false)} />
      </Bereich>
      {belohnungen ? <Aufmerksamkeiten b={b} /> : null}
      {belohnungen ? <WunschKurz b={b} /> : null}
    </section>
  );
}
