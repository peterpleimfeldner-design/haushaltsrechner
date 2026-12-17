/**
 * Rechnung der Seiten „Anlässe“ und „Anlass“ (Teil 3, 3.13): Anlässe aus dem Blatt und aus dem Text der
 * Einträge zusammengeführt (Vergleich über `normalisiere`), Summe, Kategorien, Personen, Zahlungsarten.
 * Gelöschte Einträge zählen nicht; gelöschte Anlässe werden übergangen (ihr Text an Einträgen bleibt sichtbar).
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { leererFilter } from '@haushalt/shared/filter';
import type { Anlass, Eintrag, Filter } from '@haushalt/shared/typen';
import { normalisiere } from '@haushalt/shared/vorschlaege';

export interface AnlassZeile {
  /** `normalisiere(name)`. */
  schluessel: string;
  /** Name aus dem Blatt, sonst die Schreibweise am jüngsten Eintrag. */
  name: string;
  /** Zeile im Blatt `Anlässe`, `null` = nur als Text an Einträgen. */
  anlass: Anlass | null;
  /** Pfad-Parameter der Seite: ID der Zeile oder der Name. */
  param: string;
  summe_cent: number;
  anzahl: number;
  /** Zeitraum aus dem Blatt; fehlt er, der Zeitraum der Einträge. Leer, wenn beides fehlt. */
  von: string;
  bis: string;
  /** Erstes und letztes Datum der Einträge. */
  erstes: string;
  letztes: string;
  abgeschlossen: boolean;
}

export interface BetragsZeile {
  schluessel: string;
  name: string;
  betrag_cent: number;
}

export interface AnlassDetail extends AnlassZeile {
  eintraege: Eintrag[];
  kategorien: BetragsZeile[];
  zahlungsarten: BetragsZeile[];
  bezahlt: { a: number; b: number };
  getragen: { a: number; b: number };
}

function zeileFuer(schluessel: string, name: string, anlass: Anlass | null, eintraege: readonly Eintrag[]): AnlassZeile {
  const daten = eintraege.map((e) => e.datum).sort();
  const erstes = daten[0] ?? '';
  const letztes = daten[daten.length - 1] ?? '';
  return {
    schluessel,
    name,
    anlass,
    param: anlass ? anlass.id : name,
    summe_cent: eintraege.reduce((s, e) => s + e.betrag_cent, 0),
    anzahl: eintraege.length,
    von: anlass?.von_datum || (anlass?.bis_datum ? '' : erstes),
    bis: anlass?.bis_datum || (anlass?.von_datum ? '' : letztes),
    erstes,
    letztes,
    abgeschlossen: anlass?.abgeschlossen ?? false,
  };
}

/** Einträge je Anlass (nicht gelöscht, mit Anlass), nach Schlüssel. */
function eintraegeJeAnlass(eintraege: readonly Eintrag[]): Map<string, Eintrag[]> {
  const m = new Map<string, Eintrag[]>();
  for (const e of eintraege) {
    if (e.geloescht || e.anlass.trim() === '') continue;
    const k = normalisiere(e.anlass);
    const liste = m.get(k);
    if (liste) liste.push(e);
    else m.set(k, [e]);
  }
  return m;
}

/** Schreibweise am jüngsten Eintrag (Datum, dann Erfassungszeit). */
function juengsteSchreibweise(liste: readonly Eintrag[]): string {
  let beste = liste[0]!;
  for (const e of liste) if (e.datum > beste.datum || (e.datum === beste.datum && e.erfasst_am > beste.erfasst_am)) beste = e;
  return beste.anlass.trim();
}

/** Alle Anlässe für die Übersicht: jüngste zuerst (Ende des Zeitraums), dann nach Name. */
export function anlassListe(bestand: Pick<Bestand, 'eintraege' | 'anlaesse'>): AnlassZeile[] {
  const jeAnlass = eintraegeJeAnlass(bestand.eintraege);
  const zeilen: AnlassZeile[] = [];
  const gesehen = new Set<string>();
  for (const a of bestand.anlaesse) {
    if (a.geloescht) continue;
    const k = normalisiere(a.name);
    if (gesehen.has(k)) continue;
    gesehen.add(k);
    zeilen.push(zeileFuer(k, a.name, a, jeAnlass.get(k) ?? []));
  }
  for (const [k, liste] of jeAnlass) {
    if (gesehen.has(k)) continue;
    zeilen.push(zeileFuer(k, juengsteSchreibweise(liste), null, liste));
  }
  const ende = (z: AnlassZeile) => z.bis || z.letztes || z.von;
  return zeilen.sort((x, y) => ende(y).localeCompare(ende(x)) || x.name.localeCompare(y.name, 'de'));
}

