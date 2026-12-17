/** K1: Aktion `anmelden` und K3: Drossel nach 30 Fehlversuchen (Teil 1, 1.5). */
import { heuteWien } from '@haushalt/shared/datum';
import { describe, expect, it, vi } from 'vitest';
import { ANMELDEN_DROSSEL, TOKENINFO_URL, anmelden } from '../src/kern/anmelden';
import { verarbeiteAnfrage } from '../src/kern/router';
import { pruefeSitzung } from '../src/kern/sitzung';
import { AktionsFehler, type AktionsKontext } from '../src/kern/umgebung';
import { erzeugeTestUmgebung, type TestUmgebung } from './attrappen/index';

const CLIENT_ID = 'test-client.apps.googleusercontent.com';

function kontext(u: TestUmgebung): AktionsKontext {
  const jetzt = u.uhr.jetzt();
  return { umgebung: u, aktion: 'anmelden', person: null, jetzt, jetzt_text: jetzt.toISOString().replace(/\.\d{3}Z$/, 'Z'), heute: heuteWien(jetzt) };
}

/** Eine tokeninfo-Antwort, wie Google sie liefert (alle Werte als Text). */
function tokeninfo(u: TestUmgebung, aenderung: Record<string, unknown> = {}): Record<string, unknown> {
  const jetztS = Math.floor(u.uhr.jetzt().getTime() / 1000);
  return {
    iss: 'https://accounts.google.com',
    azp: CLIENT_ID,
    aud: CLIENT_ID,
    sub: '1234567890',
    email: 'a@example.com',
    email_verified: 'true',
    iat: String(jetztS - 60),
    exp: String(jetztS + 3540),
    alg: 'RS256',
    typ: 'JWT',
    ...aenderung,
  };
}

function google(u: TestUmgebung, status: number, inhalt: unknown): void {
  u.netz.drehbuch.push({ wenn: /^https:\/\/oauth2\.googleapis\.com\/tokeninfo\?/, antwort: { status, text: typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt) } });
}

function fehlerVon(arbeit: () => unknown): AktionsFehler {
  try {
    arbeit();
  } catch (fehler) {
    if (fehler instanceof AktionsFehler) return fehler;
    throw fehler;
  }
  throw new Error('Es wurde kein Fehler geworfen.');
}

