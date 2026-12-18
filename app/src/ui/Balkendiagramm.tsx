/**
 * `Balkendiagramm` (Teil 3, 3.7): senkrechte Balken je Schritt, auf Wunsch mit Vorjahr (gestrichelter
 * Umriss dahinter) und Linien: gleitendes Mittel, Budget (Stufen), Euer Schnitt (gestrichelt),
 * Richtwert (gepunktet). Zustände: gewählter Balken, leerer Schritt, negativer Wert.
 * Farbe: `farbe` färbt alle Säulen (z. B. eine Kategorie), `teile` je Schritt teilt eine Säule in
 * farbige Stücke je Kategorie. Personenfarben bleiben den Personen vorbehalten.
 * Aufbau: Säulen wachsen beim Erscheinen von unten, nur wenn `darfBewegen()`.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { darfBewegen } from './bewegt';
import { DiagrammRahmen, Legende } from './DiagrammRahmen';
import { vorlesbar } from './format';
import { pfeilNavigation } from './tastatur';
import './diagramme-farbig.css';

export interface DiagrammSchritt {
  schluessel: string;
  /** Kurz unter dem Balken, z. B. „Sep“. */
  name: string;
  /** Für Vorleseprogramme und Tabelle, z. B. „September 2026“. */
  langname: string;
  wert_cent: number;
  vorjahr_cent?: number | null;
  /** Farbige Teile der Säule (Summe = `wert_cent`), unten beginnend. Nur bei positiven Werten. */
  teile?: readonly { schluessel: string; farbe: string; wert_cent: number }[];
}

export type LinienArt = 'mittel' | 'budget' | 'schnitt' | 'richtwert';

export interface DiagrammLinie {
  art: LinienArt;
  name: string;
  /** Ein Wert je Schritt; `null` = keine Linie an dieser Stelle. */
  werte_cent: readonly (number | null)[];
}

export interface BalkendiagrammProps {
  titel: string;
  schritte: readonly DiagrammSchritt[];
  mitVorjahr?: boolean;
  linien?: readonly DiagrammLinie[];
  gewaehlt?: string;
  onWahl?: (schluessel: string) => void;
  /** Eine Farbe für alle Säulen, z. B. `var(--kat-1)`. */
  farbe?: string;
  /** Legende der farbigen Teile. */
  farbLegende?: readonly { name: string; farbe: string }[];
}

