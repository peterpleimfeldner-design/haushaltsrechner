/**
 * Beträge lesen, zeigen und über den Ziffernblock eingeben (Teil 2, 2.1).
 * Gerechnet wird nur mit ganzen Cent und Ziffernfolgen, nie mit Kommazahlen.
 */

/** Taste des Ziffernblocks mit Komma-Taste. */
export type Taste = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'loeschen' | 'alles_loeschen';

const NBSP = ' ';
const MINUS = '−';

/** Höchstzahl der Ziffern vor dem Komma in der Betragseingabe (99.999,99 €). */
const MAX_VORKOMMA = 5;

/** Wandelt eine reine Ziffernfolge in eine Zahl um. */
function ziffernZuZahl(ziffern: string): number {
  let zahl = 0;
  for (const z of ziffern) zahl = zahl * 10 + (z.charCodeAt(0) - 48);
  return zahl;
}

/**
 * Text in Cent. Liefert `null`, wenn der Text kein eindeutiger Betrag ist.
 * Regeln: Teil 2, 2.1 (Punkt und Komma, Tausendertrennung, `,-`, Eurozeichen, Minus).
 */
export function leseBetrag(text: string): number | null {
  let t = text.replace(/[\s  ]/g, '').replace(/€|EUR/gi, '');
  let negativ = false;
  if (t.startsWith('-') || t.startsWith(MINUS)) {
    negativ = true;
    t = t.slice(1);
  }
  if (/[.,][-–]$/.test(t)) t = `${t.slice(0, -2)},00`;
  if (t === '' || !/^[\d.,]+$/.test(t)) return null;

  let ganz: string;
  let nachkomma = '';
  const letzterPunkt = t.lastIndexOf('.');
  const letztesKomma = t.lastIndexOf(',');

  if (letzterPunkt >= 0 && letztesKomma >= 0) {
    // Beide kommen vor: Das letzte ist das Dezimalzeichen, das andere trennt Tausender.
    const dezimal = letzterPunkt > letztesKomma ? '.' : ',';
    const tausender = dezimal === '.' ? ',' : '.';
    const pos = t.lastIndexOf(dezimal);
    ganz = t.slice(0, pos);
    nachkomma = t.slice(pos + 1);
    if (ganz.includes(dezimal)) return null;
    const gruppen = ganz.split(tausender);
    if (!/^\d{1,3}$/.test(gruppen[0] ?? '') || gruppen.slice(1).some((g) => !/^\d{3}$/.test(g))) return null;
    ganz = gruppen.join('');
    if (!/^\d{1,2}$/.test(nachkomma)) return null;
  } else if (letzterPunkt >= 0 || letztesKomma >= 0) {
    const zeichen = letzterPunkt >= 0 ? '.' : ',';
    const teile = t.split(zeichen);
    if (teile.length === 2) {
      const [vor = '', nach = ''] = teile;
      if (/^\d+$/.test(vor) && /^\d{1,2}$/.test(nach)) {
        ganz = vor;
        nachkomma = nach;
      } else if (zeichen === '.' && /^\d{1,3}$/.test(vor) && /^\d{3}$/.test(nach)) {
        // Nur der Punkt trennt allein Tausender; „23,456“ ist mehrdeutig und ergibt null (Tabelle in 2.1).
        ganz = vor + nach;
      } else {
        return null;
      }
    } else {
      // Mehrmals derselbe Punkt: nur als Tausendertrennung gültig (1.234.567).
      if (zeichen !== '.' || !/^\d{1,3}$/.test(teile[0] ?? '') || teile.slice(1).some((g) => !/^\d{3}$/.test(g))) return null;
      ganz = teile.join('');
    }
  } else {
    ganz = t;
  }

  if (!/^\d+$/.test(ganz)) return null;
  const cent = ziffernZuZahl(ganz) * 100 + ziffernZuZahl(nachkomma.padEnd(2, '0'));
  if (!Number.isSafeInteger(cent)) return null;
  return negativ ? -cent : cent;
}

/** Cent als Text mit Tausenderpunkt, Dezimalkomma, geschütztem Leerzeichen und Eurozeichen. */
export function zeigeBetrag(cent: number): string {
  const betrag = Math.abs(cent);
  const euro = Math.floor(betrag / 100);
  const rest = betrag % 100;
  const euroText = String(euro).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const vorzeichen = cent < 0 ? MINUS : '';
  return `${vorzeichen}${euroText},${String(rest).padStart(2, '0')}${NBSP}€`;
}

/** Wie `zeigeBetrag`, aber positive Beträge bekommen ein „+“. */
export function zeigeBetragMitVorzeichen(cent: number): string {
  return cent > 0 ? `+${zeigeBetrag(cent)}` : zeigeBetrag(cent);
}

/**
 * Ein Tastendruck im Betragsfeld. Der Zustand ist ein Text aus Ziffern und höchstens einem Komma.
 * Regeln: Teil 2, 2.1, Tabelle „Betragseingabe mit Komma-Taste“.
 */
export function tippeBetrag(text: string, taste: Taste): string {
  if (taste === 'alles_loeschen') return '';
  if (taste === 'loeschen') return text.slice(0, -1);
  const komma = text.indexOf(',');
  if (taste === ',') {
    if (komma >= 0) return text;
    return text === '' ? '0,' : `${text},`;
  }
  // Ziffer
  if (komma >= 0) {
    return text.length - komma - 1 >= 2 ? text : text + taste;
  }
  if (text === '0') return taste;
  if (text.length >= MAX_VORKOMMA) return text;
  return text + taste;
}

/** Cent ohne Vorzeichen aus dem Text des Betragsfelds. Leerer Text ergibt 0. */
export function betragAusEingabe(text: string): number {
  const [vor = '', nach = ''] = text.split(',');
  return ziffernZuZahl(vor) * 100 + ziffernZuZahl(nach.slice(0, 2).padEnd(2, '0'));
}

/** Text für das Betragsfeld aus einem vorhandenen Betrag (ohne Vorzeichen); ohne Komma bei vollen Euro. */
export function eingabeAusBetrag(cent: number): string {
  const betrag = Math.abs(cent);
  const euro = Math.floor(betrag / 100);
  const rest = betrag % 100;
  return rest === 0 ? String(euro) : `${euro},${String(rest).padStart(2, '0')}`;
}

/**
 * Kaufmännisch runden mit ganzen Zahlen: `floor((2·|z| + n) / (2·n))` mit dem Vorzeichen von `z`
 * (Teil 2, 2.10.3). `n` muss eine ganze Zahl ≥ 1 sein. Nur für Anzeigewerte.
 */
export function runde(z: number, n: number): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`runde: Teiler muss eine ganze Zahl ≥ 1 sein, war ${n}`);
  const ergebnis = Math.floor((2 * Math.abs(z) + n) / (2 * n));
  return z < 0 ? -ergebnis : ergebnis;
}
