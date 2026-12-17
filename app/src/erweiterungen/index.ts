/**
 * Andockstellen der Zusatzfunktionen (Teil 1, 1.12). Vertrag aus Welle 0; danach ändert ihn nur die Koordination.
 *
 * Start, Mehr, Auswertung und Erfassen zeigen nur, was aktive Erweiterungen liefern, und kennen keine
 * Zusatzfunktion beim Namen. Eine Zusatzfunktion entfernt man, indem man ihre Zeile aus `erweiterungen`
 * nimmt (Test ZU31). Welle 0 liefert sechs Rümpfe, die nichts anzeigen; ihre Seiten sind Platzhalter.
 * Jede Erweiterung lädt ihre Seiten und Bausteine per `import()` (eigene Bündelteile, Test Z6).
 */
import type { Bestand } from '@haushalt/shared/bestand';
import type { EintragEingabe } from '@haushalt/shared/typen';
import type { ComponentType } from 'preact';
import type { Komponente, SeitenProps } from '../router';
import type { AnsichtProps } from '../seiten/auswertung/vertrag';
import { anlaesse } from './anlaesse/index';
import { budget } from './budget/index';
import { erfolge } from './erfolge/index';
import { fixkosten } from './fixkosten/index';
import { rueckblick } from './rueckblick/index';
import { sparpotenzial } from './sparpotenzial/index';

export type ErweiterungsId = 'budget' | 'anlaesse' | 'rueckblick' | 'fixkosten' | 'sparpotenzial' | 'erfolge';

/** Eine Hinweiszeile auf der Startseite. */
export interface Karte {
  /** Eindeutig je Erweiterung, z. B. `rueckblick-2026-11`. */
  id: string;
  /** Ein ganzer Satz. */
  text: string;
  /** Name aus der festen Symbolliste von `ui/Symbol`. */
  symbol: string;
  /** Ziel beim Antippen (Pfad für `geheZu`), z. B. `/rueckblick/2026-11`. */
  pfad?: string;
  /** Kann weggetippt werden; dann ruft die Startseite `weg()`. */
  weg?: () => void;
}

/** Stand des Erfassen-Blatts, wie ihn Erweiterungen lesen (Felder können noch fehlen). */
export type EintragEntwurf = Partial<EintragEingabe>;

/** Props einer zusätzlichen Ansicht in der Auswertung (gleich wie die Ansichten des Grundumfangs). */
export type { AnsichtProps };

export interface Erweiterung {
  id: ErweiterungsId;
  /** Liest den Schalter aus den gemeinsamen Einstellungen (Blatt `Einstellungen`). */
  aktiv: (einstellungen: Record<string, string>) => boolean;
  /** Eigene Seiten, per `import()` geladen. */
  routen?: { pfad: string; seite: () => Promise<Komponente<SeitenProps>> }[];
  /** Hinweiszeilen auf der Startseite. */
  startKarten?: ((bestand: Bestand, heute: string) => Karte | null)[];
  /** Zeilen unter „Mehr“. */
  mehrEintraege?: { text: string; symbol: string; pfad: string }[];
  /** Zusätzliche Ansichten in B6. */
  auswertungAnsichten?: { id: string; name: string; ansicht: Komponente<AnsichtProps> }[];
  /** Karten unter den Kennzahlen in B6. */
  auswertungKarten?: Komponente<AnsichtProps>[];
  /** Ein Satz unter dem Betrag im Erfassen-Blatt, oder `null`. */
  erfassenHinweis?: (entwurf: EintragEntwurf, bestand: Bestand, heute: string) => string | null;
  /** Vorbelegung im Erfassen-Blatt (z. B. Anlass im Urlaub); überschreibt nie angefasste Felder. */
  erfassenVorbelegung?: (entwurf: EintragEntwurf, bestand: Bestand) => Partial<EintragEntwurf>;
  /** Auf der Seite „Abgeschlossen“ in B5 (Feier, Serie). */
  nachAbschluss?: ComponentType<{ abrechnung_id: string }>;
}

/** Alle Zusatzfunktionen in fester Reihenfolge. */
export const erweiterungen: Erweiterung[] = [budget, anlaesse, rueckblick, fixkosten, sparpotenzial, erfolge];

/** Nur die eingeschalteten. */
export function aktiveErweiterungen(liste: readonly Erweiterung[], einstellungen: Record<string, string>): Erweiterung[] {
  return liste.filter((e) => e.aktiv(einstellungen));
}
