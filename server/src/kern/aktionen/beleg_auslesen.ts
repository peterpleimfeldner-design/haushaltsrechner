import type { Anfrage, Antwort, BelegVorschlag, KiFehler } from '@haushalt/shared/api';
import type { Kategorie } from '@haushalt/shared/typen';
import { leseBelegAus } from '../gemini';
import { liesBlatt } from '../tabellenzugriff';
import { AktionsFehler, type AktionsKontext, type Zeile } from '../umgebung';

/** Höchstlänge des Bilds als Base64 (Teil 1, 1.4: `ZU_GROSS`). */
export const BILD_MAX_ZEICHEN = 3_000_000;
/** Frist des Zwischenspeichers für das Ergebnis je `beleg_id` (10 Minuten). */
export const ERGEBNIS_SEKUNDEN = 600;

const ENDUNG: Record<Anfrage['beleg_auslesen']['mime'], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const BELEG_ID_MUSTER = /^[A-Za-z0-9_-]{1,64}$/;
const BASE64_MUSTER = /^[A-Za-z0-9+/]+={0,2}$/;

function ungueltig(feld: string, grund: string): never {
  throw new AktionsFehler('UNGUELTIG', `Beleg: ${grund}`, { felder: [{ feld, grund }] });
}

function pruefe(daten: Anfrage['beleg_auslesen']): void {
  if (typeof daten.beleg_id !== 'string' || !BELEG_ID_MUSTER.test(daten.beleg_id)) ungueltig('beleg_id', 'ungültige beleg_id');
  if (typeof daten.mime !== 'string' || !Object.prototype.hasOwnProperty.call(ENDUNG, daten.mime)) ungueltig('mime', 'nur JPEG, PNG oder WebP');
  if (typeof daten.bild_base64 !== 'string' || daten.bild_base64 === '') ungueltig('bild_base64', 'Bild fehlt');
  if (daten.bild_base64.length > BILD_MAX_ZEICHEN) {
    throw new AktionsFehler('ZU_GROSS', 'Das Bild ist zu groß. Bitte stärker verkleinern.');
  }
  if (!BASE64_MUSTER.test(daten.bild_base64)) ungueltig('bild_base64', 'kein Base64');
  if (typeof daten.auslesen !== 'boolean') ungueltig('auslesen', 'kein Wahrheitswert');
}

function aktiveKategorien(kontext: AktionsKontext): Kategorie[] {
  return liesBlatt(kontext.umgebung.tabellen, 'Kategorien').map((z) => ({
    id: String(z.id),
    name: String(z.name),
    symbol: String(z.symbol ?? ''),
    reihenfolge: Number(z.reihenfolge ?? 0),
    aktiv: z.aktiv === true,
    geaendert_am: String(z.geaendert_am ?? ''),
    rev: Number(z.rev ?? 0),
  }));
}

interface Gespeichert {
  vorschlag: BelegVorschlag | null;
  ki_fehler: KiFehler | null;
}

/** Aktion `beleg_auslesen` (Teil 1, 1.6 bzw. 1.12). Ein Fehler der KI ist kein Fehler der Aktion. */
export function belegAuslesen(kontext: AktionsKontext, daten: Anfrage['beleg_auslesen']): Antwort['beleg_auslesen'] {
  pruefe(daten);
  const { umgebung, heute } = kontext;

  // (2) Ablage unter der Sperre, damit zwei gleichzeitige Aufrufe nur eine Datei anlegen.
  const ordner = ['Belege', heute.slice(0, 7)];
  const name = `${heute}_${daten.beleg_id}.${ENDUNG[daten.mime]}`;
  const beleg_datei_id = umgebung.sperre.mit(
    () => umgebung.ablage.finde(ordner, name) ?? umgebung.ablage.lege(ordner, name, daten.mime, daten.bild_base64),
  );
  if (!daten.auslesen) return { beleg_datei_id, vorschlag: null, ki_fehler: null };

  // (3) Ergebnis aus dem Zwischenspeicher oder von Gemini.
  const schluessel = `beleg_ki_${daten.beleg_id}`;
  const gespeichert = umgebung.zwischenspeicher.hole(schluessel);
  if (gespeichert !== null) {
    try {
      const alt = JSON.parse(gespeichert) as Gespeichert;
      return { beleg_datei_id, vorschlag: alt.vorschlag, ki_fehler: alt.ki_fehler };
    } catch {
      // kaputter Eintrag: neu auslesen
    }
  }

  const ergebnis = leseBelegAus(umgebung, daten.mime, daten.bild_base64, aktiveKategorien(kontext), heute);
  if (ergebnis.aufgerufen) {
    const zeile: Zeile = {
      zeit: kontext.jetzt_text,
      person: kontext.person ?? '',
      modell: ergebnis.modell,
      prompt_tokens: ergebnis.tokens?.prompt ?? 0,
      antwort_tokens: ergebnis.tokens?.antwort ?? 0,
      gesamt_tokens: ergebnis.tokens?.gesamt ?? 0,
      dauer_ms: ergebnis.dauer_ms,
      ergebnis: ergebnis.ki_fehler ?? 'ok',
      beleg_datei_id,
    };
    // Anhängen nur unter der Sperre: Zwei gleichzeitige Aufrufe träfen sonst dieselbe letzte Zeile.
    umgebung.sperre.mit(() => umgebung.tabellen.haengeAn('Kosten', [zeile]));
  }
  // Nur endgültige Ergebnisse merken; vorübergehende Fehler sollen beim nächsten Versuch neu fragen.
  if (ergebnis.ki_fehler === null || ergebnis.ki_fehler === 'KEIN_BELEG') {
    const wert: Gespeichert = { vorschlag: ergebnis.vorschlag, ki_fehler: ergebnis.ki_fehler };
    umgebung.zwischenspeicher.setze(schluessel, JSON.stringify(wert), ERGEBNIS_SEKUNDEN);
  }
  return { beleg_datei_id, vorschlag: ergebnis.vorschlag, ki_fehler: ergebnis.ki_fehler };
}
