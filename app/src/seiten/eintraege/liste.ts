/**
 * Abgeleitete Werte der Liste (B3) und der Zeilen auf der Startseite (B1). Reine Funktionen ohne Zustand,
 * damit Start und Einträge dieselbe Zeile zeigen und sich alles ohne Bildschirm prüfen lässt.
 */
import type { Eintrag, Kategorie, Namen, Zahlungsart } from '@haushalt/shared/typen';
import type { ZeilenStatus } from '../../ui/Zeile';

const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;
const MONATE = [
  'Jänner',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
] as const;

/** `2026-12-16` → „Mi 16.12.“ */
export function datumKurz(datum: string): string {
  const [j, m, t] = datum.split('-').map(Number) as [number, number, number];
  const tag = WOCHENTAGE[new Date(Date.UTC(j, m - 1, t)).getUTCDay()]!;
  return `${tag} ${String(t).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
}

/** `2026-12` → „Dezember 2026“ */
export function monatsName(monat: string): string {
  const [j, m] = monat.split('-').map(Number) as [number, number];
  return `${MONATE[m - 1]} ${j}`;
}

/** Nach Datum absteigend, bei gleichem Datum der zuletzt erfasste zuerst (B3). */
export function sortiereListe(eintraege: readonly Eintrag[]): Eintrag[] {
  return [...eintraege].sort((a, b) => {
    if (a.datum !== b.datum) return a.datum < b.datum ? 1 : -1;
    if (a.erfasst_am !== b.erfasst_am) return a.erfasst_am < b.erfasst_am ? 1 : -1;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });
}

/** Die `anzahl` zuletzt erfassten, nicht gelöschten Einträge („Zuletzt“ auf der Startseite). */
export function zuletztErfasst(eintraege: readonly Eintrag[], anzahl = 5): Eintrag[] {
  return eintraege
    .filter((e) => !e.geloescht)
    .sort((a, b) => (a.erfasst_am !== b.erfasst_am ? (a.erfasst_am < b.erfasst_am ? 1 : -1) : a.id < b.id ? 1 : -1))
    .slice(0, anzahl);
}

export interface MonatsGruppe {
  /** `JJJJ-MM` */
  monat: string;
  titel: string;
  /** Summe der gezeigten Einträge ohne gelöschte. */
  summe_cent: number;
  eintraege: Eintrag[];
}

/** Gruppiert eine sortierte Liste nach Monat; die Reihenfolge bleibt. */
export function nachMonat(sortiert: readonly Eintrag[]): MonatsGruppe[] {
  const gruppen: MonatsGruppe[] = [];
  for (const e of sortiert) {
    const monat = e.datum.slice(0, 7);
    let g = gruppen[gruppen.length - 1];
    if (!g || g.monat !== monat) {
      g = { monat, titel: monatsName(monat), summe_cent: 0, eintraege: [] };
      gruppen.push(g);
    }
    g.eintraege.push(e);
    if (!e.geloescht) g.summe_cent += e.betrag_cent;
  }
  return gruppen;
}

/** Summe ohne gelöschte Einträge. */
export function summeCent(eintraege: readonly Eintrag[]): number {
  return eintraege.reduce((s, e) => (e.geloescht ? s : s + e.betrag_cent), 0);
}

/** Wartende Aktionen je Eintrag: `wartet` oder `fehler` (aus `bezug = eintrag:<id>`). */
export function warteStand(wartende: readonly { bezug: string; zustand: string }[]): Map<string, 'wartet' | 'fehler'> {
  const stand = new Map<string, 'wartet' | 'fehler'>();
  for (const w of wartende) {
    if (!w.bezug.startsWith('eintrag:')) continue;
    const id = w.bezug.slice('eintrag:'.length);
    if (w.zustand === 'fehler') stand.set(id, 'fehler');
    else if (!stand.has(id)) stand.set(id, 'wartet');
  }
  return stand;
}

export function zeilenStatus(e: Eintrag, warten: ReadonlyMap<string, 'wartet' | 'fehler'>): ZeilenStatus {
  const w = warten.get(e.id);
  if (w) return w;
  return e.abrechnung_id !== '' ? 'abgerechnet' : 'offen';
}

export interface ZeilenUmfeld {
  kategorien: readonly Kategorie[];
  zahlungsarten: readonly Zahlungsart[];
  namen: Namen;
  warten: ReadonlyMap<string, 'wartet' | 'fehler'>;
}

/** Eigenschaften für den Baustein `Zeile` (ohne `href`/`onClick`). */
export function zeilenDaten(e: Eintrag, u: ZeilenUmfeld) {
  const kategorie = u.kategorien.find((k) => k.id === e.kategorie_id);
  const zahlungsartId = e.zahlungsart_id === '' ? 'konto' : e.zahlungsart_id;
  const zahlungsart = zahlungsartId === 'konto' ? undefined : u.zahlungsarten.find((z) => z.id === zahlungsartId);
  return {
    symbol: kategorie?.symbol ?? 'punkt',
    haendler: e.haendler.trim() !== '' ? e.haendler : (kategorie?.name ?? 'Ohne Händler'),
    datum: datumKurz(e.datum),
    bezahlt_von_name: u.namen[e.bezahlt_von],
    betrag_cent: e.betrag_cent,
    anteile: { a: e.anteil_a_cent, b: e.anteil_b_cent },
    namen: u.namen,
    status: zeilenStatus(e, u.warten),
    ...(zahlungsart ? { zahlungsart: { name: zahlungsart.name, symbol: zahlungsart.symbol } } : {}),
  };
}
