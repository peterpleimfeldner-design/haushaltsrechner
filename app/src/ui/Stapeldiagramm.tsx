/**
 * `Stapeldiagramm` (Teil 3, 3.7): gestapelte Balken je Schritt in den Tonstufen `--stufe-1` … `-5`
 * (größte Gruppe unten und am dunkelsten, „Übrige“ oben und am hellsten), 2 px Lücke zwischen den
 * Teilen, Legende mit Namen und Summen darunter. Gewählter Teil: die anderen treten zurück.
 * Tabelle als Ersatz. Mit `farbe` je Gruppe (z. B. Farbe der Kategorie) statt der Tonstufen;
 * Säulen wachsen beim Erscheinen, nur wenn `darfBewegen()`.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { darfBewegen } from './bewegt';
import { DiagrammRahmen } from './DiagrammRahmen';
import { vorlesbar } from './format';
import { pfeilNavigation } from './tastatur';
import './diagramme-farbig.css';

export interface StapelSpalte {
  schluessel: string;
  name: string;
  langname: string;
}

export interface StapelGruppe {
  /** `uebrige` = die Sammelgruppe (hellste Stufe, oben). */
  schluessel: string;
  name: string;
  /** Ein Wert je Spalte. */
  werte_cent: readonly number[];
  /** CSS-Farbe der Gruppe; fehlt = Tonstufe. */
  farbe?: string;
}

export interface StapeldiagrammProps {
  titel: string;
  spalten: readonly StapelSpalte[];
  /** Größte zuerst; „Übrige“ zuletzt. */
  gruppen: readonly StapelGruppe[];
  gewaehlt?: string;
  onWahl?: (schluessel: string) => void;
}

export const UEBRIGE = 'uebrige';

/** Tonstufe einer Gruppe: der Reihe nach 1 … 5, „Übrige“ immer 5. */
export function stufeFuer(gruppe: StapelGruppe, index: number): number {
  return gruppe.schluessel === UEBRIGE ? 5 : Math.min(index + 1, 5);
}

const summe = (werte: readonly number[]) => werte.reduce((s, w) => s + w, 0);

export function Stapeldiagramm({ titel, spalten, gruppen, gewaehlt, onWahl }: StapeldiagrammProps) {
  const spaltenSummen = spalten.map((_, i) => summe(gruppen.map((g) => Math.max(0, g.werte_cent[i] ?? 0))));
  const max = Math.max(1, ...spaltenSummen);

  const grafik = (
    <div class="stapeldiagramm" data-gewaehlt={gewaehlt} data-aufbau={darfBewegen() ? 'ja' : 'nein'} aria-hidden="true">
      {spalten.map((s, i) => (
        <div
          key={s.schluessel}
          class="stapel-spalte"
          style={{ '--hoehe': `${Math.round(((spaltenSummen[i] ?? 0) / max) * 1000) / 10}%`, '--i': String(i) }}
        >
          <span class="stapel-summe">{Math.round((spaltenSummen[i] ?? 0) / 100).toLocaleString('de-DE')}</span>
          <div class="stapel-saeule">
            {gruppen.map((g, gi) => {
              const w = Math.max(0, g.werte_cent[i] ?? 0);
              if (w === 0) return null;
              return (
                <span
                  key={g.schluessel}
                  class="stapel-teil"
                  data-stufe={String(stufeFuer(g, gi))}
                  data-farbig={g.farbe ? 'ja' : undefined}
                  data-zurueck={gewaehlt !== undefined && gewaehlt !== g.schluessel ? 'ja' : undefined}
                  style={{ '--anteil': String(w), ...(g.farbe ? { '--teil-farbe': g.farbe } : {}) }}
                />
              );
            })}
          </div>
          <span class="stapel-name">{s.name}</span>
        </div>
      ))}
    </div>
  );

  const legende = (
    <ul class="legende legende-stapel" aria-label="Legende" onKeyDown={pfeilNavigation}>
      {gruppen.map((g, gi) => (
        <li key={g.schluessel}>
          <button
            type="button"
            class="legende-knopf"
            data-wahl=""
            aria-pressed={gewaehlt === g.schluessel ? 'true' : 'false'}
            aria-label={vorlesbar(`${g.name}: ${zeigeBetrag(summe(g.werte_cent))}`)}
            onClick={() => onWahl?.(g.schluessel)}
          >
            <span
              class="legende-muster"
              data-stufe={String(stufeFuer(g, gi))}
              data-farbig={g.farbe ? 'ja' : undefined}
              style={g.farbe ? { '--teil-farbe': g.farbe } : undefined}
              aria-hidden="true"
            />
            <span class="legende-name">{g.name}</span>
            <span class="legende-betrag">{zeigeBetrag(summe(g.werte_cent))}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const tabelle = (
    <table class="tabelle">
      <caption>{titel}</caption>
      <thead>
        <tr>
          <th scope="col">Gruppe</th>
          {spalten.map((s) => (
            <th key={s.schluessel} scope="col">
              {s.langname}
            </th>
          ))}
          <th scope="col">Summe</th>
        </tr>
      </thead>
      <tbody>
        {gruppen.map((g) => (
          <tr key={g.schluessel}>
            <th scope="row">{g.name}</th>
            {spalten.map((s, i) => (
              <td key={s.schluessel}>{zeigeBetrag(g.werte_cent[i] ?? 0)}</td>
            ))}
            <td>{zeigeBetrag(summe(g.werte_cent))}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Summe</th>
          {spalten.map((s, i) => (
            <td key={s.schluessel}>{zeigeBetrag(summe(gruppen.map((g) => g.werte_cent[i] ?? 0)))}</td>
          ))}
          <td>{zeigeBetrag(summe(gruppen.map((g) => summe(g.werte_cent))))}</td>
        </tr>
      </tfoot>
    </table>
  );

  return <DiagrammRahmen titel={titel} grafik={grafik} tabelle={tabelle} legende={legende} />;
}
