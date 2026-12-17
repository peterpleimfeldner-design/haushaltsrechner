/** ZU12 Erinnerung zum Monatsrückblick als Kalendertermin, mit Attrappen für Kalender, Post und Uhr (Teil 1, 1.12). */
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag } from '@haushalt/shared/typen';
import { describe, expect, it } from 'vitest';
import { fuehreErinnerungAus, terminBeginn } from '../src/kern/erinnerung';
import { eintragZuZeile } from '../src/kern/tabellenzugriff';
import type { Zeile } from '../src/kern/umgebung';
import { erzeugeTestUmgebung, type TestUmgebung } from './attrappen/index';

/** 07:00 in Wien am Tag `datum` (Dezember: UTC+1). */
const morgens = (datum: string) => `${datum}T06:00:00.000Z`;

let n = 0;
function eintrag(datum: string, betrag_cent: number, teil: Partial<Eintrag> = {}): Zeile {
  const b = Math.floor(betrag_cent / 2);
  const e: Eintrag = {
    id: `e${++n}`, datum, betrag_cent, haendler: 'Billa', kategorie_id: 'lebensmittel', bezahlt_von: 'A', teil_art: 'V', teil_a: 1, teil_b: 1,
    zahlungsart_id: 'konto', anlass: '', notiz: '', beleg_datei_id: '', quelle: 'hand', kein_duplikat: false,
    anteil_a_cent: betrag_cent - b, anteil_b_cent: b, wiederkehrend_id: '', korrektur_zu: '', abrechnung_id: '', geloescht: false,
    erfasst_von: 'A', erfasst_am: `${datum}T10:00:00Z`, geaendert_von: 'A', geaendert_am: `${datum}T10:00:00Z`, version: 1, rev: 1,
    ...teil,
  };
  return eintragZuZeile({ ...e, letzte_op_id: '' });
}

const PRUEFSTAND: Zeile[] = [
  { person: 'A', geprueft_bis: '2026-11-20', geaendert_von: 'A', geaendert_am: '2026-11-21T19:00:00Z', rev: 1 },
  { person: 'B', geprueft_bis: '2026-10-31', geaendert_von: 'B', geaendert_am: '2026-11-02T19:00:00Z', rev: 2 },
];

function umgebung(opt: { tag?: string; einstellungen?: Record<string, string>; eintraege?: Zeile[]; eigenschaften?: Record<string, string | null> } = {}): TestUmgebung {
  return erzeugeTestUmgebung({
    uhr: morgens(opt.tag ?? '2026-12-03'),
    eigenschaften: opt.eigenschaften,
    blaetter: {
      'Einträge': opt.eintraege ?? [eintrag('2026-11-02', 10000), eintrag('2026-11-20', 6840), eintrag('2026-10-30', 2000, { abrechnung_id: 'AB1' })],
      'Prüfstand': PRUEFSTAND,
      Einstellungen: Object.entries(opt.einstellungen ?? {}).map(([schluessel, wert]) => ({ schluessel, wert })),
    },
  });
}

const meta = (u: TestUmgebung, schluessel: string) => u.tabellen.lies('Meta').find((z) => z.schluessel === schluessel)?.wert ?? null;
const naechsterTag = (u: TestUmgebung) => u.uhr.vorwaerts(86_400_000);