function summiere(eintraege: readonly Eintrag[], schluessel: (e: Eintrag) => string, name: (k: string) => string): BetragsZeile[] {
  const m = new Map<string, number>();
  for (const e of eintraege) m.set(schluessel(e), (m.get(schluessel(e)) ?? 0) + e.betrag_cent);
  return [...m]
    .map(([k, betrag_cent]) => ({ schluessel: k, name: name(k), betrag_cent }))
    .sort((x, y) => y.betrag_cent - x.betrag_cent || x.name.localeCompare(y.name, 'de'));
}

/** Ein Anlass über den Pfad-Parameter (ID der Zeile oder Name); `null`, wenn es ihn nicht gibt. */
export function anlassDetail(bestand: Bestand, param: string): AnlassDetail | null {
  const liste = anlassListe(bestand);
  const zeile = liste.find((z) => z.anlass?.id === param) ?? liste.find((z) => z.schluessel === normalisiere(param));
  if (!zeile) return null;
  const eintraege = bestand.eintraege
    .filter((e) => !e.geloescht && e.anlass.trim() !== '' && normalisiere(e.anlass) === zeile.schluessel)
    .sort((x, y) => y.datum.localeCompare(x.datum) || y.erfasst_am.localeCompare(x.erfasst_am));
  const kategorie = (id: string) => bestand.kategorien.find((k) => k.id === id)?.name ?? 'Ohne Kategorie';
  const zahlungsart = (id: string) => bestand.zahlungsarten.find((z) => z.id === id)?.name ?? 'Konto/Karte';
  const bezahlt = { a: 0, b: 0 };
  const getragen = { a: 0, b: 0 };
  for (const e of eintraege) {
    if (e.bezahlt_von === 'A') bezahlt.a += e.betrag_cent;
    else bezahlt.b += e.betrag_cent;
    getragen.a += e.anteil_a_cent;
    getragen.b += e.anteil_b_cent;
  }
  return {
    ...zeile,
    eintraege,
    kategorien: summiere(eintraege, (e) => e.kategorie_id, kategorie),
    zahlungsarten: summiere(eintraege, (e) => e.zahlungsart_id || 'konto', zahlungsart),
    bezahlt,
    getragen,
  };
}

/** Filter der Auswertung für diesen Anlass: Zeitraum der Einträge (sonst alles), nur dieser Anlass. */
export function auswertungsFilter(z: Pick<AnlassZeile, 'name' | 'erstes' | 'letztes'>): Filter {
  const zeitraum = z.erstes && z.letztes ? { art: 'bereich' as const, von: z.erstes, bis: z.letztes } : { art: 'relativ' as const, was: 'alles' as const };
  return { ...leererFilter(zeitraum), anlaesse: [z.name] };
}

/** `Anlass_urlaub_karnten_2026.csv` (ohne Umlaute und Sonderzeichen). */
export function dateinameAnlass(name: string): string {
  const teil = normalisiere(name).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `Anlass_${teil || 'ohne_Namen'}.csv`;
}

/** Zeitraum als Text: „01.08. bis 15.08.2026“, „ab 01.08.2026“, „bis 15.08.2026“ oder leer. */
export function zeitraumText(von: string, bis: string): string {
  const voll = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
  const kurz = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
  if (von && bis) return von === bis ? voll(von) : `${von.slice(0, 4) === bis.slice(0, 4) ? kurz(von) : voll(von)} bis ${voll(bis)}`;
  if (von) return `ab ${voll(von)}`;
  if (bis) return `bis ${voll(bis)}`;
  return '';
}

/** „4 Einträge“, „1 Eintrag“. */
export function anzahlText(n: number): string {
  return n === 1 ? '1 Eintrag' : `${n} Einträge`;
}

/** „01.08. bis 15.08.2026, 4 Einträge, abgeschlossen“ */
export function nebenText(z: Pick<AnlassZeile, 'von' | 'bis' | 'anzahl' | 'abgeschlossen'>): string {
  return [zeitraumText(z.von, z.bis), anzahlText(z.anzahl), z.abgeschlossen ? 'abgeschlossen' : ''].filter(Boolean).join(', ');
}
