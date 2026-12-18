/**
 * Die 16 Schritte der Tour als Daten (Teil 3, 3.11). Entwurf der Texte; Schliff mit `klartext` in Phase 4.
 *
 * - `vorbereiten` bringt die Vorführung in den Zustand des Schritts, auch beim Einstieg mitten in der Tour
 *   („Zeig es mir“). Es läuft, nachdem die Tour den Bildschirm `route` geöffnet hat.
 * - `ausfuehren` ist, was „Weiter“ tut, wenn man den Handgriff nicht selbst gemacht hat.
 * - `handgriff: 'tippen'`: Ein Tipp auf das Ziel führt zum nächsten Schritt.
 *   `handgriff: 'weiter'`: Man darf im Ziel tippen, weiter geht es mit „Weiter“.
 * - `faengtKlick`: Der Tipp auf das Ziel erreicht den Bildschirm nicht; die Tour führt `ausfuehren` aus
 *   (Foto: keine Kamera, sondern der gezeichnete Beispielbon).
 */
import type { Namen, Person } from '@haushalt/shared/typen';
import { aktiveQuelle } from '../zustand/index';
import { ANKER, type AnkerName } from './anker';
import * as b from './buehne';

export interface TourKontext {
  namen: Namen;
  person: Person;
  /** Was in dieser Vorführung schon geschehen ist (`betrag`, `haendler`, `bon`, `duplikat`). */
  merker: Set<string>;
}

export interface Schritt {
  id: string;
  route: string;
  anker: AnkerName | null;
  titel: string;
  text: (k: TourKontext) => string;
  handgriff: 'weiter' | 'tippen';
  /** Feste Lage der Sprechblase am Ziel; ohne Angabe nach dem Platz. `oben` hält frei, was unter dem Ziel erscheint (Vorschläge). */
  lage?: 'oben' | 'unten';
  /** Text des Hauptknopfs, Standard „Weiter“. */
  knopf?: string;
  /** Den Bildschirm neu öffnen, auch wenn er schon offen ist. */
  neuOeffnen?: boolean;
  faengtKlick?: boolean;
  /** Weitere Stellen, an denen man in diesem Schritt tippen darf (CSS-Auswahl). */
  erlaubt?: readonly string[];
  vorbereiten?: (k: TourKontext) => Promise<void>;
  ausfuehren?: (k: TourKontext) => Promise<void>;
}

/** Betrag in Schritt 4. Nicht 23,45 €: Das ist der Beispielbon, und Schritt 8 würde schon warnen (Koordination 2G). */
export const TOUR_BETRAG = '18,60';
/** Betrag in Schritt 12; steht genau einmal offen im Vorführbestand (`PRUEF_BETRAG_CENT`). */
export const TOUR_PRUEFBETRAG = '64,37';
export const TOUR_HAENDLER = 'Billa';

const andere = (p: Person): Person => (p === 'A' ? 'B' : 'A');

async function betragTippen(k: TourKontext): Promise<void> {
  if (await b.tippeBetrag(ANKER.ziffernblock, TOUR_BETRAG)) k.merker.add('betrag');
}

async function haendlerWaehlen(k: TourKontext): Promise<void> {
  await b.gibEin(ANKER.haendler, TOUR_HAENDLER.slice(0, 2));
  const gewaehlt = (await b.warteBis(() => !!document.querySelector('.vorschlagsliste'), 300)) && b.tippeIrgendwo(TOUR_HAENDLER, '.vorschlagsliste');
  if (!gewaehlt) await b.gibEin(ANKER.haendler, TOUR_HAENDLER);
  await b.warte(0);
  k.merker.add('haendler');
}

/** Formular bis zum Speichern füllen, falls man mitten in der Tour einsteigt. */
async function formularFuellen(k: TourKontext, bis: 'betrag' | 'haendler'): Promise<void> {
  if (!k.merker.has('betrag')) await betragTippen(k);
  if (bis === 'haendler' && !k.merker.has('haendler')) await haendlerWaehlen(k);
}

