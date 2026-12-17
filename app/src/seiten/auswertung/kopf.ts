/**
 * Rechnungen und Texte des Kopfs der Auswertung (Teil 3, B6 und 3.8). Rein, ohne Zustand.
 * Welle 3, Agent 3D.
 */
import { zeigeDatum } from '@haushalt/shared/datum';
import { istLeer, leererFilter, loeseZeitraum, pruefeFilter, vorjahr } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { kennzahlen, trend, type Kennzahlen, type Trend, type Vergleich } from '@haushalt/shared/statistik';
import type { Datum, Eintrag, Filter, Kategorie, Namen, RelativerZeitraum, Zahlungsart, Zeitraum, ZeitraumWahl } from '@haushalt/shared/typen';

export type ZeitraumArt = 'monat' | 'quartal' | 'jahr' | 'eigen';

const MONATSNAMEN = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export const RELATIV_NAME: Record<RelativerZeitraum, string> = {
  dieser_monat: 'Dieser Monat',
  letzter_monat: 'Letzter Monat',
  dieses_quartal: 'Dieses Quartal',
  letztes_quartal: 'Letztes Quartal',
  dieses_jahr: 'Dieses Jahr',
  letztes_jahr: 'Letztes Jahr',
  letzte_3_monate: 'Letzte 3 Monate',
  letzte_12_monate: 'Letzte 12 Monate',
  alles: 'Alles',
};

/** Erster Start der Auswertung: dieser Monat (B6). */
export function startFilter(): Filter {
  return leererFilter({ art: 'relativ', was: 'dieser_monat' });
}

// ───────────────────────── Zeitraum ─────────────────────────

function bereichText(z: Zeitraum): string {
  if (z.von === z.bis) return zeigeDatum(z.von);
  const von = zeigeDatum(z.von);
  const bis = zeigeDatum(z.bis);
  return z.von.slice(0, 4) === z.bis.slice(0, 4) ? `${von.slice(0, 6)} bis ${bis}` : `${von} bis ${bis}`;
}

/** „November 2026“, „3. Quartal 2026“, „2026“, „Dieser Monat“, „01.06. bis 30.11.2026“. */
export function zeitraumName(wahl: ZeitraumWahl): string {
  switch (wahl.art) {
    case 'monat':
      return `${MONATSNAMEN[wahl.monat - 1]} ${wahl.jahr}`;
    case 'quartal':
      return `${wahl.quartal}. Quartal ${wahl.jahr}`;
    case 'jahr':
      return String(wahl.jahr);
    case 'bereich':
      return bereichText(loeseZeitraum(wahl, wahl.bis));
    case 'relativ':
      return RELATIV_NAME[wahl.was];
  }
}

/** Welcher Chip der Art leuchtet. */
export function artVon(wahl: ZeitraumWahl): ZeitraumArt {
  if (wahl.art === 'monat' || wahl.art === 'quartal' || wahl.art === 'jahr') return wahl.art;
  if (wahl.art === 'relativ') {
    if (wahl.was === 'dieser_monat' || wahl.was === 'letzter_monat') return 'monat';
    if (wahl.was === 'dieses_quartal' || wahl.was === 'letztes_quartal') return 'quartal';
    if (wahl.was === 'dieses_jahr' || wahl.was === 'letztes_jahr') return 'jahr';
  }
  return 'eigen';
}

function zerlege(d: Datum): { jahr: number; monat: number } {
  return { jahr: Number(d.slice(0, 4)), monat: Number(d.slice(5, 7)) };
}

/** Monat, Quartal oder Jahr, in dem `datum` liegt. */
function absolutAn(art: 'monat' | 'quartal' | 'jahr', datum: Datum): ZeitraumWahl {
  const { jahr, monat } = zerlege(datum);
  if (art === 'monat') return { art: 'monat', jahr, monat };
  if (art === 'quartal') return { art: 'quartal', jahr, quartal: (Math.floor((monat - 1) / 3) + 1) as 1 | 2 | 3 | 4 };
  return { art: 'jahr', jahr };
}

