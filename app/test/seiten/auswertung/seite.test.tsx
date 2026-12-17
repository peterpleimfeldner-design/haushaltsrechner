/**
 * B6 Auswertung als Seite: U21 (Kopf), U23 (gespeicherte Filter), U24 (Liste als CSV), U12 (Zustände),
 * Kopf-Zahlen FA bis FH = erwartet.json, Einhängen der Ansichten.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vergleichsSatz } from '../../../src/ui';
import { leseEinstellungen } from '../../../src/einstellungen';
import AuswertungSeite from '../../../src/seiten/auswertung/index';
import { bezugVorjahr, bezugVorperiode, KEIN_VERGLEICH, KEIN_VORJAHR, KEINE_VORPERIODE, trendSatz } from '../../../src/seiten/auswertung/kopf';
import { setzeAnsichtenLader } from '../../../src/seiten/auswertung/register';
import type { AnsichtProps } from '../../../src/seiten/auswertung/vertrag';
import { csvFuerEintraege } from '../../../src/export';
import { gefilterteEintraege } from '../../../src/seiten/export/speichern';
import * as z from '../../../src/zustand';
import { setzeBewegung } from '../../ui/hilfen';
import { geliefert, HEUTE, merkeFilter, probeQuelle, SOLL, testfilter, text, type Probe } from './hilfe';

const ausgaben: { blob: Blob; name: string }[] = [];
vi.mock('../../../src/export/ausgabe', () => ({
  gibAus: vi.fn(async (blob: Blob, name: string) => {
    ausgaben.push({ blob, name });
    return 'heruntergeladen';
  }),
}));

let probe: Probe;

async function zeige(opt: { kuerzel?: string; echt?: boolean; bestand?: ReturnType<typeof geliefert> } = {}) {
  merkeFilter(opt.kuerzel ? testfilter(opt.kuerzel) : null);
  probe = probeQuelle(opt.bestand ?? geliefert(), { echt: opt.echt });
  await z.setzeAktiveQuelle(probe.quelle);
  const r = render(<AuswertungSeite params={{}} />);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Auswertung' })).toBeTruthy());
  return r;
}

const ohneNbsp = (s: string) => s.replace(/ /g, ' ');

beforeEach(() => {
  localStorage.clear();
  setzeBewegung('aus');
  setzeAnsichtenLader(async () => []);
  ausgaben.length = 0;
});
afterEach(async () => {
  cleanup();
  setzeBewegung(null);
  await z.setzeAktiveQuelle(null);
});
// Nachgeladene Bündelteile der Erweiterungen fertig laden lassen, bevor die Umgebung abgebaut wird.
afterAll(async () => {
  await new Promise((r) => setTimeout(r, 500));
});

describe('Kopf-Zahlen = erwartet.json', () => {
  for (const kuerzel of ['FA', 'FB', 'FC', 'FD', 'FE', 'FF', 'FG', 'FH']) {
    it(kuerzel, async () => {
      await zeige({ kuerzel });
      const soll = SOLL.testfilter[kuerzel]!.kennzahlen;
      const f = testfilter(kuerzel);
      expect(text(screen.getByTestId('summe'))).toBe(ohneNbsp(zeigeBetrag(soll.summe_cent)));
      const neben = text(screen.getByTestId('neben'));
      expect(neben).toContain(soll.anzahl === 1 ? '1 Eintrag' : `${soll.anzahl} Einträge`);
      if (soll.monate > 1) expect(neben).toContain(ohneNbsp(zeigeBetrag(soll.durchschnitt_je_monat_cent)));
      const saetze = screen.getAllByText((_, el) => el?.classList.contains('vergleich') ?? false).map((el) => text(el));
      if (soll.vorperiode) {
        expect(saetze).toContain(
          ohneNbsp(vergleichsSatz({ veraenderung_cent: soll.vorperiode.veraenderung_cent, veraenderung_promille: soll.vorperiode.veraenderung_promille, bezug: bezugVorperiode(f.zeitraum) })),
        );
      }
      const gleich = soll.vorperiode && soll.vorjahr && soll.vorperiode.zeitraum.von === soll.vorjahr.zeitraum.von && soll.vorperiode.zeitraum.bis === soll.vorjahr.zeitraum.bis;
      if (soll.vorjahr && !gleich) {
        expect(saetze).toContain(
          ohneNbsp(vergleichsSatz({ veraenderung_cent: soll.vorjahr.veraenderung_cent, veraenderung_promille: soll.vorjahr.veraenderung_promille, bezug: bezugVorjahr(soll.zeitraum) })),
        );
      }
      // Der Satz „kein Vergleich“ steht höchstens einmal.
      // Fehlt nur einer der beiden Vergleiche, nennt der Satz, welcher.
      const erwartet = soll.vorperiode && soll.vorjahr ? null : soll.vorperiode ? KEIN_VORJAHR : soll.vorjahr ? KEINE_VORPERIODE : KEIN_VERGLEICH;
      expect(saetze.filter((s) => [KEIN_VERGLEICH, KEIN_VORJAHR, KEINE_VORPERIODE].includes(s))).toEqual(erwartet ? [erwartet] : []);
    });
  }

  it('FA: Summe und Trend als Text', async () => {
    await zeige({ kuerzel: 'FA' });
    expect(text(screen.getByTestId('summe'))).toBe('20.077,64 €');
    expect(text(screen.getByTestId('neben'))).toBe('1.673,14 € im Monat, 276 Einträge');
    expect(text(screen.getByTestId('trend'))).toBe(ohneNbsp(trendSatz(SOLL.trend.leer)));
    expect(text(screen.getByTestId('trend'))).toMatch(/^Ihr gebt zuletzt weniger aus/);
  });

  it('FB: Trend für Lebensmittel („gleich“)', async () => {
    await zeige({ kuerzel: 'FB' });
    expect(text(screen.getByTestId('trend'))).toBe(ohneNbsp(trendSatz(SOLL.trend.lebensmittel)));
  });
});

describe('U21 Kopf: Zeitraum', () => {
  it('erster Start: Dieser Monat; blättern zurück und vor', async () => {
    await zeige();
    expect(screen.getByRole('button', { name: 'Dieser Monat, Zeitraum wählen' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Zeitraum danach' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum davor' }));
    expect(screen.getByRole('button', { name: 'November 2026, Zeitraum wählen' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum davor' }));
    expect(screen.getByRole('button', { name: 'Oktober 2026, Zeitraum wählen' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum danach' }));
    expect(screen.getByRole('button', { name: 'November 2026, Zeitraum wählen' })).toBeTruthy();
    // Stand bleibt am Gerät.
    expect(leseEinstellungen().auswertung.filter?.zeitraum).toEqual({ art: 'monat', jahr: 2026, monat: 11 });
  });

  it('Art wechseln und Schnellwahl im Blatt', async () => {
    await zeige({ kuerzel: 'FB' });
    expect(screen.getByRole('button', { name: '3. Quartal 2026, Zeitraum wählen' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Jahr' }));
    expect(screen.getByRole('button', { name: '2026, Zeitraum wählen' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '2026, Zeitraum wählen' }));
    const blatt = await screen.findByRole('dialog', { name: 'Zeitraum' });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Letzte 12 Monate' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Letzte 12 Monate, Zeitraum wählen' })).toBeTruthy();
    expect(text(screen.getByTestId('neben'))).toContain('im Monat');
    expect(screen.getAllByText((_, el) => el?.classList.contains('vergleich') ?? false).map(text).join('\n')).toContain('in den 12 Monaten davor');
  });
});

describe('U23 gespeicherte Filter', () => {
  it('speichern, anwenden, Stern leert sich nach Änderung, umbenennen, löschen', async () => {
    await zeige({ kuerzel: 'FB' });
    const stern = () => screen.getByRole('button', { name: 'Filter speichern' });
    expect(stern().getAttribute('aria-pressed')).toBe('false');

    // speichern
    fireEvent.click(stern());
    const blatt = await screen.findByRole('dialog', { name: 'Filter speichern' });
    const name = within(blatt).getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    expect(name.value).toBe('Lebensmittel, 3. Quartal 2026');
    fireEvent.input(name, { target: { value: 'Lebensmittel Sommer' } });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filter speichern' })).toBeNull());
    expect(probe.bestand.filter).toHaveLength(1);
    expect(JSON.parse(probe.bestand.filter[0]!.definition).kategorien).toEqual(['lebensmittel']);
    expect(probe.bestand.filter[0]!.ansicht).toBe('ueberblick');
    await waitFor(() => expect(stern().getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByRole('button', { name: 'Lebensmittel Sommer' }).getAttribute('aria-pressed')).toBe('true');

    // Änderung → Stern leer
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum davor' }));
    expect(stern().getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Lebensmittel Sommer' }).getAttribute('aria-pressed')).toBe('false');

    // anwenden
    fireEvent.click(screen.getByRole('button', { name: 'Lebensmittel Sommer' }));
    expect(screen.getByRole('button', { name: '3. Quartal 2026, Zeitraum wählen' })).toBeTruthy();
    expect(stern().getAttribute('aria-pressed')).toBe('true');

    // umbenennen
    fireEvent.click(screen.getByRole('button', { name: 'Verwalten' }));
    const verwalten = await screen.findByRole('dialog', { name: 'Gespeicherte Filter' });
    fireEvent.input(within(verwalten).getByRole('textbox', { name: 'Name von „Lebensmittel Sommer“' }), { target: { value: 'Essen Q3' } });
    fireEvent.click(within(verwalten).getByRole('button', { name: 'Umbenennen' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Essen Q3' })).toBeTruthy());

    // löschen
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Gespeicherte Filter' })).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Essen Q3' })).toBeNull());
    expect(probe.bestand.filter[0]!.geloescht).toBe(true);
  });

  it('Reihenfolge ändern und mit aktuellem Stand überschreiben', async () => {
    const b = geliefert();
    const def = (f: string) => JSON.stringify(testfilter(f));
    b.filter = [
      { id: 'f1', name: 'Erster', definition: def('FB'), ansicht: 'ueberblick', reihenfolge: 1, geloescht: false, geaendert_von: 'A', geaendert_am: '', rev: 1 },
      { id: 'f2', name: 'Zweiter', definition: def('FC'), ansicht: 'liste', reihenfolge: 2, geloescht: false, geaendert_von: 'A', geaendert_am: '', rev: 1 },
    ];
    merkeFilter(testfilter('FA'));
    probe = probeQuelle(b);
    await z.setzeAktiveQuelle(probe.quelle);
    render(<AuswertungSeite params={{}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Verwalten' }));
    const v = await screen.findByRole('dialog', { name: 'Gespeicherte Filter' });
    fireEvent.click(within(v).getByRole('button', { name: '„Zweiter“ nach oben' }));
    await waitFor(() => {
      const r = Object.fromEntries(probe.bestand.filter.map((f) => [f.id, f.reihenfolge]));
      expect(r['f2']).toBeLessThan(r['f1']!);
    });
    const zeilen = within(screen.getByRole('dialog', { name: 'Gespeicherte Filter' })).getAllByRole('listitem');
    fireEvent.click(within(zeilen[1]!).getByRole('button', { name: 'Überschreiben' }));
    await waitFor(() => expect(JSON.parse(probe.bestand.filter.find((f) => f.id === 'f1')!.definition).zeitraum).toEqual({ art: 'jahr', jahr: 2026 }));
  });

  it('gespeicherter Filter mit Ansicht setzt die Ansicht', async () => {
    const b = geliefert();
    b.filter = [{ id: 'f2', name: 'Pluxee', definition: JSON.stringify(testfilter('FC')), ansicht: 'liste', reihenfolge: 1, geloescht: false, geaendert_von: 'A', geaendert_am: '', rev: 1 }];
    await zeige({ bestand: b });
    fireEvent.click(screen.getByRole('button', { name: 'Pluxee' }));
    expect(screen.getByRole('button', { name: 'Liste' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Dieses Jahr, Zeitraum wählen' })).toBeTruthy();
  });

  it('Fehler beim Speichern bleibt im Blatt stehen (U12 Fehler)', async () => {
    await zeige({ kuerzel: 'FB' });
    probe.scheitere('Das Sheet antwortet nicht.');
    fireEvent.click(screen.getByRole('button', { name: 'Filter speichern' }));
    const blatt = await screen.findByRole('dialog', { name: 'Filter speichern' });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    const alarm = await within(blatt).findByRole('alert');
    expect(text(alarm)).toBe('Der Filter wurde nicht gespeichert. Das Sheet antwortet nicht.');
  });
});

describe('U24 Liste als CSV speichern', () => {
  it('gefilterte Einträge = IDs aus erwartet.json für FA bis FH', () => {
    const b = geliefert();
    for (const k of ['FA', 'FB', 'FC', 'FD', 'FE', 'FF', 'FG', 'FH']) {
      expect(gefilterteEintraege(b, testfilter(k), HEUTE).map((e) => e.id).sort()).toEqual([...SOLL.testfilter[k]!.ids].sort());
    }
  });

  it('übergibt genau die gefilterten Einträge mit dem Dateinamen der gefilterten Liste', async () => {
    await zeige({ kuerzel: 'FB' });
    fireEvent.click(screen.getByRole('button', { name: 'Speichern als Datei' }));
    const blatt = await screen.findByRole('dialog', { name: 'Speichern' });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Liste als CSV speichern' }));
    await waitFor(() => expect(ausgaben).toHaveLength(1));
    expect(ausgaben[0]!.name).toBe('Haushalt_gefiltert_2026-07-01_bis_2026-09-30.csv');
    const b = geliefert();
    const soll = csvFuerEintraege(gefilterteEintraege(b, testfilter('FB'), HEUTE), { ...b, namen: z.namen.value });
    expect(await ausgaben[0]!.blob.text()).toBe(soll);
    expect(soll.trim().split('\r\n')).toHaveLength(SOLL.testfilter['FB']!.ids.length + 1);
    expect(await screen.findByRole('status')).toBeTruthy();
  });

  it('Zeitraum als CSV: alle Einträge des Zeitraums ohne die übrigen Kriterien', async () => {
    await zeige({ kuerzel: 'FB' });
    fireEvent.click(screen.getByRole('button', { name: 'Speichern als Datei' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Speichern' })).getByRole('button', { name: 'Zeitraum als CSV speichern' }));
    await waitFor(() => expect(ausgaben).toHaveLength(1));
    expect(ausgaben[0]!.name).toBe('Haushalt_2026-07-01_bis_2026-09-30.csv');
    const zeilen = (await ausgaben[0]!.blob.text()).trim().split('\r\n');
    const lebensmittel = SOLL.testfilter['FB']!.ids.length;
    expect(zeilen.length - 1).toBeGreaterThan(lebensmittel);
  });
});

describe('U12 Zustände', () => {
  it('leer: Satz und „Filter zurücksetzen“, wenn ein Kriterium aktiv ist', async () => {
    const f = { ...testfilter('FB'), text: 'gibt es nicht xyz' };
    merkeFilter(f);
    probe = probeQuelle();
    await z.setzeAktiveQuelle(probe.quelle);
    render(<AuswertungSeite params={{}} />);
    expect(await screen.findByText('Zu diesem Zeitraum und Filter gibt es keine Einträge.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }));
    expect(screen.getByTestId('summe')).toBeTruthy();
  });

  it('leer ohne Kriterium: kein Knopf', async () => {
    merkeFilter({ ...testfilter('FA'), zeitraum: { art: 'jahr', jahr: 2019 } });
    probe = probeQuelle();
    await z.setzeAktiveQuelle(probe.quelle);
    render(<AuswertungSeite params={{}} />);
    expect(await screen.findByText('Zu diesem Zeitraum und Filter gibt es keine Einträge.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Filter zurücksetzen' })).toBeNull();
  });

  it('lädt: Gerippe, bis der Bestand da ist', async () => {
    await z.setzeAktiveQuelle(null);
    render(<AuswertungSeite params={{}} />);
    expect(screen.getByRole('status', { name: 'Wird geladen' })).toBeTruthy();
    expect(screen.getByText('Deine Einträge werden geholt.')).toBeTruthy();
  });

  it('offline: voll nutzbar, gespeicherter Filter wird angenommen', async () => {
    await zeige({ kuerzel: 'FB', echt: true });
    probe.netz.value = 'offline';
    expect(z.netz.value).toBe('offline');
    expect(text(screen.getByTestId('summe'))).toBe(ohneNbsp(zeigeBetrag(SOLL.testfilter['FB']!.kennzahlen.summe_cent)));
    fireEvent.click(screen.getByRole('button', { name: 'Filter speichern' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Filter speichern' })).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(probe.bestand.filter).toHaveLength(1));
  });
});

describe('Ansichten', () => {
  it('ohne Module von 3F: Platzhalter für die fünf Grund-Ansichten', async () => {
    await zeige({ kuerzel: 'FA' });
    for (const n of ['Überblick', 'Kategorien', 'Verlauf', 'Händler', 'Liste']) expect(screen.getByRole('button', { name: n })).toBeTruthy();
    expect(screen.getByTestId('ansicht-platzhalter')).toBeTruthy();
  });

  it('eingehängte Ansicht bekommt AnsichtProps und kann den Zeitraum setzen', async () => {
    let erhalten: AnsichtProps | null = null;
    function Probeansicht(p: AnsichtProps) {
      erhalten = p;
      return (
        <button type="button" onClick={() => p.setzeZeitraum({ art: 'monat', jahr: 2026, monat: 9 })}>
          September antippen
        </button>
      );
    }
    setzeAnsichtenLader(async () => [{ id: 'ueberblick', name: 'Überblick', ansicht: Probeansicht }]);
    await zeige({ kuerzel: 'FB' });
    fireEvent.click(await screen.findByRole('button', { name: 'September antippen' }));
    expect(screen.getByRole('button', { name: 'September 2026, Zeitraum wählen' })).toBeTruthy();
    expect(erhalten!.heute).toBe(HEUTE);
    expect(erhalten!.filter.kategorien).toEqual(['lebensmittel']);
    expect(erhalten!.bestand.eintraege.length).toBe(erhalten!.eintraege.length);
    // Andere Ansicht noch nicht gebaut: Platzhalter.
    fireEvent.click(screen.getByRole('button', { name: 'Verlauf' }));
    expect(screen.getByTestId('ansicht-platzhalter')).toBeTruthy();
  });

  it('Tour-Anker „filter“ ist gesetzt', async () => {
    const { container } = await zeige();
    expect(container.querySelector('[data-tour="filter"]')).toBeTruthy();
  });
});
