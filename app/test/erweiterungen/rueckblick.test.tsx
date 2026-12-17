/**
 * Monatsrückblick in der App (Welle 5, Agent 5C): ZU14 (Karte auf der Startseite, Route aus dem Termin),
 * ZU30 für Rückblick und Fixkosten, die Rückblick-Seite und E38 (ohne Feier) als Ablauf ohne Browser.
 * Heute ist in den Testdaten der 01.12.2026; der Vormonat ist November.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EINSTELLUNGEN_STANDARD, type Pruefstand } from '@haushalt/shared/typen';
import { STANDARD_EINSTELLUNGEN, leseEinstellungen, schreibeEinstellungen } from '../../src/einstellungen/index';
import { erweiterungen } from '../../src/erweiterungen/index';
import { fixkosten } from '../../src/erweiterungen/fixkosten/index';
import { rueckblick } from '../../src/erweiterungen/rueckblick/index';
import { markiereGesehen, rueckblickKarte, vormonatVon } from '../../src/erweiterungen/rueckblick/karte';
import RueckblickSeite from '../../src/erweiterungen/rueckblick/seite';
import RueckblickeSeite, { monatsListe } from '../../src/erweiterungen/rueckblick/seite2';
import { Huelle } from '../../src/huelle';
import StartSeite from '../../src/seiten/start/index';
import { setzeAktiveQuelle } from '../../src/zustand/index';
import { attrappe, eintrag, HEUTE, kurz, text, testEintraege, type Attrappe } from '../seiten/eintraege/hilfen';

const PRUEF: Pruefstand[] = [
  { person: 'A', geprueft_bis: '2026-11-20', geaendert_von: 'A', geaendert_am: '', rev: 1 },
  { person: 'B', geprueft_bis: '', geaendert_von: '', geaendert_am: '', rev: 0 },
];

async function mitDaten(opt: Parameters<typeof attrappe>[0] = {}): Promise<Attrappe> {
  const q = attrappe(opt);
  q.bestand.pruefstand = PRUEF;
  await setzeAktiveQuelle(q);
  return q;
}

/** Summe und Zahl der nicht gelöschten Novembereinträge, unabhängig gerechnet. */
function november(liste = testEintraege()) {
  const n = liste.filter((e) => !e.geloescht && e.datum.startsWith('2026-11-'));
  return { summe: n.reduce((s, e) => s + e.betrag_cent, 0), anzahl: n.length };
}

const euro = (cent: number) => {
  const t = (Math.abs(cent) / 100).toFixed(2).split('.');
  return `${t[0]!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${t[1]} €`;
};

beforeEach(() => {
  localStorage.clear();
  schreibeEinstellungen({ ...STANDARD_EINSTELLUNGEN, bewegung_reduzieren: true });
});
afterEach(async () => {
  cleanup();
  await setzeAktiveQuelle(null);
  localStorage.clear();
  location.hash = '';
});

describe('ZU14 Karte auf der Startseite', () => {
  it('erscheint im neuen Monat mit der Monatssumme und führt zum Rückblick', () => {
    const q = attrappe();
    const k = rueckblickKarte(q.bestand, HEUTE)!;
    const { summe } = november();
    expect(vormonatVon(HEUTE)).toBe('2026-11');
    expect(k.id).toBe('rueckblick-2026-11');
    expect(k.text.replace(/\u00a0/g, ' ')).toBe(`Dein November: ${euro(summe)}`);
    expect(k.pfad).toBe('/rueckblick/2026-11');
  });

  it('verschwindet nach dem Ansehen und nach dem Wegtippen, kommt im nächsten Monat für den neuen Vormonat', () => {
    const q = attrappe();
    markiereGesehen('2026-11');
    expect(rueckblickKarte(q.bestand, HEUTE)).toBeNull();
    // Dezember hat in den Testdaten Einträge → im Januar die Karte für Dezember.
    q.bestand.eintraege.push(eintrag({ id: 'dez', datum: '2026-12-01' }));
    const jan = rueckblickKarte(q.bestand, '2027-01-02')!;
    expect(jan.id).toBe('rueckblick-2026-12');
    jan.weg!();
    expect(rueckblickKarte(q.bestand, '2027-01-02')).toBeNull();
    expect(leseEinstellungen().zusatz.rueckblick_gesehen).toEqual(['2026-11', '2026-12']);
  });

  it('keine Karte, wenn der Vormonat keine Einträge hat; Jahreswechsel', () => {
    expect(rueckblickKarte(attrappe({ eintraege: [] }).bestand, HEUTE)).toBeNull();
    expect(vormonatVon('2027-01-15')).toBe('2026-12');
  });

  it('auf der Startseite: Zeile „Dein November“, nach dem Öffnen des Rückblicks weg', async () => {
    await mitDaten();
    const start = render(<StartSeite params={{}} />);
    const link = [...start.container.querySelectorAll('a')].find((a) => text(a).startsWith('Dein November'));
    expect(link?.getAttribute('href')).toBe('#/rueckblick/2026-11');
    start.unmount();

    render(<RueckblickSeite params={{ monat: '2026-11' }} />);
    await kurz();
    cleanup();
    const wieder = render(<StartSeite params={{}} />);
    expect(text(wieder.container)).not.toContain('Dein November');
  });

  it('Route #/rueckblick/2026-11 öffnet direkt (Ziel des Links im Termin)', async () => {
    await mitDaten();
    location.hash = '#/rueckblick/2026-11';
    render(<Huelle erweiterungen={erweiterungen} />);
    expect(await screen.findByRole('heading', { name: 'Dein November' })).toBeTruthy();
  });
});