/**
 * Wechsel der Art: Monat, Quartal oder Jahr, in dem der bisherige Zeitraum endet (höchstens heute).
 * `eigen` macht aus dem bisherigen Zeitraum einen Bereich.
 */
export function wechsleArt(wahl: ZeitraumWahl, art: ZeitraumArt, heute: Datum, fruehestes?: Datum): ZeitraumWahl {
  const z = loeseZeitraum(wahl, heute, fruehestes);
  if (art === 'eigen') return { art: 'bereich', von: z.von, bis: z.bis };
  return absolutAn(art, z.bis < heute ? z.bis : heute);
}

/** Blättert Monat, Quartal oder Jahr um `schritt` (±1). Eigene Bereiche blättern nicht. */
export function blaettere(wahl: ZeitraumWahl, schritt: 1 | -1, heute: Datum): ZeitraumWahl {
  const art = artVon(wahl);
  if (art === 'eigen') return wahl;
  const basis = wahl.art === 'relativ' ? absolutAn(art, loeseZeitraum(wahl, heute).von) : wahl;
  if (basis.art === 'monat') {
    const i = basis.jahr * 12 + basis.monat - 1 + schritt;
    return { art: 'monat', jahr: Math.floor(i / 12), monat: (i % 12) + 1 };
  }
  if (basis.art === 'quartal') {
    const i = basis.jahr * 4 + basis.quartal - 1 + schritt;
    return { art: 'quartal', jahr: Math.floor(i / 4), quartal: ((i % 4) + 1) as 1 | 2 | 3 | 4 };
  }
  if (basis.art === 'jahr') return { art: 'jahr', jahr: basis.jahr + schritt };
  return wahl;
}

/** Nach vorn höchstens bis zum laufenden Zeitraum. */
export function vorGesperrt(wahl: ZeitraumWahl, heute: Datum): boolean {
  if (artVon(wahl) === 'eigen') return true;
  return loeseZeitraum(blaettere(wahl, 1, heute), heute).von > heute;
}

export function zurueckGesperrt(wahl: ZeitraumWahl): boolean {
  return artVon(wahl) === 'eigen';
}

// ───────────────────────── Kennzahlen, Vergleich, Trend ─────────────────────────

/** Bezug des Vergleichs mit der Vorperiode, z. B. „im Quartal davor“. */
export function bezugVorperiode(wahl: ZeitraumWahl): string {
  const art = artVon(wahl);
  if (art === 'monat') return 'im Monat davor';
  if (art === 'quartal') return 'im Quartal davor';
  if (art === 'jahr') return 'im Jahr davor';
  if (wahl.art === 'relativ' && wahl.was === 'letzte_3_monate') return 'in den 3 Monaten davor';
  if (wahl.art === 'relativ' && wahl.was === 'letzte_12_monate') return 'in den 12 Monaten davor';
  return 'im Zeitraum davor';
}

/** „im selben Zeitraum 2025“. */
export function bezugVorjahr(z: Zeitraum): string {
  const vj = vorjahr(z);
  return vj.von.slice(0, 4) === vj.bis.slice(0, 4) ? `im selben Zeitraum ${vj.von.slice(0, 4)}` : 'im selben Zeitraum ein Jahr davor';
}

export const KEIN_VERGLEICH = 'Für diesen Zeitraum gibt es noch keine Einträge zum Vergleichen.';
/** Nur ein Vergleich fehlt: Der Satz nennt, welcher, sonst widerspräche er der Zeile darüber. */
export const KEIN_VORJAHR = 'Aus demselben Zeitraum im Vorjahr gibt es keine Einträge zum Vergleichen.';
export const KEINE_VORPERIODE = 'Aus dem Zeitraum davor gibt es keine Einträge zum Vergleichen.';
export const KEIN_TREND = 'Für eine Aussage zum Trend braucht es Einträge aus sechs vollen Monaten.';

