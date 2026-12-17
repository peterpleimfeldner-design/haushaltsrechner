/** Vorbelegung je Kategorie, häufige Kategorien und Zahlungsarten (Teil 2, 2.7). Welle 1, Agent 1B. */
import { tageZwischen } from './datum';
import { ZAHLUNGSART_KONTO, type Datum, type Eintrag, type Kategorie, type TeilArt, type Zahlungsart } from './typen';

export interface TeilungVorbelegung {
  teil_art: TeilArt;
  teil_a: number;
  teil_b: number;
}

/** Zeitfenster für „häufig“ in Tagen, beide Grenzen eingeschlossen (heute = 0). */
const FENSTER_TAGE = 90;

/** Teilung des zuletzt erfassten Eintrags der Kategorie (ohne Korrekturen); fester Betrag oder keiner → `V 1:1`. */
export function vorbelegungFuerKategorie(eintraege: readonly Eintrag[], kategorie_id: string): TeilungVorbelegung {
  let letzter: Eintrag | undefined;
  for (const e of eintraege) {
    if (e.geloescht || e.quelle === 'korrektur' || e.kategorie_id !== kategorie_id) continue;
    if (!letzter || e.erfasst_am > letzter.erfasst_am) letzter = e;
  }
  if (!letzter || letzter.teil_art === 'B') return { teil_art: 'V', teil_a: 1, teil_b: 1 };
  return { teil_art: 'V', teil_a: letzter.teil_a, teil_b: letzter.teil_b };
}

/**
 * Zählt je Schlüssel die Einträge der letzten 90 Tage. Wie bei den Vorschlägen zählen nur
 * nicht gelöschte Einträge von Hand, per Foto oder als Nachtrag; Einträge in der Zukunft
 * gelten als heute.
 */
function zaehleLetzte90Tage(eintraege: readonly Eintrag[], heute: Datum, schluessel: (e: Eintrag) => string): Map<string, number> {
  const anzahl = new Map<string, number>();
  for (const e of eintraege) {
    if (e.geloescht || e.quelle === 'wiederkehrend' || e.quelle === 'korrektur') continue;
    if (tageZwischen(e.datum, heute) > FENSTER_TAGE) continue;
    const s = schluessel(e);
    anzahl.set(s, (anzahl.get(s) ?? 0) + 1);
  }
  return anzahl;
}

function nachHaeufigkeit<T extends { id: string; reihenfolge: number }>(liste: readonly T[], anzahl: Map<string, number>): T[] {
  return [...liste].sort(
    (a, b) =>
      (anzahl.get(b.id) ?? 0) - (anzahl.get(a.id) ?? 0) ||
      a.reihenfolge - b.reihenfolge ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** Aktive Kategorien nach Zahl der Einträge der letzten 90 Tage, bei Gleichstand nach `reihenfolge`. */
export function haeufigeKategorien(eintraege: readonly Eintrag[], kategorien: readonly Kategorie[], heute: Datum): Kategorie[] {
  const anzahl = zaehleLetzte90Tage(eintraege, heute, (e) => e.kategorie_id);
  return nachHaeufigkeit(
    kategorien.filter((k) => k.aktiv),
    anzahl,
  );
}

/** Aktive Zahlungsarten; `konto` zuerst, dann nach Zahl der letzten 90 Tage, dann `reihenfolge`. */
export function haeufigeZahlungsarten(eintraege: readonly Eintrag[], zahlungsarten: readonly Zahlungsart[], heute: Datum): Zahlungsart[] {
  const anzahl = zaehleLetzte90Tage(eintraege, heute, (e) => e.zahlungsart_id);
  const aktiv = zahlungsarten.filter((z) => z.aktiv);
  const konto = aktiv.filter((z) => z.id === ZAHLUNGSART_KONTO);
  return [...konto, ...nachHaeufigkeit(aktiv.filter((z) => z.id !== ZAHLUNGSART_KONTO), anzahl)];
}
