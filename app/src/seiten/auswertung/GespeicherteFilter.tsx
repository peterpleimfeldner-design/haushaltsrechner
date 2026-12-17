/**
 * Gespeicherte Filter der Auswertung (B6): Chips zum Anwenden, Blatt „Filter speichern“ und Blatt „Verwalten“
 * (umbenennen, mit dem aktuellen Stand überschreiben, löschen, Reihenfolge). Welle 3, Agent 3D.
 */
import type { Filter, GespeicherterFilter, GespeicherterFilterEingabe } from '@haushalt/shared/typen';
import { useEffect, useState } from 'preact/hooks';
import { Auswahl, Blatt, Knopf } from '../../ui';
import { neueId, speichereFilter } from '../../zustand/aktionen';
import { NAME_HOECHSTENS } from './kopf';

function eingabe(g: GespeicherterFilter): GespeicherterFilterEingabe {
  return { id: g.id, name: g.name, definition: g.definition, ansicht: g.ansicht, reihenfolge: g.reihenfolge, geloescht: g.geloescht };
}

/** Speichert und liefert einen Fehlertext oder `null`. */
async function sende(e: GespeicherterFilterEingabe): Promise<string | null> {
  const r = await speichereFilter(e);
  if (r.ok) return null;
  if (r.code === 'VORFUEHRUNG') return 'Das geht in der Vorführung nicht.';
  return `Der Filter wurde nicht gespeichert. ${r.text ?? ''}`.trim();
}

// ───────────────────────── Chips ─────────────────────────

export interface FilterChipsProps {
  filter: readonly GespeicherterFilter[];
  aktiv: string | null;
  onAnwenden: (g: GespeicherterFilter) => void;
  onVerwalten: () => void;
}

export function FilterChips({ filter, aktiv, onAnwenden, onVerwalten }: FilterChipsProps) {
  if (filter.length === 0) return null;
  return (
    <Auswahl
      beschriftung="Gespeicherte Filter"
      wischen
      optionen={filter.map((g) => ({ wert: g.id, name: g.name, symbol: 'stern' }))}
      gewaehlt={aktiv ? [aktiv] : []}
      onWahl={(w) => {
        const g = filter.find((x) => x.id === w[0]) ?? filter.find((x) => x.id === aktiv);
        if (g) onAnwenden(g);
      }}
      nachsatz={
        <button type="button" class="chip chip-rand" onClick={onVerwalten}>
          Verwalten
        </button>
      }
    />
  );
}

// ───────────────────────── Speichern ─────────────────────────

export interface SpeichernBlattProps {
  offen: boolean;
  onSchliessen: () => void;
  vorschlag: string;
  filter: Filter;
  ansicht: string;
  /** Höchste Reihenfolge bisher. */
  reihenfolge: number;
}

export function SpeichernBlatt({ offen, onSchliessen, vorschlag, filter, ansicht, reihenfolge }: SpeichernBlattProps) {
  const [name, setzeName] = useState(vorschlag);
  const [fehler, setzeFehler] = useState<string | null>(null);
  const [laeuft, setzeLaeuft] = useState(false);
  useEffect(() => {
    if (offen) {
      setzeName(vorschlag);
      setzeFehler(null);
    }
  }, [offen, vorschlag]);
  const leer = name.trim() === '';

  const speichern = async () => {
    if (leer || laeuft) return;
    setzeLaeuft(true);
    const f = await sende({
      id: neueId(),
      name: name.trim().slice(0, NAME_HOECHSTENS),
      definition: JSON.stringify({ ...filter, geloeschte_zeigen: false }),
      ansicht,
      reihenfolge: reihenfolge + 1,
      geloescht: false,
    });
    setzeLaeuft(false);
    if (f) setzeFehler(f);
    else onSchliessen();
  };

  return (
    <Blatt
      offen={offen}
      titel="Filter speichern"
      onSchliessen={onSchliessen}
      fuss={
        <Knopf art="haupt" breit gesperrt={leer} zustand={laeuft ? 'laedt' : 'normal'} onClick={() => void speichern()}>
          Speichern
        </Knopf>
      }
    >
      <label class="feld">
        <span class="feld-titel">Name</span>
        <input
          class="feld-eingabe"
          value={name}
          maxLength={NAME_HOECHSTENS}
          enterKeyHint="done"
          onInput={(e) => setzeName(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void speichern();
          }}
        />
      </label>
      <p class="nebentext">Zeitraum, Filter und Ansicht werden gespeichert. Ihr seht den Filter beide.</p>
      {fehler ? (
        <p class="feld-fehler" role="alert">
          {fehler}
        </p>
      ) : null}
    </Blatt>
  );
}

