/**
 * `Blatt` von unten (Teil 3, 3.6 und 3.7): volle Höhe oder Inhaltshöhe, Zustände offen und schließend.
 * `role="dialog"` mit Fokusfalle; der Fokus kehrt zum Auslöser zurück. Schließt mit Wischen nach unten
 * (am Griff), mit der Zurück-Taste von Android (Verlaufseintrag beim Öffnen), mit Escape und mit
 * „Schließen“. Die Zurück-Taste verlässt die App nie aus einem offenen Blatt heraus.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { darfBewegen } from './bewegt';
import { HilfeKnopf } from './HilfeKnopf';
import { Knopf } from './Knopf';
import { fokussierbare } from './tastatur';

/** Dauer des Schließens (M4, `--dauer-mittel`). */
export const BLATT_SCHLIESSEN_MS = 220;
/** So weit (px) muss man am Griff nach unten wischen. */
const WISCH_SCHWELLE = 80;

export interface BlattProps {
  offen: boolean;
  titel: string;
  onSchliessen: () => void;
  hoehe?: 'voll' | 'inhalt';
  /** Feste Zeile unten (z. B. „Zurücksetzen“ und „n Einträge zeigen“). */
  fuss?: ComponentChildren;
  /** Zeigt „?“ in der Titelzeile. */
  onHilfe?: () => void;
  children?: ComponentChildren;
}

let naechsteNummer = 0;

/**
 * Wie lange (ms) ein offenes Blatt, das aus dem Baum verschwindet, seinen Verlaufseintrag für einen Nachfolger
 * bereithält. Preact baut ein Blatt neu auf, wenn sich um es herum etwas ändert (neuer Datenstand: Eintrag
 * geladen, gespeichert, Vorführung beendet). Ohne diese Übergabe nahm das alte Blatt per `history.back()` den
 * Eintrag weg, während das neue schon einen eigenen anlegte; das spätere `popstate` schloss dann das neue Blatt
 * oder holte eine alte Adresse zurück (Stabilitätstest 18.12.2026). Preact ruft Effekte spätestens nach 35 ms auf.
 */
const UEBERGABE_MS = 120;

interface Uebergabe {
  nummer: number;
  hash: string;
  uhr: ReturnType<typeof setTimeout>;
}
let uebergabe: Uebergabe | null = null;

/** Verlaufseintrag eines verschwundenen offenen Blatts übernehmen, wenn er noch obenauf liegt. */
function uebernimmVerlaufseintrag(): number | null {
  const u = uebergabe;
  if (!u) return null;
  uebergabe = null;
  clearTimeout(u.uhr);
  const obenauf = (history.state as { blatt?: number } | null)?.blatt === u.nummer && location.hash === u.hash;
  if (obenauf) return u.nummer;
  raeumeAuf(u.nummer, u.hash);
  return null;
}

/** Verlaufseintrag eines geschlossenen Blatts zurücknehmen (oder nur die Markierung, wenn die Seite gewechselt hat). */
function raeumeAuf(nummer: number, hashBeimOeffnen: string): void {
  if ((history.state as { blatt?: number } | null)?.blatt !== nummer) return;
  // Hat jemand die Seite inzwischen ersetzt (Tour, `geheZu(…, { ersetzen: true })`), führte `back()` zurück
  // auf die alte Seite. Dann nur die Markierung entfernen.
  if (location.hash === hashBeimOeffnen) history.back();
  else {
    const { blatt: _weg, ...rest } = (history.state ?? {}) as Record<string, unknown>;
    history.replaceState(rest, '');
  }
}

