/** Ausgabe der Exportdateien: „Teilen“ des Handys, sonst Download; dazu die Dateinamen. */
import { describe, expect, it, vi } from 'vitest';
import { gibAus } from '../../src/export/ausgabe';
import { dateinameAbrechnung, dateinameZeitraum } from '../../src/export/dateiname';

const blob = new Blob(['x'], { type: 'text/csv;charset=utf-8' });

function umgebung(teilen: { kann: boolean; fehler?: unknown }) {
  const share = vi.fn(async () => {
    if (teilen.fehler) throw teilen.fehler;
  });
  const klicks: { href: string; download: string }[] = [];
  const doc = {
    createElement: () => {
      const a = { href: '', download: '', rel: '', click: () => klicks.push({ href: a.href, download: a.download }), remove: () => {} };
      return a;
    },
    body: { append: () => {} },
  };
  const url = { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() };
  return {
    share,
    klicks,
    url,
    u: {
      navigator: { canShare: () => teilen.kann, share },
      document: doc as unknown as Document,
      URL: url,
      spaeter: (f: () => void) => f(),
    },
  };
}

describe('gibAus', () => {
  it('teilt über das Handy, wenn möglich', async () => {
    const t = umgebung({ kann: true });
    expect(await gibAus(blob, 'a.csv', t.u)).toBe('geteilt');
    const arg = (t.share.mock.calls[0] as unknown as [{ files: File[] }])[0];
    expect(arg.files[0]!.name).toBe('a.csv');
    expect(arg.files[0]!.type).toBe('text/csv;charset=utf-8');
    expect(t.klicks).toHaveLength(0);
  });

  it('Abbruch beim Teilen lädt nichts herunter', async () => {
    const t = umgebung({ kann: true, fehler: new DOMException('weg', 'AbortError') });
    expect(await gibAus(blob, 'a.csv', t.u)).toBe('abgebrochen');
    expect(t.klicks).toHaveLength(0);
  });

  it('anderer Fehler beim Teilen → Download', async () => {
    const t = umgebung({ kann: true, fehler: new DOMException('nein', 'NotAllowedError') });
    expect(await gibAus(blob, 'a.csv', t.u)).toBe('heruntergeladen');
    expect(t.klicks).toEqual([{ href: 'blob:test', download: 'a.csv' }]);
  });

  it('ohne Teilen → Download über einen Link, Adresse wird freigegeben', async () => {
    const t = umgebung({ kann: false });
    expect(await gibAus(blob, 'Haushalt.xlsx', t.u)).toBe('heruntergeladen');
    expect(t.klicks).toEqual([{ href: 'blob:test', download: 'Haushalt.xlsx' }]);
    expect(t.url.revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });
});

describe('Dateinamen (Teil 1, 1.10)', () => {
  const z = { von: '2026-06-01', bis: '2026-11-30' };
  it('Zeitraum', () => {
    expect(dateinameZeitraum(z, 'xlsx')).toBe('Haushalt_2026-06-01_bis_2026-11-30.xlsx');
    expect(dateinameZeitraum(z, 'csv')).toBe('Haushalt_2026-06-01_bis_2026-11-30.csv');
  });
  it('gefilterte Liste', () => {
    expect(dateinameZeitraum(z, 'csv', true)).toBe('Haushalt_gefiltert_2026-06-01_bis_2026-11-30.csv');
  });
  it('Abrechnung', () => {
    expect(dateinameAbrechnung('2026-11-30')).toBe('Abrechnung_bis_2026-11-30.xlsx');
    expect(dateinameAbrechnung('2026-11-30', 'csv')).toBe('Abrechnung_bis_2026-11-30.csv');
  });
});
