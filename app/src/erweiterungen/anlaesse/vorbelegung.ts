/**
 * Vorbelegung des Anlasses im Erfassen-Blatt (Teil 3, 3.13). Liegt im ersten Laden, weil die Andockstelle
 * synchron ist; deshalb klein und ohne Bausteine der Oberfläche.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import type { Anlass } from '@haushalt/shared/typen';
import { normalisiere } from '@haushalt/shared/vorschlaege';
import type { EintragEntwurf } from '../index';

/** Liegt `datum` im Zeitraum? Fehlt Von oder Bis, ist diese Seite offen; ohne beide passt nichts. */
export function imZeitraum(a: Pick<Anlass, 'von_datum' | 'bis_datum'>, datum: string): boolean {
  if (a.von_datum === '' && a.bis_datum === '') return false;
  return (a.von_datum === '' || datum >= a.von_datum) && (a.bis_datum === '' || datum <= a.bis_datum);
}

/**
 * Der Anlass, der für dieses Datum vorgeschlagen wird: `vorschlagen` an, nicht gelöscht, Datum im Zeitraum.
 * Passen mehrere, gewinnt der mit dem spätesten Beginn (der engere, z. B. Ausflug im Urlaub), dann der Name.
 */
export function vorgeschlagenerAnlass(anlaesse: readonly Anlass[], datum: string | undefined): Anlass | null {
  if (!datum) return null;
  const passend = anlaesse.filter((a) => a.vorschlagen && !a.geloescht && imZeitraum(a, datum));
  passend.sort((x, y) => (y.von_datum || '').localeCompare(x.von_datum || '') || x.name.localeCompare(y.name, 'de'));
  return passend[0] ?? null;
}

/** Ist `text` der Name eines Anlasses, der vorgeschlagen wird? */
function istVorschlagsName(anlaesse: readonly Anlass[], text: string): boolean {
  const k = normalisiere(text);
  return k !== '' && anlaesse.some((a) => a.vorschlagen && !a.geloescht && normalisiere(a.name) === k);
}

/**
 * Andockstelle `erfassenVorbelegung`: Datum im Zeitraum → Anlass gesetzt. Liegt das Datum nach einer Änderung
 * nicht mehr im Zeitraum, wird ein vorbelegter Anlass wieder leer. Angefasste Felder schützt das Erfassen-Blatt.
 */
export function anlassVorbelegung(entwurf: EintragEntwurf, bestand: Bestand): Partial<EintragEntwurf> {
  const a = vorgeschlagenerAnlass(bestand.anlaesse, entwurf.datum);
  if (a) return { anlass: a.name };
  if (entwurf.anlass && istVorschlagsName(bestand.anlaesse, entwurf.anlass)) return { anlass: '' };
  return {};
}

/** Andockstelle `erfassenHinweis`: Satz unter dem Betrag, solange der vorgeschlagene Anlass gesetzt ist. */
export function anlassHinweis(entwurf: EintragEntwurf, bestand: Bestand): string | null {
  const a = vorgeschlagenerAnlass(bestand.anlaesse, entwurf.datum);
  if (!a || !entwurf.anlass || normalisiere(entwurf.anlass) !== normalisiere(a.name)) return null;
  return `Anlass „${a.name}“ ist gesetzt. Unter „mehr“ lässt er sich entfernen.`;
}
