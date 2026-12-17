/**
 * Kleine Anzeigehilfen für Prüfen (B4) und Abrechnung (B5): Datum kurz, Eintrag als Zeile.
 * Kennt den Zustand nicht; alles kommt als Argument.
 */
import { zeigeDatum } from '@haushalt/shared/datum';
import type { Eintrag, Kategorie, Namen, Zahlungsart } from '@haushalt/shared/typen';
import type { ZeileProps } from '../../ui/Zeile';
import { hashFuer } from '../../router';

const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;

/** `2026-12-14` → `Mo 14.12.` */
export function kurzDatum(datum: string): string {
  const [j, m, t] = datum.split('-').map(Number) as [number, number, number];
  const tag = WOCHENTAGE[new Date(Date.UTC(j, m - 1, t)).getUTCDay()];
  return `${tag} ${String(t).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
}

/** `2026-12-14` → `14.12.` */
export function tagMonat(datum: string): string {
  return zeigeDatum(datum).slice(0, 6);
}

export interface Stamm {
  kategorien: readonly Kategorie[];
  zahlungsarten: readonly Zahlungsart[];
  namen: Namen;
}

/** Eigenschaften für `ui/Zeile`. `neben` ersetzt den Namen hinter dem Datum (z. B. „erfasst von Peter“). */
export function zeileFuer(e: Eintrag, stamm: Stamm, neben?: string): ZeileProps & { key: string } {
  const k = stamm.kategorien.find((x) => x.id === e.kategorie_id);
  const z = e.zahlungsart_id && e.zahlungsart_id !== 'konto' ? stamm.zahlungsarten.find((x) => x.id === e.zahlungsart_id) : undefined;
  return {
    key: e.id,
    symbol: k?.symbol ?? 'punkt',
    haendler: e.haendler || k?.name || 'Ohne Händler',
    datum: kurzDatum(e.datum),
    bezahlt_von_name: neben ?? `bezahlt von ${stamm.namen[e.bezahlt_von]}`,
    betrag_cent: e.betrag_cent,
    anteile: { a: e.anteil_a_cent, b: e.anteil_b_cent },
    namen: stamm.namen,
    status: e.abrechnung_id ? 'abgerechnet' : 'offen',
    ...(z ? { zahlungsart: { name: z.name, symbol: z.symbol } } : {}),
    href: hashFuer('/eintrag/:id', { id: e.id }),
  };
}

/** Uhrzeit in Wien als `09:12`. */
export function uhrzeit(ms: number): string {
  return new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
}
