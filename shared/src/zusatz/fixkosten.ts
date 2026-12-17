/** Fixkosten (Teil 2, 2.13.2). Welle 5, Agent 5C. */
import { berechneAnteile } from '../aufteilung';
import { plusTage } from '../datum';
import { runde } from '../geld';
import type { Datum, Intervall, Vorlage } from '../typen';
import { naechsteFaelligkeit } from '../wiederkehrend';

export interface FixkostenZeile {
  vorlage_id: string;
  haendler: string;
  kategorie_id: string;
  monat_cent: number;
  jahr_cent: number;
  /** Anteile je Person aus `berechneAnteile` auf `jahr_cent`. */
  jahr_a_cent: number;
  jahr_b_cent: number;
  naechste_faelligkeit: Datum | '';
}

export interface Fixkosten {
  zeilen: FixkostenZeile[];
  summe_monat_cent: number;
  summe_jahr_cent: number;
  jahr_a_cent: number;
  jahr_b_cent: number;
}

const INTERVALL_TEXT: Record<Intervall, string> = {
  1: 'monatlich',
  2: 'alle 2 Monate',
  3: 'vierteljährlich',
  6: 'halbjährlich',
  12: 'jährlich',
};

/** „monatlich“, „vierteljährlich“ … für die Anzeige. */
export function intervallText(intervall: Intervall): string {
  return INTERVALL_TEXT[intervall] ?? `alle ${intervall} Monate`;
}

/** Nächster Termin am oder nach `heute`, `''` wenn keiner mehr kommt. */
function naechsterTermin(v: Vorlage, heute: Datum): Datum | '' {
  try {
    return naechsteFaelligkeit(v, plusTage(heute, -1));
  } catch {
    // Ungültige Daten in der Vorlage: auf den gespeicherten Wert zurückfallen.
    return v.naechste_faelligkeit;
  }
}

/**
 * Je aktiver Vorlage (ohne abgelaufenes Ende) Monats- und Jahresbetrag, Anteile im Jahr und die nächste
 * Fälligkeit; dazu die Summen. Sortiert nach Monatsbetrag absteigend, dann nach Händler.
 */
export function fixkosten(vorlagen: readonly Vorlage[], heute: Datum): Fixkosten {
  const zeilen: FixkostenZeile[] = [];
  for (const v of vorlagen) {
    if (!v.aktiv) continue;
    if (v.ende_datum !== '' && v.ende_datum < heute) continue;
    const naechste = naechsterTermin(v, heute);
    if (naechste === '') continue;
    const faktor = 12 / v.intervall_monate; // 12 ist durch jedes erlaubte Intervall teilbar
    const jahr_cent = v.betrag_cent * faktor;
    // Bei festen Beträgen gelten die Teile je Termin; aufs Jahr gerechnet wachsen sie mit.
    const teil_a = v.teil_art === 'B' ? v.teil_a * faktor : v.teil_a;
    const teil_b = v.teil_art === 'B' ? v.teil_b * faktor : v.teil_b;
    const anteile = berechneAnteile(jahr_cent, v.bezahlt_von, v.teil_art, teil_a, teil_b);
    zeilen.push({
      vorlage_id: v.id,
      haendler: v.haendler,
      kategorie_id: v.kategorie_id,
      monat_cent: runde(v.betrag_cent, v.intervall_monate),
      jahr_cent,
      jahr_a_cent: anteile.a,
      jahr_b_cent: anteile.b,
      naechste_faelligkeit: naechste,
    });
  }
  zeilen.sort((x, y) => y.monat_cent - x.monat_cent || x.haendler.localeCompare(y.haendler, 'de') || (x.vorlage_id < y.vorlage_id ? -1 : 1));
  const summe = (f: (z: FixkostenZeile) => number) => zeilen.reduce((s, z) => s + f(z), 0);
  return {
    zeilen,
    summe_monat_cent: summe((z) => z.monat_cent),
    summe_jahr_cent: summe((z) => z.jahr_cent),
    jahr_a_cent: summe((z) => z.jahr_a_cent),
    jahr_b_cent: summe((z) => z.jahr_b_cent),
  };
}
