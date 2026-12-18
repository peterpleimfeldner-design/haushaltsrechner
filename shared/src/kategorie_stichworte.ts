/**
 * Zusätzliche Kategorien und ihre Stichworte (Peter, 18.12.2026: ein Drittel der ersten Einträge lag unter
 * „Sonstiges“: Christbaum, Fasching, Spende, Action, Tedi). Die Stichworte erkennen solche Einträge beim Erfassen
 * und schlagen bestehende Einträge aus „Sonstiges“ zum Umbuchen vor.
 *
 * Zwei Stufen: Ein Stichwort in Händler oder Notiz („Baum“, „Spende“, „Fasching“) ist ein sicherer Treffer.
 * Ein Saison-Händler (Action, Tedi im November und Dezember) ist nur ein „vielleicht“: vorgeschlagen, nicht angehakt.
 */
import { normalisiere } from './vorschlaege';
import { KATEGORIE_SONSTIGES, type Eintrag, type Kategorie, type KategorieEingabe } from './typen';

export interface ZusatzKategorie {
  id: string;
  name: string;
  symbol: string;
  /** Wortanfänge in Händler oder Notiz (normalisiert, ohne Umlaute). */
  stichworte: readonly string[];
  /** Ganze Händlernamen, die immer zu dieser Kategorie passen. */
  haendler?: readonly string[];
  /** Händler, die nur in den Monaten `monate` vielleicht passen. */
  saison?: { haendler: readonly string[]; monate: readonly number[] };
}

export const ZUSATZ_KATEGORIEN: readonly ZusatzKategorie[] = [
  {
    id: 'weihnachten',
    name: 'Weihnachten & Deko',
    symbol: 'baum',
    stichworte: ['baum', 'christbaum', 'tannenbaum', 'weihnacht', 'advent', 'deko', 'kranz', 'lichterkette', 'krippe', 'christbaumschmuck'],
    saison: { haendler: ['action', 'tedi', 'depot', 'kik', 'pagro'], monate: [11, 12] },
  },
  {
    id: 'spenden',
    name: 'Spenden',
    symbol: 'herz',
    stichworte: ['spende', 'caritas', 'rotes kreuz', 'diakonie', 'licht ins dunkel', 'volkshilfe', 'unicef', 'aerzte ohne grenzen'],
  },
  {
    id: 'freizeit',
    name: 'Freizeit & Tickets',
    symbol: 'ticket',
    stichworte: ['ticket', 'kino', 'fasching', 'konzert', 'theater', 'eintritt', 'therme', 'museum', 'zoo', 'kabarett', 'festival', 'ball', 'oper', 'musical'],
    haendler: ['o-ticket', 'oeticket', 'cineplexx', 'megaplex', 'ticketmaster'],
  },
];

export type Sicherheit = 'sicher' | 'vielleicht';

/** Wörter (normalisiert); Bindestriche bleiben Teil des Worts. */
function woerter(text: string): string[] {
  return normalisiere(text).split(/[\s,.;:/()]+/).filter(Boolean);
}

function enthaeltStichwort(text: string, stichwort: string): boolean {
  if (stichwort.includes(' ')) return ` ${normalisiere(text)} `.includes(` ${stichwort} `);
  // Wortanfang: „Weihnachtsdeko“ passt zu „weihnacht“, „Ballett“ soll aber nicht zu „ball“ passen.
  return woerter(text).some((w) => (stichwort.length >= 5 ? w.startsWith(stichwort) : w === stichwort || w === `${stichwort}e` || w === `${stichwort}s`));
}

/** Welche Zusatzkategorie passt zu Händler und Notiz, und wie sicher? */
export function erkenneZusatzKategorie(
  haendler: string,
  notiz: string,
  datum: string,
): { kategorie: ZusatzKategorie; sicherheit: Sicherheit } | null {
  const text = `${haendler} ${notiz}`;
  const h = normalisiere(haendler);
  for (const k of ZUSATZ_KATEGORIEN) {
    if (k.haendler?.includes(h)) return { kategorie: k, sicherheit: 'sicher' };
    if (k.stichworte.some((s) => enthaeltStichwort(text, s))) return { kategorie: k, sicherheit: 'sicher' };
  }
  const monat = Number(datum.slice(5, 7));
  for (const k of ZUSATZ_KATEGORIEN) {
    if (k.saison && k.saison.monate.includes(monat) && k.saison.haendler.includes(h)) return { kategorie: k, sicherheit: 'vielleicht' };
  }
  return null;
}

