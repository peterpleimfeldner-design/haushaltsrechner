/**
 * Abgeleitete Werte der Abrechnung (B5). Rechnet nur über `shared/abrechnung.ts`; hier entstehen nur Sätze,
 * Auswahlen und die Gruppen „Nach Kategorie“.
 */
import { berechneAbrechnung, type AbrechnungsZahlen } from '@haushalt/shared/abrechnung';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Abrechnung, Eintrag, Kategorie, Namen } from '@haushalt/shared/typen';

export const LEER: AbrechnungsZahlen = {
  ids: [],
  anzahl: 0,
  von_datum: null,
  summe_cent: 0,
  bezahlt_a_cent: 0,
  bezahlt_b_cent: 0,
  anteil_a_cent: 0,
  anteil_b_cent: 0,
  saldo_cent: 0,
};

/** Vorschau bis zum Stichtag; bei einem Datenfehler (wirft in `shared`) `null`. */
export function vorschau(eintraege: readonly Eintrag[], stichtag: string): AbrechnungsZahlen | null {
  try {
    return berechneAbrechnung(eintraege, stichtag);
  } catch {
    return null;
  }
}

/** „Sabine zahlt an Peter“ / „Peter zahlt an Sabine“ / „Ihr seid quitt.“ (Gegenwart oder Vergangenheit). */
export function richtung(saldo_cent: number, namen: Namen, zeit: 'jetzt' | 'damals' = 'jetzt'): string {
  if (saldo_cent === 0) return zeit === 'jetzt' ? 'Ihr seid quitt.' : 'Ihr wart quitt.';
  const [von, an] = saldo_cent > 0 ? [namen.B, namen.A] : [namen.A, namen.B];
  return `${von} ${zeit === 'jetzt' ? 'zahlt' : 'zahlte'} an ${an}`;
}

/** Kurz für die Liste früherer Abrechnungen: „Sabine zahlte 80,86 €“. */
export function richtungKurz(saldo_cent: number, namen: Namen): string {
  if (saldo_cent === 0) return 'Ihr wart quitt';
  return `${saldo_cent > 0 ? namen.B : namen.A} zahlte ${zeigeBetrag(Math.abs(saldo_cent))}`;
}

/** Satz unter dem Teilungsbalken. */
export function erklaerung(z: Pick<AbrechnungsZahlen, 'saldo_cent'>, namen: Namen): string {
  if (z.saldo_cent === 0) return 'Beide haben genau ihren Anteil bezahlt.';
  const wer = z.saldo_cent > 0 ? namen.A : namen.B;
  return `${wer} hat ${zeigeBetrag(Math.abs(z.saldo_cent))} mehr bezahlt als den eigenen Anteil.`;
}

/** Einträge der Vorschau in Anzeige-Reihenfolge (neueste zuerst). */
export function eintraegeZu(ids: readonly string[], eintraege: readonly Eintrag[]): Eintrag[] {
  const menge = new Set(ids);
  return eintraege.filter((e) => menge.has(e.id)).sort((a, b) => b.datum.localeCompare(a.datum) || b.erfasst_am.localeCompare(a.erfasst_am));
}

export interface KategorieSumme {
  id: string;
  name: string;
  anzahl: number;
  summe_cent: number;
  anteil_a_cent: number;
  anteil_b_cent: number;
}

/** Summen je Kategorie, größte Summe zuerst. */
export function nachKategorie(eintraege: readonly Eintrag[], kategorien: readonly Kategorie[]): KategorieSumme[] {
  const je = new Map<string, KategorieSumme>();
  for (const e of eintraege) {
    const k = kategorien.find((x) => x.id === e.kategorie_id);
    const g = je.get(e.kategorie_id) ?? { id: e.kategorie_id, name: k?.name ?? 'Ohne Kategorie', anzahl: 0, summe_cent: 0, anteil_a_cent: 0, anteil_b_cent: 0 };
    g.anzahl += 1;
    g.summe_cent += e.betrag_cent;
    g.anteil_a_cent += e.anteil_a_cent;
    g.anteil_b_cent += e.anteil_b_cent;
    je.set(e.kategorie_id, g);
  }
  return [...je.values()].sort((a, b) => b.summe_cent - a.summe_cent || a.name.localeCompare(b.name, 'de'));
}

/** Abgeschlossene Abrechnungen, jüngste zuerst (zurückgenommene fehlen). */
export function fruehere(abrechnungen: readonly Abrechnung[]): Abrechnung[] {
  return abrechnungen
    .filter((a) => a.status === 'abgeschlossen')
    .sort((a, b) => b.bis_datum.localeCompare(a.bis_datum) || b.abgeschlossen_am.localeCompare(a.abgeschlossen_am));
}

/** Gleiche Zahlen wie beim Anzeigen? (Prüfung vor dem Abschließen.) */
export function gleich(a: Pick<AbrechnungsZahlen, 'anzahl' | 'summe_cent' | 'saldo_cent'>, b: Pick<AbrechnungsZahlen, 'anzahl' | 'summe_cent' | 'saldo_cent'>): boolean {
  return a.anzahl === b.anzahl && a.summe_cent === b.summe_cent && a.saldo_cent === b.saldo_cent;
}
