/**
 * Aktive Kriterien als Chips der `FilterLeiste` (B3). Der Status steht nicht in der Leiste, sondern in den
 * Chips „Offen / Alle / Abgerechnet“ darüber. Der Zeitraum „alles“ gilt als nicht gesetzt.
 */
import { loeseZeitraum, pruefeFilter } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { zeigeDatum } from '@haushalt/shared/datum';
import type { Filter, Kategorie, Namen, Zahlungsart } from '@haushalt/shared/typen';
import type { FilterKriterium } from '../../ui/FilterLeiste';

const ALLES = { art: 'relativ', was: 'alles' } as const;

/** Namen der relativen Zeiträume wie in der Schnellwahl der Auswertung. */
const RELATIV: Record<string, string> = {
  dieser_monat: 'Dieser Monat',
  letzter_monat: 'Letzter Monat',
  dieses_quartal: 'Dieses Quartal',
  letztes_quartal: 'Letztes Quartal',
  dieses_jahr: 'Dieses Jahr',
  letztes_jahr: 'Letztes Jahr',
  letzte_3_monate: 'Letzte 3 Monate',
  letzte_12_monate: 'Letzte 12 Monate',
};

function namenVon(liste: readonly { id: string; name: string }[], ids: readonly string[]): string {
  return ids.map((id) => liste.find((x) => x.id === id)?.name ?? id).join(', ');
}

export function kriterienDerLeiste(
  f: Filter,
  u: { kategorien: readonly Kategorie[]; zahlungsarten: readonly Zahlungsart[]; namen: Namen; heute: string },
): FilterKriterium[] {
  const k: FilterKriterium[] = [];
  if (f.zeitraum.art === 'relativ' && RELATIV[f.zeitraum.was]) {
    k.push({ schluessel: 'zeitraum', text: RELATIV[f.zeitraum.was]! });
  } else if (!(f.zeitraum.art === 'relativ' && f.zeitraum.was === 'alles')) {
    const z = loeseZeitraum(f.zeitraum, u.heute);
    const von = zeigeDatum(z.von);
    const bis = zeigeDatum(z.bis);
    k.push({ schluessel: 'zeitraum', text: z.von.slice(0, 4) === z.bis.slice(0, 4) ? `${von.slice(0, 6)} bis ${bis}` : `${von} bis ${bis}` });
  }
  if (f.kategorien.length > 0) k.push({ schluessel: 'kategorien', text: namenVon(u.kategorien, f.kategorien) });
  if (f.bezahlt_von) k.push({ schluessel: 'bezahlt_von', text: `Bezahlt von ${u.namen[f.bezahlt_von]}` });
  if (f.zahlungsarten.length > 0) k.push({ schluessel: 'zahlungsarten', text: namenVon(u.zahlungsarten, f.zahlungsarten) });
  if (f.haendler.length > 0) k.push({ schluessel: 'haendler', text: f.haendler.map((h) => (h.trim() === '' ? 'ohne Händler' : h)).join(', ') });
  if (f.anlaesse.length > 0) k.push({ schluessel: 'anlaesse', text: f.anlaesse.map((a) => (a.trim() === '' ? 'ohne Anlass' : a)).join(', ') });
  if (f.text.trim() !== '') k.push({ schluessel: 'text', text: `„${f.text.trim()}“` });
  const { betrag_von_cent: von, betrag_bis_cent: bis } = f;
  if (von !== null || bis !== null) {
    k.push({
      schluessel: 'betrag',
      text: von !== null && bis !== null ? `${zeigeBetrag(von)} bis ${zeigeBetrag(bis)}` : von !== null ? `ab ${zeigeBetrag(von)}` : `bis ${zeigeBetrag(bis!)}`,
    });
  }
  if (f.erfasst_von) k.push({ schluessel: 'erfasst_von', text: `Erfasst von ${u.namen[f.erfasst_von]}` });
  if (f.nur_mit_foto) k.push({ schluessel: 'nur_mit_foto', text: 'Mit Foto' });
  if (f.geloeschte_zeigen) k.push({ schluessel: 'geloeschte_zeigen', text: 'Mit gelöschten' });
  return k;
}

/** Filter ohne das Kriterium `schluessel` aus `kriterienDerLeiste`. */
export function ohneKriterium(f: Filter, schluessel: string): Filter {
  switch (schluessel) {
    case 'zeitraum':
      return { ...f, zeitraum: { ...ALLES } };
    case 'kategorien':
    case 'zahlungsarten':
    case 'haendler':
    case 'anlaesse':
      return { ...f, [schluessel]: [] };
    case 'bezahlt_von':
    case 'erfasst_von':
      return { ...f, [schluessel]: null };
    case 'text':
      return { ...f, text: '' };
    case 'betrag':
      return { ...f, betrag_von_cent: null, betrag_bis_cent: null };
    case 'nur_mit_foto':
    case 'geloeschte_zeigen':
      return { ...f, [schluessel]: false };
    default:
      return f;
  }
}

/** Gleicher Filter wie die gespeicherte Definition (JSON)? Reihenfolge der Werte zählt nicht. */
export function gleicherFilter(definition: string, f: Filter): boolean {
  let roh: unknown;
  try {
    roh = JSON.parse(definition);
  } catch {
    return false;
  }
  const a = pruefeFilter(roh);
  const b = pruefeFilter(f);
  return a !== null && b !== null && schluessel(a) === schluessel(b);
}

function schluessel(f: Filter): string {
  const sortiert = (l: readonly string[]) => [...l].sort();
  return JSON.stringify({
    ...f,
    text: f.text.trim(),
    kategorien: sortiert(f.kategorien),
    zahlungsarten: sortiert(f.zahlungsarten),
    haendler: sortiert(f.haendler),
    anlaesse: sortiert(f.anlaesse),
  });
}
