/**
 * Karte „Dein November: 1.304,13 €“ auf der Startseite und der Merker „gesehen“ am Gerät (Teil 3, 3.13).
 * Liegt im ersten Laden (die Startseite fragt die Karte synchron ab), deshalb klein und ohne die
 * Rechenlogik aus `shared/zusatz/rueckblick.ts`.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { aendereEinstellungen, leseEinstellungen } from '../../einstellungen/index';
import type { Karte } from '../index';

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** So viele gesehene Monate merkt sich das Gerät. */
const HOECHSTENS_GEMERKT = 24;

/** Vormonat von `heute` als `JJJJ-MM`. */
export function vormonatVon(heute: string): string {
  const jahr = Number(heute.slice(0, 4));
  const monat = Number(heute.slice(5, 7));
  return monat === 1 ? `${jahr - 1}-12` : `${jahr}-${String(monat - 1).padStart(2, '0')}`;
}

export function istGesehen(monat: string): boolean {
  return leseEinstellungen().zusatz.rueckblick_gesehen.includes(monat);
}

/** Merkt am Gerät, dass der Rückblick auf `monat` angesehen ist; die Karte verschwindet. */
export function markiereGesehen(monat: string): void {
  if (istGesehen(monat)) return;
  aendereEinstellungen((e) => ({
    ...e,
    zusatz: { ...e.zusatz, rueckblick_gesehen: [...e.zusatz.rueckblick_gesehen, monat].slice(-HOECHSTENS_GEMERKT) },
  }));
}

/** Karte für den Vormonat, solange er Einträge hat und sein Rückblick auf diesem Gerät nicht angesehen ist. */
export function rueckblickKarte(bestand: Bestand, heute: string): Karte | null {
  const monat = vormonatVon(heute);
  if (istGesehen(monat)) return null;
  let summe = 0;
  let anzahl = 0;
  for (const e of bestand.eintraege) {
    if (e.geloescht || !e.datum.startsWith(`${monat}-`)) continue;
    summe += e.betrag_cent;
    anzahl++;
  }
  if (anzahl === 0) return null;
  return {
    id: `rueckblick-${monat}`,
    text: `Dein ${MONATE[Number(monat.slice(5, 7)) - 1]}: ${zeigeBetrag(summe)}`,
    symbol: 'kalender',
    pfad: `/rueckblick/${monat}`,
    weg: () => markiereGesehen(monat),
  };
}
