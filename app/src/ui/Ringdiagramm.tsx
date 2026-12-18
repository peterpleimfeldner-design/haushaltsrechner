/**
 * `Ringdiagramm`: Anteile als farbiger Ring, Summe in der Mitte, darunter die Legende mit Farbe,
 * Name, Betrag und Anteil. Beim Erscheinen füllt sich der Ring im Uhrzeigersinn und die Summe zählt
 * hoch; ohne Bewegung steht sofort der Endzustand da. Tabelle als Ersatz (Teil 3, 3.6).
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { useEffect, useState } from 'preact/hooks';
import { darfBewegen, zaehle } from './bewegt';
import { DiagrammRahmen } from './DiagrammRahmen';
import { vorlesbar } from './format';
import './diagramme-farbig.css';

export interface RingTeil {
  schluessel: string;
  name: string;
  betrag_cent: number;
  /** CSS-Farbe, z. B. `var(--kat-1)`. */
  farbe: string;
  /** Antippen in der Legende; fehlt bei Sammelgruppen wie „Übrige“. */
  onClick?: () => void;
  /** Sammelgruppe: steht in der Tabelle unter dem Strich. */
  sammel?: boolean;
}

export interface RingdiagrammProps {
  titel: string;
  /** Kopf der ersten Tabellenspalte, z. B. „Kategorie“. */
  spalte: string;
  teile: readonly RingTeil[];
  /** Klein unter der Summe in der Mitte, z. B. „gesamt“. */
  mitte?: string;
}

/** Gesamtdauer des Füllens in ms. */
const DAUER = 900;
/** Lücke zwischen zwei Teilen in Prozent des Umfangs. */
const LUECKE = 0.8;

/** Anteil in ganzen Prozent; unter 1 % als „< 1 %“. */
export function anteilText(teil: number, ganzes: number): string {
  if (ganzes <= 0 || teil <= 0) return '0\u00a0%';
  const p = (teil / ganzes) * 100;
  return p < 1 ? '<\u00a01\u00a0%' : `${Math.round(p)}\u00a0%`;
}

/** Bögen des Rings in Prozent des Umfangs: Beginn und Länge je Teil (nur positive Beträge). */
export function ringBoegen(betraege: readonly number[]): { start: number; laenge: number }[] {
  const positiv = betraege.map((b) => Math.max(0, b));
  const summe = positiv.reduce((s, b) => s + b, 0);
  let start = 0;
  return positiv.map((b) => {
    const laenge = summe === 0 ? 0 : (b / summe) * 100;
    const bogen = { start, laenge };
    start += laenge;
    return bogen;
  });
}

export function Ringdiagramm({ titel, spalte, teile, mitte = 'gesamt' }: RingdiagrammProps) {
  const summe = teile.reduce((s, t) => s + Math.max(0, t.betrag_cent), 0);
  const bewegt = darfBewegen();
  const [angezeigt, setzeAngezeigt] = useState(bewegt ? 0 : summe);

  useEffect(() => {
    let laeuft = true;
    const abbrechen = zaehle(0, summe, (w) => laeuft && setzeAngezeigt(w), DAUER);
    return () => {
      laeuft = false;
      abbrechen();
    };
  }, [summe]);

  const boegen = ringBoegen(teile.map((t) => t.betrag_cent));
  const sichtbar = boegen.filter((b) => b.laenge > 0).length;
  const luecke = sichtbar > 1 ? LUECKE : 0;

  const grafik = (
    <div class="ringdiagramm" data-aufbau={bewegt ? 'ja' : 'nein'}>
      <div class="ring-bild">
        <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
          <circle class="ring-spur" cx="100" cy="100" r="78" />
          {teile.map((t, i) => {
            const b = boegen[i]!;
            if (b.laenge <= 0) return null;
            const laenge = Math.max(0.3, b.laenge - luecke);
            return (
              <circle
                key={t.schluessel}
                class="ring-teil"
                cx="100"
                cy="100"
                r="78"
                pathLength={100}
                transform="rotate(-90 100 100)"
                style={{
                  stroke: t.farbe,
                  strokeDasharray: `${laenge} ${100 - laenge}`,
                  strokeDashoffset: String(-b.start),
                  '--verzug': `${Math.round((b.start / 100) * DAUER)}ms`,
                  '--dauer': `${Math.max(60, Math.round((b.laenge / 100) * DAUER))}ms`,
                }}
              />
            );
          })}
        </svg>
        <div class="ring-mitte" aria-hidden="true">
          <span class="ring-summe">{zeigeBetrag(angezeigt)}</span>
          <span class="ring-unter">{mitte}</span>
        </div>
      </div>
      <ul class="ring-legende" aria-label={titel}>
        {teile.map((t) => {
          const inhalt = (
            <>
              <span class="farbpunkt" style={{ background: t.farbe }} aria-hidden="true" />
              <span class="ring-name">{t.name}</span>
              <span class="ring-betrag">{zeigeBetrag(t.betrag_cent)}</span>
              <span class="ring-anteil">{anteilText(t.betrag_cent, summe)}</span>
            </>
          );
          return (
            <li key={t.schluessel}>
              {t.onClick ? (
                <button
                  type="button"
                  class="ring-zeile"
                  aria-label={vorlesbar(`${t.name}: ${zeigeBetrag(t.betrag_cent)}, ${anteilText(t.betrag_cent, summe)}`)}
                  onClick={t.onClick}
                >
                  {inhalt}
                </button>
              ) : (
                <div class="ring-zeile">{inhalt}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );

  const haupt = teile.filter((t) => !t.sammel);
  const sammel = teile.filter((t) => t.sammel);
  const tabelle = (
    <table class="tabelle">
      <caption>{titel}</caption>
      <thead>
        <tr>
          <th scope="col">{spalte}</th>
          <th scope="col">Betrag</th>
        </tr>
      </thead>
      <tbody>
        {haupt.map((t) => (
          <tr key={t.schluessel}>
            <th scope="row">{t.name}</th>
            <td>{zeigeBetrag(t.betrag_cent)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        {sammel.map((t) => (
          <tr key={t.schluessel}>
            <th scope="row">{t.name}</th>
            <td>{zeigeBetrag(t.betrag_cent)}</td>
          </tr>
        ))}
        <tr>
          <th scope="row">Summe</th>
          <td>{zeigeBetrag(teile.reduce((s, t) => s + t.betrag_cent, 0))}</td>
        </tr>
      </tfoot>
    </table>
  );

  return <DiagrammRahmen titel={titel} grafik={grafik} tabelle={tabelle} />;
}
