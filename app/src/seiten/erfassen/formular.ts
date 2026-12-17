/**
 * Logik des Erfassen-Blatts (Teil 3, B2; Teil 2, 2.7 „Wer füllt welches Feld“). Reine Funktionen ohne Oberfläche,
 * damit sich die Reihenfolge der Quellen ohne Seite prüfen lässt.
 *
 * Grundregel: Was der Nutzer selbst getippt oder gewählt hat („angefasst“), überschreibt keine Quelle.
 * Felder, die eine Quelle gefüllt hat, stehen in `gefuellt` (die Seite lässt sie einmal kurz aufleuchten).
 */
import { berechneAnteile } from '@haushalt/shared/aufteilung';
import type { BelegVorschlag, FeldFehler } from '@haushalt/shared/api';
import { betragAusEingabe, eingabeAusBetrag } from '@haushalt/shared/geld';
import { pruefeEintrag } from '@haushalt/shared/validierung';
import {
  ZAHLUNGSART_KONTO,
  type Datum,
  type Eintrag,
  type EintragEingabe,
  type Kategorie,
  type Person,
  type Quelle,
  type TeilArt,
  type Vorbelegung,
  type Zahlungsart,
} from '@haushalt/shared/typen';

/** Felder, die sich „angefasst“ merken. */
export type Feld = 'betrag' | 'kategorie' | 'teilung' | 'zahlungsart' | 'datum' | 'haendler' | 'notiz' | 'anlass' | 'bezahlt_von';

/** Stand des Formulars. Der Betrag steht als Tastentext (`tippeBetrag`), immer ohne Vorzeichen. */
export interface Formular {
  id: string;
  betrag_text: string;
  gutschrift: boolean;
  datum: Datum;
  haendler: string;
  kategorie_id: string;
  bezahlt_von: Person;
  teil_art: TeilArt;
  teil_a: number;
  teil_b: number;
  zahlungsart_id: string;
  anlass: string;
  notiz: string;
  beleg_datei_id: string;
  quelle: Quelle;
  kein_duplikat: boolean;
  angefasst: Feld[];
  gefuellt: Feld[];
  /** Felder, die die Belegauslesung als unsicher meldet; verschwinden, sobald man das Feld antippt. */
  unsicher: Feld[];
}

export function neuesFormular(id: string, person: Person, heute: Datum): Formular {
  return {
    id,
    betrag_text: '',
    gutschrift: false,
    datum: heute,
    haendler: '',
    kategorie_id: '',
    bezahlt_von: person,
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: ZAHLUNGSART_KONTO,
    anlass: '',
    notiz: '',
    beleg_datei_id: '',
    quelle: 'hand',
    kein_duplikat: false,
    angefasst: [],
    gefuellt: [],
    unsicher: [],
  };
}

/** Formular mit den Werten eines bestehenden Eintrags (B3a); alle Felder gelten als angefasst. */
export function formularAusEintrag(e: Eintrag): Formular {
  return {
    id: e.id,
    betrag_text: eingabeAusBetrag(Math.abs(e.betrag_cent)),
    gutschrift: e.betrag_cent < 0,
    datum: e.datum,
    haendler: e.haendler,
    kategorie_id: e.kategorie_id,
    bezahlt_von: e.bezahlt_von,
    teil_art: e.teil_art,
    teil_a: e.teil_a,
    teil_b: e.teil_b,
    zahlungsart_id: e.zahlungsart_id || ZAHLUNGSART_KONTO,
    anlass: e.anlass,
    notiz: e.notiz,
    beleg_datei_id: e.beleg_datei_id,
    quelle: e.quelle,
    kein_duplikat: e.kein_duplikat,
    angefasst: ['betrag', 'kategorie', 'teilung', 'zahlungsart', 'datum', 'haendler', 'notiz', 'anlass', 'bezahlt_von'],
    gefuellt: [],
    unsicher: [],
  };
}

export function betragCent(f: Formular): number {
  const c = betragAusEingabe(f.betrag_text);
  return f.gutschrift ? -c : c;
}

/** „Speichern“ ist frei, sobald Betrag ≠ 0 und eine Kategorie gewählt ist. */
export function kannSpeichern(f: Formular): boolean {
  return betragAusEingabe(f.betrag_text) !== 0 && f.kategorie_id !== '';
}

/** Anteile für den Teilungsbalken; ohne Betrag 1 Cent als Rechengröße, damit der Balken das Verhältnis zeigt. */
export function anteileFuer(f: Formular): { a: number; b: number } {
  const c = Math.abs(betragCent(f));
  if (f.teil_art === 'B') {
    if (f.teil_a + f.teil_b === c && c > 0) return { a: f.teil_a, b: f.teil_b };
    return { a: 0, b: 0 };
  }
  if (c === 0) return { a: f.teil_a, b: f.teil_b };
  try {
    return berechneAnteile(c, f.bezahlt_von, f.teil_art, f.teil_a, f.teil_b);
  } catch {
    return { a: 0, b: 0 };
  }
}