export function trendSatz(t: Trend | null): string {
  if (!t) return KEIN_TREND;
  const neu = zeigeBetrag(t.mittel_neu_cent);
  if (t.richtung === 'gleich') return `Eure Ausgaben sind zuletzt etwa gleich geblieben: im Schnitt ${neu} im Monat.`;
  return `Ihr gebt zuletzt ${t.richtung} aus: im Schnitt ${neu} im Monat, davor ${zeigeBetrag(t.mittel_alt_cent)}.`;
}

/** „394,77 € im Monat, 58 Einträge“. */
export function nebenzeile(k: Kennzahlen): string {
  const eintraege = k.anzahl === 1 ? '1 Eintrag' : `${k.anzahl} Einträge`;
  return k.monate > 1 ? `${zeigeBetrag(k.durchschnitt_je_monat_cent)} im Monat, ${eintraege}` : eintraege;
}

export interface VergleichsZeile {
  /** `null` = kein Vergleich möglich. */
  vergleich: Vergleich | null;
  bezug: string;
}

export interface KopfZahlen {
  kennzahlen: Kennzahlen;
  /** Vorperiode und, wenn sie sich unterscheidet, Vorjahr. */
  vergleiche: VergleichsZeile[];
  /** Satz „kein Vergleich“ (einmal), wenn ein Vergleich fehlt. */
  keinVergleich: boolean;
  /** Der Satz dazu, sonst `null`. */
  keinVergleichSatz: string | null;
  trend: Trend | null;
}

export function kopfZahlen(eintraege: readonly Eintrag[], filter: Filter, heute: Datum): KopfZahlen {
  const f: Filter = { ...filter, geloeschte_zeigen: false };
  const k = kennzahlen(eintraege, f, heute);
  const zeilen: VergleichsZeile[] = [];
  const vp = k.vorperiode;
  const vj = k.vorjahr;
  if (vp) zeilen.push({ vergleich: vp, bezug: bezugVorperiode(filter.zeitraum) });
  // Beim Jahr sind Vorperiode und Vorjahr derselbe Zeitraum: eine Zeile genügt.
  const gleich = vp && vj && vp.zeitraum.von === vj.zeitraum.von && vp.zeitraum.bis === vj.zeitraum.bis;
  if (vj && !gleich) zeilen.push({ vergleich: vj, bezug: bezugVorjahr(k.zeitraum) });
  const satz = vp && vj ? null : vp ? KEIN_VORJAHR : vj ? KEINE_VORPERIODE : KEIN_VERGLEICH;
  return { kennzahlen: k, vergleiche: zeilen, keinVergleich: !vp || !vj, keinVergleichSatz: satz, trend: trend(eintraege, f, heute) };
}

// ───────────────────────── Filterleiste ─────────────────────────

export interface Kriterium {
  /** Feld des Filters; `betrag` steht für von und bis. */
  schluessel: string;
  text: string;
}

interface Stamm {
  kategorien: readonly Kategorie[];
  zahlungsarten: readonly Zahlungsart[];
  namen: Namen;
}

function namenListe(liste: readonly { id: string; name: string; aktiv: boolean }[], ids: readonly string[]): string {
  return ids
    .map((id) => {
      const x = liste.find((k) => k.id === id);
      if (!x) return id;
      return x.aktiv ? x.name : `${x.name} (abgeschaltet)`;
    })
    .join(', ');
}

