/**
 * Hinweiszeilen der Startseite (B1): nur bei Bedarf. „Vielleicht doppelt“, automatisch gebuchte
 * wiederkehrende Einträge (bis zum Antippen), „Nicht gesendet“ und die Karten der Zusatzfunktionen.
 */
import { moeglicheDoppelte } from '@haushalt/shared/duplikat';
import type { Eintrag } from '@haushalt/shared/typen';
import type { Karte } from '../../erweiterungen/index';
import { hashFuer } from '../../router';
import type { Hinweis } from '../../zustand/index';

export interface HinweisZeile {
  id: string;
  art: 'doppelt' | 'wiederkehrend' | 'nicht_gesendet' | 'zusatz' | 'aufraeumen';
  symbol: string;
  text: string;
  /** Ziel als Hash, z. B. `#/eintrag/abc`. */
  pfad?: string;
  onClick?: () => void;
  weg?: () => void;
}

/** Unterseite „Nicht gesendet“ unter Mehr (B7, Agent 3E). */
export const PFAD_NICHT_GESENDET = '#/mehr/nicht-gesendet';

export function hinweisZeilen(e: {
  eintraege: readonly Eintrag[];
  hinweise: readonly Hinweis[];
  nichtGesendet: number;
  karten: readonly (Karte | null)[];
  entferneHinweis: (id: string) => void;
}): HinweisZeile[] {
  const zeilen: HinweisZeile[] = [];

  const paare = moeglicheDoppelte(e.eintraege);
  if (paare.length > 0) {
    zeilen.push({
      id: 'doppelt',
      art: 'doppelt',
      symbol: 'warnung',
      text: `Vielleicht doppelt: ${paare.length}`,
      // Der später erfasste Eintrag des jüngsten Paars; dort zeigt B3a das Gegenstück.
      pfad: hashFuer('/eintrag/:id', { id: paare[0]![1].id }),
    });
  }

  for (const h of e.hinweise) {
    if (h.art !== 'wiederkehrend') continue;
    const ziel = h.ids?.[0];
    zeilen.push({
      id: h.id,
      art: 'wiederkehrend',
      symbol: 'neu_laden',
      text: h.text,
      pfad: ziel ? hashFuer('/eintrag/:id', { id: ziel }) : '#/eintraege',
      onClick: () => e.entferneHinweis(h.id),
    });
  }

  if (e.nichtGesendet > 0) {
    zeilen.push({
      id: 'nicht-gesendet',
      art: 'nicht_gesendet',
      symbol: 'fehler',
      text: `Nicht gesendet: ${e.nichtGesendet}`,
      pfad: PFAD_NICHT_GESENDET,
    });
  }

  for (const k of e.karten) {
    if (!k) continue;
    zeilen.push({
      id: `zusatz-${k.id}`,
      art: 'zusatz',
      symbol: k.symbol,
      text: k.text,
      ...(k.pfad ? { pfad: `#${k.pfad}` } : {}),
      ...(k.weg ? { weg: k.weg } : {}),
    });
  }
  return zeilen;
}
