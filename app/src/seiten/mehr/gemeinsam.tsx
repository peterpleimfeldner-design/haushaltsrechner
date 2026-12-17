/** Gemeinsame Teile der Unterseiten von „Mehr“: Kopf mit Zurück und „?“, Schalter, Meldung, Fehlertexte. */
import type { ComponentChildren } from 'preact';
import type { Ergebnis } from '@haushalt/shared/api';
import { geraetOnline } from '../../pwa/registrierung';
import { geheZu } from '../../router';
import { Gerippe } from '../../ui/Gerippe';
import { HilfeKnopf } from '../../ui/HilfeKnopf';
import { Symbol } from '../../ui/Symbol';
import { geladen, netz, quellenArt } from '../../zustand/index';
import { TEXT } from './texte';

export function Kopf({ titel, zurueck = '/mehr', tour }: { titel: string; zurueck?: string; tour?: string }) {
  return (
    <header class="mehr-kopf">
      <a class="symbolknopf" href={`#${zurueck}`} aria-label="Zurück">
        <Symbol name="zurueck" />
      </a>
      <h1 id="mehr-titel" data-tour={tour}>
        {titel}
      </h1>
      <HilfeKnopf onClick={() => geheZu('/hilfe')} />
    </header>
  );
}

export interface SchalterProps {
  name: string;
  satz?: string;
  an: boolean;
  onWechsel: (an: boolean) => void;
  gesperrt?: boolean;
  /** Unterpunkt einer anderen Zeile (eingerückt). */
  unter?: boolean;
}

export function Schalter({ name, satz, an, onWechsel, gesperrt = false, unter = false }: SchalterProps) {
  return (
    <button
      type="button"
      class="schalter mehr-schalter"
      data-unter={unter ? 'ja' : undefined}
      role="switch"
      aria-checked={an ? 'true' : 'false'}
      disabled={gesperrt}
      onClick={() => onWechsel(!an)}
    >
      <span class="mehr-schalter-text">
        <span class="mehr-schalter-name">{name}</span>
        {satz ? <span class="nebentext">{satz}</span> : null}
      </span>
      <span class="schalter-bahn" aria-hidden="true">
        <span class="schalter-knopf" />
      </span>
    </button>
  );
}

export type MeldungArt = 'gut' | 'fehler' | 'hinweis';

export function Meldung({ art, children }: { art: MeldungArt; children: ComponentChildren }) {
  return (
    <p class="mehr-meldung" data-art={art} role={art === 'fehler' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}

/** Text zu einem gescheiterten Ergebnis, `null` bei Erfolg. */
export function fehlerText(e: Ergebnis<unknown>): string | null {
  if (e.ok) return null;
  if (e.code === 'VORFUEHRUNG') return TEXT.vorfuehrung;
  if (e.code === 'UNGUELTIG') return TEXT.ungueltig;
  return TEXT.fehler;
}

/** Meldung nach dem Speichern: offline mit dem Satz, dass später gesendet wird. */
export function erfolgText(): string {
  return istOnline() || quellenArt.value === 'vorfuehrung' ? TEXT.gespeichert : TEXT.offlineGespeichert;
}

export function istOnline(): boolean {
  return geraetOnline.value && netz.value === 'online';
}

export function istVorfuehrung(): boolean {
  return quellenArt.value === 'vorfuehrung';
}

/** Gerippe, solange der erste Bestand fehlt. */
export function Laedt({ children }: { children: ComponentChildren }) {
  if (!geladen.value) return <Gerippe form="zeilen" anzahl={5} />;
  return <>{children}</>;
}

/** Verschiebt das Element an `i` um `schritt` und setzt die Reihenfolge neu (0, 1, 2 …). */
export function verschiebe<T extends { reihenfolge: number }>(liste: readonly T[], i: number, schritt: -1 | 1): T[] {
  const j = i + schritt;
  if (j < 0 || j >= liste.length) return [...liste];
  const neu = [...liste];
  [neu[i], neu[j]] = [neu[j]!, neu[i]!];
  return neu.map((x, k) => ({ ...x, reihenfolge: k }));
}