/** ID der passenden aktiven Kategorie (nach ID oder gleichem Namen), sonst `null`. */
export function kategorieIdFuer(k: ZusatzKategorie, kategorien: readonly Pick<Kategorie, 'id' | 'name' | 'aktiv'>[]): string | null {
  const treffer =
    kategorien.find((x) => x.id === k.id && x.aktiv) ?? kategorien.find((x) => x.aktiv && normalisiere(x.name) === normalisiere(k.name));
  return treffer?.id ?? null;
}

/** Für das Erfassen: Kategorie-ID bei sicherem Treffer, wenn es die Kategorie gibt. */
export function stichwortKategorie(
  haendler: string,
  notiz: string,
  datum: string,
  kategorien: readonly Pick<Kategorie, 'id' | 'name' | 'aktiv'>[],
): string | null {
  const t = erkenneZusatzKategorie(haendler, notiz, datum);
  if (!t || t.sicherheit !== 'sicher') return null;
  return kategorieIdFuer(t.kategorie, kategorien);
}

/** Zusatzkategorien, die es noch nicht gibt (weder ID noch Name aktiv). */
export function fehlendeZusatzKategorien(kategorien: readonly Pick<Kategorie, 'id' | 'name' | 'aktiv'>[]): ZusatzKategorie[] {
  return ZUSATZ_KATEGORIEN.filter((k) => kategorieIdFuer(k, kategorien) === null);
}

/**
 * Neue Liste für `kategorien_speichern`: die gewählten Zusatzkategorien vor „Sonstiges“, das ans Ende rückt.
 * Eine abgeschaltete Kategorie mit derselben ID wird wieder eingeschaltet.
 */
export function listeMitZusatz(kategorien: readonly KategorieEingabe[], neu: readonly ZusatzKategorie[]): KategorieEingabe[] {
  const ohneSonstiges = kategorien.filter((k) => k.id !== KATEGORIE_SONSTIGES).sort((a, b) => a.reihenfolge - b.reihenfolge);
  const sonstiges = kategorien.find((k) => k.id === KATEGORIE_SONSTIGES);
  const aus: KategorieEingabe[] = ohneSonstiges.map((k) => {
    const z = neu.find((n) => n.id === k.id);
    return z ? { ...k, name: z.name, symbol: z.symbol, aktiv: true } : { ...k };
  });
  for (const z of neu) if (!aus.some((k) => k.id === z.id)) aus.push({ id: z.id, name: z.name, symbol: z.symbol, reihenfolge: 0, aktiv: true });
  if (sonstiges) aus.push({ ...sonstiges });
  return aus.map((k, i) => ({ id: k.id, name: k.name, symbol: k.symbol, reihenfolge: i + 1, aktiv: k.aktiv }));
}

export interface UmbuchVorschlag {
  eintrag: Eintrag;
  kategorie: ZusatzKategorie;
  sicherheit: Sicherheit;
}

/** Einträge aus „Sonstiges“, die zu einer Zusatzkategorie passen. Neueste zuerst. */
export function umbuchVorschlaege(eintraege: readonly Eintrag[]): UmbuchVorschlag[] {
  const aus: UmbuchVorschlag[] = [];
  for (const e of eintraege) {
    if (e.geloescht || e.quelle === 'korrektur' || e.kategorie_id !== KATEGORIE_SONSTIGES) continue;
    const t = erkenneZusatzKategorie(e.haendler, e.notiz, e.datum);
    if (t) aus.push({ eintrag: e, kategorie: t.kategorie, sicherheit: t.sicherheit });
  }
  return aus.sort((a, b) => (a.eintrag.datum < b.eintrag.datum ? 1 : a.eintrag.datum > b.eintrag.datum ? -1 : 0));
}