export function alsEingabe(f: Formular): EintragEingabe {
  const betrag = betragCent(f);
  // Ein fester Betrag passt nach einer Änderung des Betrags nicht mehr: dann im Verhältnis der alten Anteile.
  let { teil_art, teil_a, teil_b } = f;
  if (teil_art === 'B' && teil_a + teil_b !== Math.abs(betrag)) {
    teil_art = 'V';
    if (teil_a + teil_b === 0) {
      teil_a = 1;
      teil_b = 1;
    }
  }
  return {
    id: f.id,
    datum: f.datum,
    betrag_cent: betrag,
    haendler: f.haendler.trim(),
    kategorie_id: f.kategorie_id,
    bezahlt_von: f.bezahlt_von,
    teil_art,
    teil_a,
    teil_b,
    zahlungsart_id: f.zahlungsart_id || ZAHLUNGSART_KONTO,
    anlass: f.anlass.trim(),
    notiz: f.notiz.trim(),
    beleg_datei_id: f.beleg_datei_id,
    quelle: f.quelle,
    kein_duplikat: f.kein_duplikat,
  };
}

export function fasseAn(f: Formular, ...felder: Feld[]): Formular {
  const angefasst = [...new Set([...f.angefasst, ...felder])];
  return {
    ...f,
    angefasst,
    unsicher: f.unsicher.filter((x) => !felder.includes(x)),
    gefuellt: f.gefuellt.filter((x) => !felder.includes(x)),
  };
}

const istAngefasst = (f: Formular, feld: Feld) => f.angefasst.includes(feld);

/**
 * Vorbelegung aus Schnellvorlage oder Händler-Vorschlag (Regel 2): füllt nicht angefasste Felder;
 * den Betrag nur, wenn das Betragsfeld leer ist. „Bezahlt von“ bleibt immer.
 */
export function wendeVorbelegungAn(f: Formular, v: Vorbelegung): Formular {
  const neu: Formular = { ...f };
  const gefuellt: Feld[] = [];
  if (v.kategorie_id && !istAngefasst(f, 'kategorie')) {
    neu.kategorie_id = v.kategorie_id;
    gefuellt.push('kategorie');
  }
  if (v.teil_art && v.teil_a !== null && v.teil_b !== null && !istAngefasst(f, 'teilung')) {
    neu.teil_art = v.teil_art;
    neu.teil_a = v.teil_a;
    neu.teil_b = v.teil_b;
    gefuellt.push('teilung');
  }
  if (v.zahlungsart_id && !istAngefasst(f, 'zahlungsart')) {
    neu.zahlungsart_id = v.zahlungsart_id;
    gefuellt.push('zahlungsart');
  }
  if (v.betrag_cent !== null && v.betrag_cent > 0 && f.betrag_text === '' && !istAngefasst(f, 'betrag')) {
    neu.betrag_text = eingabeAusBetrag(v.betrag_cent);
    gefuellt.push('betrag');
  }
  neu.gefuellt = [...new Set([...f.gefuellt, ...gefuellt])];
  return neu;
}

const FELD_AUS_BELEG: Record<BelegVorschlag['unsicher'][number], Feld> = {
  haendler: 'haendler',
  datum: 'datum',
  betrag_cent: 'betrag',
  kategorie_id: 'kategorie',
};

/**
 * Ergebnis der Belegauslesung (Regel 3). `gewohnheit` = `vorbelegungFuerHaendler` des gelesenen Händlers und
 * `gewohnheitAnzahl` die Zahl seiner Einträge: Ab 2 Einträgen schlägt die Gewohnheit die Kategorie der KI.
 * Teilung und Zahlungsart kommen aus der Gewohnheit, der Betrag immer vom Beleg.
 */
