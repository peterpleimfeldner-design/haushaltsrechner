/**
 * Fotos vor dem Hochladen verkleinern (Teil 1, 1.10, „Bildverkleinerung“).
 * Richtet gedrehte Fotos auf, begrenzt die lange Seite und gibt JPEG aus.
 * Ziel: höchstens 900 kB, damit das Bild als Base64 unter 1,2 MB bleibt.
 */

/** Lange Seite eines normalen Fotos. */
export const LANGE_SEITE = 1600;
/** Lange Seite eines langen Kassenbons (schmaler als 1 : 2), damit die Schrift lesbar bleibt. */
export const LANGE_SEITE_BON = 2400;
/** Obergrenze der Datei in Bytes. */
export const ZIEL_BYTES = 900_000;

const QUALITAET = 0.8;
const QUALITAET_KNAPP = 0.65;
const SCHRUMPFEN = 0.8;
/** Kleiner wird ein Beleg nicht; darunter wäre er nicht mehr lesbar. */
const KLEINSTE_SEITE = 400;
const JPEG = 'image/jpeg';

export interface Verkleinert {
  blob: Blob;
  breite: number;
  hoehe: number;
}

/** Ein geladenes, schon aufgerichtetes Bild. */
export interface Bildquelle {
  breite: number;
  hoehe: number;
  quelle: CanvasImageSource;
  /** Gibt den Speicher frei (`ImageBitmap.close`). */
  schliesse(): void;
}

/** Laden und Zeichnen; im Browser über Canvas, in Tests über eine Attrappe. */
export interface Bildwerkzeuge {
  lade(datei: Blob): Promise<Bildquelle>;
  zeichne(bild: Bildquelle, breite: number, hoehe: number, qualitaet: number, typ: string): Promise<Blob>;
}

/** Zielgröße: lange Seite höchstens 1600 px, bei langen Bons 2400 px; nie vergrößern. */
export function zielmass(breite: number, hoehe: number): { breite: number; hoehe: number } {
  const lang = Math.max(breite, hoehe);
  const kurz = Math.min(breite, hoehe);
  const grenze = kurz * 2 < lang ? LANGE_SEITE_BON : LANGE_SEITE;
  return skaliere(breite, hoehe, Math.min(1, grenze / lang));
}

function skaliere(breite: number, hoehe: number, faktor: number): { breite: number; hoehe: number } {
  return {
    breite: Math.max(1, Math.round(breite * faktor)),
    hoehe: Math.max(1, Math.round(hoehe * faktor)),
  };
}

/** Verkleinert ein Foto auf JPEG; Ablauf in vier Stufen (Teil 1, 1.10). */
export async function verkleinere(datei: Blob, werkzeuge: Bildwerkzeuge = browserWerkzeuge()): Promise<Verkleinert> {
  const bild = await werkzeuge.lade(datei);
  try {
    let mass = zielmass(bild.breite, bild.hoehe);
    const zeichne = async (qualitaet: number): Promise<Blob> => {
      const blob = await werkzeuge.zeichne(bild, mass.breite, mass.hoehe, qualitaet, JPEG);
      if (blob.type !== JPEG) throw new Error('Der Browser kann das Foto nicht als JPEG speichern.');
      return blob;
    };

    let blob = await zeichne(QUALITAET);
    if (blob.size <= ZIEL_BYTES) return { blob, ...mass };

    blob = await zeichne(QUALITAET_KNAPP);
    while (blob.size > ZIEL_BYTES) {
      const kleiner = skaliere(mass.breite, mass.hoehe, SCHRUMPFEN);
      if (Math.max(kleiner.breite, kleiner.hoehe) < KLEINSTE_SEITE) break;
      mass = kleiner;
      blob = await zeichne(QUALITAET_KNAPP);
    }
    return { blob, ...mass };
  } finally {
    bild.schliesse();
  }
}

/** Werkzeuge des Browsers: `createImageBitmap` und `OffscreenCanvas` (Rückfall: `<canvas>`). */
export function browserWerkzeuge(): Bildwerkzeuge {
  return {
    async lade(datei) {
      const bitmap = await createImageBitmap(datei, { imageOrientation: 'from-image' });
      return { breite: bitmap.width, hoehe: bitmap.height, quelle: bitmap, schliesse: () => bitmap.close() };
    },
    async zeichne(bild, breite, hoehe, qualitaet, typ) {
      if (typeof OffscreenCanvas !== 'undefined') {
        const canvas = new OffscreenCanvas(breite, hoehe);
        male(canvas.getContext('2d'), bild, breite, hoehe);
        return canvas.convertToBlob({ type: typ, quality: qualitaet });
      }
      const canvas = document.createElement('canvas');
      canvas.width = breite;
      canvas.height = hoehe;
      male(canvas.getContext('2d'), bild, breite, hoehe);
      return new Promise<Blob>((fertig, fehler) =>
        canvas.toBlob((b) => (b ? fertig(b) : fehler(new Error('Das Foto ließ sich nicht umwandeln.'))), typ, qualitaet),
      );
    },
  };
}

function male(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null,
  bild: Bildquelle,
  breite: number,
  hoehe: number,
): void {
  if (!ctx) throw new Error('Der Browser kann das Foto nicht verkleinern.');
  // Weißer Grund: durchsichtige Stellen (PNG) würden im JPEG sonst schwarz.
  ctx.fillStyle = 'white'; // technischer Grund des JPEG, keine Farbe eines Themes
  ctx.fillRect(0, 0, breite, hoehe);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bild.quelle, 0, 0, breite, hoehe);
}
