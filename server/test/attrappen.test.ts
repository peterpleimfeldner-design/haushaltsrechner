import { describe, expect, it } from 'vitest';
import { AktionsFehler, BLAETTER } from '../src/kern/umgebung';
import { STANDARD_EIGENSCHAFTEN, STANDARD_UHR, erzeugeTestUmgebung } from './attrappen/index';

describe('Attrappe: stellbare Uhr', () => {
  it('startet auf der festen Uhr der Tests und lässt sich stellen und vorrücken', () => {
    const u = erzeugeTestUmgebung();
    expect(u.uhr.jetzt().toISOString()).toBe(STANDARD_UHR);
    expect(STANDARD_UHR).toBe('2026-12-01T08:00:00.000Z');
    u.uhr.stelle('2026-12-03T17:00:00Z');
    expect(u.uhr.jetzt().toISOString()).toBe('2026-12-03T17:00:00.000Z');
    u.uhr.vorwaerts(60_000);
    expect(u.uhr.jetzt().toISOString()).toBe('2026-12-03T17:01:00.000Z');
  });

  it('liefert bei jedem Aufruf ein neues Date-Objekt', () => {
    const u = erzeugeTestUmgebung();
    const a = u.uhr.jetzt();
    a.setFullYear(1999);
    expect(u.uhr.jetzt().getUTCFullYear()).toBe(2026);
  });
});

describe('Attrappe: Sperre', () => {
  it('führt die Arbeit aus und gibt ihr Ergebnis zurück', () => {
    const u = erzeugeTestUmgebung();
    expect(u.sperre.mit(() => 42)).toBe(42);
    expect(u.sperre.aufrufe).toBe(1);
  });

  it('wirft BELEGT, wenn sie belegt ist, und führt die Arbeit dann nicht aus', () => {
    const u = erzeugeTestUmgebung();
    u.sperre.belegt = true;
    let ausgefuehrt = false;
    try {
      u.sperre.mit(() => {
        ausgefuehrt = true;
      });
      expect.unreachable();
    } catch (fehler) {
      expect(fehler).toBeInstanceOf(AktionsFehler);
      expect((fehler as AktionsFehler).code).toBe('BELEGT');
    }
    expect(ausgefuehrt).toBe(false);
  });

  it('zeigt an, ob gerade gearbeitet wird, und gibt die Sperre auch bei einer Ausnahme frei', () => {
    const u = erzeugeTestUmgebung();
    expect(u.sperre.gehalten).toBe(false);
    u.sperre.mit(() => expect(u.sperre.gehalten).toBe(true));
    expect(() =>
      u.sperre.mit(() => {
        throw new Error('innen');
      }),
    ).toThrow('innen');
    expect(u.sperre.gehalten).toBe(false);
  });
});

describe('Attrappe: Zwischenspeicher mit Ablauf', () => {
  it('liefert den Wert bis zum Ablauf, danach null', () => {
    const u = erzeugeTestUmgebung();
    u.zwischenspeicher.setze('k', 'v', 600);
    expect(u.zwischenspeicher.hole('k')).toBe('v');
    u.uhr.vorwaerts(599_999);
    expect(u.zwischenspeicher.hole('k')).toBe('v');
    u.uhr.vorwaerts(1);
    expect(u.zwischenspeicher.hole('k')).toBeNull();
  });

  it('unbekannter Schlüssel ergibt null; Überschreiben setzt die Frist neu', () => {
    const u = erzeugeTestUmgebung();
    expect(u.zwischenspeicher.hole('fehlt')).toBeNull();
    u.zwischenspeicher.setze('k', 'a', 10);
    u.uhr.vorwaerts(9_000);
    u.zwischenspeicher.setze('k', 'b', 10);
    u.uhr.vorwaerts(9_000);
    expect(u.zwischenspeicher.hole('k')).toBe('b');
  });

  it('lehnt Fristen außerhalb von 1 bis 21600 Sekunden ab (wie CacheService)', () => {
    const u = erzeugeTestUmgebung();
    expect(() => u.zwischenspeicher.setze('k', 'v', 0)).toThrow();
    expect(() => u.zwischenspeicher.setze('k', 'v', 21_601)).toThrow();
  });
});

