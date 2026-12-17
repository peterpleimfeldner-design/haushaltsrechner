/**
 * Gezeichneter Beispielbon für den Foto-Schritt der Tour (Teil 3, 3.11): „Billa, 23,45 €“.
 * Die Tour legt ihn statt eines Kamerabilds ein. Eigene Farben sind hier erlaubt (Teil 4, TH5).
 * Erfundener Bon: keine echte Filiale, keine echte Adresse.
 */
import { zeigeDatum } from '@haushalt/shared/datum';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Datum } from '@haushalt/shared/typen';

/** Posten des Bons; die Summe ist 23,45 €. */
const POSTEN: readonly { text: string; cent: number }[] = [
  { text: 'Vollkornbrot', cent: 349 },
  { text: 'Milch 1 l', cent: 159 },
  { text: 'Äpfel 1 kg', cent: 299 },
  { text: 'Bergkäse', cent: 589 },
  { text: 'Kaffee 500 g', cent: 699 },
  { text: 'Butter', cent: 250 },
];

const BREITE = 320;
const ZEILE = 22;

/** Betrag ohne Währungszeichen, z. B. `23,45`. */
function betrag(cent: number): string {
  return zeigeBetrag(cent).replace(/\s*€\s*/, '').trim();
}

function maskiere(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Der Bon als SVG-Text. Gleiches Datum ergibt dieselbe Zeichnung. */
export function beispielbonSvg(datum: Datum): string {
  const summe = POSTEN.reduce((s, p) => s + p.cent, 0);
  const kopf = 118;
  const fuss = kopf + POSTEN.length * ZEILE + 24;
  const hoehe = fuss + 120;
  const zacken = Array.from({ length: BREITE / 16 + 1 }, (_, i) => `${i * 16},${hoehe - (i % 2 === 0 ? 0 : 8)}`).join(' ');
  const zeilen = POSTEN.map(
    (p, i) =>
      `<g data-posten-cent="${p.cent}"><text x="24" y="${kopf + i * ZEILE}">${maskiere(p.text)}</text>` +
      `<text x="${BREITE - 24}" y="${kopf + i * ZEILE}" text-anchor="end">${betrag(p.cent)}</text></g>`,
  ).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BREITE} ${hoehe}" width="${BREITE}" height="${hoehe}" role="img" aria-label="Beispielbon: Billa, ${betrag(summe)} Euro">` +
    `<polygon points="0,0 ${BREITE},0 ${zacken.split(' ').reverse().join(' ')}" fill="#fbfaf6" stroke="#d8d4c8"/>` +
    `<g font-family="ui-monospace, Consolas, monospace" font-size="15" fill="#222222">` +
    `<rect x="${BREITE / 2 - 58}" y="20" width="116" height="38" rx="4" fill="#ffd400"/>` +
    `<text x="${BREITE / 2}" y="47" text-anchor="middle" font-size="24" font-weight="700" fill="#d2001e">BILLA</text>` +
    `<text x="${BREITE / 2}" y="80" text-anchor="middle" font-size="12">Beispielfiliale · Musterstraße 1</text>` +
    `<text x="${BREITE / 2}" y="96" text-anchor="middle" font-size="12">${zeigeDatum(datum)} 17:42</text>` +
    zeilen +
    `<line x1="24" x2="${BREITE - 24}" y1="${fuss - 14}" y2="${fuss - 14}" stroke="#222222" stroke-dasharray="4 3"/>` +
    `<text x="24" y="${fuss + 8}" font-size="18" font-weight="700">SUMME EUR</text>` +
    `<text x="${BREITE - 24}" y="${fuss + 8}" text-anchor="end" font-size="18" font-weight="700">${betrag(summe)}</text>` +
    `<text x="24" y="${fuss + 36}" font-size="12">Bankomat</text>` +
    `<text x="${BREITE - 24}" y="${fuss + 36}" text-anchor="end" font-size="12">${betrag(summe)}</text>` +
    `<text x="${BREITE / 2}" y="${fuss + 72}" text-anchor="middle" font-size="12">Danke für Ihren Einkauf!</text>` +
    `</g></svg>`
  );
}

/** Der Bon als Datei, wie ihn die Tour an `leseBeleg` übergibt. */
export function beispielbonDatei(datum: Datum): Blob {
  return new Blob([beispielbonSvg(datum)], { type: 'image/svg+xml' });
}
