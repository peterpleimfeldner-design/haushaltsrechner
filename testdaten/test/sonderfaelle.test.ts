import { describe, expect, it } from 'vitest';
import type { Eintrag } from '@haushalt/shared/typen';
import { erzeugeDaten } from '../src/generator';
import { SONDERFAELLE } from '../src/sonderfaelle';

const daten = erzeugeDaten();
const eintraege: Eintrag[] = daten.eintraege;
const nachId = new Map(eintraege.map((e) => [e.id, e]));
const sonderIds = new Set(SONDERFAELLE.flatMap((s) => s.eintrag_ids));

function e(id: string): Eintrag {
  const x = nachId.get(id);
  if (!x) throw new Error(`Eintrag ${id} fehlt`);
  return x;
}

describe('Sonderfälle', () => {
  it('jeder Sonderfall s01 bis s30 ist vorhanden', () => {
    const ids = SONDERFAELLE.map((s) => s.id);
    for (let i = 1; i <= 30; i++) expect(ids).toContain(`s${String(i).padStart(2, '0')}`);
  });

  it('jeder genannte Eintrag eines Sonderfalls steht in eintraege.json', () => {
    for (const s of SONDERFAELLE) for (const id of s.eintrag_ids) expect(nachId.has(id), `${s.id}: ${id}`).toBe(true);
  });

  it('IDs sind eindeutig', () => {
    expect(new Set(eintraege.map((x) => x.id)).size).toBe(eintraege.length);
  });

  it('„Bäckerei Brandl“ und „Drogerie Maier“ kommen nur in s24 und s25 vor', () => {
    const brandl = eintraege.filter((x) => x.haendler === 'Bäckerei Brandl').map((x) => x.id).sort();
    const maier = eintraege.filter((x) => x.haendler === 'Drogerie Maier').map((x) => x.id).sort();
    expect(brandl).toEqual(['s24a', 's24b', 's24c', 's24d', 's24e', 's24f']);
    expect(maier).toEqual(['s25a', 's25b', 's25c', 's25d', 's25e']);
    const alle = eintraege.filter((x) => /brandl|maier/i.test(x.haendler)).map((x) => x.id);
    expect(alle.every((id) => id.startsWith('s24') || id.startsWith('s25'))).toBe(true);
  });

  it('Gärtnerei Öhlinger kommt nur in s16 und s30 vor (Summe 55,20 €)', () => {
    const treffer = eintraege.filter((x) => x.haendler.toLowerCase().includes('öhlinger'));
    expect(treffer.map((x) => x.id).sort()).toEqual(['s16', 's30']);
    expect(treffer.reduce((s, x) => s + x.betrag_cent, 0)).toBe(5520);
  });

  it('Anlass und Notiz gibt es nur in Sonderfällen', () => {
    for (const x of eintraege) {
      if (sonderIds.has(x.id)) continue;
      expect(x.anlass, x.id).toBe('');
      expect(x.notiz, x.id).toBe('');
    }
  });

  it('feste Daten der Sonderfälle stimmen mit Teil 4 überein', () => {
    expect(e('s01')).toMatchObject({ haendler: 'Hofer', datum: '2026-09-14', betrag_cent: 10000, bezahlt_von: 'A', teil_a: 1, teil_b: 2 });
    expect(e('s08')).toMatchObject({ datum: '2026-08-20', betrag_cent: 3640, abrechnung_id: '' });
    expect(e('s08').erfasst_am.startsWith('2026-09-15')).toBe(true);
    expect(e('s09').geloescht).toBe(true);
    expect(e('s10').abrechnung_id).toBe('AB1');
    expect(e('s10s')).toMatchObject({ betrag_cent: -14900, korrektur_zu: 's10', quelle: 'korrektur' });
    expect(e('s10n')).toMatchObject({ betrag_cent: 13900, korrektur_zu: 's10', quelle: 'korrektur' });
    expect(e('s12')).toMatchObject({ teil_art: 'B', teil_a: 5000, teil_b: 3750, bezahlt_von: 'B' });
    expect(e('s13').anlass).toBe('Urlaub Kärnten 2026');
    expect(e('s15')).toMatchObject({ haendler: '@home Möbel', notiz: '-10 % Rabatt' });
    expect(e('s18').kategorie_id).toBe('haustier');
    expect(e('s28').zahlungsart_id).toBe('za-lagerhaus');
    expect(e('s29').zahlungsart_id).toBe('');
    expect(e('s05b').kein_duplikat).toBe(true);
    expect(e('s30').haendler).toBe('gärtnerei öhlinger');
    for (const m of ['06', '07', '08', '09', '10', '11']) {
      expect(e(`w-strom-2026-${m}-05`)).toMatchObject({ betrag_cent: 8900, quelle: 'wiederkehrend', wiederkehrend_id: 'strom' });
    }
  });

  it('Abrechnungen: AB0 enthält genau 2025, AB1 alles bis 31.08.2026 außer s08 und gelöschten', () => {
    for (const x of eintraege) {
      if (x.geloescht) continue;
      if (x.datum < '2026-01-01') expect(x.abrechnung_id, x.id).toBe('AB0');
      else if (x.datum <= '2026-08-31' && x.id !== 's08') expect(x.abrechnung_id, x.id).toBe('AB1');
      else expect(x.abrechnung_id, x.id).toBe('');
    }
  });
});

