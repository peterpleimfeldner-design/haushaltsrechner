/**
 * Gemeinsame Vertragstests für jede Datenquelle (Teil 1, 1.10; Tests W13 und TU1).
 * Aufruf aus dem Test der jeweiligen Quelle:
 *
 *   pruefeDatenquelle('echt', async () => ({ quelle: await baueEchteQuelle(…), aufraeumen }));
 *
 * Jede Fabrik liefert eine frische Quelle mit einem Bestand, der mindestens die Startkategorien
 * (darunter `sonstiges`) enthält. Die Datei endet nicht auf `.test.ts` und läuft deshalb nicht allein.
 */
import { AKTIONEN, type Anfrage } from '@haushalt/shared/api';
import { istGueltigesDatum } from '@haushalt/shared/datum';
import { KATEGORIE_SONSTIGES, type EintragEingabe } from '@haushalt/shared/typen';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Datenquelle } from '../../src/daten/quelle';

export interface QuellenFabrik {
  (): Promise<{ quelle: Datenquelle; aufraeumen?: () => Promise<void> }>;
}

let zaehler = 0;
/** Eindeutige, gültige UUID für Tests (Version 4, feste Form). */
export function testUuid(): string {
  zaehler++;
  const teil = zaehler.toString(16).padStart(12, '0');
  return `00000000-0000-4000-8000-${teil}`;
}

/** Ein gültiger Eintrag zum Speichern. */
export function beispielEintrag(heute: string, anders: Partial<EintragEingabe> = {}): EintragEingabe {
  return {
    id: testUuid(),
    datum: heute,
    betrag_cent: 2345,
    haendler: 'Billa',
    kategorie_id: KATEGORIE_SONSTIGES,
    bezahlt_von: 'A',
    teil_art: 'V',
    teil_a: 1,
    teil_b: 1,
    zahlungsart_id: 'konto',
    anlass: '',
    notiz: '',
    beleg_datei_id: '',
    quelle: 'hand',
    kein_duplikat: false,
    ...anders,
  };
}

const BESTAND_FELDER = [
  'eintraege',
  'kategorien',
  'zahlungsarten',
  'filter',
  'abrechnungen',
  'pruefstand',
  'wiederkehrend',
  'einstellungen',
  'budgets',
  'anlaesse',
  'abzeichen',
  'wuensche',
  'namen',
  'person',
] as const;

export function pruefeDatenquelle(name: string, fabrik: QuellenFabrik): void {
  describe(`Vertrag Datenquelle: ${name}`, () => {
    let quelle: Datenquelle;
    let aufraeumen: (() => Promise<void>) | undefined;

    beforeEach(async () => {
      const erzeugt = await fabrik();
      quelle = erzeugt.quelle;
      aufraeumen = erzeugt.aufraeumen;
    });

    afterEach(async () => {
      await aufraeumen?.();
    });

    it('heute() ist ein gültiges Datum', () => {
      expect(istGueltigesDatum(quelle.heute())).toBe(true);
    });

    it('lade() liefert einen vollständigen Bestand', async () => {
      const bestand = await quelle.lade();
      for (const feld of BESTAND_FELDER) expect(bestand).toHaveProperty(feld);
      expect(['A', 'B']).toContain(bestand.person);
      expect(bestand.kategorien.some((k) => k.id === KATEGORIE_SONSTIGES)).toBe(true);
    });

    it('ein gespeicherter Eintrag steht danach im Bestand, mit berechneten Anteilen', async () => {
      const eintrag = beispielEintrag(quelle.heute());
      const daten: Anfrage['eintrag_speichern'] = { op_id: testUuid(), basis_version: null, eintrag };
      const ergebnis = await quelle.fuehreAus('eintrag_speichern', daten);
      expect(ergebnis.ok).toBe(true);
      if (!ergebnis.ok) return;
      expect(ergebnis.daten.eintrag.id).toBe(eintrag.id);
      expect(ergebnis.daten.eintrag.anteil_a_cent + ergebnis.daten.eintrag.anteil_b_cent).toBe(2345);
      const bestand = await quelle.lade();
      expect(bestand.eintraege.find((e) => e.id === eintrag.id)?.betrag_cent).toBe(2345);
    });

    it('Löschen setzt die Markierung, Rückgängig nimmt sie wieder weg', async () => {
      const eintrag = beispielEintrag(quelle.heute());
      const gespeichert = await quelle.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag });
      if (!gespeichert.ok) throw new Error('Speichern ging nicht');
      const v = gespeichert.daten.eintrag.version;
      const geloescht = await quelle.fuehreAus('eintrag_loeschen', { op_id: testUuid(), id: eintrag.id, basis_version: v, geloescht: true });
      expect(geloescht.ok && geloescht.daten.eintrag.geloescht).toBe(true);
      if (!geloescht.ok) return;
      const zurueck = await quelle.fuehreAus('eintrag_loeschen', {
        op_id: testUuid(),
        id: eintrag.id,
        basis_version: geloescht.daten.eintrag.version,
        geloescht: false,
      });
      expect(zurueck.ok && zurueck.daten.eintrag.geloescht).toBe(false);
    });

    it('ungültige Daten ergeben UNGUELTIG und werfen nicht', async () => {
      const eintrag = beispielEintrag(quelle.heute(), { betrag_cent: 0 });
      const ergebnis = await quelle.fuehreAus('eintrag_speichern', { op_id: testUuid(), basis_version: null, eintrag });
      expect(ergebnis.ok).toBe(false);
      if (!ergebnis.ok) expect(ergebnis.code).toBe('UNGUELTIG');
    });

    it('fuehreAus wirft für keine Schreibaktion, auch mit leeren Daten', async () => {
      for (const aktion of AKTIONEN) {
        if (aktion === 'anmelden' || aktion === 'sync' || aktion === 'beleg_holen') continue;
        const ergebnis = await quelle.fuehreAus(aktion as never, {} as never);
        expect(typeof ergebnis.ok).toBe('boolean');
      }
    });

    it('gleicheAb() wirft nicht', async () => {
      await expect(quelle.gleicheAb()).resolves.toBeUndefined();
    });

    it('wartende ist eine Liste', () => {
      expect(Array.isArray(quelle.wartende.value)).toBe(true);
    });

    it('holeBeleg für eine unbekannte ID liefert null', async () => {
      await expect(quelle.holeBeleg('gibt-es-nicht')).resolves.toBeNull();
    });
  });
}
