/**
 * Adapter in `src/gas/` mit Attrappen der Apps-Script-Globals (Teil 4: A1–A3, ZU13, dazu die Dienste).
 */
import { createHash, createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EINSTELLUNGEN_STANDARD, START_KATEGORIEN } from '@haushalt/shared/typen';
import { AktionsFehler, BLAETTER, SPALTEN, type Termin } from '../src/kern/umgebung';
import { liesBlatt, spaltenArt } from '../src/kern/tabellenzugriff';
import { bauUmgebung, richteEin } from '../src/gas/index';
import { FalscheTabelle, installiereGlobals, type Globals } from './globals/index';
import { vi } from 'vitest';

let g: Globals;

beforeEach(() => {
  g = installiereGlobals();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** Legt eine Tabelle mit allen Blättern an; `Einträge` mit umgekehrter Spaltenfolge. */
function tabelleMitVertauschtenSpalten(): FalscheTabelle {
  const t = new FalscheTabelle('sheet-x', '');
  for (const blatt of BLAETTER) {
    const kopf = blatt === 'Einträge' ? [...SPALTEN[blatt]].reverse() : [...SPALTEN[blatt]];
    t.insertSheet(blatt).getRange(1, 1, 1, kopf.length).setValues([kopf]);
  }
  g.tabellen.set(t.id, t);
  g.eigenschaften.set('SHEET_ID', t.id);
  return t;
}

describe('A1 Spalten über den Namen', () => {
  it('liest und schreibt richtig, auch wenn die Spalten im Sheet vertauscht sind', () => {
    const t = tabelleMitVertauschtenSpalten();
    const tab = bauUmgebung().tabellen;
    tab.haengeAn('Einträge', [{ id: 'e1', datum: '2026-12-01', betrag_cent: 2345, haendler: 'Billa', geloescht: false }]);
    const blatt = t.getSheetByName('Einträge')!;
    expect(blatt.zelle(1, 1)).toBe('anlass');
    expect(blatt.objekte()[0]).toMatchObject({ id: 'e1', datum: '2026-12-01', betrag_cent: 2345, haendler: 'Billa', geloescht: false });
    expect(tab.lies('Einträge')[0]).toMatchObject({ id: 'e1', betrag_cent: 2345, anlass: '' });

    tab.schreibe('Einträge', 1, { id: 'e1', betrag_cent: 999 });
    tab.haengeAn('Einträge', [{ id: 'e2', betrag_cent: 1 }]);
    tab.schreibeSpalte('Einträge', 'abrechnung_id', new Map([[1, 'abr-1'], [2, 'abr-1']]));
    expect(tab.lies('Einträge').map((z) => [z.id, z.betrag_cent, z.abrechnung_id])).toEqual([['e1', 999, 'abr-1'], ['e2', 1, 'abr-1']]);
  });

  it('s15: Text mit =, +, - und @ landet nicht als Formel im Sheet und kommt unverändert zurück', () => {
    const t = tabelleMitVertauschtenSpalten();
    const tab = bauUmgebung().tabellen;
    tab.haengeAn('Einträge', [{ id: 's15', haendler: '@home Möbel', notiz: '-10 % Rabatt', anlass: '=HYPERLINK("x")' }]);
    tab.schreibeSpalte('Einträge', 'beleg_datei_id', new Map([[1, '+43']]));
    expect(t.getSheetByName('Einträge')!.formeln.size).toBe(0);
    const z = liesBlatt(tab, 'Einträge')[0]!;
    expect([z.haendler, z.notiz, z.anlass, z.beleg_datei_id]).toEqual(['@home Möbel', '-10 % Rabatt', '=HYPERLINK("x")', '+43']);
  });

  it('spült über SpreadsheetApp.flush', () => {
    tabelleMitVertauschtenSpalten();
    bauUmgebung().tabellen.spuele();
    expect(g.gespuelt).toBe(1);
  });
});

describe('A2 fehlende Spalte', () => {
  it('meldet Blatt und Spalte und verweist auf einrichten()', () => {
    const t = tabelleMitVertauschtenSpalten();
    const blatt = t.getSheetByName('Kategorien')!;
    blatt.getRange(1, 2).setValues([['']]); // Spalte „name“ leeren
    const tab = bauUmgebung().tabellen;
    expect(() => tab.lies('Kategorien')).toThrow(/Blatt Kategorien: Spalte „name“ fehlt.*einrichten/);
  });

  it('meldet ein fehlendes Blatt', () => {
    const t = tabelleMitVertauschtenSpalten();
    t.deleteSheet(t.getSheetByName('Wünsche')!);
    expect(() => bauUmgebung().tabellen.lies('Wünsche')).toThrow(/Blatt „Wünsche“ fehlt/);
  });
});

describe('A3 einrichten()', () => {
  it('legt Ordner, Sheet, Blätter, Kopfzeilen, Formate, Schutz, Startwerte und Eigenschaften an', () => {
    richteEin();
    const ordnerId = g.eigenschaften.get('ORDNER_ID')!;
    const sheetId = g.eigenschaften.get('SHEET_ID')!;
    const ordner = g.drive.getFolderById(ordnerId);
    expect(ordner.getFoldersByName('Belege').hasNext()).toBe(true);
    expect(g.drive.getFileById(sheetId).eltern).toBe(ordner);

    const t = g.tabellen.get(sheetId)!;
    expect(t.getSheets().map((b) => b.name)).toEqual([...BLAETTER]);
    for (const name of BLAETTER) {
      const b = t.getSheetByName(name)!;
      expect(b.kopf()).toEqual([...SPALTEN[name]]);
      expect(b.fixiert).toBe(1);
      expect(b.schutz).toHaveLength(1);
      expect(b.schutz[0]!.nurWarnung).toBe(true);
      SPALTEN[name].forEach((spalte, i) => {
        expect(b.formate.get(i + 1), `${name}.${spalte}`).toBe(spaltenArt(spalte) === 'text' ? '@' : undefined);
      });
    }
    const kat = t.getSheetByName('Kategorien')!.objekte();
    expect(kat.map((k) => k.id)).toEqual(START_KATEGORIEN.map((k) => k.id));
    expect(t.getSheetByName('Zahlungsarten')!.objekte().map((z) => z.id)).toEqual(['konto', 'bar', 'pluxee']);
    expect(t.getSheetByName('Filter')!.objekte()).toHaveLength(3);
    expect(t.getSheetByName('Prüfstand')!.objekte().map((p) => p.person)).toEqual(['A', 'B']);
    expect(t.getSheetByName('Einstellungen')!.objekte()).toHaveLength(Object.keys(EINSTELLUNGEN_STANDARD).length);
    expect(Buffer.from(g.eigenschaften.get('SITZUNG_GEHEIMNIS')!, 'base64')).toHaveLength(32);
    expect(g.eigenschaften.get('SITZUNG_GEN')).toBe('1');
  });

  it('ist wiederholbar, ohne Daten zu überschreiben, und ergänzt fehlende Spalten und Blätter', () => {
    richteEin();
    const sheetId = g.eigenschaften.get('SHEET_ID')!;
    const geheimnis = g.eigenschaften.get('SITZUNG_GEHEIMNIS');
    const t = g.tabellen.get(sheetId)!;
    const kat = t.getSheetByName('Kategorien')!;
    kat.setzeZelle(2, 2, 'Essen');
    // Spalte „anlass“ (die letzte) im Blatt Einträge fehlt, das Blatt Wünsche fehlt ganz.
    const eintraege = t.getSheetByName('Einträge')!;
    eintraege.setzeZelle(1, SPALTEN['Einträge'].length, '');
    t.deleteSheet(t.getSheetByName('Wünsche')!);

    richteEin();
    expect(g.eigenschaften.get('SHEET_ID')).toBe(sheetId);
    expect(g.tabellen.size).toBe(1);
    expect(g.eigenschaften.get('SITZUNG_GEHEIMNIS')).toBe(geheimnis);
    expect(kat.zelle(2, 2)).toBe('Essen');
    expect(kat.objekte()).toHaveLength(START_KATEGORIEN.length);
    expect(eintraege.kopf()).toEqual([...SPALTEN['Einträge']]);
    expect(t.getSheetByName('Wünsche')!.kopf()).toEqual([...SPALTEN['Wünsche']]);
    expect(t.getSheetByName('Kategorien')!.schutz).toHaveLength(1);
  });

  it('hängt eine neue Spalte rechts an und lässt fremde Spalten stehen', () => {
    richteEin();
    const t = g.tabellen.get(g.eigenschaften.get('SHEET_ID')!)!;
    const meta = t.getSheetByName('Meta')!;
    meta.setzeZelle(1, 2, 'notiz_peter'); // „wert“ überschrieben
    richteEin();
    expect(meta.kopf()).toEqual(['schluessel', 'notiz_peter', 'wert']);
  });
});

describe('ZU13 Zeitauslöser', () => {
  it('legt genau einen täglichen Auslöser für taeglich an, auch beim zweiten Lauf', () => {
    richteEin();
    richteEin();
    expect(g.ausloeser).toHaveLength(1);
    expect(g.ausloeser[0]).toMatchObject({ funktion: 'taeglich', tage: 1, stunde: 7, zeitzone: 'Europe/Vienna' });
  });

  it('räumt doppelte Auslöser auf und lässt fremde stehen', () => {
    richteEin();
    const fremd = { getHandlerFunction: () => 'anderes' };
    g.ausloeser.push(g.ausloeser[0]!, fremd as never);
    richteEin();
    expect(g.ausloeser.filter((a) => a.getHandlerFunction() === 'taeglich')).toHaveLength(1);
    expect(g.ausloeser).toContain(fremd);
  });
});

describe('Dienste', () => {
  beforeEach(() => {
    richteEin();
  });

  it('Sperre: wartet 8 s, gibt frei, wirft BELEGT', () => {
    const u = bauUmgebung();
    expect(u.sperre.mit(() => (g.sperre.gehalten ? 'drin' : 'nicht'))).toBe('drin');
    expect(g.sperre.wartezeit).toBe(8000);
    expect(g.sperre.gehalten).toBe(false);
    expect(() => u.sperre.mit(() => { throw new Error('x'); })).toThrow('x');
    expect(g.sperre.gehalten).toBe(false);
    g.sperre.frei = false;
    let fehler: unknown;
    try { u.sperre.mit(() => 1); } catch (f) { fehler = f; }
    expect((fehler as AktionsFehler).code).toBe('BELEGT');
  });

  it('Sperre: spült alle Schreibvorgänge, bevor sie freigegeben wird (auch nach einem Fehler)', () => {
    const u = bauUmgebung();
    const flush = SpreadsheetApp.flush;
    const gehaltenBeimSpuelen: boolean[] = [];
    SpreadsheetApp.flush = () => { gehaltenBeimSpuelen.push(g.sperre.gehalten); flush(); };
    try {
      u.sperre.mit(() => 1);
      expect(gehaltenBeimSpuelen).toEqual([true]);
      expect(() => u.sperre.mit(() => { throw new Error('x'); })).toThrow('x');
      expect(gehaltenBeimSpuelen).toEqual([true, true]);
      expect(g.sperre.gehalten).toBe(false);
    } finally {
      SpreadsheetApp.flush = flush;
    }
  });

  it('Sperre: scheitert das Spülen, meldet die Aktion einen Fehler und gibt die Sperre frei', () => {
    const u = bauUmgebung();
    const flush = SpreadsheetApp.flush;
    SpreadsheetApp.flush = () => { throw new Error('flush kaputt'); };
    try {
      expect(() => u.sperre.mit(() => 1)).toThrow('flush kaputt');
      expect(g.sperre.gehalten).toBe(false);
    } finally {
      SpreadsheetApp.flush = flush;
    }
  });

  it('Zwischenspeicher und Eigenschaften', () => {
    const u = bauUmgebung();
    expect(u.zwischenspeicher.hole('k')).toBeNull();
    u.zwischenspeicher.setze('k', 'v', 600);
    expect(u.zwischenspeicher.hole('k')).toBe('v');
    expect(g.zwischenspeicher.get('k')!.sekunden).toBe(600);
    u.eigenschaften.setze('NAMEN', 'A1,B1');
    expect(u.eigenschaften.hole('NAMEN')).toBe('A1,B1');
    expect(u.eigenschaften.hole('FEHLT')).toBeNull();
  });

  it('Netz: muteHttpExceptions, Kopfzeilen, Status und Text', () => {
    g.netzAntwort = { status: 429, text: 'zu viel' };
    const a = bauUmgebung().netz.rufe('https://example.com/x', { methode: 'post', kopfzeilen: { 'x-test': '1' }, inhaltstyp: 'application/json', nutzlast: '{}' });
    expect(a).toEqual({ status: 429, text: 'zu viel' });
    expect(g.netzAufrufe[0]!.optionen).toMatchObject({ method: 'post', headers: { 'x-test': '1' }, contentType: 'application/json', payload: '{}', muteHttpExceptions: true });
  });

  it('Krypto: gleiche Ergebnisse wie Node, base64url ohne Auffüllung', () => {
    const k = bauUmgebung().krypto;
    expect(k.hmacSha256('geheim', 'text')).toBe(createHmac('sha256', 'geheim').update('text').digest('base64url'));
    expect(k.sha256('äöü')).toBe(createHash('sha256').update('äöü', 'utf8').digest('base64url'));
    expect(k.sha256('x')).not.toMatch(/[=+/]/);
    expect(Buffer.from(k.zufallBase64(32), 'base64')).toHaveLength(32);
    expect(Buffer.from(k.zufallBase64(50), 'base64')).toHaveLength(50);
    expect(k.zufallBase64(32)).not.toBe(k.zufallBase64(32));
    for (let i = 0; i < 50; i++) expect(k.zufallZahl(3)).toBeGreaterThanOrEqual(0);
    expect(() => k.zufallZahl(0)).toThrow();
  });

  it('Ablage: legt Ordnerpfad an, findet und holt nur Dateien unter Belege', () => {
    const a = bauUmgebung().ablage;
    expect(a.finde(['Belege', '2026-12'], 'b.jpg')).toBeNull();
    const id = a.lege(['Belege', '2026-12'], 'b.jpg', 'image/jpeg', Buffer.from([1, 2, 250]).toString('base64'));
    expect(a.finde(['Belege', '2026-12'], 'b.jpg')).toBe(id);
    expect(a.hole(id)).toEqual({ mime: 'image/jpeg', base64: Buffer.from([1, 2, 250]).toString('base64') });
    const fremd = a.lege(['Anderes'], 'c.jpg', 'image/jpeg', 'AA==');
    expect(a.hole(fremd)).toBeNull();
    expect(a.hole('gibt-es-nicht')).toBeNull();
  });

  it('Uhr liefert die aktuelle Zeit', () => {
    const vorher = Date.now();
    expect(bauUmgebung().uhr.jetzt().getTime()).toBeGreaterThanOrEqual(vorher);
  });
});

describe('Kalender und Post', () => {
  const termin: Termin = {
    titel: 'Haushalt: Rückblick November', beschreibung: 'Text', beginn: new Date('2026-12-03T17:00:00Z'),
    ende: new Date('2026-12-03T17:15:00Z'), gaeste: ['b@example.com'], einladungen_senden: true,
    erinnerung_minuten: 10, kennung: 'haushaltsrechner=rueckblick-2026-11',
  };

  it('legt den Termin mit Gast, Einladung, Erinnerung und Kennung an und findet ihn wieder', () => {
    vi.useFakeTimers({ now: new Date('2026-12-03T06:00:00Z'), toFake: ['Date'] });
    try {
      const k = bauUmgebung().kalender;
      expect(k.findeTermin(termin.kennung)).toBeNull();
      const id = k.legeTermin(termin);
      const t = g.kalender.termine[0]!;
      expect(t.titel).toBe(termin.titel);
      expect(t.optionen).toEqual({ description: 'Text', guests: 'b@example.com', sendInvites: true });
      expect(t.erinnerungen).toEqual([10]);
      expect(t.getTag('haushaltsrechner')).toBe('rueckblick-2026-11');
      expect(k.findeTermin(termin.kennung)).toBe(id);
      expect(k.findeTermin('haushaltsrechner=rueckblick-2026-10')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ohne Gäste und ohne Erinnerung', () => {
    bauUmgebung().kalender.legeTermin({ ...termin, gaeste: [], erinnerung_minuten: null, einladungen_senden: false });
    expect(g.kalender.termine[0]!.optionen).toEqual({ description: 'Text', guests: '', sendInvites: false });
    expect(g.kalender.termine[0]!.erinnerungen).toEqual([]);
  });

  it('gibt Fehler von CalendarApp weiter', () => {
    g.kalenderFehler = true;
    expect(() => bauUmgebung().kalender.legeTermin(termin)).toThrow('Kalender nicht erreichbar');
  });

  it('Post sendet eine E-Mail an alle Adressen und nichts ohne Adresse', () => {
    const p = bauUmgebung().post;
    p.sende(['a@example.com', 'b@example.com'], 'Betreff', 'Text');
    p.sende([], 'Betreff', 'Text');
    expect(g.mails).toEqual([{ an: 'a@example.com,b@example.com', betreff: 'Betreff', text: 'Text' }]);
  });
});
