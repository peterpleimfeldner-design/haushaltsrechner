/**
 * „Gespeichert. Rückgängig“ (Teil 3, 3.8). Der Hinweis muss das Schließen des Blatts überleben; die Hülle zeigt
 * bis Welle 4 nur die Hinweise der Datenquelle. Deshalb zeichnet diese Datei den Baustein `Hinweis` in einen
 * eigenen Platz am Ende von `<body>`. Höchstens ein Hinweis gleichzeitig.
 */
import { render } from 'preact';
import { Hinweis, type HinweisArt } from '../../ui/index';

let platz: HTMLElement | null = null;

function holePlatz(): HTMLElement {
  if (platz && document.body.contains(platz)) return platz;
  platz = document.createElement('div');
  platz.className = 'erfassen-rueckmeldung';
  document.body.appendChild(platz);
  return platz;
}

export function zeigeRueckmeldung(art: HinweisArt, text: string, aktion?: { text: string; onClick: () => void }): void {
  const ort = holePlatz();
  const weg = () => render(null, ort);
  render(
    <Hinweis
      art={art}
      text={text}
      aktion={aktion ? { text: aktion.text, onClick: () => { weg(); aktion.onClick(); } } : undefined}
      onEnde={weg}
    />,
    ort,
  );
}

/** Nimmt einen sichtbaren Hinweis weg (Tests, Seitenwechsel ohne Rückmeldung). */
export function entferneRueckmeldung(): void {
  if (platz) render(null, platz);
}
