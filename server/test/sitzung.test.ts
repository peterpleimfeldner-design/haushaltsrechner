/** K2: Sitzungstoken ausstellen und prüfen (Teil 1, 1.5). */
import { describe, expect, it } from 'vitest';
import { ERNEUERN_UNTER_TAGEN, SITZUNG_TAGE, pruefeSitzung, stelleSitzungAus } from '../src/kern/sitzung';
import { AktionsFehler } from '../src/kern/umgebung';
import { erzeugeTestUmgebung } from './attrappen/index';

const TAG_MS = 86_400_000;

function fehlerVon(arbeit: () => unknown): AktionsFehler {
  try {
    arbeit();
  } catch (fehler) {
    if (fehler instanceof AktionsFehler) return fehler;
    throw fehler;
  }
  throw new Error('Es wurde kein Fehler geworfen.');
}

/** Dekodiert den ersten Teil des Tokens (base64url) zu JSON. */
function nutzlastVon(token: string): unknown {
  const teil = token.split('.')[0]!;
  return JSON.parse(Buffer.from(teil, 'base64url').toString('utf8'));
}

describe('K2 Sitzung', () => {
  it('Laufzeit 30 Tage, Erneuerung unter 15 Tagen', () => {
    expect(SITZUNG_TAGE).toBe(30);
    expect(ERNEUERN_UNTER_TAGEN).toBe(15);
  });

  it('stellt ein Token im Format nutzlast.signatur aus, gültig 30 Tage', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung, gueltig_bis } = stelleSitzungAus(u, 'A');
    expect(sitzung).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(gueltig_bis.getTime()).toBe(u.uhr.jetzt().getTime() + 30 * TAG_MS);
    expect(nutzlastVon(sitzung)).toEqual({ p: 'A', x: Math.floor(gueltig_bis.getTime() / 1000), g: 1 });
    const [nutzlast, signatur] = sitzung.split('.');
    expect(signatur).toBe(u.krypto.hmacSha256(u.eigenschaften.hole('SITZUNG_GEHEIMNIS')!, nutzlast!));
  });

  it('gültig: liefert die Person, ohne Erneuerung bei frischem Token', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung } = stelleSitzungAus(u, 'B');
    u.uhr.vorwaerts(3 * TAG_MS);
    expect(pruefeSitzung(u, sitzung)).toEqual({ person: 'B', erneuert: null });
  });

  it('ein Zeichen verändert → NICHT_ANGEMELDET (in Nutzlast und Signatur)', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung } = stelleSitzungAus(u, 'A');
    const punkt = sitzung.indexOf('.');
    for (const stelle of [0, punkt - 1, punkt + 1, sitzung.length - 1]) {
      const alt = sitzung[stelle]!;
      const neu = alt === 'A' ? 'B' : 'A';
      const kaputt = sitzung.slice(0, stelle) + neu + sitzung.slice(stelle + 1);
      expect(fehlerVon(() => pruefeSitzung(u, kaputt)).code).toBe('NICHT_ANGEMELDET');
    }
  });

  it('gefälschte Nutzlast mit Person B und alter Signatur → NICHT_ANGEMELDET', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung } = stelleSitzungAus(u, 'A');
    const signatur = sitzung.split('.')[1]!;
    const x = Math.floor(u.uhr.jetzt().getTime() / 1000) + 30 * 86_400;
    const fremd = Buffer.from(JSON.stringify({ p: 'B', x, g: 1 })).toString('base64url');
    expect(fehlerVon(() => pruefeSitzung(u, `${fremd}.${signatur}`)).code).toBe('NICHT_ANGEMELDET');
  });

  it.each(['', 'abc', 'a.b.c', '.', 'kein-punkt', '%%%.###'])('Unsinn %j → NICHT_ANGEMELDET', (token) => {
    const u = erzeugeTestUmgebung();
    expect(fehlerVon(() => pruefeSitzung(u, token)).code).toBe('NICHT_ANGEMELDET');
  });

  it('richtig signierte, aber falsch gebaute Nutzlast → NICHT_ANGEMELDET', () => {
    const u = erzeugeTestUmgebung();
    const geheimnis = u.eigenschaften.hole('SITZUNG_GEHEIMNIS')!;
    for (const nutzlast of [{ p: 'C', x: 9e9, g: 1 }, { p: 'A', x: '9e9', g: 1 }, { p: 'A', x: 9e9 }, [1, 2], 'text']) {
      const teil = Buffer.from(JSON.stringify(nutzlast)).toString('base64url');
      const token = `${teil}.${u.krypto.hmacSha256(geheimnis, teil)}`;
      expect(fehlerVon(() => pruefeSitzung(u, token)).code).toBe('NICHT_ANGEMELDET');
    }
  });

  it('abgelaufen → NICHT_ANGEMELDET', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung } = stelleSitzungAus(u, 'A');
    u.uhr.vorwaerts(30 * TAG_MS);
    expect(fehlerVon(() => pruefeSitzung(u, sitzung)).code).toBe('NICHT_ANGEMELDET');
  });

  it('alte Generation (nach „Auf allen Geräten abmelden“) → NICHT_ANGEMELDET', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung } = stelleSitzungAus(u, 'A');
    u.eigenschaften.setze('SITZUNG_GEN', '2');
    expect(fehlerVon(() => pruefeSitzung(u, sitzung)).code).toBe('NICHT_ANGEMELDET');
    const neu = stelleSitzungAus(u, 'A').sitzung;
    expect(pruefeSitzung(u, neu).person).toBe('A');
  });

  it('anderes Geheimnis → NICHT_ANGEMELDET', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung } = stelleSitzungAus(u, 'A');
    u.eigenschaften.setze('SITZUNG_GEHEIMNIS', Buffer.alloc(32, 9).toString('base64'));
    expect(fehlerVon(() => pruefeSitzung(u, sitzung)).code).toBe('NICHT_ANGEMELDET');
  });

  it('Person aus ERLAUBT entfernt → NICHT_ERLAUBT', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung } = stelleSitzungAus(u, 'B');
    u.eigenschaften.setze('ERLAUBT', 'a@example.com');
    expect(fehlerVon(() => pruefeSitzung(u, sitzung)).code).toBe('NICHT_ERLAUBT');
    // Platzhalter statt Adresse zählt nicht als Eintrag.
    u.eigenschaften.setze('ERLAUBT', 'a@example.com,<sabines-google-mail>');
    expect(fehlerVon(() => pruefeSitzung(u, sitzung)).code).toBe('NICHT_ERLAUBT');
  });

  it('Erneuerung erst unter 15 Tagen Restlaufzeit', () => {
    const u = erzeugeTestUmgebung();
    const { sitzung } = stelleSitzungAus(u, 'A');
    u.uhr.vorwaerts(15 * TAG_MS); // genau 15 Tage übrig
    expect(pruefeSitzung(u, sitzung).erneuert).toBeNull();
    u.uhr.vorwaerts(1000); // knapp unter 15 Tagen
    const { person, erneuert } = pruefeSitzung(u, sitzung);
    expect(person).toBe('A');
    expect(erneuert).not.toBeNull();
    expect(nutzlastVon(erneuert!)).toEqual({ p: 'A', x: Math.floor(u.uhr.jetzt().getTime() / 1000) + 30 * 86_400, g: 1 });
    // Das neue Token hält weitere 30 Tage, das alte läuft ab.
    u.uhr.vorwaerts(20 * TAG_MS);
    expect(fehlerVon(() => pruefeSitzung(u, sitzung)).code).toBe('NICHT_ANGEMELDET');
    expect(pruefeSitzung(u, erneuert!).person).toBe('A');
  });

  it('fehlendes Geheimnis ist ein Serverfehler, kein Anmeldefehler', () => {
    const u = erzeugeTestUmgebung({ eigenschaften: { SITZUNG_GEHEIMNIS: null } });
    expect(() => stelleSitzungAus(u, 'A')).toThrow();
    expect(() => stelleSitzungAus(u, 'A')).not.toThrow(AktionsFehler);
  });
});

describe('base64url ohne Buffer (für Apps Script)', () => {
  it('kodiert und dekodiert wie Node, auch mit Umlauten und Emoji', async () => {
    const fc = await import('fast-check');
    const { base64urlDekodieren, base64urlKodieren } = await import('../src/kern/sitzung');
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme' }), (text: string) => {
        const kodiert = base64urlKodieren(text);
        expect(kodiert).toBe(Buffer.from(text, 'utf8').toString('base64url'));
        expect(base64urlDekodieren(kodiert)).toBe(text);
      }),
    );
    expect(base64urlDekodieren('Zg')).toBe('f');
    expect(base64urlDekodieren('Zh')).toBeNull(); // Füllbits nicht null
    expect(base64urlDekodieren('Z')).toBeNull(); // unmögliche Länge
    expect(base64urlDekodieren('Zg==')).toBeNull(); // Auffüllung gibt es nicht
  });
});
