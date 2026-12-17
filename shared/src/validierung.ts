/** Prüfung von Eingaben (Teil 2, 2.11). Welle 1, Agent 1A. Leere Liste = gültig. */
import type { FeldFehler } from './api';
import { nichtUmgesetzt } from './nicht-umgesetzt';
import type {
  Datum,
  EintragEingabe,
  GespeicherterFilterEingabe,
  Kategorie,
  KategorieEingabe,
  VorlageEingabe,
  Zahlungsart,
  ZahlungsartEingabe,
} from './typen';

export type { FeldFehler } from './api';

export interface PruefOptionen {
  /** `true` beim Neuanlegen: inaktive Kategorien und abgeschaltete Zahlungsarten sind dann nicht erlaubt. */
  neu: boolean;
}

export function pruefeEintrag(
  _eintrag: EintragEingabe,
  _kategorien: readonly Kategorie[],
  _zahlungsarten: readonly Zahlungsart[],
  _heute: Datum,
  _opt?: PruefOptionen,
): FeldFehler[] {
  return nichtUmgesetzt('pruefeEintrag');
}

export function pruefeVorlage(
  _vorlage: VorlageEingabe,
  _kategorien: readonly Kategorie[],
  _zahlungsarten: readonly Zahlungsart[],
): FeldFehler[] {
  return nichtUmgesetzt('pruefeVorlage');
}

export function pruefeKategorie(_kategorie: KategorieEingabe, _alle: readonly KategorieEingabe[]): FeldFehler[] {
  return nichtUmgesetzt('pruefeKategorie');
}

export function pruefeZahlungsart(_zahlungsart: ZahlungsartEingabe, _alle: readonly ZahlungsartEingabe[]): FeldFehler[] {
  return nichtUmgesetzt('pruefeZahlungsart');
}

export function pruefeGespeichertenFilter(_filter: GespeicherterFilterEingabe): FeldFehler[] {
  return nichtUmgesetzt('pruefeGespeichertenFilter');
}
