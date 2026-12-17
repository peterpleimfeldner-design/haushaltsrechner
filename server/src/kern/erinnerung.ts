/**
 * Erinnerung zum Monatsrückblick als Kalendertermin (Teil 1, 1.12). Welle 5, Agent 5C.
 * Wird täglich von `taeglich()` aufgerufen. Wirft nie; Fehler landen in `Meta.erinnerung_fehler`.
 *
 * Ablauf: Schalter prüfen → nur vom Erinnerungstag bis zum 7. des Monats (die Tage danach holen einen
 * ausgefallenen Lauf nach) → Merker `erinnerung_<JJJJ-MM>` in `Meta` und Kennung im Kalender prüfen →
 * unter der Sperre aus dem Sheet rechnen → Termin anlegen, bei einer Ausnahme des Kalenders E-Mail.
 */
import { heuteWien } from '@haushalt/shared/datum';
import type { Pruefstand } from '@haushalt/shared/typen';
import { erinnerungsText, rueckblick, vormonat, type ErinnerungsText } from '@haushalt/shared/zusatz/rueckblick';
import { liesNamen } from './anmelden';
import { einstellungenAus } from './aktionen/einstellungen_speichern';
import { liesEintraege } from './aktionen/eintrag_speichern';
import { erlaubteAdressen } from './sitzung';
import { liesBlatt } from './tabellenzugriff';
import { META, type Tabellen, type Termin, type Umgebung } from './umgebung';

export type ErinnerungsErgebnis =
  | { art: 'aus' }
  | { art: 'nicht_heute' }
  | { art: 'schon_erledigt' }
  | { art: 'nichts_offen' }
  | { art: 'termin'; termin_id: string }
  | { art: 'email' }
  /** Weder Termin noch E-Mail; der nächste Lauf bis zum 7. versucht es wieder. */
  | { art: 'fehler'; text: string };

/** Länge des Termins und Hinweis vorher (Teil 1, 1.12, Schritt 5). */
export const TERMIN_MINUTEN = 15;
export const HINWEIS_MINUTEN = 10;
/** Bis zu diesem Tag des Folgemonats wird ein ausgefallener Lauf nachgeholt. */
export const LETZTER_TAG = 7;

export const merkerSchluessel = (monat: string): string => `erinnerung_${monat}`;
export const kennungFuer = (monat: string): string => `haushaltsrechner=rueckblick-${monat}`;

const wienStunde = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', hour: '2-digit', hourCycle: 'h23' });

/** Zeitpunkt `stunde`:00 in Wien am Kalendertag `datum` (Winter UTC+1, Sommer UTC+2). */
export function terminBeginn(datum: string, stunde: number): Date {
  const [j, m, t] = datum.split('-').map(Number) as [number, number, number];
  for (const versatz of [1, 2]) {
    const kandidat = new Date(Date.UTC(j, m - 1, t, stunde - versatz));
    if (heuteWien(kandidat) === datum && Number(wienStunde.format(kandidat)) === stunde) return kandidat;
  }
  // Die Stunde fällt in die Zeitumstellung (gibt es in Wien nur um 2 Uhr nachts): Winterzeit nehmen.
  return new Date(Date.UTC(j, m - 1, t, stunde - 1));
}

function metaWert(tabellen: Tabellen, schluessel: string): { nr: number; wert: string } | null {
  const zeilen = liesBlatt(tabellen, 'Meta');
  const i = zeilen.findIndex((z) => z['schluessel'] === schluessel);
  return i < 0 ? null : { nr: i + 1, wert: String(zeilen[i]!['wert'] ?? '') };
}

function setzeMeta(tabellen: Tabellen, schluessel: string, wert: string): void {
  const vorhanden = metaWert(tabellen, schluessel);
  if (vorhanden) tabellen.schreibe('Meta', vorhanden.nr, { schluessel, wert });
  else tabellen.haengeAn('Meta', [{ schluessel, wert }]);
  tabellen.spuele();
}

const meldung = (f: unknown): string => (f instanceof Error ? f.message : String(f));

/** Schreibt den Fehler; scheitert auch das, bleibt nur das Protokoll. */
function merkeFehler(umgebung: Umgebung, heute: string, text: string): void {
  try {
    setzeMeta(umgebung.tabellen, META.erinnerung_fehler, `${heute}: ${text}`.slice(0, 500));
  } catch (f) {
    console.error('erinnerung', text, f);
  }
}