export function Blatt({ offen, titel, onSchliessen, hoehe = 'inhalt', fuss, onHilfe, children }: BlattProps) {
  const titelId = useId();
  const [sichtbar, setzeSichtbar] = useState(offen);
  const [schliessend, setzeSchliessend] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const ausloeser = useRef<HTMLElement | null>(null);
  const schliessen = useRef(onSchliessen);
  schliessen.current = onSchliessen;
  const wischStart = useRef<number | null>(null);
  /** Gerade offen (für das Aufräumen: Schließen oder Verschwinden?). */
  const istOffen = useRef(offen);
  istOffen.current = offen;

  // Öffnen: Verlaufseintrag, Fokus hinein. Schließen: Verlaufseintrag zurücknehmen, Fokus zurück.
  useEffect(() => {
    if (!offen) return;
    const uebernommen = uebernimmVerlaufseintrag();
    let nummer: number;
    if (uebernommen !== null) {
      nummer = uebernommen;
    } else {
      naechsteNummer += 1;
      nummer = naechsteNummer;
      history.pushState({ ...(history.state ?? {}), blatt: nummer }, '');
    }
    let perZurueck = false;
    ausloeser.current = document.activeElement as HTMLElement | null;
    const hashBeimOeffnen = location.hash;
    const zurueck = () => {
      perZurueck = true;
      schliessen.current();
    };
    window.addEventListener('popstate', zurueck);
    setzeSichtbar(true);
    setzeSchliessend(false);
    const wurzel = dialog.current;
    if (wurzel) {
      const ziel = wurzel.querySelector<HTMLElement>('[autofocus]') ?? fokussierbare(wurzel)[0] ?? wurzel;
      ziel.focus();
    }
    return () => {
      window.removeEventListener('popstate', zurueck);
      const eigenerEintrag = (history.state as { blatt?: number } | null)?.blatt === nummer;
      if (!perZurueck && eigenerEintrag) {
        if (istOffen.current) {
          // Verschwindet, ohne geschlossen zu werden: Ein Nachfolger darf den Eintrag übernehmen.
          if (uebergabe) raeumeAuf(uebergabe.nummer, uebergabe.hash);
          if (uebergabe) clearTimeout(uebergabe.uhr);
          const u: Uebergabe = {
            nummer,
            hash: hashBeimOeffnen,
            uhr: setTimeout(() => {
              if (uebergabe !== u) return;
              uebergabe = null;
              raeumeAuf(nummer, hashBeimOeffnen);
            }, UEBERGABE_MS),
          };
          uebergabe = u;
        } else {
          raeumeAuf(nummer, hashBeimOeffnen);
        }
      }
      const zurueckZu = ausloeser.current;
      if (zurueckZu && document.contains(zurueckZu)) zurueckZu.focus();
    };
  }, [offen]);

  // Schließen: mit Bewegung kurz „schließend“, dann weg.
  useEffect(() => {
    if (offen || !sichtbar) return;
    if (!darfBewegen()) {
      setzeSichtbar(false);
      return;
    }
    setzeSchliessend(true);
    const uhr = setTimeout(() => {
      setzeSichtbar(false);
      setzeSchliessend(false);
    }, BLATT_SCHLIESSEN_MS);
    return () => clearTimeout(uhr);
  }, [offen, sichtbar]);

  if (!sichtbar && !offen) return null;

  // Ein Textfeld im Blatt antippen öffnet die Tastatur des Handys; danach das Feld ins Bild holen, damit es nicht
  // unter Tastatur oder festem Fuß liegt (Rückmeldung 18.12.2026: Notizfeld „gab es nicht“).
  const zeigeFeld = (e: FocusEvent) => {
    const ziel = e.target as HTMLElement | null;
    if (!ziel || !(ziel instanceof HTMLInputElement || ziel instanceof HTMLTextAreaElement)) return;
    if (ziel instanceof HTMLInputElement && ['date', 'file', 'checkbox', 'radio', 'button'].includes(ziel.type)) return;
    setTimeout(() => {
      if (document.activeElement === ziel && typeof ziel.scrollIntoView === 'function') ziel.scrollIntoView({ block: 'nearest' });
    }, 300);
  };

  const tasten = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      schliessen.current();
      return;
    }
    if (e.key !== 'Tab' || !dialog.current) return;
    const liste = fokussierbare(dialog.current);
    if (liste.length === 0) return;
    const erstes = liste[0]!;
    const letztes = liste[liste.length - 1]!;
    if (e.shiftKey && document.activeElement === erstes) {
      e.preventDefault();
      letztes.focus();
    } else if (!e.shiftKey && document.activeElement === letztes) {
      e.preventDefault();
      erstes.focus();
    }
  };

  return (
    <div class="blatt-ebene" data-zustand={schliessend ? 'schliessend' : 'offen'}>
      <div class="blatt-schleier" aria-hidden="true" onClick={() => schliessen.current()} />
      <div
        ref={dialog}
        class="blatt"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titelId}
        tabIndex={-1}
        data-zustand={schliessend ? 'schliessend' : 'offen'}
        data-hoehe={hoehe}
        onKeyDown={tasten}
      >
        <div
          class="blatt-griff"
          aria-hidden="true"
          onPointerDown={(e) => {
            wischStart.current = e.clientY;
          }}
          onPointerUp={(e) => {
            const start = wischStart.current;
            wischStart.current = null;
            if (start !== null && e.clientY - start > WISCH_SCHWELLE) schliessen.current();
          }}
          onPointerCancel={() => {
            wischStart.current = null;
          }}
        />
        <div class="blatt-kopf">
          <Knopf art="text" symbol="schliessen" beschriftung="Schließen" onClick={() => schliessen.current()} />
          <h2 class="blatt-titel" id={titelId}>
            {titel}
          </h2>
          {onHilfe ? <HilfeKnopf onClick={onHilfe} /> : null}
        </div>
        <div class="blatt-inhalt" onFocusIn={zeigeFeld}>
          {children}
        </div>
        {fuss ? <div class="blatt-fuss">{fuss}</div> : null}
      </div>
    </div>
  );
}

/**
 * Führt `fn` aus, nachdem ein gerade geschlossenes Blatt seinen Verlaufseintrag zurückgenommen hat
 * (`history.back()` meldet sich mit `popstate`). Sonst hielte z. B. die Tour dieses `popstate` für die
 * Zurück-Taste. Höchstens `ms` warten.
 */
export function nachDemSchliessen(fn: () => void, ms = 400): void {
  if (typeof window === 'undefined') {
    fn();
    return;
  }
  let fertig = false;
  const los = () => {
    if (fertig) return;
    fertig = true;
    window.removeEventListener('popstate', los);
    clearTimeout(uhr);
    // Erst nach den übrigen Empfängern dieses Ereignisses.
    setTimeout(fn, 0);
  };
  window.addEventListener('popstate', los);
  const uhr = setTimeout(los, ms);
}
