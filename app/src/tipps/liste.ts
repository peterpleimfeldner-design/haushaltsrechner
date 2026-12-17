/** Tipps beim ersten Benutzen als Daten (Teil 3, 3.12). Entwurf der Texte; Schliff mit `klartext` in Phase 4. */
import type { AnkerName } from '../tour/anker';
import type { TippEreignis } from './index';

export interface TippLage {
  /** So oft wurde gerade hintereinander „Löschen“ getippt. */
  loeschenFolge: number;
  /** Zahl der sichtbaren Einträge. */
  anzahlEintraege: number;
}

export interface Tipp {
  id: string;
  ereignis: TippEreignis;
  /** Worauf die Sprechblase zeigt; ohne Anker steht sie frei unten. */
  anker: AnkerName | null;
  text: string;
  /** Feste Lage am Ziel; ohne Angabe nach dem Platz. `oben` hält frei, was unter dem Ziel liegt. */
  lage?: 'oben' | 'unten';
  bedingung?: (lage: TippLage) => boolean;
}

export const TIPPS: readonly Tipp[] = [
  { id: 'komma', ereignis: 'erfassen_offen', anker: 'ziffernblock', text: 'Tippe den Betrag wie am Taschenrechner. Für 10 € reicht „1“ und „0“.' },
  { id: 'teilung-merkt', ereignis: 'kategorie_gewaehlt', anker: 'teilung', lage: 'oben', text: 'Die App merkt sich, wie ihr in dieser Kategorie zuletzt geteilt habt.' },
  { id: 'vorlagen', ereignis: 'schnellvorlagen_sichtbar', anker: 'schnellvorlagen', text: 'Das kaufst du oft. Ein Tipp füllt Händler, Kategorie und Aufteilung aus.' },
  { id: 'vorschlag-gefuellt', ereignis: 'vorschlag_gefuellt', anker: 'haendler', text: 'Die App hat die Werte vom letzten Mal eingesetzt. Du kannst jeden noch ändern.' },
  { id: 'foto', ereignis: 'foto_getippt', anker: 'foto', text: 'Halte den Beleg ganz ins Bild. Die Summe unten muss lesbar sein.' },
  {
    id: 'loeschen-lang',
    ereignis: 'loeschen_getippt',
    anker: 'ziffernblock',
    text: 'Halte die Löschtaste gedrückt, um den ganzen Betrag zu löschen.',
    bedingung: (l) => l.loeschenFolge >= 3,
  },
  {
    id: 'wischen',
    ereignis: 'eintraege_offen',
    anker: null,
    text: 'Wische eine Zeile nach links, um sie zu löschen.',
    bedingung: (l) => l.anzahlEintraege >= 3,
  },
  { id: 'pruefen', ereignis: 'pruefen_offen', anker: 'betrag', text: 'Tippe einen Betrag aus dem Konto ein. Du siehst sofort, ob er schon erfasst ist.' },
  { id: 'geprueft-bis', ereignis: 'nachgetragen', anker: null, text: 'Merke dir mit „bis heute geprüft“, wie weit ihr das Konto durchgegangen seid.' },
  { id: 'abrechnung', ereignis: 'abrechnung_offen', anker: 'ergebnis', text: 'Nach dem Abschließen lassen sich Betrag und Teilung dieser Einträge nicht mehr ändern.' },
  { id: 'filter-stern', ereignis: 'filter_aktiv', anker: 'filter', text: 'Mit dem Stern speicherst du diesen Filter für später.' },
  { id: 'balken', ereignis: 'auswertung_offen', anker: null, text: 'Tippe auf einen Balken oder eine Kategorie, um mehr zu sehen.' },
  { id: 'offline', ereignis: 'offline_band', anker: null, text: 'Du kannst ohne Netz weiter eintragen. Gesendet wird später von selbst.' },
];
