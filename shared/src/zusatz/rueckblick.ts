/** Monatsrückblick und Text der Erinnerung (Teil 2, 2.13.3). Welle 5, Agent 5C. */
import { berechneAbrechnung } from '../abrechnung';
import { letzterTagImMonat } from '../datum';
import { runde, zeigeBetrag } from '../geld';
import type { Vergleich } from '../statistik';
import type { Datum, Eintrag, Kategorie, Monat, Namen, Pruefstand } from '../typen';

export interface Auffaelligkeit {
  art: 'kategorie_hoch' | 'groesster_eintrag';
  kategorie_id?: string;
  eintrag_id?: string;
  mehr_cent?: number;
}

export interface Rueckblick {
  monat: Monat;
  summe_cent: number;
  anzahl: number;
  vormonat: Vergleich | null;
  groesste_kategorie: { kategorie_id: string; summe_cent: number } | null;
  /** Höchstens 3. */
  auffaellig: Auffaelligkeit[];
  /** Alle noch nicht abgerechneten Einträge (ohne Datumsgrenze). */
  offen: { anzahl: number; saldo_cent: number };
}

export interface ErinnerungsText {
  titel: string;
  text: string;
  link: string;
}

/** Schwellen für `kategorie_hoch` und den größten Eintrag (Teil 2, 2.13.3). */
export const HOCH_MINDESTENS_CENT = 2000;
export const GROSSER_EINTRAG_CENT = 10000;

const MONATSNAMEN = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
] as const;

/** `2026-11` → „November“. */
export function monatsName(monat: Monat): string {
  return MONATSNAMEN[Number(monat.slice(5, 7)) - 1] ?? monat;
}