/** Sucht den Termin über seine Kennung; ein Fehler beim Suchen zählt als „nicht gefunden“. */
function findeVorhandenen(umgebung: Umgebung, kennung: string): string | null {
  try {
    return umgebung.kalender.findeTermin(kennung);
  } catch {
    return null;
  }
}

/** Rechnet den Text aus dem Sheet (Stand jetzt). */
function berechneText(umgebung: Umgebung, monat: string, heute: string): ErinnerungsText | null {
  const { tabellen } = umgebung;
  const eintraege = liesEintraege(tabellen).map((x) => x.eintrag).filter((e) => e.id !== '');
  const pruefstand = liesBlatt(tabellen, 'Prüfstand').map(
    (z) => ({ person: z['person'], geprueft_bis: String(z['geprueft_bis'] ?? '') }) as Pruefstand,
  );
  const r = rueckblick(eintraege, [], monat, heute);
  return erinnerungsText(monat, r, pruefstand, liesNamen(umgebung), umgebung.eigenschaften.hole('APP_URL') ?? '');
}

function fuehreAus(umgebung: Umgebung, heute: string): ErinnerungsErgebnis {
  const { tabellen, kalender, post } = umgebung;
  const e = einstellungenAus(liesBlatt(tabellen, 'Einstellungen'));
  if (e.funktion_rueckblick !== 'an' || e.erinnerung_kalender !== 'an') return { art: 'aus' };

  const tag = Number(heute.slice(8, 10));
  if (tag < Number(e.erinnerung_tag) || tag > LETZTER_TAG) return { art: 'nicht_heute' };

  const monat = vormonat(heute.slice(0, 7));
  const merker = merkerSchluessel(monat);
  const kennung = kennungFuer(monat);
  if (metaWert(tabellen, merker)) return { art: 'schon_erledigt' };

  return umgebung.sperre.mit((): ErinnerungsErgebnis => {
    // Ein paralleler Lauf kann inzwischen fertig sein.
    if (metaWert(tabellen, merker)) return { art: 'schon_erledigt' };
    const vorhanden = findeVorhandenen(umgebung, kennung);
    if (vorhanden !== null) {
      setzeMeta(tabellen, merker, `termin:${vorhanden}`);
      return { art: 'schon_erledigt' };
    }

    const text = berechneText(umgebung, monat, heute);
    if (text === null) {
      setzeMeta(tabellen, merker, 'nichts_offen');
      return { art: 'nichts_offen' };
    }

    const [a, b] = erlaubteAdressen(umgebung);
    const beginn = terminBeginn(heute, Number(e.erinnerung_uhrzeit));
    const termin: Termin = {
      titel: text.titel,
      beschreibung: text.text,
      beginn,
      ende: new Date(beginn.getTime() + TERMIN_MINUTEN * 60_000),
      gaeste: b === null ? [] : [b],
      einladungen_senden: true,
      erinnerung_minuten: HINWEIS_MINUTEN,
      kennung,
    };
    try {
      const termin_id = kalender.legeTermin(termin);
      setzeMeta(tabellen, merker, `termin:${termin_id}`);
      return { art: 'termin', termin_id };
    } catch (fehlerKalender) {
      const kalenderText = `Kalender: ${meldung(fehlerKalender)}`;
      try {
        post.sende([a, b].filter((x): x is string => x !== null), text.titel, text.text);
      } catch (fehlerPost) {
        const gesamt = `${kalenderText}; E-Mail: ${meldung(fehlerPost)}`;
        merkeFehler(umgebung, heute, gesamt);
        return { art: 'fehler', text: gesamt };
      }
      merkeFehler(umgebung, heute, kalenderText);
      setzeMeta(tabellen, merker, 'email');
      return { art: 'email' };
    }
  });
}

export function fuehreErinnerungAus(umgebung: Umgebung): ErinnerungsErgebnis {
  let heute = '';
  try {
    heute = heuteWien(umgebung.uhr.jetzt());
    return fuehreAus(umgebung, heute);
  } catch (f) {
    const text = meldung(f);
    merkeFehler(umgebung, heute, text);
    return { art: 'fehler', text };
  }
}
