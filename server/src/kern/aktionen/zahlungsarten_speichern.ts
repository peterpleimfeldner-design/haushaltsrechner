import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { pruefeZahlungsart } from '@haushalt/shared/validierung';
import type { AktionsKontext } from '../umgebung';
import { speichereStammliste } from './gemeinsam_2b';

/** Aktion `zahlungsarten_speichern` (Teil 1, 1.6): gleiche Regeln wie Kategorien; `konto` bleibt aktiv. */
export function zahlungsartenSpeichern(kontext: AktionsKontext, daten: Anfrage['zahlungsarten_speichern']): Antwort['zahlungsarten_speichern'] {
  const { liste, rev } = speichereStammliste(kontext, daten, 'Zahlungsarten', 'zahlungsarten', pruefeZahlungsart);
  return { zahlungsarten: liste, rev };
}