describe('ZU12 fuehreErinnerungAus', () => {
  it('legt am Erinnerungstag genau einen Termin um 18:00 mit Text, Gast, Erinnerung und Kennung an', () => {
    const u = umgebung();
    const erg = fuehreErinnerungAus(u);
    expect(erg).toEqual({ art: 'termin', termin_id: 'termin-1' });
    expect(u.kalender.termine).toHaveLength(1);
    const t = u.kalender.termine[0]!;
    expect(t.titel).toBe('Haushaltsrechner: November abschließen?');
    expect(t.beginn.toISOString()).toBe('2026-12-03T17:00:00.000Z'); // 18:00 in Wien
    expect(t.ende.toISOString()).toBe('2026-12-03T17:15:00.000Z');
    expect(t.gaeste).toEqual(['b@example.com']);
    expect(t.einladungen_senden).toBe(true);
    expect(t.erinnerung_minuten).toBe(10);
    expect(t.kennung).toBe('haushaltsrechner=rueckblick-2026-11');
    // Saldo: A hat bezahlt, B trägt 50,00 + 34,20 = 84,20 €.
    expect(t.beschreibung.split('\n\n')).toEqual([
      `Sabine schuldet Peter ${zeigeBetrag(8420)}.`,
      `Im November habt ihr ${zeigeBetrag(16840)} ausgegeben (2 Einträge).`,
      'Konto geprüft bis: Peter 20.11., Sabine 31.10.',
      'Bitte geht eure Konten ab diesem Datum durch, tragt fehlende Belege nach und schließt dann ab.',
      'https://example.com/haushaltsrechner/#/rueckblick/2026-11',
    ]);
    expect(meta(u, 'erinnerung_2026-11')).toBe('termin:termin-1');
    expect(u.post.gesendet).toEqual([]);
  });

  it('kein Termin vor dem Erinnerungstag und nach dem 7.', () => {
    for (const tag of ['2026-12-01', '2026-12-02', '2026-12-08', '2026-12-31']) {
      const u = umgebung({ tag });
      expect(fuehreErinnerungAus(u)).toEqual({ art: 'nicht_heute' });
      expect(u.kalender.termine).toHaveLength(0);
    }
  });

  it('zweiter Lauf am selben und am nächsten Tag legt nichts doppelt an', () => {
    const u = umgebung();
    fuehreErinnerungAus(u);
    expect(fuehreErinnerungAus(u)).toEqual({ art: 'schon_erledigt' });
    naechsterTag(u);
    expect(fuehreErinnerungAus(u)).toEqual({ art: 'schon_erledigt' });
    expect(u.kalender.termine).toHaveLength(1);
  });

  it('verlorener Merker: die Kennung im Kalender verhindert einen zweiten Termin und der Merker wird nachgetragen', () => {
    const u = umgebung();
    fuehreErinnerungAus(u);
    u.tabellen.daten.set('Meta', []);
    naechsterTag(u);
    expect(fuehreErinnerungAus(u)).toEqual({ art: 'schon_erledigt' });
    expect(u.kalender.termine).toHaveLength(1);
    expect(meta(u, 'erinnerung_2026-11')).toBe('termin:termin-1');
  });

  it('ausgefallener Tag wird bis zum 7. nachgeholt', () => {
    const u = umgebung({ tag: '2026-12-06' });
    expect(fuehreErinnerungAus(u)).toMatchObject({ art: 'termin' });
    expect(u.kalender.termine[0]!.beginn.toISOString()).toBe('2026-12-06T17:00:00.000Z');
    expect(fuehreErinnerungAus(umgebung({ tag: '2026-12-07' }))).toMatchObject({ art: 'termin' });
  });

  it('Tag und Uhrzeit aus den Einstellungen', () => {
    const u = umgebung({ tag: '2026-12-05', einstellungen: { erinnerung_tag: '5', erinnerung_uhrzeit: '9' } });
    expect(fuehreErinnerungAus(umgebung({ tag: '2026-12-04', einstellungen: { erinnerung_tag: '5' } }))).toEqual({ art: 'nicht_heute' });
    expect(fuehreErinnerungAus(u)).toMatchObject({ art: 'termin' });
    expect(u.kalender.termine[0]!.beginn.toISOString()).toBe('2026-12-05T08:00:00.000Z');
  });

  it('Schalter aus → nichts', () => {
    for (const einstellungen of [{ funktion_rueckblick: 'aus' }, { erinnerung_kalender: 'aus' }] as Record<string, string>[]) {
      const u = umgebung({ einstellungen });
      expect(fuehreErinnerungAus(u)).toEqual({ art: 'aus' });
      expect(u.kalender.termine).toHaveLength(0);
      expect(u.tabellen.lies('Meta')).toEqual([]);
    }
  });

  it('ohne zweite Adresse kein Gast', () => {
    for (const erlaubt of ['a@example.com', 'a@example.com,<sabines-google-mail>']) {
      const u = umgebung({ eigenschaften: { ERLAUBT: erlaubt } });
      fuehreErinnerungAus(u);
      expect(u.kalender.termine[0]!.gaeste).toEqual([]);
    }
  });

  it('ohne offene Einträge kein Termin, nur der Merker', () => {
    const u = umgebung({ eintraege: [eintrag('2026-11-02', 10000, { abrechnung_id: 'AB2' })] });
    expect(fuehreErinnerungAus(u)).toEqual({ art: 'nichts_offen' });
    expect(u.kalender.termine).toHaveLength(0);
    expect(meta(u, 'erinnerung_2026-11')).toBe('nichts_offen');
    naechsterTag(u);
    expect(fuehreErinnerungAus(u)).toEqual({ art: 'schon_erledigt' });
  });

  it('Kalender wirft → E-Mail an beide und Fehlermerker, kein zweiter Versuch', () => {
    const u = umgebung();
    u.kalender.fehlerBeimAnlegen = true;
    expect(fuehreErinnerungAus(u)).toEqual({ art: 'email' });
    expect(u.post.gesendet).toHaveLength(1);
    const mail = u.post.gesendet[0]!;
    expect(mail.an).toEqual(['a@example.com', 'b@example.com']);
    expect(mail.betreff).toBe('Haushaltsrechner: November abschließen?');
    expect(mail.text).toContain(`Sabine schuldet Peter ${zeigeBetrag(8420)}.`);
    expect(String(meta(u, 'erinnerung_fehler'))).toMatch(/^2026-12-03: Kalender: .*Termin konnte nicht angelegt werden/);
    expect(meta(u, 'erinnerung_2026-11')).toBe('email');
    naechsterTag(u);
    expect(fuehreErinnerungAus(u)).toEqual({ art: 'schon_erledigt' });
    expect(u.post.gesendet).toHaveLength(1);
  });

  it('auch die E-Mail scheitert → kein Merker, der nächste Tag versucht es wieder; wirft nie', () => {
    const u = umgebung();
    u.kalender.fehlerBeimAnlegen = true;
    u.post.sende = () => {
      throw new Error('Kontingent erschöpft');
    };
    expect(fuehreErinnerungAus(u)).toMatchObject({ art: 'fehler' });
    expect(meta(u, 'erinnerung_2026-11')).toBeNull();
    expect(String(meta(u, 'erinnerung_fehler'))).toContain('Kontingent erschöpft');
  });

  it('Sperre belegt → Fehler im Merker, kein Termin, wirft nicht', () => {
    const u = umgebung();
    u.sperre.belegt = true;
    expect(fuehreErinnerungAus(u)).toMatchObject({ art: 'fehler' });
    expect(u.kalender.termine).toHaveLength(0);
    u.sperre.belegt = false;
    naechsterTag(u);
    expect(fuehreErinnerungAus(u)).toMatchObject({ art: 'termin' });
  });

  it('Zahlen stammen aus dem Sheet zum Zeitpunkt des Laufs', () => {
    const u = umgebung({ tag: '2026-12-02' });
    expect(fuehreErinnerungAus(u)).toEqual({ art: 'nicht_heute' });
    // Am Abend kommt ein Eintrag dazu, den B bezahlt hat (A trägt 100,00 €).
    u.tabellen.haengeAn('Einträge', [eintrag('2026-11-25', 20000, { bezahlt_von: 'B', anteil_a_cent: 10000, anteil_b_cent: 10000 })]);
    naechsterTag(u);
    fuehreErinnerungAus(u);
    const text = u.kalender.termine[0]!.beschreibung;
    expect(text).toContain(`Peter schuldet Sabine ${zeigeBetrag(1580)}.`);
    expect(text).toContain(`Im November habt ihr ${zeigeBetrag(36840)} ausgegeben (3 Einträge).`);
  });

  it('Jahreswechsel: am 3. Januar für den Dezember', () => {
    const u = umgebung({ tag: '2027-01-03', eintraege: [eintrag('2026-12-10', 1000)] });
    fuehreErinnerungAus(u);
    expect(u.kalender.termine[0]!.kennung).toBe('haushaltsrechner=rueckblick-2026-12');
    expect(u.kalender.termine[0]!.titel).toBe('Haushaltsrechner: Dezember abschließen?');
  });

  it('findeTermin wirft → der Lauf versucht trotzdem anzulegen', () => {
    const u = umgebung();
    u.kalender.findeTermin = () => {
      throw new Error('Kalender nicht erreichbar');
    };
    expect(fuehreErinnerungAus(u)).toMatchObject({ art: 'termin' });
  });
});

describe('terminBeginn', () => {
  it('rechnet Wiener Ortszeit in Winter und Sommer um', () => {
    expect(terminBeginn('2026-12-03', 18).toISOString()).toBe('2026-12-03T17:00:00.000Z');
    expect(terminBeginn('2026-07-03', 18).toISOString()).toBe('2026-07-03T16:00:00.000Z');
    expect(terminBeginn('2026-03-29', 0).toISOString()).toBe('2026-03-28T23:00:00.000Z');
    expect(terminBeginn('2026-03-29', 18).toISOString()).toBe('2026-03-29T16:00:00.000Z');
  });
});
