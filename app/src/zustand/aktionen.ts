/**
 * Einzige Tür für Änderungen aus den Bildschirmen (Teil 1, 1.10). Welle 2, Agent 2D.
 * Jede Funktion leitet an die aktive Datenquelle weiter und wirft nie.
 */
import type { Antwort, Ergebnis } from '@haushalt/shared/api';
import { nichtUmgesetzt } from '@haushalt/shared/nicht-umgesetzt';
import type {
  AnlassEingabe,
  BudgetEingabe,
  EinstellungSchluessel,
  EintragEingabe,
  GespeicherterFilterEingabe,
  KategorieEingabe,
  Person,
  VorlageEingabe,
  WunschEingabe,
  ZahlungsartEingabe,
} from '@haushalt/shared/typen';

/** Legt an (`basis_version = null`) oder ändert. */
export function speichereEintrag(_eintrag: EintragEingabe, _basis_version: number | null): Promise<Ergebnis<Antwort['eintrag_speichern']>> {
  return nichtUmgesetzt('speichereEintrag');
}
/** Setzt oder entfernt die Löschmarkierung („Rückgängig“). */
export function loescheEintrag(_id: string, _basis_version: number, _geloescht: boolean): Promise<Ergebnis<Antwort['eintrag_loeschen']>> {
  return nichtUmgesetzt('loescheEintrag');
}
export function korrigiereEintrag(_original_id: string, _neu: EintragEingabe | null): Promise<Ergebnis<Antwort['eintrag_korrigieren']>> {
  return nichtUmgesetzt('korrigiereEintrag');
}
export function speichereKategorien(_kategorien: KategorieEingabe[]): Promise<Ergebnis<Antwort['kategorien_speichern']>> {
  return nichtUmgesetzt('speichereKategorien');
}
export function speichereZahlungsarten(_zahlungsarten: ZahlungsartEingabe[]): Promise<Ergebnis<Antwort['zahlungsarten_speichern']>> {
  return nichtUmgesetzt('speichereZahlungsarten');
}
export function speichereFilter(_filter: GespeicherterFilterEingabe): Promise<Ergebnis<Antwort['filter_speichern']>> {
  return nichtUmgesetzt('speichereFilter');
}
export function speichereEinstellungen(_werte: Partial<Record<EinstellungSchluessel, string>>): Promise<Ergebnis<Antwort['einstellungen_speichern']>> {
  return nichtUmgesetzt('speichereEinstellungen');
}
export function setzeKontoGeprueft(_person: Person, _geprueft_bis: string): Promise<Ergebnis<Antwort['konto_geprueft_setzen']>> {
  return nichtUmgesetzt('setzeKontoGeprueft');
}
export function speichereVorlage(_vorlage: VorlageEingabe, _basis_version: number | null): Promise<Ergebnis<Antwort['wiederkehrend_speichern']>> {
  return nichtUmgesetzt('speichereVorlage');
}
export function schliesseAbrechnungAb(
  _bis_datum: string,
  _erwartet: { anzahl: number; summe_cent: number; saldo_cent: number },
): Promise<Ergebnis<Antwort['abrechnung_abschliessen']>> {
  return nichtUmgesetzt('schliesseAbrechnungAb');
}
export function setzeAusgeglichen(_id: string, _ausgeglichen_am: string): Promise<Ergebnis<Antwort['abrechnung_ausgeglichen']>> {
  return nichtUmgesetzt('setzeAusgeglichen');
}
export function nimmAbrechnungZurueck(_id: string): Promise<Ergebnis<Antwort['abrechnung_zuruecknehmen']>> {
  return nichtUmgesetzt('nimmAbrechnungZurueck');
}
export function meldeUeberallAb(): Promise<Ergebnis<Antwort['abmelden_ueberall']>> {
  return nichtUmgesetzt('meldeUeberallAb');
}
export function speichereBudgets(_budgets: BudgetEingabe[]): Promise<Ergebnis<Antwort['budget_speichern']>> {
  return nichtUmgesetzt('speichereBudgets');
}
export function speichereAnlass(_anlass: AnlassEingabe, _alter_name?: string): Promise<Ergebnis<Antwort['anlass_speichern']>> {
  return nichtUmgesetzt('speichereAnlass');
}
export function pruefeAbzeichen(): Promise<Ergebnis<Antwort['abzeichen_pruefen']>> {
  return nichtUmgesetzt('pruefeAbzeichen');
}
export function speichereWunsch(_wunsch: WunschEingabe): Promise<Ergebnis<Antwort['wunsch_speichern']>> {
  return nichtUmgesetzt('speichereWunsch');
}
export function waehleBelohnung(_id: string, _wunsch_id: string | 'zufall'): Promise<Ergebnis<Antwort['belohnung_speichern']>> {
  return nichtUmgesetzt('waehleBelohnung');
}
export function loeseBelohnungEin(_id: string): Promise<Ergebnis<Antwort['belohnung_speichern']>> {
  return nichtUmgesetzt('loeseBelohnungEin');
}
