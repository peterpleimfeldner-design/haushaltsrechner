/**
 * Tabelle Aktion → Funktion (Teil 1, 1.9). Legt Welle 0 an, danach ändert sie nur die Koordination.
 * Der Router ruft `AKTIONS_TABELLE[aktion](kontext, daten)` auf.
 */
import { AKTIONEN, type Aktion, type Anfrage, type Antwort } from '@haushalt/shared/api';
import { anmelden } from '../anmelden';
import type { AktionsKontext } from '../umgebung';
import { abmeldenUeberall } from './abmelden_ueberall';
import { abrechnungAbschliessen } from './abrechnung_abschliessen';
import { abrechnungAusgeglichen } from './abrechnung_ausgeglichen';
import { abrechnungZuruecknehmen } from './abrechnung_zuruecknehmen';
import { abzeichenPruefen } from './abzeichen_pruefen';
import { anlassSpeichern } from './anlass_speichern';
import { belegAuslesen } from './beleg_auslesen';
import { belegHolen } from './beleg_holen';
import { belohnungSpeichern } from './belohnung_speichern';
import { budgetSpeichern } from './budget_speichern';
import { eintragKorrigieren } from './eintrag_korrigieren';
import { eintragLoeschen } from './eintrag_loeschen';
import { eintragSpeichern } from './eintrag_speichern';
import { einstellungenSpeichern } from './einstellungen_speichern';
import { filterSpeichern } from './filter_speichern';
import { kategorienSpeichern } from './kategorien_speichern';
import { kontoGeprueftSetzen } from './konto_geprueft_setzen';
import { sync } from './sync';
import { wiederkehrendSpeichern } from './wiederkehrend_speichern';
import { wunschSpeichern } from './wunsch_speichern';
import { zahlungsartenSpeichern } from './zahlungsarten_speichern';

/** Signatur jeder Aktion. Fehler wirft sie als `AktionsFehler`. */
export type AktionsFunktion<A extends Aktion> = (kontext: AktionsKontext, daten: Anfrage[A]) => Antwort[A];

export const AKTIONS_TABELLE: { readonly [A in Aktion]: AktionsFunktion<A> } = {
  anmelden,
  sync,
  eintrag_speichern: eintragSpeichern,
  eintrag_loeschen: eintragLoeschen,
  eintrag_korrigieren: eintragKorrigieren,
  beleg_auslesen: belegAuslesen,
  beleg_holen: belegHolen,
  kategorien_speichern: kategorienSpeichern,
  zahlungsarten_speichern: zahlungsartenSpeichern,
  filter_speichern: filterSpeichern,
  einstellungen_speichern: einstellungenSpeichern,
  konto_geprueft_setzen: kontoGeprueftSetzen,
  wiederkehrend_speichern: wiederkehrendSpeichern,
  abrechnung_abschliessen: abrechnungAbschliessen,
  abrechnung_ausgeglichen: abrechnungAusgeglichen,
  abrechnung_zuruecknehmen: abrechnungZuruecknehmen,
  abmelden_ueberall: abmeldenUeberall,
  budget_speichern: budgetSpeichern,
  anlass_speichern: anlassSpeichern,
  abzeichen_pruefen: abzeichenPruefen,
  wunsch_speichern: wunschSpeichern,
  belohnung_speichern: belohnungSpeichern,
};

/** Wahr, wenn `wert` der Name einer bekannten Aktion ist (sicher gegen `__proto__` und Ähnliches). */
export function istAktion(wert: unknown): wert is Aktion {
  return typeof wert === 'string' && (AKTIONEN as readonly string[]).includes(wert);
}