describe('ZU30 ausgeschaltet nirgends zu sehen', () => {
  it.each([
    ['rueckblick', rueckblick, 'funktion_rueckblick'],
    ['fixkosten', fixkosten, 'funktion_fixkosten'],
  ] as const)('%s', (_name, erw, schalter) => {
    const an = { ...EINSTELLUNGEN_STANDARD } as Record<string, string>;
    const aus = { ...an, [schalter]: 'aus' };
    expect(erw.aktiv(an)).toBe(true);
    expect(erw.aktiv(aus)).toBe(false);
    expect((erw.routen ?? []).length).toBeGreaterThan(0);
    expect((erw.mehrEintraege ?? []).length).toBe(1);
  });

  it('ausgeschaltet zeigt die Startseite keine Karte', async () => {
    const q = attrappe();
    q.bestand.einstellungen = { ...q.bestand.einstellungen, funktion_rueckblick: 'aus' };
    await setzeAktiveQuelle(q);
    const c = render(<StartSeite params={{}} />).container;
    expect(text(c)).not.toContain('Dein November');
  });
});

describe('Rückblick-Seite', () => {
  it('Summe, Zahl, Vergleich, größte Kategorie und der Abschnitt „Offen“', async () => {
    await mitDaten();
    const c = render(<RueckblickSeite params={{ monat: '2026-11' }} />).container;
    const { summe, anzahl } = november();
    expect(text(c.querySelector('.rueckblick-summe'))).toBe(euro(summe));
    expect(text(c)).toContain(`${anzahl} Einträge`);
    expect(c.querySelector('.vergleich')).not.toBeNull();
    expect(text(c)).toContain('im Oktober');
    expect(text(c)).toMatch(/Größte Kategorie: .+ mit .+ €\./);
    const offen = c.querySelector('.rueckblick-offen')!;
    expect(text(offen.querySelector('.rueckblick-saldo'))).toMatch(/^(Sabine schuldet Peter|Peter schuldet Sabine) [\d.]+,\d\d €$|^Ihr seid quitt\.$/);
    expect(text(offen)).toContain('Konto geprüft bis: Peter 20.11., Sabine noch nie');
    expect(text(offen)).toContain('Bitte geht eure Konten ab diesem Datum durch');
    expect(screen.getByRole('button', { name: 'Konto durchgehen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Abrechnen' })).toBeTruthy();
  });

  it('„Offen“ zeigt den Saldo aller offenen Einträge wie die Startseite', async () => {
    await mitDaten({ eintraege: [eintrag({ id: 'x', datum: '2026-10-01', betrag_cent: 16840, anteil_a_cent: 8420, anteil_b_cent: 8420 })] });
    const c = render(<RueckblickSeite params={{ monat: '2026-11' }} />).container;
    expect(text(c.querySelector('.rueckblick-saldo'))).toBe('Sabine schuldet Peter 84,20 €');
    expect(text(c)).toContain('Keine Einträge');
  });

  it('Knöpfe führen zu Prüfen und Abrechnung; „In der Auswertung ansehen“ setzt den Monat', async () => {
    await mitDaten();
    render(<RueckblickSeite params={{ monat: '2026-11' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Konto durchgehen' }));
    expect(location.hash).toBe('#/pruefen');
    fireEvent.click(screen.getByRole('button', { name: 'Abrechnen' }));
    expect(location.hash).toBe('#/abrechnung');
    fireEvent.click(screen.getByRole('button', { name: 'In der Auswertung ansehen' }));
    expect(location.hash).toBe('#/auswertung');
    expect(leseEinstellungen().auswertung.filter?.zeitraum).toEqual({ art: 'monat', jahr: 2026, monat: 11 });
  });

  it('ungültiger Monat: Hinweis statt leerer Seite; ein anderes Jahr steht im Titel', async () => {
    await mitDaten();
    render(<RueckblickSeite params={{ monat: '2026-13' }} />);
    expect(text(document.body)).toContain('Diesen Monat gibt es nicht');
    cleanup();
    render(<RueckblickSeite params={{ monat: '2025-11' }} />);
    expect(screen.getByRole('heading', { name: 'Dein November 2025' })).toBeTruthy();
  });

  it('lädt noch: Gerippe', async () => {
    render(<RueckblickSeite params={{ monat: '2026-11' }} />);
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
  });
});

describe('Rückblicke (Liste)', () => {
  it('jüngster Monat zuerst, nichts aus der Zukunft, gelöschte zählen nicht', () => {
    const liste = [
      eintrag({ id: 'a', datum: '2026-10-05', betrag_cent: 100 }),
      eintrag({ id: 'b', datum: '2026-11-05', betrag_cent: 200 }),
      eintrag({ id: 'c', datum: '2026-11-06', betrag_cent: 300, geloescht: true }),
      eintrag({ id: 'd', datum: '2027-01-01', betrag_cent: 400 }),
    ];
    expect(monatsListe(liste, '2026-12-01')).toEqual([
      { monat: '2026-11', summe_cent: 200, anzahl: 1 },
      { monat: '2026-10', summe_cent: 100, anzahl: 1 },
    ]);
  });

  it('zeigt Links auf die Rückblicke', async () => {
    await mitDaten();
    const c = render(<RueckblickeSeite params={{}} />).container;
    const hrefs = [...c.querySelectorAll('a.rueckblicke-zeile')].map((a) => a.getAttribute('href'));
    expect(hrefs[0]).toBe('#/rueckblick/2026-11');
    expect(hrefs).toContain('#/rueckblick/2026-10');
  });
});

/** Seiten werden per `import()` geladen; unter Volllast dauert das erste Laden länger. */
const LANG = { timeout: 15_000 };

describe('E38 (ohne Feier) als Ablauf ohne Browser', () => {
  it('Karte → Rückblick → Konto durchgehen → Abrechnen → abgeschlossen: Karte weg, quitt', { timeout: 60_000 }, async () => {
    const q = await mitDaten();
    location.hash = '#/';
    render(<Huelle erweiterungen={erweiterungen} />);
    await screen.findByRole('heading', { name: 'Start' }, LANG);
    const karte = [...document.querySelectorAll('a')].find((a) => text(a).startsWith('Dein November'))!;
    expect(karte).toBeTruthy();

    location.hash = karte.getAttribute('href')!;
    expect(await screen.findByRole('heading', { name: 'Dein November' }, LANG)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Konto durchgehen' }));
    expect(await screen.findByRole('heading', { name: 'Schon erfasst?' }, LANG)).toBeTruthy();

    location.hash = '#/rueckblick/2026-11';
    fireEvent.click(await screen.findByRole('button', { name: 'Abrechnen' }, LANG));
    await kurz();
    expect(location.hash).toBe('#/abrechnung');

    // Abschließen (Aktion des Servers, hier über die Attrappe): alle offenen Einträge sind abgerechnet.
    await q.aendere((b) => {
      for (const e of b.eintraege) if (e.abrechnung_id === '') e.abrechnung_id = 'AB-neu';
    });
    location.hash = '#/';
    await screen.findByRole('heading', { name: 'Start' }, LANG);
    await kurz();
    expect(text(document.body)).not.toContain('Dein November');

    location.hash = '#/rueckblick/2026-11';
    await screen.findByRole('heading', { name: 'Dein November' }, LANG);
    expect(text(document.querySelector('.rueckblick-saldo'))).toBe('Ihr seid quitt.');
  });
});
