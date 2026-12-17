/**
 * Paket `testdaten` (Teil 4): Generator der erfundenen Testdaten, Sonderfälle s01–s30,
 * Testfilter und die zweite, unabhängige Rechnung für alle Sollwerte.
 * Die erzeugten Dateien liegen in `testdaten/erzeugt/`, der Kontrollsatz in `testdaten/kontrollsatz.json`,
 * die Testfilter in `testdaten/testfilter.json`.
 */
export { alsGeliefert, DATEINAMEN, erzeugeDaten, erzeugeDateien, HEUTE, JETZT, STARTWERT_2025, STARTWERT_2026 } from './generator';
export { BETRAGSSUCHE_ANFRAGEN, erwartet, TESTFILTER } from './erwartet';
export { ANLASS_KAERNTEN, SONDERFAELLE, sonderfallEintraege, type Sonderfall } from './sonderfaelle';
export { findeGeheimnisse } from './pruefung';
export { mulberry32, type Zufall } from './zufall';
export * as zweitrechnung from './zweitrechnung';