// ───────────────────────── Verwalten ─────────────────────────

export interface VerwaltenBlattProps {
  offen: boolean;
  onSchliessen: () => void;
  filter: readonly GespeicherterFilter[];
  /** Aktueller Stand für „Mit aktuellem Stand überschreiben“. */
  aktuell: Filter;
  ansicht: string;
}

function VerwaltenZeile(p: {
  g: GespeicherterFilter;
  oben: GespeicherterFilter | null;
  unten: GespeicherterFilter | null;
  aktuell: Filter;
  ansicht: string;
  onFehler: (t: string | null) => void;
}) {
  const { g } = p;
  const [name, setzeName] = useState(g.name);
  useEffect(() => setzeName(g.name), [g.name]);
  const aendern = async (...liste: GespeicherterFilterEingabe[]) => {
    for (const e of liste) {
      const f = await sende(e);
      if (f) {
        p.onFehler(f);
        return;
      }
    }
    p.onFehler(null);
  };
  const tausche = (anderer: GespeicherterFilter) => {
    // Gleiche Reihenfolge-Zahl: der andere bekommt einen eigenen Platz.
    const a = g.reihenfolge === anderer.reihenfolge ? anderer.reihenfolge + (anderer === p.unten ? 1 : -1) : anderer.reihenfolge;
    void aendern({ ...eingabe(g), reihenfolge: a }, { ...eingabe(anderer), reihenfolge: g.reihenfolge });
  };
  const neuerName = name.trim();
  return (
    <li class="verwalten-zeile">
      <label class="feld">
        <span class="unsichtbar">Name von „{g.name}“</span>
        <input class="feld-eingabe" value={name} maxLength={NAME_HOECHSTENS} onInput={(e) => setzeName(e.currentTarget.value)} />
      </label>
      <div class="verwalten-knoepfe">
        {neuerName !== '' && neuerName !== g.name ? (
          <Knopf art="neben" onClick={() => void aendern({ ...eingabe(g), name: neuerName })}>
            Umbenennen
          </Knopf>
        ) : null}
        <Knopf
          art="text"
          onClick={() => void aendern({ ...eingabe(g), definition: JSON.stringify({ ...p.aktuell, geloeschte_zeigen: false }), ansicht: p.ansicht })}
        >
          Überschreiben
        </Knopf>
        <Knopf art="text" symbol="vor" beschriftung={`„${g.name}“ nach oben`} gesperrt={!p.oben} class="verwalten-hoch" onClick={() => p.oben && tausche(p.oben)} />
        <Knopf art="text" symbol="vor" beschriftung={`„${g.name}“ nach unten`} gesperrt={!p.unten} class="verwalten-runter" onClick={() => p.unten && tausche(p.unten)} />
        <Knopf art="gefahr" onClick={() => void aendern({ ...eingabe(g), geloescht: true })}>
          Löschen
        </Knopf>
      </div>
    </li>
  );
}

export function VerwaltenBlatt({ offen, onSchliessen, filter, aktuell, ansicht }: VerwaltenBlattProps) {
  const [fehler, setzeFehler] = useState<string | null>(null);
  return (
    <Blatt offen={offen} titel="Gespeicherte Filter" hoehe="voll" onSchliessen={onSchliessen}>
      {filter.length === 0 ? <p class="nebentext">Es gibt keine gespeicherten Filter.</p> : null}
      <p class="nebentext">„Überschreiben“ setzt den Filter auf den Stand, den du gerade siehst.</p>
      <ul class="verwalten-liste">
        {filter.map((g, i) => (
          <VerwaltenZeile
            key={g.id}
            g={g}
            oben={filter[i - 1] ?? null}
            unten={filter[i + 1] ?? null}
            aktuell={aktuell}
            ansicht={ansicht}
            onFehler={setzeFehler}
          />
        ))}
      </ul>
      {fehler ? (
        <p class="feld-fehler" role="alert">
          {fehler}
        </p>
      ) : null}
    </Blatt>
  );
}
