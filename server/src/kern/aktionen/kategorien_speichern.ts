import type { Anfrage, Antwort } from '@haushalt/shared/api';
import { pruefeKategorie } from '@haushalt/shared/validierung';
import type { AktionsKontext } from '../umgebung';
import { speichereStammliste } from './gemeinsam_2b';

/** Aktion `kategorien_speichern` (Teil 1, 1.6): Anlegen, Umbenennen, Reihenfolge, Abschalten; `sonstiges` bleibt aktiv. */
export function kategorienSpeichern(kontext: AktionsKontext, daten: Anfrage['kategorien_speichern']): Antwort['kategorien_speichern'] {
  const { liste, rev } = speichereStammliste(kontext, daten, 'Kategorien', 'kategorien', pruefeKategorie);
  return { kategorien: liste, rev };
}
