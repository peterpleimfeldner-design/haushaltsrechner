/**
 * Tests I1–I5 (Teil 4): Verkleinern von Fotos vor dem Hochladen.
 * Canvas und `createImageBitmap` ersetzt eine Attrappe; die echte Prüfung geschieht im End-to-End-Test.
 */
import { describe, expect, it } from 'vitest';
import {
  LANGE_SEITE,
  LANGE_SEITE_BON,
  ZIEL_BYTES,
  verkleinere,
  zielmass,
  type Bildquelle,
  type Bildwerkzeuge,
} from '../../src/bild/verkleinern';

interface Aufruf {
  breite: number;
  hoehe: number;
  qualitaet: number;
  typ: string;
}

/**
 * Attrappe: „lädt“ ein Bild mit fester Größe und „zeichnet“ ein JPEG, dessen Größe
 * aus Bildpunkten und Qualität folgt (`bytesJePixel(qualitaet)`).
 */
function attrappe(
  breite: number,
  hoehe: number,
  bytesJePixel: (qualitaet: number) => number = () => 0.1,
  ausgabeTyp?: string,
): { werkzeuge: Bildwerkzeuge; aufrufe: Aufruf[]; geschlossen: () => boolean } {
  const aufrufe: Aufruf[] = [];
  let zu = false;
  const quelle: Bildquelle = {
    breite,
    hoehe,
    quelle: {} as CanvasImageSource,
    schliesse: () => {
      zu = true;
    },
  };
  return {
    aufrufe,
    geschlossen: () => zu,
    werkzeuge: {
      lade: async () => quelle,
      zeichne: async (_bild, b, h, qualitaet, typ) => {
        aufrufe.push({ breite: b, hoehe: h, qualitaet, typ });
        const groesse = Math.round(b * h * bytesJePixel(qualitaet));
        // Nur Größe und Typ zählen; kein echter Speicher, auch bei riesigen Werten.
        return { size: groesse, type: ausgabeTyp ?? typ } as Blob;
      },
    },
  };
}

const foto = new Blob([new Uint8Array(10)], { type: 'image/jpeg' });

describe('zielmass', () => {
  it('I1: 4000 × 3000 → lange Seite 1600', () => {
    expect(zielmass(4000, 3000)).toEqual({ breite: 1600, hoehe: 1200 });
    expect(zielmass(3000, 4000)).toEqual({ breite: 1200, hoehe: 1600 });
  });

  it('I2: 1000 × 4000 (langer Bon) → lange Seite 2400', () => {
    expect(zielmass(1000, 4000)).toEqual({ breite: 600, hoehe: 2400 });
    expect(zielmass(4000, 1000)).toEqual({ breite: 2400, hoehe: 600 });
  });

  it('genau 1 : 2 gilt noch nicht als langer Bon', () => {
    expect(zielmass(2000, 4000)).toEqual({ breite: 800, hoehe: 1600 });
  });

  it('I3: kleines Bild wird nicht vergrößert', () => {
    expect(zielmass(800, 600)).toEqual({ breite: 800, hoehe: 600 });
    expect(zielmass(500, 2000)).toEqual({ breite: 500, hoehe: 2000 });
  });

  it('Grenzwerte stimmen mit dem Plan überein', () => {
    expect(LANGE_SEITE).toBe(1600);
    expect(LANGE_SEITE_BON).toBe(2400);
    expect(ZIEL_BYTES).toBe(900_000);
  });
});

describe('verkleinere', () => {
  it('I1: zeichnet 4000 × 3000 auf 1600 × 1200 mit Qualität 0,8', async () => {
    const a = attrappe(4000, 3000);
    const r = await verkleinere(foto, a.werkzeuge);
    expect(r).toMatchObject({ breite: 1600, hoehe: 1200 });
    expect(a.aufrufe).toEqual([{ breite: 1600, hoehe: 1200, qualitaet: 0.8, typ: 'image/jpeg' }]);
    expect(a.geschlossen()).toBe(true);
  });

  it('I2: langer Bon auf 600 × 2400', async () => {
    const a = attrappe(1000, 4000);
    const r = await verkleinere(foto, a.werkzeuge);
    expect(r).toMatchObject({ breite: 600, hoehe: 2400 });
  });

  it('I3: kleines Bild bleibt in seiner Größe', async () => {
    const a = attrappe(640, 480);
    const r = await verkleinere(foto, a.werkzeuge);
    expect(r).toMatchObject({ breite: 640, hoehe: 480 });
    expect(a.aufrufe[0]).toMatchObject({ breite: 640, hoehe: 480 });
  });

  it('I4: Ergebnis über 900 kB → zweite Stufe mit Qualität 0,65', async () => {
    // 1600 × 1200 = 1 920 000 Bildpunkte: bei 0,8 → 960 000 Bytes, bei 0,65 → 576 000 Bytes.
    const a = attrappe(4000, 3000, (q) => (q >= 0.8 ? 0.5 : 0.3));
    const r = await verkleinere(foto, a.werkzeuge);
    expect(a.aufrufe.map((x) => x.qualitaet)).toEqual([0.8, 0.65]);
    expect(r.blob.size).toBeLessThanOrEqual(ZIEL_BYTES);
    expect(r).toMatchObject({ breite: 1600, hoehe: 1200 });
  });

  it('I4: immer noch zu groß → lange Seite × 0,8 und erneut', async () => {
    // 0,6 Bytes je Bildpunkt bei 0,65: 1600 × 1200 → 1 152 000; 1280 × 960 → 737 280.
    const a = attrappe(4000, 3000, (q) => (q >= 0.8 ? 0.8 : 0.6));
    const r = await verkleinere(foto, a.werkzeuge);
    expect(a.aufrufe.map((x) => [x.breite, x.hoehe, x.qualitaet])).toEqual([
      [1600, 1200, 0.8],
      [1600, 1200, 0.65],
      [1280, 960, 0.65],
    ]);
    expect(r).toMatchObject({ breite: 1280, hoehe: 960 });
    expect(r.blob.size).toBeLessThanOrEqual(ZIEL_BYTES);
  });

  it('I4: hört auch bei einem hartnäckigen Bild auf', async () => {
    const a = attrappe(4000, 3000, () => 1000);
    const r = await verkleinere(foto, a.werkzeuge);
    expect(a.aufrufe.length).toBeLessThan(20);
    expect(r.breite).toBeGreaterThan(0);
  });

  it('I5: Ausgabe ist image/jpeg', async () => {
    const a = attrappe(4000, 3000);
    const r = await verkleinere(foto, a.werkzeuge);
    expect(r.blob.type).toBe('image/jpeg');
    expect(a.aufrufe.every((x) => x.typ === 'image/jpeg')).toBe(true);
  });

  it('I5: liefert der Browser kein JPEG, gibt es einen Fehler', async () => {
    const a = attrappe(4000, 3000, () => 0.1, 'image/png');
    await expect(verkleinere(foto, a.werkzeuge)).rejects.toThrow(/JPEG/);
  });

  it('schließt das geladene Bild auch nach einem Fehler', async () => {
    const a = attrappe(4000, 3000, () => 0.1, 'image/png');
    await expect(verkleinere(foto, a.werkzeuge)).rejects.toThrow();
    expect(a.geschlossen()).toBe(true);
  });
});
