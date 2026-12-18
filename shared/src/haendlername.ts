/**
 * Händler und Vermerk auseinanderhalten (Rückmeldung 18.12.2026). In den ersten echten Einträgen standen Vermerke im
 * Händler: „Amazon Ernst“, „Amazon Baum“, „Billa Gutschein Franz“. Dann zählt die Auswertung drei Amazon-Händler,
 * und die Vorschläge lernen falsche Namen. Beginnt ein Händler mit einem bekannten Händler und folgt noch Text,
 * gehört der Rest in die Notiz.
 *
 * Bekannt ist ein Händler, wenn er schon allein als Händler vorkommt, oder wenn er in der Liste häufiger
 * österreichischer Geschäfte steht. Namen aus mehreren Wörtern („Billa Plus“, „Burger King“) bleiben ganz.
 */
import { normalisiere } from './vorschlaege';
import type { Eintrag } from './typen';

/** Häufige Geschäfte; die Schreibweise hier gilt, wenn der Händler noch nie allein eingetragen wurde. */
export const BEKANNTE_HAENDLER: readonly string[] = [
  'Billa', 'Spar', 'Eurospar', 'Interspar', 'Hofer', 'Lidl', 'Penny', 'Merkur', 'Unimarkt', 'MPreis',
  'dm', 'Bipa', 'Müller', 'Rossmann',
  'Amazon', 'Zalando', 'Temu', 'Shein', 'eBay', 'Willhaben',
  'Action', 'Tedi', 'Pagro', 'Libro', 'Thalia', 'Morawa', 'Tchibo', 'Kik', 'Takko', 'Deichmann', 'Humanic',
  'H&M', 'C&A', 'Primark', 'Intersport', 'Hervis', 'Decathlon', 'XXXLutz', 'Möbelix', 'Mömax', 'Kika', 'Leiner', 'IKEA',
  'OBI', 'Bauhaus', 'Hornbach', 'Hagebau', 'Lagerhaus', 'Bellaflora', 'Dehner', 'Fressnapf', 'Zoo&Co',
  'MediaMarkt', 'Saturn', 'Hartlauer', 'Cyberport',
  'OMV', 'BP', 'Shell', 'Eni', 'Avanti', 'Turmöl', 'Jet', 'Genol',
  "McDonald's", 'Ö-Ticket', 'ÖBB', 'Post', 'Apotheke',
];

/** Namen aus mehreren Wörtern, die nie getrennt werden. */
export const MEHRWORT_HAENDLER: readonly string[] = [
  'Billa Plus', 'Billa Corso', 'Spar Gourmet', 'Spar Express', 'Spar Natur pur', 'Hofer Reisen', 'Media Markt',
  'Burger King', 'Pizza Hut', 'Subway', 'Amazon Prime', 'Post Partner',
];

const MEHRWORT = new Set(MEHRWORT_HAENDLER.map(normalisiere));
/** Länger als das wäre eher ein ganzer Satz als ein Vermerk; dann lieber nichts anfassen. */
const REST_HOECHSTENS = 60;

export interface Trennung {
  haendler: string;
  notiz: string;
}

/** Händlernamen, die allein schon vorkommen, mit der häufigsten Schreibweise. */
function eigeneHaendler(eintraege: readonly Eintrag[]): Map<string, string> {
  const zaehler = new Map<string, Map<string, number>>();
  for (const e of eintraege) {
    if (e.geloescht || !e.haendler.trim()) continue;
    const s = normalisiere(e.haendler);
    const je = zaehler.get(s) ?? new Map<string, number>();
    const text = e.haendler.trim().replace(/\s+/g, ' ');
    je.set(text, (je.get(text) ?? 0) + 1);
    zaehler.set(s, je);
  }
  const aus = new Map<string, string>();
  for (const [s, je] of zaehler) aus.set(s, [...je.entries()].sort((a, b) => b[1] - a[1])[0]![0]);
  return aus;
}

function anzahlMitHaendler(eintraege: readonly Eintrag[], schluessel: string): number {
  let n = 0;
  for (const e of eintraege) if (!e.geloescht && normalisiere(e.haendler) === schluessel) n++;
  return n;
}

/**
 * Teilt `text` in bekannten Händler und Vermerk, oder `null`. `gleichHoechstens`: So oft darf der ganze Text schon
 * als Händler vorkommen, ohne dass er als bewusst gewählter Name gilt (beim Eintippen 0, beim Aufräumen 1, weil der
 * Eintrag selbst mitzählt).
 */
export function trenneHaendler(text: string, eintraege: readonly Eintrag[], gleichHoechstens = 0): Trennung | null {
  const sauber = text.trim().replace(/\s+/g, ' ');
  const woerter = sauber.split(' ');
  if (woerter.length < 2) return null;
  const ganz = normalisiere(sauber);
  if (MEHRWORT.has(ganz)) return null;
  for (const m of MEHRWORT) if (ganz.startsWith(`${m} `) && woerter.length <= m.split(' ').length) return null;
  if (anzahlMitHaendler(eintraege, ganz) > gleichHoechstens) return null;

  const eigene = eigeneHaendler(eintraege);
  const liste = new Map(BEKANNTE_HAENDLER.map((h) => [normalisiere(h), h] as const));
  // Längster passender Anfang zuerst („Billa Plus Gutschein“ → „Billa Plus“).
  for (let n = woerter.length - 1; n >= 1; n--) {
    const anfang = woerter.slice(0, n).join(' ');
    const s = normalisiere(anfang);
    const name = eigene.get(s) ?? liste.get(s) ?? (MEHRWORT.has(s) ? anfang : undefined);
    if (!name) continue;
    // Der Anfang selbst darf kein Vermerk sein, der zufällig wie ein Händler heißt: er muss allein vorkommen
    // oder in den Listen stehen. Das ist mit `eigene`/`liste` erfüllt.
    const rest = woerter.slice(n).join(' ').replace(/^[-–,:/]+\s*/, '').trim();
    if (!rest || rest.length > REST_HOECHSTENS) return null;
    if (/^[\d.,]+$/.test(rest)) return null;
    return { haendler: name, notiz: rest };
  }
  return null;
}

/** Notiz nach dem Trennen: Vermerk vorn, eine schon vorhandene Notiz dahinter; höchstens 200 Zeichen. */
export function notizMitVermerk(vermerk: string, notiz: string): string {
  const alt = notiz.trim();
  if (!alt) return vermerk.slice(0, 200);
  if (normalisiere(alt).includes(normalisiere(vermerk))) return alt.slice(0, 200);
  return `${vermerk}, ${alt}`.slice(0, 200);
}

export interface AufraeumVorschlag {
  eintrag: Eintrag;
  haendler: string;
  notiz: string;
}

/** Bestehende Einträge, deren Händler einen Vermerk enthält. Neueste zuerst. */
export function aufraeumVorschlaege(eintraege: readonly Eintrag[]): AufraeumVorschlag[] {
  const aus: AufraeumVorschlag[] = [];
  for (const e of eintraege) {
    if (e.geloescht || e.quelle === 'korrektur') continue;
    const t = trenneHaendler(e.haendler, eintraege, 1);
    if (!t) continue;
    aus.push({ eintrag: e, haendler: t.haendler, notiz: notizMitVermerk(t.notiz, e.notiz) });
  }
  return aus.sort((a, b) => (a.eintrag.datum < b.eintrag.datum ? 1 : a.eintrag.datum > b.eintrag.datum ? -1 : 0));
}
