/**
 * Einzige Tür für Änderungen aus den Bildschirmen (Teil 1, 1.10). Welle 2, Agent 2D.
 * Jede Funktion baut die Nutzlast (mit neuer `op_id`), leitet an die aktive Datenquelle weiter,
 * lädt danach den Zustand neu und wirft nie.
 */
import type { Anfrage, Antwort, Ergebnis, SchreibAktion } from '@haushalt/shared/api';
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
import type { EchteQuelle } from '../daten/echt';
import { aktiveQuelle, ladeAusQuelle } from './index';

export function neueId(): string {
  return globalThis.crypto.randomUUID();
}

async function fuehreAus<A extends SchreibAktion>(aktion: A, daten: Anfrage[A]): Promise<Ergebnis<Antwort[A]>> {
  const q = aktiveQuelle();
  if (!q) return { ok: false, code: 'NICHT_ANGEMELDET', text: 'Bitte anmelden.' };
  let e: Ergebnis<Antwort[A]>;
  try {
    e = await q.fuehreAus(aktion, daten);
  } catch (f) {
    e = { ok: false, code: 'SERVER', text: f instanceof Error ? f.message : String(f) };
  }
  await ladeAusQuelle();
  return e;
}

function echt(): EchteQuelle | null {
  const q = aktiveQuelle();
  return q && q.art === 'echt' && 'loeseKonflikt' in q ? (q as EchteQuelle) : null;
}

/** Legt an (`basis_version = null`) oder ändert. */
export function speichereEintrag(eintrag: EintragEingabe, basis_version: number | null): Promise<Ergebnis<Antwort['eintrag_speichern']>> {
  return fuehreAus('eintrag_speichern', { op_id: neueId(), basis_version, eintrag });
}
/** Setzt oder entfernt die Löschmarkierung („Rückgängig“). */
export function loescheEintrag(id: string, basis_version: number, geloescht: boolean): Promise<Ergebnis<Antwort['eintrag_loeschen']>> {
  return fuehreAus('eintrag_loeschen', { op_id: neueId(), id, basis_version, geloescht });
}
export function korrigiereEintrag(original_id: string, neu: EintragEingabe | null): Promise<Ergebnis<Antwort['eintrag_korrigieren']>> {
  return fuehreAus('eintrag_korrigieren', { op_id: neueId(), original_id, storno_id: neueId(), neu });
}
export function speichereKategorien(kategorien: KategorieEingabe[]): Promise<Ergebnis<Antwort['kategorien_speichern']>> {
  return fuehreAus('kategorien_speichern', { op_id: neueId(), kategorien });
}
export function speichereZahlungsarten(zahlungsarten: ZahlungsartEingabe[]): Promise<Ergebnis<Antwort['zahlungsarten_speichern']>> {
  return fuehreAus('zahlungsarten_speichern', { op_id: neueId(), zahlungsarten });
}
export function speichereFilter(filter: GespeicherterFilterEingabe): Promise<Ergebnis<Antwort['filter_speichern']>> {
  return fuehreAus('filter_speichern', { op_id: neueId(), filter });
}
export function speichereEinstellungen(werte: Partial<Record<EinstellungSchluessel, string>>): Promise<Ergebnis<Antwort['einstellungen_speichern']>> {
  return fuehreAus('einstellungen_speichern', { op_id: neueId(), werte });
}
export function setzeKontoGeprueft(person: Person, geprueft_bis: string): Promise<Ergebnis<Antwort['konto_geprueft_setzen']>> {
  return fuehreAus('konto_geprueft_setzen', { op_id: neueId(), person, geprueft_bis });
}
export function speichereVorlage(vorlage: VorlageEingabe, basis_version: number | null): Promise<Ergebnis<Antwort['wiederkehrend_speichern']>> {
  return fuehreAus('wiederkehrend_speichern', { op_id: neueId(), basis_version, vorlage });
}
export function schliesseAbrechnungAb(
  bis_datum: string,
  erwartet: { anzahl: number; summe_cent: number; saldo_cent: number },
): Promise<Ergebnis<Antwort['abrechnung_abschliessen']>> {
  return fuehreAus('abrechnung_abschliessen', { op_id: neueId(), id: neueId(), bis_datum, erwartet });
}
export function setzeAusgeglichen(id: string, ausgeglichen_am: string): Promise<Ergebnis<Antwort['abrechnung_ausgeglichen']>> {
  return fuehreAus('abrechnung_ausgeglichen', { op_id: neueId(), id, ausgeglichen_am });
}
export function nimmAbrechnungZurueck(id: string): Promise<Ergebnis<Antwort['abrechnung_zuruecknehmen']>> {
  return fuehreAus('abrechnung_zuruecknehmen', { op_id: neueId(), id });
}
export function meldeUeberallAb(): Promise<Ergebnis<Antwort['abmelden_ueberall']>> {
  return fuehreAus('abmelden_ueberall', { op_id: neueId() });
}
export function speichereBudgets(budgets: BudgetEingabe[]): Promise<Ergebnis<Antwort['budget_speichern']>> {
  return fuehreAus('budget_speichern', { op_id: neueId(), budgets });
}
export function speichereAnlass(anlass: AnlassEingabe, alter_name?: string): Promise<Ergebnis<Antwort['anlass_speichern']>> {
  return fuehreAus('anlass_speichern', { op_id: neueId(), anlass, ...(alter_name !== undefined ? { alter_name } : {}) });
}
export function pruefeAbzeichen(): Promise<Ergebnis<Antwort['abzeichen_pruefen']>> {
  return fuehreAus('abzeichen_pruefen', { op_id: neueId() });
}
export function speichereWunsch(wunsch: WunschEingabe): Promise<Ergebnis<Antwort['wunsch_speichern']>> {
  return fuehreAus('wunsch_speichern', { op_id: neueId(), wunsch });
}
export function waehleBelohnung(id: string, wunsch_id: string | 'zufall'): Promise<Ergebnis<Antwort['belohnung_speichern']>> {
  return fuehreAus('belohnung_speichern', { op_id: neueId(), id, schritt: 'wunsch', wunsch_id });
}
export function loeseBelohnungEin(id: string): Promise<Ergebnis<Antwort['belohnung_speichern']>> {
  return fuehreAus('belohnung_speichern', { op_id: neueId(), id, schritt: 'eingeloest' });
}

