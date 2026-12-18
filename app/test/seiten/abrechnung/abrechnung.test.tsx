/**
 * B5 Abrechnung: Sollwerte aus `testdaten/erzeugt/erwartet.json` für beide Stichtage,
 * U10 (Abschließen offline gesperrt, `ABWEICHUNG` lädt neu), U12 (leer, lädt, Fehler, offline),
 * Ausgleich, Zurücknehmen, frühere Abrechnungen, Export.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { zeigeBetrag } from '@haushalt/shared/geld';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as exportModul from '../../../src/export/index';
import AbrechnungSeite from '../../../src/seiten/abrechnung/index';
import { abgeglichenUm, setzeUhr } from '../../../src/seiten/pruefen/stand';
import * as z from '../../../src/zustand/index';
import { ERWARTET, erzeugeAttrappe, HEUTE, neuerEintrag, type Attrappe } from './attrappe';

vi.mock('../../../src/export/index', async (orig) => {
  const echt = await orig<typeof import('../../../src/export/index')>();
  return { ...echt, gibAus: vi.fn(async () => 'heruntergeladen'), erstelleExcel: vi.fn(async () => new Blob(['x'])), excelFuerAbrechnung: vi.fn(async () => new Blob(['x'])) };
});

let q: Attrappe;

beforeEach(async () => {
  document.documentElement.dataset.bewegung = 'aus';
  location.hash = '#/abrechnung';
  abgeglichenUm.value = null;
  setzeUhr(() => Date.UTC(2026, 11, 1, 8, 12));
  q = erzeugeAttrappe();
  await z.setzeAktiveQuelle(q);
});

afterEach(async () => {
  cleanup();
  setzeUhr(null);
  await z.setzeAktiveQuelle(null);
  vi.clearAllMocks();
});

const feld = (name: string) => {
  const el = document.querySelector(`[data-feld="${name}"]`);
  return (el?.querySelector('[aria-live]') ?? el)?.textContent?.replace(/\u00a0/g, ' ');
};
const betrag = (cent: number) => zeigeBetrag(cent).replace(/\u00a0/g, ' ');

async function oeffne(params: Record<string, string> = {}) {
  render(<AbrechnungSeite params={params} />);
  await waitFor(() => expect(screen.queryByText('Aktueller Stand wird geholt.')).toBeNull());
}

async function setzeStichtag(datum: string) {
  const eingabe = screen.getByLabelText('Alle offenen Einträge bis') as HTMLInputElement;
  await act(async () => {
    fireEvent.input(eingabe, { target: { value: datum } });
  });
}

describe('Sollwerte aus erwartet.json', () => {
  for (const stichtag of ['2026-11-30', '2026-10-31'] as const) {
    it(`Stichtag ${stichtag}`, async () => {
      const soll = ERWARTET.offene_abrechnung[stichtag];
      await oeffne();
      await setzeStichtag(stichtag);
      expect(feld('anzahl')).toBe(`${soll.anzahl} Einträge`);
      expect(feld('summe')).toBe(betrag(soll.summe_cent));
      expect(feld('bezahlt_a')).toBe(betrag(soll.bezahlt_a_cent));
      expect(feld('bezahlt_b')).toBe(betrag(soll.bezahlt_b_cent));
      expect(feld('anteil_a')).toBe(betrag(soll.anteil_a_cent));
      expect(feld('anteil_b')).toBe(betrag(soll.anteil_b_cent));
      expect(feld('saldo')).toBe(betrag(Math.abs(soll.saldo_cent)));
      // Saldo > 0: B schuldet A.
      expect(soll.saldo_cent).toBeGreaterThan(0);
      expect(screen.getByText('Sabine zahlt an Peter')).toBeTruthy();
      expect(screen.getByRole('button', { name: `Einträge ansehen (${soll.anzahl})` })).toBeTruthy();
    });
  }

  it('Abschließen schickt Stichtag und genau die gezeigten Zahlen', async () => {
    const soll = ERWARTET.offene_abrechnung['2026-11-30'];
    await oeffne();
    await setzeStichtag('2026-11-30');
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Abrechnung abschließen' })));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/145 Einträge bis 30\.11\. werden abgeschlossen\./)).toBeTruthy();
    await act(async () => void fireEvent.click(within(dialog).getByRole('button', { name: 'Abschließen' })));
    await waitFor(() => expect(screen.getByText(/^Abgeschlossen\./)).toBeTruthy());
    const aufruf = q.aufrufe.find((a) => a.aktion === 'abrechnung_abschliessen')!.daten as { bis_datum: string; erwartet: unknown };
    expect(aufruf.bis_datum).toBe('2026-11-30');
    expect(aufruf.erwartet).toEqual({ anzahl: soll.anzahl, summe_cent: soll.summe_cent, saldo_cent: soll.saldo_cent });
    expect(screen.getByText(`Abgeschlossen. Sabine zahlt an Peter ${betrag(soll.saldo_cent)}.`, { normalizer: (t) => t.replace(/\u00a0/g, ' ') })).toBeTruthy();
  });
});

describe('U10 Abschließen', () => {
  it('offline gesperrt, Vorschau aus der lokalen Kopie mit Stand', async () => {
    abgeglichenUm.value = Date.UTC(2026, 11, 1, 8, 12);
    q.netz.value = 'offline';
    await oeffne();
    const knopf = screen.getByRole('button', { name: 'Abrechnung abschließen' }) as HTMLButtonElement;
    expect(knopf.disabled).toBe(true);
    expect(screen.getByText('Zum Abschließen brauchst du Netz.')).toBeTruthy();
    expect(screen.getByText('Stand von 09:12')).toBeTruthy();
    expect(feld('summe')).toBeTruthy();
  });

  it('gesperrt, solange Einträge warten', async () => {
    q.wartende.value = [{ op_id: 'o1', aktion: 'eintrag_speichern', daten: {}, bezug: 'eintrag:x', erstellt_am: '', versuche: 0, zustand: 'wartet' }];
    await oeffne();
    expect((screen.getByRole('button', { name: 'Abrechnung abschließen' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/1 Eintrag wird noch gesendet/)).toBeTruthy();
  });

  it('ABWEICHUNG vom Server: Hinweis und Vorschau lädt neu', async () => {
    await oeffne();
    await setzeStichtag('2026-11-30');
    const vorher = feld('summe');
    // Der andere trägt genau beim Senden etwas ein: der Server antwortet mit ABWEICHUNG.
    const orig = q.fuehreAus.bind(q);
    q.fuehreAus = (async (aktion: never, daten: never) => {
      if (aktion === 'abrechnung_abschliessen') q.bestand.eintraege.push(neuerEintrag('2026-11-29', 1000));
      return orig(aktion, daten);
    }) as typeof q.fuehreAus;
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Abrechnung abschließen' })));
    await act(async () => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abschließen' })));
    await waitFor(() => expect(screen.getByText('Inzwischen ist ein Eintrag dazugekommen. Bitte sieh dir die neue Summe an.')).toBeTruthy());
    const soll = ERWARTET.offene_abrechnung['2026-11-30'];
    expect(feld('summe')).toBe(betrag(soll.summe_cent + 1000));
    expect(feld('summe')).not.toBe(vorher);
    expect(q.aufrufe.some((a) => a.aktion === 'abrechnung_abschliessen')).toBe(true);
  });

  it('Abweichung schon beim Abgleich vor dem Senden: nichts wird geschickt', async () => {
    await oeffne();
    await setzeStichtag('2026-11-30');
    q.beimAbgleich = () => q.bestand.eintraege.push(neuerEintrag('2026-11-28', 500, 'neu-2'));
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Abrechnung abschließen' })));
    await act(async () => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abschließen' })));
    await waitFor(() => expect(screen.getByText('Inzwischen ist ein Eintrag dazugekommen. Bitte sieh dir die neue Summe an.')).toBeTruthy());
    expect(q.aufrufe.some((a) => a.aktion === 'abrechnung_abschliessen')).toBe(false);
  });
});

describe('U12 Zustände', () => {
  it('lädt: gleicht vor der Vorschau ab', async () => {
    let freigeben: () => void = () => {};
    q.gleicheAb.mockImplementationOnce(() => new Promise<void>((r) => (freigeben = r)));
    render(<AbrechnungSeite params={{}} />);
    expect(screen.getByText('Aktueller Stand wird geholt.')).toBeTruthy();
    await act(async () => { freigeben(); });
    await waitFor(() => expect(screen.queryByText('Aktueller Stand wird geholt.')).toBeNull());
    expect(feld('summe')).toBeTruthy();
  });

  it('leer: keine offenen Einträge bis zum Stichtag', async () => {
    await oeffne();
    await setzeStichtag('2026-01-01');
    expect(screen.getByText('Es gibt keine offenen Einträge bis zu diesem Tag.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Abrechnung abschließen' })).toBeNull();
  });

  it('Fehler: Hinweis und „Noch einmal“', async () => {
    await oeffne();
    q.naechsterFehler = 'SERVER';
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Abrechnung abschließen' })));
    await act(async () => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abschließen' })));
    await waitFor(() => expect(screen.getByText('Das Abschließen hat nicht geklappt. Es wurde nichts geändert.')).toBeTruthy());
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Noch einmal' })));
    await waitFor(() => expect(screen.getByText(/^Abgeschlossen\./)).toBeTruthy());
  });

  it('offline: Hinweis ohne bekannten Stand', async () => {
    q.netz.value = 'offline';
    await oeffne();
    expect(screen.getByText('Stand vom letzten Abgleich')).toBeTruthy();
    expect(q.gleicheAb).toHaveBeenCalledTimes(0);
  });
});

describe('Nach dem Abschluss und frühere Abrechnungen', () => {
  async function schliesseAb() {
    await oeffne();
    await setzeStichtag('2026-11-30');
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Abrechnung abschließen' })));
    await act(async () => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abschließen' })));
    await waitFor(() => expect(screen.getByText(/^Abgeschlossen\./)).toBeTruthy());
  }

  it('„Überwiesen, Stand auf null“ setzt das Datum', async () => {
    await schliesseAb();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Überwiesen, Stand auf null' })));
    await waitFor(() => expect(q.aufrufe.some((a) => a.aktion === 'abrechnung_ausgeglichen')).toBe(true));
    const d = q.aufrufe.find((a) => a.aktion === 'abrechnung_ausgeglichen')!.daten as { ausgeglichen_am: string };
    expect(d.ausgeglichen_am).toBe(HEUTE);
    await waitFor(() => expect(screen.getByText(/Ihr steht wieder bei null/)).toBeTruthy());
  });

  it('„In den nächsten Monat mitnehmen“: Betrag bleibt offen, zählt im Stand und in der nächsten Abrechnung', async () => {
    const soll = ERWARTET.offene_abrechnung['2026-11-30'];
    await schliesseAb();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'In den nächsten Monat mitnehmen' })));
    expect(screen.getByText(/Mitgenommen\./)).toBeTruthy();
    expect(q.aufrufe.some((a) => a.aktion === 'abrechnung_ausgeglichen')).toBe(false);
    expect(z.offenerSaldo.value.uebertrag_cent).toBe(soll.saldo_cent);
    cleanup();

    // Im Dezember zahlt Sabine 20 € für beide: Peter schuldet ihr 10 €, das wird mit dem Übertrag verrechnet.
    q.bestand.eintraege.push(neuerEintrag(HEUTE, 2000, 'dez-1'));
    await oeffne();
    await waitFor(() => expect(z.offenerSaldo.value.zahlen.saldo_cent).toBe(-1000));
    const uebertrag = screen.getByText(/^Mitgenommen aus der Abrechnung bis 30\.11\.2026/);
    expect(uebertrag.textContent?.replace(/\u00a0/g, ' ')).toContain(betrag(soll.saldo_cent));
    const gesamt = soll.saldo_cent - 1000;
    expect(screen.getByText(/^Zusammen:/).textContent?.replace(/\u00a0/g, ' ')).toBe(`Zusammen: Sabine zahlt an Peter ${betrag(gesamt)}.`);
    // Nächster Abschluss: „Überwiesen“ stellt beide Abrechnungen auf ausgeglichen.
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Abrechnung abschließen' })));
    await act(async () => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abschließen' })));
    await waitFor(() => expect(screen.getByText(/^Abgeschlossen\./)).toBeTruthy());
    expect(screen.getByRole('heading', { level: 1 }).textContent?.replace(/\u00a0/g, ' ')).toBe(`Abgeschlossen. Sabine zahlt an Peter ${betrag(gesamt)}.`);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Überwiesen, Stand auf null' })));
    await waitFor(() => expect(q.aufrufe.filter((a) => a.aktion === 'abrechnung_ausgeglichen')).toHaveLength(2));
    await waitFor(() => expect(z.offenerSaldo.value.uebertrag_cent).toBe(0));
  });

  it('Als Excel speichern nutzt dateinameAbrechnung', async () => {
    await schliesseAb();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Als Excel speichern' })));
    await waitFor(() => expect(exportModul.gibAus).toHaveBeenCalled());
    expect(vi.mocked(exportModul.gibAus).mock.calls[0]![1]).toBe('Abrechnung_bis_2026-11-30.xlsx');
  });

  it('Vorschau als CSV speichern', async () => {
    await oeffne();
    await setzeStichtag('2026-10-31');
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Als Excel oder CSV speichern' })));
    await act(async () => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Als CSV speichern' })));
    await waitFor(() => expect(exportModul.gibAus).toHaveBeenCalled());
    const [blob, name] = vi.mocked(exportModul.gibAus).mock.calls[0]!;
    expect(name).toBe('Abrechnung_bis_2026-10-31.csv');
    const zeilen = (await (blob as Blob).text()).trim().split(/\r?\n/);
    expect(zeilen.length - 1).toBe(ERWARTET.offene_abrechnung['2026-10-31'].anzahl);
  });

  it('frühere Abrechnungen: Liste, Ansicht mit gespeicherten Zahlen, jüngste zurücknehmen', async () => {
    await oeffne();
    const liste = screen.getByRole('list', { name: 'Frühere Abrechnungen' });
    const links = within(liste).getAllByRole('link');
    expect(links[0]!.textContent).toContain('31.08.2026');
    expect(links[1]!.textContent).toContain('31.12.2025');
    cleanup();

    const ab1 = ERWARTET.abrechnungen.AB1;
    await oeffne({ id: 'AB1' });
    expect(feld('anzahl')).toBe(`${ab1.anzahl} Einträge`);
    expect(feld('summe')).toBe(betrag(ab1.summe_cent));
    expect(feld('saldo')).toBe(betrag(Math.abs(ab1.saldo_cent)));
    expect(screen.getByText('Peter zahlte an Sabine')).toBeTruthy();
    // AB1 ist ausgeglichen: erst den Ausgleich zurücksetzen, dann zurücknehmen.
    const zurueck = () => screen.getByRole('button', { name: 'Abschluss zurücknehmen' }) as HTMLButtonElement;
    expect(zurueck().disabled).toBe(true);
    expect(screen.getByText('Zum Zurücknehmen zuerst „Ausgleich ist überwiesen“ ausschalten.')).toBeTruthy();
    const schalter = screen.getByRole('switch', { name: 'Ausgleich ist überwiesen' });
    expect(schalter.getAttribute('aria-checked')).toBe('true');
    await act(async () => void fireEvent.click(schalter));
    await waitFor(() => expect(zurueck().disabled).toBe(false));
    await act(async () => void fireEvent.click(zurueck()));
    await act(async () => void fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Zurücknehmen' })));
    await waitFor(() => expect(q.aufrufe.some((a) => a.aktion === 'abrechnung_zuruecknehmen')).toBe(true));
    await waitFor(() => expect(location.hash).toBe('#/abrechnung'));
  });

  it('ältere Abrechnung kann nicht zurückgenommen werden', async () => {
    await oeffne({ id: 'AB0' });
    expect(screen.queryByRole('button', { name: 'Abschluss zurücknehmen' })).toBeNull();
  });
});
