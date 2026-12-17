/**
 * Ausgabe einer Exportdatei: über „Teilen“ des Handys (Android: direkt an Drive oder Mail),
 * sonst als Download über einen Link (Teil 1, 1.10).
 */

export type Ausgabe = 'geteilt' | 'heruntergeladen' | 'abgebrochen';

/** Was die Ausgabe vom Browser braucht; in Tests ersetzbar. */
export interface AusgabeUmgebung {
  navigator: Pick<Navigator, 'share'> & { canShare?: (daten?: ShareData) => boolean };
  document: Pick<Document, 'createElement' | 'body'>;
  URL: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;
  /** Verzögert das Freigeben der Adresse, bis der Download begonnen hat. */
  spaeter: (f: () => void) => void;
}

function browserUmgebung(): AusgabeUmgebung {
  return { navigator, document, URL, spaeter: (f) => setTimeout(f, 30_000) };
}

export async function gibAus(blob: Blob, dateiname: string, umgebung: AusgabeUmgebung = browserUmgebung()): Promise<Ausgabe> {
  const datei = new File([blob], dateiname, { type: blob.type });
  const daten: ShareData = { files: [datei], title: dateiname };
  if (typeof umgebung.navigator.share === 'function' && umgebung.navigator.canShare?.(daten)) {
    try {
      await umgebung.navigator.share(daten);
      return 'geteilt';
    } catch (fehler) {
      // Abbruch durch die Person: nichts weiter tun. Andere Fehler: Download als Rückfall.
      if (fehler instanceof DOMException && fehler.name === 'AbortError') return 'abgebrochen';
    }
  }
  const adresse = umgebung.URL.createObjectURL(blob);
  const link = umgebung.document.createElement('a');
  link.href = adresse;
  link.download = dateiname;
  link.rel = 'noopener';
  umgebung.document.body.append(link);
  link.click();
  link.remove();
  umgebung.spaeter(() => umgebung.URL.revokeObjectURL(adresse));
  return 'heruntergeladen';
}