async function bonEinlegen(k: TourKontext): Promise<void> {
  const quelle = aktiveQuelle();
  const heute = quelle?.heute() ?? new Date().toISOString().slice(0, 10);
  const { beispielbonDatei } = await import('../vorfuehrung/index');
  const blob = beispielbonDatei(heute);
  const datei = new File([blob], 'beispielbon.svg', { type: blob.type || 'image/svg+xml' });
  if (!(await b.legeDateiEin(ANKER.foto, datei))) return;
  k.merker.add('bon');
  // Der Bildschirm zeigt „Beleg wird gelesen“ und füllt danach die Felder (Händler zuerst sichtbar).
  const { LESEZEIT_MS } = await import('../vorfuehrung/index');
  await b.warteBis(() => b.feldWert(ANKER.haendler).trim() !== '', LESEZEIT_MS + b.einstellungenBuehne.ankerWarteMs);
}

export const SCHRITTE: readonly Schritt[] = [
  {
    id: 'willkommen',
    route: '/',
    anker: null,
    titel: 'Willkommen',
    // Das Band oben sagt schon, dass die Daten erfunden sind; hier steht, was die Tour zeigt.
    text: () => `In ${SCHRITTE.length} Schritten trägst du eine Ausgabe ein, teilst sie auf und siehst die Abrechnung.`,
    handgriff: 'weiter',
  },
  {
    id: 'saldo',
    route: '/',
    anker: ANKER.saldo,
    titel: 'Bekommst du etwas oder zahlst du?',
    text: () => 'Hier siehst du immer deinen Stand. Der Knoten wandert mit jedem Eintrag zu der Seite, die zahlen muss.',
    handgriff: 'weiter',
  },
  {
    id: 'plus',
    route: '/',
    anker: ANKER.plus,
    titel: 'Einen Beleg eintragen',
    text: () => 'Mit dem Plus trägst du eine Ausgabe ein. Tippe darauf.',
    handgriff: 'tippen',
    ausfuehren: async () => {
      await b.tippe(ANKER.plus);
    },
  },
  {
    id: 'ziffernblock',
    route: '/erfassen',
    anker: ANKER.ziffernblock,
    titel: 'Betrag tippen',
    text: () => 'Tippe den Betrag wie auf einem Taschenrechner: 1, 8, Komma, 6, 0. Für glatte Beträge brauchst du kein Komma.',
    handgriff: 'weiter',
    ausfuehren: betragTippen,
  },
  {
    id: 'haendler',
    route: '/erfassen',
    anker: ANKER.haendler,
    titel: 'Vorschläge',
    lage: 'oben',
    text: () =>
      'Tippe bei „Händler“ die ersten Buchstaben. Die App schlägt vor, was ihr oft eintragt. Wähle „Billa“: Kategorie, Aufteilung und Zahlungsart sind dann schon gesetzt.',
    handgriff: 'weiter',
    erlaubt: ['.vorschlagsliste'],
    vorbereiten: (k) => formularFuellen(k, 'betrag'),
    ausfuehren: async (k) => {
      if (b.feldWert(ANKER.haendler).trim() === '') await haendlerWaehlen(k);
    },
  },
  {
    id: 'teilung',
    route: '/erfassen',
    anker: ANKER.teilung,
    titel: 'Aufteilen',
    text: (k) => `Hier legst du fest, wer welchen Anteil trägt. Tippe auf „⅓ ${k.namen.A}, ⅔ ${k.namen.B}“ und sieh, wie sich der Balken und die Beträge ändern.`,
    handgriff: 'tippen',
    vorbereiten: (k) => formularFuellen(k, 'haendler'),
    ausfuehren: async (k) => {
      await b.tippe(ANKER.teilung, `⅓ ${k.namen.A}, ⅔ ${k.namen.B}`);
    },
  },
  {
    id: 'zahlungsart',
    route: '/erfassen',
    anker: ANKER.zahlungsart,
    titel: 'Bezahlt mit',
    text: () => 'Hast du mit einem Pluxee-Gutschein oder bar bezahlt, wähle es hier. Für die Abrechnung zählt weiter, wer bezahlt hat.',
    handgriff: 'weiter',
    vorbereiten: (k) => formularFuellen(k, 'haendler'),
  },
  {
    id: 'speichern',
    route: '/erfassen',
    anker: ANKER.speichern,
    titel: 'Speichern',
    text: () => 'Tippe auf „Speichern“. Der Eintrag ist sofort da, auch ohne Netz.',
    handgriff: 'tippen',
    vorbereiten: (k) => formularFuellen(k, 'haendler'),
    ausfuehren: async () => {
      await b.tippe(ANKER.speichern);
    },
  },
  {
    id: 'schnellvorlagen',
    route: '/erfassen',
    neuOeffnen: true,
    anker: ANKER.schnellvorlagen,
    titel: 'Noch schneller',
    text: () => 'Was ihr oft kauft, steht oben als Vorlage. Ein Tipp füllt alles aus, du tippst nur noch den Betrag.',
    handgriff: 'weiter',
    vorbereiten: async (k) => {
      // Neues, leeres Blatt: Was vorher getippt war, ist weg.
      k.merker.delete('betrag');
      k.merker.delete('haendler');
      k.merker.delete('bon');
    },
  },
  {
    id: 'foto',
    route: '/erfassen',
    anker: ANKER.foto,
    titel: 'Beleg fotografieren',
    text: () =>
      'Statt zu tippen kannst du den Beleg fotografieren. Die App liest Händler, Betrag und Datum. Was sie nicht sicher lesen konnte, markiert sie mit „Bitte prüfen“.',
    handgriff: 'tippen',
    faengtKlick: true,
    ausfuehren: bonEinlegen,
  },
  {
    id: 'duplikat',
    route: '/erfassen',
    anker: ANKER.duplikat,
    titel: 'Doppelt eingetragen?',
    text: (k) =>
      `Diesen Betrag hat ${k.namen[andere(k.person)]} vor zwei Tagen schon eingetragen. Die App warnt dich, bevor ein Beleg zweimal im Buch steht. Tippe auf „Nicht speichern“.`,
    handgriff: 'tippen',
    vorbereiten: async (k) => {
      if (b.finde(ANKER.duplikat)) return;
      if (!k.merker.has('bon')) {
        await b.oeffneNeu('/erfassen');
        await bonEinlegen(k);
      }
      await b.tippe(ANKER.speichern);
      await b.warteAuf(ANKER.duplikat);
    },
    ausfuehren: async () => {
      await b.tippe(ANKER.duplikat, 'Nicht speichern');
    },
  },
  {
    id: 'betrag',
    route: '/pruefen',
    anker: ANKER.betrag,
    titel: 'Schon erfasst?',
    // Die Ziffern stehen unter dem Betrag: Die Blase muss darüber, sonst kann man nicht selbst tippen.
    lage: 'oben',
    erlaubt: ['.ziffernblock'],
    text: () =>
      'Wenn ihr euer Konto durchgeht: Tippe einen Betrag ein und du siehst sofort, ob er schon erfasst ist. Fehlt er, trägst du ihn mit einem Tipp nach.',
    handgriff: 'weiter',
    ausfuehren: async () => {
      await b.tippeBetrag(ANKER.betrag, TOUR_PRUEFBETRAG);
    },
  },
  {
    id: 'ergebnis',
    route: '/abrechnung',
    anker: ANKER.ergebnis,
    titel: 'Abrechnen',
    text: () => 'Hier steht, wer wem wie viel zahlt. Mit „Abrechnung abschließen“ werden die Einträge erledigt, und ihr beginnt bei null.',
    handgriff: 'weiter',
  },
  {
    id: 'filter',
    route: '/auswertung',
    anker: ANKER.filter,
    titel: 'Wofür geben wir Geld aus?',
    text: () =>
      'Wähle oben den Zeitraum und setze Filter, zum Beispiel nur Lebensmittel oder nur Pluxee. Mit dem Stern speicherst du einen Filter. Darunter siehst du, ob ihr mehr oder weniger ausgebt als zuvor.',
    handgriff: 'weiter',
    ausfuehren: async () => {
      await b.tippe(ANKER.filter, 'Lebensmittel dieses Jahr');
    },
  },
  {
    id: 'themen',
    route: '/mehr/darstellung',
    anker: ANKER.themen,
    titel: 'Aussehen',
    text: () => 'Such dir ein Aussehen aus. Deine Wahl gilt nur für dieses Handy und bleibt nach der Tour.',
    handgriff: 'weiter',
  },
  {
    id: 'hilfe',
    route: '/',
    anker: ANKER.hilfe,
    titel: 'Fertig',
    text: () =>
      'Die Tour ist vorbei. Mit „Weiter umsehen“ bleiben die Beispieldaten, und du probierst alles in Ruhe aus. „Beenden“ im Band oben bringt dich zu euren Daten. Tour und Beispieldaten findest du jederzeit unter dem Fragezeichen.',
    handgriff: 'weiter',
    knopf: 'Eigene Daten',
  },
];

export function schrittIndex(id: string): number {
  return SCHRITTE.findIndex((s) => s.id === id);
}
