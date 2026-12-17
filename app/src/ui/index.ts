/**
 * Bausteine der Oberfläche (Teil 3, 3.7). Sie bekommen ihre Daten als Eigenschaften und kennen weder
 * Zustand noch Datenquelle. Die Gestaltung steht in `stil/grund.css` und nutzt nur Tokens.
 * `Avatar` und `Logo` liegen in `app/src/avatare/` (Agent 1J).
 */
export { Auswahl, type AuswahlOption, type AuswahlProps } from './Auswahl';
export { Balkendiagramm, type DiagrammLinie, type DiagrammSchritt, type LinienArt } from './Balkendiagramm';
export { Band, type BandArt } from './Band';
export { Betragsfeld, zerlegeEingabe } from './Betragsfeld';
export { darfBewegen, zaehle } from './bewegt';
export { Blatt } from './Blatt';
export { DiagrammRahmen, Legende } from './DiagrammRahmen';
export { FilterBlatt } from './FilterBlatt';
export { FilterLeiste, type FilterKriterium } from './FilterLeiste';
export { Fortschrittsbalken } from './Fortschrittsbalken';
export { Gerippe } from './Gerippe';
export { HilfeKnopf } from './HilfeKnopf';
export { Hinweis, HINWEIS_DAUER_MS, type HinweisArt } from './Hinweis';
export { Knopf, type KnopfArt, type KnopfZustand } from './Knopf';
export { Leer } from './Leer';
export { Navigation, NAVIGATION } from './Navigation';
export { PersonWahl } from './PersonWahl';
export { Rangbalken, type RangZeile } from './Rangbalken';
export { Scheinwerfer } from './Scheinwerfer';
export { Schnellvorlagen } from './Schnellvorlagen';
export { Seilzug } from './Seilzug';
export { Sprechblase, type Rechteck } from './Sprechblase';
export { Stapeldiagramm, type StapelGruppe, type StapelSpalte, UEBRIGE } from './Stapeldiagramm';
export { Symbol, SYMBOLE, type SymbolName } from './Symbol';
export { Teilungsbalken } from './Teilungsbalken';
export { TeilungWahl, type Teilung } from './TeilungWahl';
export { ThemaVorschau } from './ThemaVorschau';
export { Vergleichszeile, vergleichsSatz } from './Vergleichszeile';
export { Vorschlagsliste } from './Vorschlagsliste';
export { Zaehler } from './Zaehler';
export { ZahlungsartWahl, type ZahlungsartKurz } from './ZahlungsartWahl';
export { Zeile, type ZeilenStatus } from './Zeile';
export { ZeitraumBlatt, ZeitraumWahl, type ZeitraumArt } from './ZeitraumWahl';
export { Betragsvorschlaege, Ziffernblock, type Betragsvorschlag } from './Ziffernblock';