describe('Zufallsteil', () => {
  const zufall2026 = eintraege.filter((x) => !sonderIds.has(x.id) && x.datum >= '2026-01-01');
  const zufall2025 = eintraege.filter((x) => !sonderIds.has(x.id) && x.datum < '2026-01-01');

  it('hat etwa 240 Einträge 2026 und etwa 200 Einträge 2025 (mit Sonderfällen)', () => {
    const j2026 = eintraege.filter((x) => x.datum >= '2026-01-01').length;
    const j2025 = eintraege.filter((x) => x.datum < '2026-01-01').length;
    expect(j2026).toBeGreaterThanOrEqual(220);
    expect(j2026).toBeLessThanOrEqual(300);
    expect(j2025).toBeGreaterThanOrEqual(180);
    expect(j2025).toBeLessThanOrEqual(240);
    expect(zufall2026.length).toBeGreaterThan(150);
    expect(zufall2025.length).toBeGreaterThan(150);
  });

  it('liegt in den Zeiträumen Juni bis November', () => {
    for (const x of [...zufall2026, ...zufall2025]) {
      const md = x.datum.slice(5);
      expect(md >= '06-01' && md <= '11-30', x.id).toBe(true);
    }
  });

  it('Pluxee etwa 12 %, Bar etwa 8 %, Pluxee nur bei Lebensmitteln und Restaurants', () => {
    const alle = [...zufall2026, ...zufall2025];
    const pluxee = alle.filter((x) => x.zahlungsart_id === 'pluxee');
    const bar = alle.filter((x) => x.zahlungsart_id === 'bar');
    expect(pluxee.length / alle.length).toBeGreaterThan(0.07);
    expect(pluxee.length / alle.length).toBeLessThan(0.17);
    expect(bar.length / alle.length).toBeGreaterThan(0.02);
    expect(bar.length / alle.length).toBeLessThan(0.12);
    for (const x of pluxee) expect(['lebensmittel', 'restaurant'], x.id).toContain(x.kategorie_id);
  });

  it('Anteile ergeben immer den Betrag', () => {
    for (const x of eintraege) expect(x.anteil_a_cent + x.anteil_b_cent, x.id).toBe(x.betrag_cent);
  });

  it('kein Eintrag ist nach der festen Uhr erfasst', () => {
    for (const x of eintraege) expect(x.erfasst_am <= '2026-12-01T08:00:00Z', x.id).toBe(true);
  });

  it('IDs sehen nicht wie Drive- oder Sheet-IDs aus', () => {
    for (const x of eintraege) {
      expect(x.id.length, x.id).toBeLessThan(25);
      expect(x.beleg_datei_id.length, x.id).toBeLessThan(25);
    }
  });
});