describe('K1 anmelden', () => {
  it('gültige tokeninfo-Antwort → Sitzung, Person, Namen, gültig bis', () => {
    const u = erzeugeTestUmgebung();
    google(u, 200, tokeninfo(u));
    const antwort = anmelden(kontext(u), { id_token: 'kopf.inhalt.signatur' });
    expect(antwort.person).toBe('A');
    expect(antwort.namen).toEqual({ A: 'Peter', B: 'Sabine' });
    expect(antwort.gueltig_bis).toBe('2026-12-31T08:00:00Z');
    expect(pruefeSitzung(u, antwort.sitzung).person).toBe('A');
    // Genau ein Aufruf, als GET, mit dem Token in der Adresse.
    expect(u.netz.aufrufe).toHaveLength(1);
    expect(u.netz.aufrufe[0]!.url).toBe(`${TOKENINFO_URL}?id_token=kopf.inhalt.signatur`);
    expect(u.netz.aufrufe[0]!.optionen.methode).toBe('get');
  });

  it('zweite Adresse in ERLAUBT → Person B; iss ohne https geht auch', () => {
    const u = erzeugeTestUmgebung();
    google(u, 200, tokeninfo(u, { email: 'b@example.com', iss: 'accounts.google.com' }));
    expect(anmelden(kontext(u), { id_token: 't' }).person).toBe('B');
  });

  it('Groß/Klein in der E-Mail und in ERLAUBT spielt keine Rolle', () => {
    const u = erzeugeTestUmgebung({ eigenschaften: { ERLAUBT: ' A@Example.com , b@example.com ' } });
    google(u, 200, tokeninfo(u, { email: 'a@EXAMPLE.COM' }));
    expect(anmelden(kontext(u), { id_token: 't' }).person).toBe('A');
  });

  it('Sonderzeichen im Token werden in der Adresse kodiert', () => {
    const u = erzeugeTestUmgebung();
    google(u, 200, tokeninfo(u));
    anmelden(kontext(u), { id_token: 'a+b/c=&x' });
    expect(u.netz.aufrufe[0]!.url).toBe(`${TOKENINFO_URL}?id_token=a%2Bb%2Fc%3D%26x`);
  });

  it.each([
    ['falsche aud', { aud: 'fremd.apps.googleusercontent.com' }],
    ['falscher iss', { iss: 'https://boese.example.com' }],
    ['abgelaufen', { exp: String(Math.floor(Date.parse('2026-12-01T08:00:00Z') / 1000) - 1) }],
    ['abgelaufen genau jetzt', { exp: String(Math.floor(Date.parse('2026-12-01T08:00:00Z') / 1000)) }],
    ['exp fehlt', { exp: undefined }],
    ['email_verified falsch', { email_verified: 'false' }],
    ['email_verified fehlt', { email_verified: undefined }],
    ['email fehlt', { email: undefined }],
  ])('%s → NICHT_ANGEMELDET, keine Sitzung', (_name, aenderung) => {
    const u = erzeugeTestUmgebung();
    google(u, 200, tokeninfo(u, aenderung));
    expect(fehlerVon(() => anmelden(kontext(u), { id_token: 't' })).code).toBe('NICHT_ANGEMELDET');
  });

  it('drittes Konto → NICHT_ERLAUBT', () => {
    const u = erzeugeTestUmgebung();
    google(u, 200, tokeninfo(u, { email: 'c@example.com' }));
    expect(fehlerVon(() => anmelden(kontext(u), { id_token: 't' })).code).toBe('NICHT_ERLAUBT');
  });

  it('der Platzhalter für die zweite Adresse lässt niemanden als B herein', () => {
    const u = erzeugeTestUmgebung({ eigenschaften: { ERLAUBT: 'a@example.com,<sabines-google-mail>' } });
    google(u, 200, tokeninfo(u, { email: '<sabines-google-mail>' }));
    expect(fehlerVon(() => anmelden(kontext(u), { id_token: 't' })).code).toBe('NICHT_ERLAUBT');
  });

  it('HTTP 400 von Google → NICHT_ANGEMELDET', () => {
    const u = erzeugeTestUmgebung();
    google(u, 400, { error: 'invalid_token', error_description: 'Invalid Value' });
    expect(fehlerVon(() => anmelden(kontext(u), { id_token: 't' })).code).toBe('NICHT_ANGEMELDET');
  });

  it('Google liefert kein JSON → NICHT_ANGEMELDET', () => {
    const u = erzeugeTestUmgebung();
    google(u, 200, '<html>Fehler</html>');
    expect(fehlerVon(() => anmelden(kontext(u), { id_token: 't' })).code).toBe('NICHT_ANGEMELDET');
  });

  it.each([[''], [undefined], [42]])('leeres oder fehlendes id_token %j → UNGUELTIG ohne Netzaufruf', (token) => {
    const u = erzeugeTestUmgebung();
    const daten = { id_token: token } as unknown as { id_token: string };
    expect(fehlerVon(() => anmelden(kontext(u), daten)).code).toBe('UNGUELTIG');
    expect(u.netz.aufrufe).toHaveLength(0);
  });

  it('fehlende GOOGLE_CLIENT_ID ist ein Serverfehler, kein Anmeldefehler', () => {
    const u = erzeugeTestUmgebung({ eigenschaften: { GOOGLE_CLIENT_ID: null } });
    google(u, 200, tokeninfo(u));
    expect(() => anmelden(kontext(u), { id_token: 't' })).toThrow();
    expect(() => anmelden(kontext(u), { id_token: 't' })).not.toThrow(AktionsFehler);
  });

  it('fehlende NAMEN ergeben „Person A“ und „Person B“', () => {
    const u = erzeugeTestUmgebung({ eigenschaften: { NAMEN: null } });
    google(u, 200, tokeninfo(u));
    expect(anmelden(kontext(u), { id_token: 't' }).namen).toEqual({ A: 'Person A', B: 'Person B' });
  });
});

