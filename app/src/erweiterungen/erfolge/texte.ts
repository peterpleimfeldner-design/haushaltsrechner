/**
 * Namen, Sätze und Symbole der Abzeichen (Teil 2, 2.13.6; Texte nach Teil 3, 3.8, geprüft mit `klartext`).
 * Die App nennt nur, was erreicht ist. Was man einander schenkt, steht nur auf den Wunschlisten.
 */
import { zeigeDatum } from '@haushalt/shared/datum';
import type { AbzeichenId, Namen, Person } from '@haushalt/shared/typen';
import { BookCheck, CalendarCheck, CalendarRange, Camera, Check, Images, Layers, List, PiggyBank, SearchCheck, type LucideProps } from 'lucide-preact';
import type { ComponentType } from 'preact';

export interface AbzeichenText {
  /** Kurz, für Karte und Kreis. */
  name: string;
  /** Ein Satz: was erreicht ist oder was es braucht. */
  satz: string;
  symbol: ComponentType<LucideProps>;
}

export const ABZEICHEN: Record<AbzeichenId, AbzeichenText> = {
  erstes_foto: { name: 'Erster Beleg mit Foto', satz: 'Einen Beleg mit Foto eingetragen.', symbol: Camera },
  eintraege_50: { name: '50 Belege eingetragen', satz: '50 Belege selbst eingetragen.', symbol: List },
  eintraege_250: { name: '250 Belege eingetragen', satz: '250 Belege selbst eingetragen.', symbol: Layers },
  nachtrag_10: { name: 'Kontoprüfer', satz: '10 Belege beim Prüfen des Kontos nachgetragen.', symbol: SearchCheck },
  erster_abschluss: { name: 'Erste Abrechnung', satz: 'Die erste Abrechnung gemeinsam abgeschlossen.', symbol: Check },
  serie_3: { name: 'Drei Monate', satz: 'Drei Monate in Folge pünktlich abgeschlossen.', symbol: CalendarCheck },
  serie_6: { name: 'Ein halbes Jahr', satz: 'Sechs Monate in Folge pünktlich abgeschlossen.', symbol: CalendarRange },
  fotos_50: { name: '50 Belege fotografiert', satz: 'Gemeinsam 50 Belege mit Foto, jede Person mindestens 10.', symbol: Images },
  konten_geprueft: { name: 'Beide Konten geprüft', satz: 'Beide Konten bis zum Monatsende geprüft, zwischen dem 1. und 10. des Folgemonats.', symbol: BookCheck },
  budget_gesamt: { name: 'Budget eingehalten', satz: 'Einen ganzen Monat unter dem Gesamtbudget geblieben.', symbol: PiggyBank },
};

export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** „14.12.“ */
export function kurzesDatum(datum: string): string {
  return datum === '' ? '' : zeigeDatum(datum).slice(0, 6);
}

export function andere(p: Person): Person {
  return p === 'A' ? 'B' : 'A';
}

/** „3 Monate in Folge pünktlich abgeschlossen“ */
export function serieSatz(laenge: number): string {
  if (laenge === 0) return 'Noch kein Monat pünktlich abgeschlossen.';
  return `${laenge} ${laenge === 1 ? 'Monat' : 'Monate'} in Folge pünktlich abgeschlossen`;
}

/** Text der Karte auf der Startseite. */
export function meldeSatz(abzeichen_id: AbzeichenId, empfaenger: Person, team: boolean, ich: Person, namen: Namen): string {
  const name = ABZEICHEN[abzeichen_id].name;
  if (team) return `Gemeinsam erreicht: ${name}`;
  return empfaenger === ich ? `Neues Abzeichen: ${name}` : `${namen[empfaenger]} hat ein neues Abzeichen: ${name}`;
}