/** Monat plus `n` Monate (auch negativ). */
export function plusMonate(monat: Monat, n: number): Monat {
  const index = Number(monat.slice(0, 4)) * 12 + Number(monat.slice(5, 7)) - 1 + n;
  const jahr = Math.floor(index / 12);
  return `${String(jahr).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function vormonat(monat: Monat): Monat {
  return plusMonate(monat, -1);
}

function monatsZeitraum(monat: Monat): { von: Datum; bis: Datum } {
  const tag = letzterTagImMonat(Number(monat.slice(0, 4)), Number(monat.slice(5, 7)));
  return { von: `${monat}-01`, bis: `${monat}-${String(tag).padStart(2, '0')}` };
}

function summenJeKategorie(liste: readonly Eintrag[]): Map<string, number> {
  const summen = new Map<string, number>();
  for (const e of liste) summen.set(e.kategorie_id, (summen.get(e.kategorie_id) ?? 0) + e.betrag_cent);
  return summen;
}

const vorKleiner = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Rückblick auf `monat`. Grundmenge: nicht gelöschte Einträge, offen und abgerechnet, Gutschriften negativ.
 * `heute` ist der Stichtag für `offen` (alle noch nicht abgerechneten Einträge bis heute).
 * `kategorien` wird nicht gebraucht: Auch Einträge einer inzwischen ausgeblendeten Kategorie zählen.
 */
export function rueckblick(eintraege: readonly Eintrag[], _kategorien: readonly Kategorie[], monat: Monat, heute: Datum): Rueckblick {
  const nachMonat = new Map<Monat, Eintrag[]>();
  for (const e of eintraege) {
    if (e.geloescht) continue;
    const m = e.datum.slice(0, 7);
    const liste = nachMonat.get(m);
    if (liste) liste.push(e);
    else nachMonat.set(m, [e]);
  }
  const imMonat = nachMonat.get(monat) ?? [];
  const summe_cent = imMonat.reduce((s, e) => s + e.betrag_cent, 0);

  // Vergleich mit dem Vormonat wie in 2.10.3: null, wenn dort kein einziger Eintrag liegt.
  const vm = vormonat(monat);
  const imVormonat = nachMonat.get(vm) ?? [];
  let vergleich: Vergleich | null = null;
  if (imVormonat.length > 0) {
    const vsumme = imVormonat.reduce((s, e) => s + e.betrag_cent, 0);
    const veraenderung = summe_cent - vsumme;
    vergleich = {
      zeitraum: monatsZeitraum(vm),
      summe_cent: vsumme,
      veraenderung_cent: veraenderung,
      veraenderung_promille: vsumme > 0 ? runde(veraenderung * 1000, vsumme) : null,
    };
  }

  const summen = summenJeKategorie(imMonat);
  const kategorienSortiert = [...summen.entries()].sort((a, b) => b[1] - a[1] || vorKleiner(a[0], b[0]));
  const erste = kategorienSortiert[0];
  const groesste_kategorie = erste ? { kategorie_id: erste[0], summe_cent: erste[1] } : null;

  // kategorie_hoch: Summe im Monat ≥ Mittel der drei Monate davor × 1,3 und ≥ Mittel + 20,00 €.
  // Ohne ganze Zahlen zu verlassen: Mittel = drei / 3, also summe × 30 ≥ drei × 13 und summe × 3 − drei ≥ 6000.
  const davor = [plusMonate(monat, -1), plusMonate(monat, -2), plusMonate(monat, -3)].flatMap((m) => nachMonat.get(m) ?? []);
  const summenDavor = summenJeKategorie(davor);
  const hoch: Auffaelligkeit[] = [];
  for (const [kategorie_id, summe] of summen) {
    const drei = summenDavor.get(kategorie_id) ?? 0;
    if (drei <= 0) continue; // ohne Vorgeschichte kein „mehr als sonst“
    if (summe * 30 < drei * 13) continue;
    if (summe * 3 - drei < HOCH_MINDESTENS_CENT * 3) continue;
    hoch.push({ art: 'kategorie_hoch', kategorie_id, mehr_cent: summe - runde(drei, 3) });
  }
  hoch.sort((a, b) => b.mehr_cent! - a.mehr_cent! || vorKleiner(a.kategorie_id!, b.kategorie_id!));

  const auffaellig = [...hoch];
  const groesster = [...imMonat].sort((a, b) => b.betrag_cent - a.betrag_cent || vorKleiner(a.datum, b.datum) || vorKleiner(a.id, b.id))[0];
  if (groesster && groesster.betrag_cent >= GROSSER_EINTRAG_CENT) auffaellig.push({ art: 'groesster_eintrag', eintrag_id: groesster.id });

  let offen = { anzahl: 0, saldo_cent: 0 };
  try {
    const zahlen = berechneAbrechnung(eintraege, heute);
    offen = { anzahl: zahlen.anzahl, saldo_cent: zahlen.saldo_cent };
  } catch {
    // Datenfehler im Bestand: Der Rückblick bleibt lesbar, der Saldo fehlt.
  }

  return {
    monat,
    summe_cent,
    anzahl: imMonat.length,
    vormonat: vergleich,
    groesste_kategorie,
    auffaellig: auffaellig.slice(0, 3),
    offen,
  };
}

/** „20.11.“, bei einem anderen Jahr als `jahr` „31.12.2025“, ohne Datum „noch nie“. */
function geprueftText(bis: string, jahr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bis)) return 'noch nie';
  const kurz = `${bis.slice(8, 10)}.${bis.slice(5, 7)}.`;
  return bis.slice(0, 4) === jahr ? kurz : `${kurz}${bis.slice(0, 4)}`;
}

/** Satz zum Saldo mit Richtung: > 0 heißt B schuldet A. */
export function saldoSatz(saldo_cent: number, namen: Namen): string {
  if (saldo_cent > 0) return `${namen.B} schuldet ${namen.A} ${zeigeBetrag(saldo_cent)}.`;
  if (saldo_cent < 0) return `${namen.A} schuldet ${namen.B} ${zeigeBetrag(-saldo_cent)}.`;
  return 'Ihr seid quitt.';
}

/** „Konto geprüft bis: Peter 20.11., Sabine 31.10.“ */
export function geprueftSatz(pruefstand: readonly Pruefstand[], namen: Namen, monat: Monat): string {
  const jahr = monat.slice(0, 4);
  const bis = (p: 'A' | 'B') => geprueftText(pruefstand.find((z) => z.person === p)?.geprueft_bis ?? '', jahr);
  const b = bis('B');
  return `Konto geprüft bis: ${namen.A} ${bis('A')}, ${namen.B} ${b}${b.endsWith('.') ? '' : '.'}`;
}

export const AUFFORDERUNG = 'Bitte geht eure Konten ab diesem Datum durch, tragt fehlende Belege nach und schließt dann ab.';

/** Adresse des Rückblicks in der App, ohne einen schon vorhandenen Anker. */
export function rueckblickLink(app_url: string, monat: Monat): string {
  const raute = app_url.indexOf('#');
  let basis = raute >= 0 ? app_url.slice(0, raute) : app_url;
  if (basis !== '' && !basis.endsWith('/')) basis += '/';
  return `${basis}#/rueckblick/${monat}`;
}

/**
 * Titel und Beschreibung des Kalendertermins. Die Teile stehen in fester Reihenfolge und sind durch eine
 * Leerzeile getrennt: Saldo mit Richtung, Ausgaben des Monats, „Konto geprüft bis“, Aufforderung, Link.
 * `null`, wenn `offen.anzahl = 0`.
 */
export function erinnerungsText(
  monat: Monat,
  rueckblick: Rueckblick,
  pruefstand: readonly Pruefstand[],
  namen: Namen,
  app_url: string,
): ErinnerungsText | null {
  if (rueckblick.offen.anzahl === 0) return null;
  const name = monatsName(monat);
  const link = rueckblickLink(app_url, monat);
  const ausgaben =
    rueckblick.anzahl === 0
      ? `Im ${name} habt ihr keine Ausgaben eingetragen.`
      : `Im ${name} habt ihr ${zeigeBetrag(rueckblick.summe_cent)} ausgegeben (${rueckblick.anzahl} ${rueckblick.anzahl === 1 ? 'Eintrag' : 'Einträge'}).`;
  const teile = [saldoSatz(rueckblick.offen.saldo_cent, namen), ausgaben, geprueftSatz(pruefstand, namen, monat), AUFFORDERUNG, link];
  return { titel: `Haushaltsrechner: ${name} abschließen?`, text: teile.join('\n\n'), link };
}