describe('K3 Drossel nach 30 Fehlversuchen', () => {
  it('Grenze 30 je Stunde', () => {
    expect(ANMELDEN_DROSSEL).toEqual({ schluessel: 'anmelden_fehl', grenze: 30, sekunden: 3600 });
  });

  it('nach 30 Fehlversuchen kein Aufruf bei Google mehr, auch nicht mit gültigem Token', () => {
    const u = erzeugeTestUmgebung();
    google(u, 400, { error: 'invalid_token' });
    for (let i = 0; i < 30; i++) expect(fehlerVon(() => anmelden(kontext(u), { id_token: 'falsch' })).code).toBe('NICHT_ANGEMELDET');
    expect(u.netz.aufrufe).toHaveLength(30);

    u.netz.drehbuch.unshift({ wenn: /tokeninfo/, antwort: { status: 200, text: JSON.stringify(tokeninfo(u)) } });
    const fehler = fehlerVon(() => anmelden(kontext(u), { id_token: 'richtig' }));
    expect(fehler.code).toBe('NICHT_ANGEMELDET');
    expect(fehler.details).toEqual({ grund: 'DROSSEL' });
    expect(u.netz.aufrufe).toHaveLength(30);
  });

  it('abgelehnte Konten zählen als Fehlversuch, erfolgreiche nicht', () => {
    const u = erzeugeTestUmgebung();
    google(u, 200, tokeninfo(u, { email: 'c@example.com' }));
    for (let i = 0; i < 29; i++) fehlerVon(() => anmelden(kontext(u), { id_token: 't' }));
    u.netz.drehbuch.unshift({ wenn: /tokeninfo/, antwort: { status: 200, text: JSON.stringify(tokeninfo(u)) }, einmal: true });
    expect(anmelden(kontext(u), { id_token: 't' }).person).toBe('A');
    // Der 30. Fehlversuch geht noch an Google, der 31. nicht mehr.
    expect(fehlerVon(() => anmelden(kontext(u), { id_token: 't' })).code).toBe('NICHT_ERLAUBT');
    expect(fehlerVon(() => anmelden(kontext(u), { id_token: 't' })).details).toEqual({ grund: 'DROSSEL' });
  });

  it('die Sperre endet eine Stunde nach dem ersten Fehlversuch und verlängert sich nicht', () => {
    const u = erzeugeTestUmgebung();
    google(u, 400, { error: 'invalid_token' });
    fehlerVon(() => anmelden(kontext(u), { id_token: 'x' }));
    u.uhr.vorwaerts(50 * 60_000);
    for (let i = 0; i < 29; i++) fehlerVon(() => anmelden(kontext(u), { id_token: 'x' }));
    u.uhr.vorwaerts(5 * 60_000);
    // Weitere Versuche während der Sperre verlängern sie nicht.
    expect(fehlerVon(() => anmelden(kontext(u), { id_token: 'x' })).details).toEqual({ grund: 'DROSSEL' });
    u.uhr.vorwaerts(5 * 60_000 + 1000);
    u.netz.drehbuch.unshift({ wenn: /tokeninfo/, antwort: { status: 200, text: JSON.stringify(tokeninfo(u)) } });
    expect(anmelden(kontext(u), { id_token: 'richtig' }).person).toBe('A');
  });
});

describe('Review R1: das ID-Token steht nie im Protokoll', () => {
  it('ein Netzfehler beim tokeninfo-Aufruf (dessen Meldung die Adresse samt Token nennt) wird ohne Token protokolliert', () => {
    const u = erzeugeTestUmgebung();
    u.eigenschaften.setze('GOOGLE_CLIENT_ID', CLIENT_ID);
    u.netz.drehbuch.push({
      wenn: /tokeninfo/,
      antwort: (url) => {
        throw new Error(`Address unavailable: ${url}`);
      },
    });
    const protokoll = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const antwort = verarbeiteAnfrage(u, JSON.stringify({ v: 1, aktion: 'anmelden', sitzung: '', daten: { id_token: 'GEHEIMES.ID.TOKEN' } }));
      expect(antwort).toMatchObject({ ok: false, fehler: { code: 'SERVER' } });
      expect(JSON.stringify(antwort)).not.toContain('GEHEIMES');
      const geschrieben = protokoll.mock.calls.flat().map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : String(x))).join(' ');
      expect(geschrieben).not.toContain('GEHEIMES');
      // Kein Fehlversuch: Die Drossel zählt nur abgelehnte Token.
      expect(u.zwischenspeicher.hole(ANMELDEN_DROSSEL.schluessel)).toBeNull();
    } finally {
      protokoll.mockRestore();
    }
  });
});