export function wendeBelegAn(
  f: Formular,
  v: BelegVorschlag,
  gewohnheit: Vorbelegung | null,
  gewohnheitAnzahl: number,
  heute: Datum,
): Formular {
  const neu: Formular = { ...f };
  const gefuellt: Feld[] = [];
  if (v.haendler && !istAngefasst(f, 'haendler') && f.haendler === '') {
    neu.haendler = v.haendler;
    gefuellt.push('haendler');
  }
  if (v.datum && v.datum <= heute && !istAngefasst(f, 'datum')) {
    neu.datum = v.datum;
    gefuellt.push('datum');
  }
  if (v.betrag_cent !== undefined && v.betrag_cent !== 0 && !istAngefasst(f, 'betrag')) {
    neu.betrag_text = eingabeAusBetrag(Math.abs(v.betrag_cent));
    neu.gutschrift = v.betrag_cent < 0;
    gefuellt.push('betrag');
  }
  const kategorieAusGewohnheit = gewohnheit?.kategorie_id && gewohnheitAnzahl >= 2 ? gewohnheit.kategorie_id : null;
  const kategorie = kategorieAusGewohnheit ?? v.kategorie_id ?? gewohnheit?.kategorie_id ?? null;
  if (kategorie && !istAngefasst(f, 'kategorie')) {
    neu.kategorie_id = kategorie;
    gefuellt.push('kategorie');
  }
  if (gewohnheit?.teil_art && gewohnheit.teil_a !== null && gewohnheit.teil_b !== null && !istAngefasst(f, 'teilung')) {
    neu.teil_art = gewohnheit.teil_art;
    neu.teil_a = gewohnheit.teil_a;
    neu.teil_b = gewohnheit.teil_b;
    gefuellt.push('teilung');
  }
  if (gewohnheit?.zahlungsart_id && !istAngefasst(f, 'zahlungsart')) {
    neu.zahlungsart_id = gewohnheit.zahlungsart_id;
    gefuellt.push('zahlungsart');
  }
  // Unsicher markiert wird nur, was die Auslesung tatsächlich eingesetzt hat.
  const unsicher = v.unsicher.map((u) => FELD_AUS_BELEG[u]).filter((x) => gefuellt.includes(x) && !(x === 'kategorie' && kategorieAusGewohnheit));
  neu.gefuellt = [...new Set([...f.gefuellt, ...gefuellt])];
  neu.unsicher = [...new Set([...f.unsicher, ...unsicher])];
  neu.quelle = f.quelle === 'hand' ? 'foto' : f.quelle;
  return neu;
}

/** Kategorie ohne Händler (Regel 4): Teilung aus der Kategorie, solange sie nicht von Hand geändert wurde. */
export function waehleKategorie(f: Formular, kategorie_id: string, teilung: { teil_art: TeilArt; teil_a: number; teil_b: number }): Formular {
  const neu = fasseAn({ ...f, kategorie_id }, 'kategorie');
  if (istAngefasst(f, 'teilung')) return neu;
  return { ...neu, ...teilung };
}

// ───────────── Prüfung ─────────────

const TEXTE: Record<string, string> = {
  'datum:kein_datum': 'Bitte wähle ein Datum.',
  'datum:zukunft': 'Das Datum liegt in der Zukunft.',
  'datum:zu_alt': 'Das Datum liegt vor dem Jahr 2000.',
  'betrag_cent:zu_gross': 'Der Betrag ist zu groß. Höchstens 99.999,99 € sind möglich.',
  'kategorie_id:unbekannt': 'Diese Kategorie ist abgeschaltet. Bitte wähle eine andere.',
  'zahlungsart_id:unbekannt': 'Diese Zahlungsart ist abgeschaltet. Bitte wähle eine andere.',
  'haendler:zu_lang': 'Der Händler darf höchstens 80 Zeichen haben.',
  'notiz:zu_lang': 'Die Notiz darf höchstens 200 Zeichen haben.',
  'anlass:zu_lang': 'Der Anlass darf höchstens 40 Zeichen haben.',
  'teilung:teilung': 'Die Teilung geht nicht auf.',
  'teilung:teilung_summe': 'Die Anteile ergeben zusammen nicht den Betrag.',
};

/** Fehlertexte je Feld (nur die, die man mit gültigem Betrag und Kategorie noch haben kann). */
export function fehlerTexte(fehler: readonly FeldFehler[]): Partial<Record<string, string>> {
  const aus: Partial<Record<string, string>> = {};
  for (const f of fehler) {
    const text = TEXTE[`${f.feld}:${f.grund}`];
    if (text && !aus[f.feld]) aus[f.feld] = text;
  }
  return aus;
}

/** Prüft wie der Server; `neu` beim Anlegen (koordination.md: `pruefeEintrag(..., { neu: true })`). */
export function pruefeFormular(
  f: Formular,
  kategorien: readonly Kategorie[],
  zahlungsarten: readonly Zahlungsart[],
  heute: Datum,
  neu: boolean,
): FeldFehler[] {
  if (!kannSpeichern(f)) return [];
  return pruefeEintrag(alsEingabe(f), kategorien, zahlungsarten, heute, { neu });
}

/** Wurde etwas eingegeben, das beim Abbrechen verloren ginge? (Rückfrage nur bei Betrag oder Foto.) */
export function hatWertvolles(f: Formular): boolean {
  return f.betrag_text !== '' || f.beleg_datei_id !== '';
}