/** Runde Teilung der Achse: 1, 2 oder 5 mal Zehnerpotenz (in Cent). */
export function achsenSchritt(spanne_cent: number): number {
  if (spanne_cent <= 0) return 100;
  const roh = spanne_cent / 3;
  const potenz = 10 ** Math.floor(Math.log10(roh));
  const f = roh / potenz;
  const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return n * potenz;
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

export function Balkendiagramm({ titel, schritte, mitVorjahr = false, linien = [], gewaehlt, onWahl, farbe, farbLegende = [] }: BalkendiagrammProps) {
  const bewegt = darfBewegen();
  const alle = [
    0,
    ...schritte.map((s) => s.wert_cent),
    ...(mitVorjahr ? schritte.map((s) => s.vorjahr_cent ?? 0) : []),
    ...linien.flatMap((l) => l.werte_cent.map((w) => w ?? 0)),
  ];
  const min = Math.min(...alle);
  const maxRoh = Math.max(...alle);
  const schritt = achsenSchritt(maxRoh - min);
  const max = Math.max(schritt, Math.ceil(maxRoh / schritt) * schritt);
  // Negative Werte (Gutschriften) bekommen nur so viel Platz, wie sie brauchen.
  const unten = min < 0 ? Math.min(min * 1.15, -max * 0.08) : 0;
  const spanne = max - unten;
  const y = (cent: number) => (cent - unten) / spanne; // 0 = unten, 1 = oben
  const null_y = y(0);
  const marken: number[] = [];
  for (let m = 0; m <= max; m += schritt) marken.push(m);
  const n = schritte.length;

  const legende = [
    ...linien.map((l) => ({ art: l.art, name: l.name })),
    ...(mitVorjahr ? [{ art: 'vorjahr', name: 'Vorjahr' }] : []),
  ];
  const farbEintraege = farbLegende.map((f) => ({ art: 'farbe', name: f.name, farbe: f.farbe }));

  const grafik = (
    <div class="balkendiagramm" role="group" aria-label={titel} data-dicht={n >= 10 ? 'ja' : 'nein'}
      data-aufbau={bewegt ? 'ja' : 'nein'}
      data-farbe={farbe ? 'ja' : 'nein'}
      data-gewaehlt={gewaehlt !== undefined && schritte.some((s) => s.schluessel === gewaehlt) ? 'ja' : 'nein'}
      onKeyDown={pfeilNavigation}
      style={{ '--null': pct(null_y), ...(farbe ? { '--balken-farbe': farbe } : {}) }}
    >
      <div class="diagramm-flaeche">
        {marken.map((m) => (
          <span key={m} class="diagramm-marke" style={{ '--y': pct(y(m)) }} aria-hidden="true">
            <span class="diagramm-marke-text">{Math.round(m / 100).toLocaleString('de-DE')}</span>
          </span>
        ))}
        <div class="diagramm-saeulen">
          {schritte.map((s, i) => {
            const zustand = s.wert_cent === 0 ? 'leer' : s.wert_cent < 0 ? 'negativ' : 'normal';
            const von = Math.min(y(0), y(s.wert_cent));
            const hoehe = Math.abs(y(s.wert_cent) - y(0));
            const teile = zustand === 'normal' && s.teile ? s.teile.filter((t) => t.wert_cent > 0) : [];
            const vj = mitVorjahr && s.vorjahr_cent != null && s.vorjahr_cent !== 0 ? s.vorjahr_cent : null;
            return (
              <button
                key={s.schluessel}
                type="button"
                class="diagramm-saeule"
                data-wahl=""
                data-zustand={zustand}
                aria-label={vorlesbar(`${s.langname}: ${zeigeBetrag(s.wert_cent)}`)}
                aria-pressed={gewaehlt === s.schluessel ? 'true' : 'false'}
                onClick={() => onWahl?.(s.schluessel)}
              >
                {vj !== null ? (
                  <span
                    class="diagramm-vorjahr"
                    aria-hidden="true"
                    style={{ '--von': pct(Math.min(y(0), y(vj))), '--hoehe': pct(Math.abs(y(vj) - y(0))) }}
                  />
                ) : null}
                <span
                  class="diagramm-balken"
                  aria-hidden="true"
                  data-geteilt={teile.length > 0 ? 'ja' : undefined}
                  style={{ '--von': pct(von), '--hoehe': pct(hoehe), '--i': String(i) }}
                >
                  {teile.map((t) => (
                    <span key={t.schluessel} class="balken-teil" style={{ background: t.farbe, '--anteil': String(t.wert_cent) }} />
                  ))}
                </span>
                <span class="diagramm-name" aria-hidden="true">
                  {s.name}
                </span>
              </button>
            );
          })}
        </div>
        {linien.length > 0 ? (
          <svg class="diagramm-linien" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {linien.map((l) => (
              <path key={l.art + l.name} class="diagramm-linie" data-art={l.art} d={linienPfad(l, y)} vector-effect="non-scaling-stroke" />
            ))}
          </svg>
        ) : null}
      </div>
    </div>
  );

  const tabelle = (
    <table class="tabelle">
      <caption>{titel}</caption>
      <thead>
        <tr>
          <th scope="col">Zeitraum</th>
          <th scope="col">Betrag</th>
          {mitVorjahr ? <th scope="col">Vorjahr</th> : null}
          {linien.map((l) => (
            <th key={l.art + l.name} scope="col">
              {l.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {schritte.map((s, i) => (
          <tr key={s.schluessel}>
            <th scope="row">{s.langname}</th>
            <td>{zeigeBetrag(s.wert_cent)}</td>
            {mitVorjahr ? <td>{s.vorjahr_cent == null ? '–' : zeigeBetrag(s.vorjahr_cent)}</td> : null}
            {linien.map((l) => {
              const w = l.werte_cent[i];
              return <td key={l.art + l.name}>{w == null ? '–' : zeigeBetrag(w)}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return <DiagrammRahmen titel={titel} grafik={grafik} tabelle={tabelle} legende={<Legende eintraege={[...farbEintraege, ...legende]} />} />;
}

/** Pfad einer Linie in Koordinaten 0…n (waagrecht) und 0…100 (senkrecht, oben 0). */
function linienPfad(l: DiagrammLinie, y: (cent: number) => number): string {
  const teile: string[] = [];
  const hoch = (cent: number) => Math.round((1 - y(cent)) * 10000) / 100;
  if (l.art === 'mittel') {
    // Durch die Mitten der Säulen; Lücken unterbrechen die Linie.
    let offen = false;
    l.werte_cent.forEach((w, i) => {
      if (w == null) {
        offen = false;
        return;
      }
      teile.push(`${offen ? 'L' : 'M'}${i + 0.5} ${hoch(w)}`);
      offen = true;
    });
  } else {
    // Stufen: je Schritt ein waagrechtes Stück, senkrecht verbunden.
    let vorher: number | null = null;
    l.werte_cent.forEach((w, i) => {
      if (w == null) {
        vorher = null;
        return;
      }
      const h = hoch(w);
      teile.push(vorher === null ? `M${i} ${h}` : `L${i} ${h}`);
      teile.push(`L${i + 1} ${h}`);
      vorher = h;
    });
  }
  return teile.join(' ');
}
