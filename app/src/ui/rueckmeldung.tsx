/**
 * Zentraler Hinweis nach Aktionen („Gespeichert. Rückgängig“, Teil 3, 3.8). Die Hülle zeigt `<Rueckmeldung />`
 * einmal über der Navigation; Bildschirme rufen nur `zeigeRueckmeldung`. Der Hinweis überlebt so das Schließen
 * eines Blatts und den Wechsel der Seite. Höchstens ein Hinweis gleichzeitig; ein neuer ersetzt den alten.
 *
 * Ohne Hülle (Tests einzelner Bildschirme) zeichnet `zeigeRueckmeldung` in einen eigenen Platz am Ende von `<body>`.
 */
import { render } from 'preact';
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { Hinweis, type HinweisArt } from './Hinweis';

export interface RueckmeldungDaten {
  nr: number;
  art: HinweisArt;
  text: string;
  aktion?: { text: string; onClick: () => void };
}

/** Der sichtbare Hinweis. */
export const rueckmeldung = signal<RueckmeldungDaten | null>(null);

let nr = 0;
let eingehaengt = 0;
let platz: HTMLElement | null = null;

function ErsatzPlatz() {
  return <Anzeige />;
}

function Anzeige() {
  const r = rueckmeldung.value;
  if (!r) return null;
  const weg = () => {
    if (rueckmeldung.peek()?.nr === r.nr) rueckmeldung.value = null;
  };
  return (
    <Hinweis
      key={r.nr}
      art={r.art}
      text={r.text}
      aktion={
        r.aktion
          ? {
              text: r.aktion.text,
              onClick: () => {
                weg();
                r.aktion!.onClick();
              },
            }
          : undefined
      }
      onEnde={weg}
    />
  );
}

/** Platz der Hülle für den Hinweis. */
export function Rueckmeldung() {
  useEffect(() => {
    eingehaengt++;
    if (platz) {
      render(null, platz);
      platz.remove();
      platz = null;
    }
    return () => {
      eingehaengt--;
    };
  }, []);
  return <Anzeige />;
}

export function zeigeRueckmeldung(art: HinweisArt, text: string, aktion?: { text: string; onClick: () => void }): void {
  rueckmeldung.value = { nr: ++nr, art, text, aktion };
  if (eingehaengt > 0 || typeof document === 'undefined') return;
  if (!platz || !document.body.contains(platz)) {
    platz = document.createElement('div');
    platz.className = 'rueckmeldung-platz';
    document.body.appendChild(platz);
    render(<ErsatzPlatz />, platz);
  }
}

/** Nimmt den sichtbaren Hinweis weg (Tests, Seitenwechsel ohne Rückmeldung). */
export function entferneRueckmeldung(): void {
  rueckmeldung.value = null;
}
