/**
 * Hilfen für die Tests von Agent 2A (Einträge, Abgleich, Wiederkehrendes).
 * Alle Daten sind erfunden.
 */
import { heuteWien } from '@haushalt/shared/datum';
import type { EintragEingabe, Person, VorlageEingabe } from '@haushalt/shared/typen';
import { expect } from 'vitest';
import { zeitpunktText } from '../src/kern/router';
import { ergaenzeStartwerte } from '../src/kern/tabellenzugriff';
import { AktionsFehler, type AktionsKontext } from '../src/kern/umgebung';
import { erzeugeTestUmgebung, type TestUmgebung, type TestUmgebungOptionen } from './attrappen/index';

/** Umgebung mit Startwerten (Kategorien, Zahlungsarten, Meta …), Uhr 1.12.2026 09:00 Wien. */
export function umgebungMitStart(opt: TestUmgebungOptionen = {}): TestUmgebung {
  const u = erzeugeTestUmgebung(opt);
  ergaenzeStartwerte(u.tabellen, zeitpunktText(u.uhr.jetzt()));
  return u;
}

/** Kontext wie ihn der Router baut. */
export function kontext(u: TestUmgebung, person: Person = 'A'): AktionsKontext {
  const jetzt = u.uhr.jetzt();
  return { umgebung: u, aktion: 'sync', person, jetzt, jetzt_text: zeitpunktText(jetzt), heute: heuteWien(jetzt) };
}

let zaehler = 0;
/** Eindeutige, erfundene ID. */
export function neueId(praefix = 'e'): string {
  zaehler++;
  return `${praefix}-${String(zaehler).padStart(6, '0')}`;
}

export function eingabe(teil: Partial<EintragEingabe> = {}): EintragEingabe {
  return {
    id: neueId(),
    datum: '2026-11-28',
    betrag_cent: 2345,
    haendler: 'Billa',
    kategorie_id: 'lebensmittel',
    bezahlt_von: 'A',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    anlass: '',
    notiz: '',
    beleg_datei_id: '',
    quelle: 'hand',
    kein_duplikat: false,
    ...teil,
  };
}

export function vorlageEingabe(teil: Partial<VorlageEingabe> = {}): VorlageEingabe {
  return {
    id: neueId('v'),
    haendler: 'Energie AG',
    betrag_cent: 8900,
    kategorie_id: 'strom',
    bezahlt_von: 'A',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    intervall_monate: 1,
    tag_im_monat: 5,
    start_datum: '2026-09-05',
    ende_datum: '',
    aktiv: true,
    notiz: '',
    ...teil,
  };
}

/** Erwartet, dass `arbeit` einen `AktionsFehler` mit `code` wirft, und liefert ihn. */
export function erwarteFehler(arbeit: () => unknown, code: string): AktionsFehler {
  try {
    arbeit();
  } catch (f) {
    expect(f).toBeInstanceOf(AktionsFehler);
    expect((f as AktionsFehler).code).toBe(code);
    return f as AktionsFehler;
  }
  throw new Error(`Kein Fehler, erwartet war ${code}`);
}

/** Rohzeilen des Blatts `Einträge`. */
export function eintragsZeilen(u: TestUmgebung) {
  return u.tabellen.lies('Einträge');
}