describe('Attrappe: Tabellen', () => {
  it('kennt alle Blätter, zuerst leer', () => {
    const u = erzeugeTestUmgebung();
    for (const blatt of BLAETTER) expect(u.tabellen.lies(blatt)).toEqual([]);
  });

  it('hängt an, liest Kopien, schreibt Zeilen (ab 1) und Spalten', () => {
    const u = erzeugeTestUmgebung({ blaetter: { Meta: [{ schluessel: 'rev', wert: 0 }] } });
    u.tabellen.haengeAn('Kategorien', [
      { id: 'k1', name: 'Eins' },
      { id: 'k2', name: 'Zwei' },
    ]);
    const kopie = u.tabellen.lies('Kategorien');
    kopie[0]!.name = 'verändert';
    expect(u.tabellen.lies('Kategorien')[0]!.name).toBe('Eins');

    u.tabellen.schreibe('Kategorien', 2, { id: 'k2', name: 'Zwei neu' });
    expect(u.tabellen.lies('Kategorien')[1]).toEqual({ id: 'k2', name: 'Zwei neu' });

    u.tabellen.schreibeSpalte('Kategorien', 'aktiv', new Map([[1, false], [2, true]]));
    expect(u.tabellen.lies('Kategorien').map((z) => z.aktiv)).toEqual([false, true]);
    expect(u.tabellen.lies('Meta')).toEqual([{ schluessel: 'rev', wert: 0 }]);
  });

  it('wirft bei einer Zeilennummer außerhalb der Daten', () => {
    const u = erzeugeTestUmgebung();
    expect(() => u.tabellen.schreibe('Einträge', 1, { id: 'x' })).toThrow();
    expect(() => u.tabellen.schreibeSpalte('Einträge', 'id', new Map([[0, 'x']]))).toThrow();
  });

  it('zählt Schreibvorgänge und spuele()', () => {
    const u = erzeugeTestUmgebung();
    u.tabellen.haengeAn('Meta', [{ schluessel: 'rev', wert: 1 }]);
    u.tabellen.schreibe('Meta', 1, { schluessel: 'rev', wert: 2 });
    u.tabellen.spuele();
    expect(u.tabellen.schreibvorgaenge).toBe(2);
    expect(u.tabellen.gespuelt).toBe(1);
  });
});

describe('Attrappe: Eigenschaften', () => {
  it('hat Testwerte ohne echte Adressen und lässt sich ändern', () => {
    const u = erzeugeTestUmgebung();
    expect(u.eigenschaften.hole('ERLAUBT')).toBe('a@example.com,b@example.com');
    expect(u.eigenschaften.hole('NAMEN')).toBe('Peter,Sabine');
    expect(u.eigenschaften.hole('SITZUNG_GEN')).toBe('1');
    expect(u.eigenschaften.hole('GIBT_ES_NICHT')).toBeNull();
    u.eigenschaften.setze('SITZUNG_GEN', '2');
    expect(u.eigenschaften.hole('SITZUNG_GEN')).toBe('2');
    expect(STANDARD_EIGENSCHAFTEN.SITZUNG_GEN).toBe('1');
  });

  it('nimmt eigene Werte an; null entfernt eine Eigenschaft', () => {
    const u = erzeugeTestUmgebung({ eigenschaften: { ERLAUBT: 'a@example.com', GEMINI_KEY: null } });
    expect(u.eigenschaften.hole('ERLAUBT')).toBe('a@example.com');
    expect(u.eigenschaften.hole('GEMINI_KEY')).toBeNull();
  });
});

describe('Attrappe: Netz mit Drehbuch', () => {
  it('antwortet nach Drehbuch, protokolliert Aufrufe und wirft ohne passenden Eintrag', () => {
    const u = erzeugeTestUmgebung();
    u.netz.drehbuch.push({ wenn: /tokeninfo/, antwort: { status: 200, text: '{"aud":"x"}' } });
    u.netz.drehbuch.push({ wenn: /generativelanguage/, antwort: { status: 429, text: '' }, einmal: true });
    u.netz.drehbuch.push({ wenn: /generativelanguage/, antwort: () => ({ status: 200, text: '{}' }) });

    expect(u.netz.rufe('https://oauth2.googleapis.com/tokeninfo?id_token=t', { methode: 'get' })).toEqual({ status: 200, text: '{"aud":"x"}' });
    expect(u.netz.rufe('https://generativelanguage.googleapis.com/x', { methode: 'post' }).status).toBe(429);
    expect(u.netz.rufe('https://generativelanguage.googleapis.com/x', { methode: 'post' }).status).toBe(200);
    expect(u.netz.aufrufe.map((a) => a.optionen.methode)).toEqual(['get', 'post', 'post']);
    expect(() => u.netz.rufe('https://example.com/', { methode: 'get' })).toThrow(/Drehbuch/);
  });
});

