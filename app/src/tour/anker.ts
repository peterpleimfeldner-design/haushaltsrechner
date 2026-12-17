/**
 * Anker der Tour als Vertrag (Teil 3, 3.11). Bildschirme setzen `data-tour={ANKER.x}` an die genannten Elemente.
 * Nach Welle 0 ändert die Liste nur die Koordination.
 */
export const ANKER = {
  // Start
  saldo: 'saldo',
  plus: 'plus',
  hilfe: 'hilfe',
  // Erfassen
  ziffernblock: 'ziffernblock',
  schnellvorlagen: 'schnellvorlagen',
  haendler: 'haendler',
  teilung: 'teilung',
  zahlungsart: 'zahlungsart',
  foto: 'foto',
  speichern: 'speichern',
  duplikat: 'duplikat',
  // Prüfen
  betrag: 'betrag',
  // Abrechnung
  ergebnis: 'ergebnis',
  // Auswertung
  filter: 'filter',
  // Mehr → Darstellung
  themen: 'themen',
} as const;

export type AnkerName = (typeof ANKER)[keyof typeof ANKER];

/** Bildschirm je Anker (für den Test TU15 in Welle 4). */
export const ANKER_BILDSCHIRM: { readonly [A in AnkerName]: string } = {
  saldo: '/',
  plus: '/',
  hilfe: '/',
  ziffernblock: '/erfassen',
  schnellvorlagen: '/erfassen',
  haendler: '/erfassen',
  teilung: '/erfassen',
  zahlungsart: '/erfassen',
  foto: '/erfassen',
  speichern: '/erfassen',
  duplikat: '/erfassen',
  betrag: '/pruefen',
  ergebnis: '/abrechnung',
  filter: '/auswertung',
  themen: '/mehr/darstellung',
};
