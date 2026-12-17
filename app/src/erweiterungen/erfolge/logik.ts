/**
 * Logik der Erfolge in der App (eigener Bündelteil, erst bei eingeschaltetem Schalter geladen). Welle 5, Agent 5D.
 *
 * - Karte „Neues Abzeichen: …“ auf der Startseite, je Zeile im Blatt `Abzeichen` einmal je Gerät
 *   (Merker `zusatz.abzeichen_gemeldet`).
 * - `pruefeFehlende()`: Zeigt die eigene Rechnung (`abzeichen()` aus `shared`) ein erreichtes Abzeichen ohne
 *   Zeile, ruft die App `abzeichen_pruefen`. Der Server rechnet selbst nach und legt die Zeilen an.
 *   Für denselben Stand nur einmal; nie in der Vorführung.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { heuteWien } from '@haushalt/shared/datum';
import { abzeichen } from '@haushalt/shared/zusatz/erfolge';
import { istVorfuehrung } from '../../daten/sperre';
import { aendereEinstellungen, leseEinstellungen } from '../../einstellungen/index';
import { pruefeAbzeichen } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import type { Karte } from '../index';
import { meldeSatz } from './texte';

/** Kalendertag der aktiven Quelle (Vorführung und Tests stellen ihn fest), sonst heute in Wien. */
export function heute(): string {
  return z.quelle.value?.heute() ?? heuteWien(new Date());
}

/** Bestand aus den Signalen des Zustands. */
export function bestandJetzt(): Bestand {
  return {
    eintraege: z.eintraege.value,
    kategorien: z.kategorien.value,
    zahlungsarten: z.zahlungsarten.value,
    filter: z.alleFilter.value,
    abrechnungen: z.abrechnungen.value,
    pruefstand: z.pruefstand.value,
    wiederkehrend: z.wiederkehrend.value,
    einstellungen: z.gemeinsameEinstellungen.value,
    budgets: z.budgets.value,
    anlaesse: z.anlaesse.value,
    abzeichen: z.abzeichen.value,
    wuensche: z.wuensche.value,
    namen: z.namen.value,
    person: z.person.value,
  };
}

/** So viele gemeldete Zeilen merkt sich das Gerät (zehn Abzeichen, je zwei Zeilen, reichen mehrfach). */
const HOECHSTENS_GEMERKT = 60;

export function markiereGemeldet(ids: readonly string[]): void {
  const alt = leseEinstellungen().zusatz.abzeichen_gemeldet;
  const neu = ids.filter((id) => !alt.includes(id));
  if (neu.length === 0) return;
  aendereEinstellungen((e) => ({ ...e, zusatz: { ...e.zusatz, abzeichen_gemeldet: [...e.zusatz.abzeichen_gemeldet, ...neu].slice(-HOECHSTENS_GEMERKT) } }));
}

/** Karte für das jüngste noch nicht gemeldete Abzeichen; Wegtippen meldet alle vorhandenen als gesehen. */
export function abzeichenKarte(bestand: Bestand, _heute: string): Karte | null {
  const gemeldet = leseEinstellungen().zusatz.abzeichen_gemeldet;
  const neu = bestand.abzeichen.filter((r) => !gemeldet.includes(r.id));
  if (neu.length === 0) return null;
  const juengste = [...neu].sort((x, y) => (x.erreicht_am < y.erreicht_am ? 1 : x.erreicht_am > y.erreicht_am ? -1 : x.id < y.id ? -1 : 1))[0]!;
  const ids = bestand.abzeichen.map((r) => r.id);
  return {
    id: `erfolge-${juengste.id}`,
    text: meldeSatz(juengste.abzeichen_id, juengste.empfaenger, juengste.team, bestand.person, bestand.namen),
    symbol: 'stern',
    pfad: '/erfolge',
    weg: () => markiereGemeldet(ids),
  };
}

let letzterStand = '';
let laeuft = false;

/** Ruft `abzeichen_pruefen`, wenn ein erreichtes Abzeichen noch keine Zeile hat. Liefert, ob gerufen wurde. */
export async function pruefeFehlende(): Promise<boolean> {
  if (istVorfuehrung() || !z.aktiveQuelle() || !z.geladen.value || laeuft) return false;
  const b = bestandJetzt();
  if (b.einstellungen.funktion_erfolge !== 'an') return false;
  const vorhanden = new Set(b.abzeichen.map((r) => r.id));
  const fehlend = abzeichen(b, heute())
    .map((a) => `${a.abzeichen_id}-${a.empfaenger}`)
    .filter((id) => !vorhanden.has(id))
    .sort();
  if (fehlend.length === 0) return false;
  const stand = fehlend.join(',');
  if (stand === letzterStand) return false;
  letzterStand = stand;
  laeuft = true;
  try {
    await pruefeAbzeichen();
  } finally {
    laeuft = false;
  }
  return true;
}

/** Andockstelle der Startseite: Karte liefern und nebenbei fehlende Abzeichen prüfen lassen. */
export function startKarte(bestand: Bestand, tag: string): Karte | null {
  queueMicrotask(() => void pruefeFehlende());
  return abzeichenKarte(bestand, tag);
}
