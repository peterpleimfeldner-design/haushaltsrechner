/**
 * `Band` (Teil 3, 3.7): schmale Zeile unter dem Titel für Dauerzustände: offline, wartet auf Senden,
 * neue Version, Vorführung (in `--warnung-fl`, mit „Beenden“). Texte aus Teil 3, 3.8 gibt die Seite herein.
 */
import { Symbol } from './Symbol';

export type BandArt = 'offline' | 'wartet' | 'version' | 'vorfuehrung';

export interface BandProps {
  art: BandArt;
  text: string;
  aktion?: { text: string; onClick: () => void };
}

const SYMBOL: Record<BandArt, string> = { offline: 'offline', wartet: 'wolke_aus', version: 'neu_laden', vorfuehrung: 'info' };

export function Band({ art, text, aktion }: BandProps) {
  return (
    <div class="band" role="status" data-art={art}>
      <Symbol name={SYMBOL[art]} groesse={18} />
      <span class="band-text">{text}</span>
      {aktion ? (
        <button type="button" class="band-aktion" onClick={aktion.onClick}>
          {aktion.text}
        </button>
      ) : null}
    </div>
  );
}