/** Aktive Kriterien als Chips der `FilterLeiste`. */
export function kriterienVon(f: Filter, s: Stamm): Kriterium[] {
  const k: Kriterium[] = [];
  if (f.kategorien.length) k.push({ schluessel: 'kategorien', text: namenListe(s.kategorien, f.kategorien) });
  if (f.bezahlt_von) k.push({ schluessel: 'bezahlt_von', text: `bezahlt von ${s.namen[f.bezahlt_von]}` });
  if (f.zahlungsarten.length) k.push({ schluessel: 'zahlungsarten', text: namenListe(s.zahlungsarten, f.zahlungsarten) });
  if (f.haendler.length) k.push({ schluessel: 'haendler', text: f.haendler.map((h) => (h.trim() ? h : 'ohne Händler')).join(', ') });
  if (f.anlaesse.length) k.push({ schluessel: 'anlaesse', text: f.anlaesse.map((a) => (a.trim() ? a : 'ohne Anlass')).join(', ') });
  if (f.text.trim()) k.push({ schluessel: 'text', text: `„${f.text.trim()}“` });
  if (f.status !== 'alle') k.push({ schluessel: 'status', text: f.status === 'offen' ? 'nur offene' : 'nur abgerechnete' });
  const von = f.betrag_von_cent;
  const bis = f.betrag_bis_cent;
  if (von !== null || bis !== null) {
    const text = von !== null && bis !== null ? `${zeigeBetrag(von)} bis ${zeigeBetrag(bis)}` : von !== null ? `ab ${zeigeBetrag(von)}` : `bis ${zeigeBetrag(bis!)}`;
    k.push({ schluessel: 'betrag', text });
  }
  if (f.erfasst_von) k.push({ schluessel: 'erfasst_von', text: `erfasst von ${s.namen[f.erfasst_von]}` });
  if (f.nur_mit_foto) k.push({ schluessel: 'nur_mit_foto', text: 'mit Foto' });
  return k;
}

/** Nimmt ein Kriterium aus dem Filter. */
export function ohneKriterium(f: Filter, schluessel: string): Filter {
  const leer = leererFilter(f.zeitraum);
  if (schluessel === 'betrag') return { ...f, betrag_von_cent: null, betrag_bis_cent: null };
  if (schluessel in leer) return { ...f, [schluessel]: (leer as unknown as Record<string, unknown>)[schluessel] } as Filter;
  return f;
}

/** Alle Kriterien weg, der Zeitraum bleibt. */
export function zurueckgesetzt(f: Filter): Filter {
  return leererFilter(f.zeitraum);
}

export function hatKriterien(f: Filter): boolean {
  return !istLeer({ ...f, geloeschte_zeigen: false });
}

// ───────────────────────── Gespeicherte Filter ─────────────────────────

export const NAME_HOECHSTENS = 40;

/** Vorbelegter Name, z. B. „Lebensmittel, Pluxee, dieses Jahr“ (höchstens 40 Zeichen). */
export function vorschlagName(f: Filter, s: Stamm): string {
  const teile = kriterienVon(f, s).map((k) => k.text.replace(' (abgeschaltet)', ''));
  const zeit = zeitraumName(f.zeitraum);
  teile.push(f.zeitraum.art === 'relativ' ? zeit.charAt(0).toLowerCase() + zeit.slice(1) : zeit);
  const name = teile.join(', ');
  return name.length <= NAME_HOECHSTENS ? name : `${name.slice(0, NAME_HOECHSTENS - 1).trimEnd()}…`;
}

/** Gleiche Schreibweise eines Filters (Reihenfolge der Felder fest), zum Vergleichen. */
export function filterSchluessel(f: Filter): string {
  const n = pruefeFilter(JSON.parse(JSON.stringify(f))) ?? f;
  return JSON.stringify({ ...n, geloeschte_zeigen: false });
}

/** Filter aus der Definition eines gespeicherten Filters; `null`, wenn unlesbar. */
export function filterAusDefinition(definition: string): Filter | null {
  try {
    const f = pruefeFilter(JSON.parse(definition));
    return f ? { ...f, geloeschte_zeigen: false } : null;
  } catch {
    return null;
  }
}

/** ID des gespeicherten Filters, der genau dem aktuellen Stand entspricht (Stern gefüllt). */
export function passenderFilter(gespeichert: readonly { id: string; definition: string }[], f: Filter): string | null {
  const ziel = filterSchluessel(f);
  for (const g of gespeichert) {
    const x = filterAusDefinition(g.definition);
    if (x && filterSchluessel(x) === ziel) return g.id;
  }
  return null;
}