// ───────────── Belege ─────────────

/** Foto lesen lassen (ohne Netz: Foto bleibt im Handy, die ID beginnt mit `lokal:`). */
export async function leseBeleg(bild: Blob, beleg_id: string = neueId()): Promise<Antwort['beleg_auslesen']> {
  const q = aktiveQuelle();
  if (!q) return { beleg_datei_id: '', vorschlag: null, ki_fehler: null };
  const r = await q.leseBeleg(bild, beleg_id);
  await ladeAusQuelle();
  return r;
}

export async function holeBeleg(beleg_datei_id: string): Promise<Blob | null> {
  return (await aktiveQuelle()?.holeBeleg(beleg_datei_id)) ?? null;
}

// ───────────── Warteschlange und Konflikte (nur echt) ─────────────

/** „Meine Fassung“ oder „Fassung des anderen“. */
export async function loeseKonflikt(op_id: string, wahl: 'meine' | 'andere'): Promise<void> {
  await echt()?.loeseKonflikt(op_id, wahl);
  await ladeAusQuelle();
}

/** „Verwerfen“ einer nicht gesendeten Aktion. */
export async function verwerfeAktion(op_id: string): Promise<void> {
  await echt()?.verwerfe(op_id);
  await ladeAusQuelle();
}

/** „Bearbeiten“ bzw. erneut senden einer nicht gesendeten Aktion. */
export async function wiederholeAktion(op_id: string, neueDaten?: unknown): Promise<void> {
  await echt()?.wiederhole(op_id, neueDaten);
  await ladeAusQuelle();
}

/** Alles Wartende jetzt senden (z. B. Knopf „Jetzt senden“). */
export async function sendeJetzt(): Promise<void> {
  await echt()?.sendeJetzt();
  await ladeAusQuelle();
}
