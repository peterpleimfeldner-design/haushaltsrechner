/**
 * Was Start und Einträge aus dem Zustand gemeinsam brauchen: den Bestand als ein Objekt (für Export und
 * Andockstellen), den heutigen Tag der aktiven Quelle und die Einstellungen am Gerät als Hook.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { heuteWien } from '@haushalt/shared/datum';
import { useEffect, useState } from 'preact/hooks';
import { beobachteEinstellungen, leseEinstellungen, type Einstellungen as GeraeteEinstellungen } from '../../einstellungen/index';
import {
  abrechnungen,
  abzeichen,
  anlaesse,
  budgets,
  eintraege,
  gemeinsameEinstellungen,
  alleFilter,
  kategorien,
  namen,
  person,
  pruefstand,
  quelle,
  wiederkehrend,
  wuensche,
  zahlungsarten,
} from '../../zustand/index';

/** Kalendertag der aktiven Quelle (Vorführung und Tests stellen ihn fest), sonst heute in Wien. */
export function heute(): string {
  return quelle.value?.heute() ?? heuteWien(new Date());
}

/** Der Bestand aus den Signalen des Zustands. */
export function bestandAusZustand(): Bestand {
  return {
    eintraege: eintraege.value,
    kategorien: kategorien.value,
    zahlungsarten: zahlungsarten.value,
    filter: alleFilter.value,
    abrechnungen: abrechnungen.value,
    pruefstand: pruefstand.value,
    wiederkehrend: wiederkehrend.value,
    einstellungen: gemeinsameEinstellungen.value,
    budgets: budgets.value,
    anlaesse: anlaesse.value,
    abzeichen: abzeichen.value,
    wuensche: wuensche.value,
    namen: namen.value,
    person: person.value,
  };
}

/** Einstellungen dieses Geräts; folgt jeder Änderung (auch aus „Mehr → Darstellung“). */
export function useGeraeteEinstellungen(): GeraeteEinstellungen {
  const [werte, setzeWerte] = useState(leseEinstellungen);
  useEffect(() => beobachteEinstellungen(setzeWerte), []);
  return werte;
}