describe('Attrappe: Ablage', () => {
  it('legt Dateien in Ordnern ab, findet sie wieder und holt nur Dateien unter Belege', () => {
    const u = erzeugeTestUmgebung();
    const id = u.ablage.lege(['Belege', '2026-12'], 'a.jpg', 'image/jpeg', 'QUJD');
    expect(u.ablage.finde(['Belege', '2026-12'], 'a.jpg')).toBe(id);
    expect(u.ablage.finde(['Belege', '2026-11'], 'a.jpg')).toBeNull();
    expect(u.ablage.hole(id)).toEqual({ mime: 'image/jpeg', base64: 'QUJD' });
    const fremd = u.ablage.lege(['Anderes'], 'b.jpg', 'image/jpeg', 'QQ==');
    expect(u.ablage.hole(fremd)).toBeNull();
    expect(u.ablage.hole('unbekannt')).toBeNull();
  });
});

describe('Attrappe: Krypto', () => {
  it('HMAC und SHA-256 als base64url ohne Auffüllung, feste Prüfwerte', () => {
    const u = erzeugeTestUmgebung();
    // Prüfwert aus RFC 4231, Testfall 2 (Schlüssel "Jefe").
    expect(u.krypto.hmacSha256('Jefe', 'what do ya want for nothing?')).toBe('W9zBRr9gdU5qBCQmCJV1x1oAPwidJzmDnexYuWTsOEM');
    expect(u.krypto.sha256('abc')).toBe('ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0');
  });

  it('Zufall: Länge stimmt; Zufallszahlen lassen sich festlegen', () => {
    const u = erzeugeTestUmgebung();
    expect(Buffer.from(u.krypto.zufallBase64(32), 'base64')).toHaveLength(32);
    u.krypto.legeZufallFest([2, 0]);
    expect(u.krypto.zufallZahl(3)).toBe(2);
    expect(u.krypto.zufallZahl(3)).toBe(0);
    expect(u.krypto.zufallZahl(3)).toBe(0);
    u.krypto.legeZufallFest([5]);
    expect(() => u.krypto.zufallZahl(3)).toThrow();
  });
});

describe('Attrappe: Kalender und Post', () => {
  const termin = {
    titel: 'Haushaltsrechner: November abschließen?',
    beschreibung: 'Text',
    beginn: new Date('2026-12-03T17:00:00Z'),
    ende: new Date('2026-12-03T17:15:00Z'),
    gaeste: ['b@example.com'],
    einladungen_senden: true,
    erinnerung_minuten: 10,
    kennung: 'haushaltsrechner=rueckblick-2026-11',
  };

  it('legt Termine an und findet sie über die Kennung', () => {
    const u = erzeugeTestUmgebung();
    expect(u.kalender.findeTermin(termin.kennung)).toBeNull();
    const id = u.kalender.legeTermin(termin);
    expect(u.kalender.findeTermin(termin.kennung)).toBe(id);
    expect(u.kalender.termine).toHaveLength(1);
    expect(u.kalender.termine[0]!.gaeste).toEqual(['b@example.com']);
  });

  it('kann beim Anlegen einen Fehler werfen (Ersatzweg E-Mail)', () => {
    const u = erzeugeTestUmgebung();
    u.kalender.fehlerBeimAnlegen = true;
    expect(() => u.kalender.legeTermin(termin)).toThrow();
    expect(u.kalender.termine).toHaveLength(0);
  });

  it('Post merkt sich gesendete E-Mails', () => {
    const u = erzeugeTestUmgebung();
    u.post.sende(['a@example.com', 'b@example.com'], 'Betreff', 'Text');
    expect(u.post.gesendet).toEqual([{ an: ['a@example.com', 'b@example.com'], betreff: 'Betreff', text: 'Text' }]);
  });
});
