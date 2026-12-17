/** U20 FilterBlatt auf Baustein-Ebene, dazu FilterLeiste und ZeitraumWahl. */
import type { Filter } from '@haushalt/shared/typen';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilterBlatt } from '../../src/ui/FilterBlatt';
import { FilterLeiste } from '../../src/ui/FilterLeiste';
import { ZeitraumBlatt, ZeitraumWahl } from '../../src/ui/ZeitraumWahl';
import { NAMEN, setzeBewegung } from './hilfen';

beforeEach(() => setzeBewegung('aus'));
afterEach(() => {
  cleanup();
  setzeBewegung(null);
});

const LEER: Filter = {
  zeitraum: { art: 'monat', jahr: 2026, monat: 11 },
  kategorien: [],
  bezahlt_von: null,
  zahlungsarten: [],
  haendler: [],
  anlaesse: [],
  text: '',
  status: 'alle',
  betrag_von_cent: null,
  betrag_bis_cent: null,
  erfasst_von: null,
  nur_mit_foto: false,
  geloeschte_zeigen: false,
};

/** Künstliche Trefferzahl: 40 minus 3 je gesetztem Kriterium. So sieht man, dass sie jeder Wahl folgt. */
function zaehle(f: Filter): number {
  let n = 40;
  n -= 3 * (f.kategorien.length + f.zahlungsarten.length + f.haendler.length + f.anlaesse.length);
  if (f.bezahlt_von) n -= 3;
  if (f.erfasst_von) n -= 3;
  if (f.text) n -= 3;
  if (f.status !== 'alle') n -= 3;
  if (f.betrag_von_cent !== null) n -= 3;
  if (f.betrag_bis_cent !== null) n -= 3;
  if (f.nur_mit_foto) n -= 3;
  if (f.geloeschte_zeigen) n += 1;
  return n;
}

let zuletzt: Filter = LEER;

function Probe({ umfang, onZuruecksetzen }: { umfang: 'auswertung' | 'eintraege'; onZuruecksetzen?: () => void }) {
  const [filter, setzeFilter] = useState<Filter>(LEER);
  zuletzt = filter;
  return (
    <FilterBlatt
      offen
      onSchliessen={() => {}}
      umfang={umfang}
      filter={filter}
      onAenderung={setzeFilter}
      trefferzahl={zaehle(filter)}
      onZeigen={() => {}}
      onZuruecksetzen={() => {
        onZuruecksetzen?.();
        setzeFilter(LEER);
      }}
      namen={NAMEN}
      kategorien={[
        { id: 'lebensmittel', name: 'Lebensmittel' },
        { id: 'drogerie', name: 'Drogerie' },
      ]}
      zahlungsarten={[
        { id: 'konto', name: 'Konto/Karte' },
        { id: 'bar', name: 'Bar' },
      ]}
      anlaesse={['Weihnachten 2026', 'Urlaub Kroatien 2026']}
      haendlerVorschlaege={(anfang) => ['Billa', 'Bipa', 'Hofer'].filter((h) => h.toLowerCase().startsWith(anfang.toLowerCase()))}
    />
  );
}

const gruppe = (name: string) => screen.getByRole('group', { name });
const zeigen = () => screen.getByRole('button', { name: /(Eintrag|Einträge) zeigen$/ });

describe('U20 FilterBlatt', () => {
  it('jedes Kriterium ist setzbar und die Trefferzahl folgt sofort', () => {
    render(<Probe umfang="eintraege" />);
    expect(zeigen().textContent).toBe('40 Einträge zeigen');

    fireEvent.click(within(gruppe('Kategorie')).getByRole('button', { name: 'Lebensmittel' }));
    expect(zuletzt.kategorien).toEqual(['lebensmittel']);
    expect(zeigen().textContent).toBe('37 Einträge zeigen');

    fireEvent.click(within(gruppe('Bezahlt von')).getByRole('button', { name: 'Sabine' }));
    expect(zuletzt.bezahlt_von).toBe('B');

    fireEvent.click(within(gruppe('Bezahlt mit')).getByRole('button', { name: 'Bar' }));
    expect(zuletzt.zahlungsarten).toEqual(['bar']);

    const haendler = screen.getByRole('searchbox', { name: 'Händler suchen' });
    fireEvent.input(haendler, { target: { value: 'bi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bipa' }));
    expect(zuletzt.haendler).toEqual(['Bipa']);
    expect(screen.getByRole('button', { name: 'Händler „Bipa“ entfernen' })).toBeTruthy();

    fireEvent.click(within(gruppe('Anlass')).getByRole('button', { name: 'Weihnachten 2026' }));
    expect(zuletzt.anlaesse).toEqual(['Weihnachten 2026']);

    fireEvent.input(screen.getByLabelText('Suche in Händler, Notiz, Anlass, Betrag'), { target: { value: 'Geschenk' } });
    expect(zuletzt.text).toBe('Geschenk');

    fireEvent.click(within(gruppe('Status')).getByRole('button', { name: 'Offen' }));
    expect(zuletzt.status).toBe('offen');

    fireEvent.input(screen.getByLabelText('Betrag von'), { target: { value: '10' } });
    fireEvent.input(screen.getByLabelText('Betrag bis'), { target: { value: '20,50' } });
    expect(zuletzt.betrag_von_cent).toBe(1000);
    expect(zuletzt.betrag_bis_cent).toBe(2050);

    fireEvent.click(within(gruppe('Erfasst von')).getByRole('button', { name: 'Peter' }));
    expect(zuletzt.erfasst_von).toBe('A');

    fireEvent.click(screen.getByRole('switch', { name: 'Nur mit Foto' }));
    expect(zuletzt.nur_mit_foto).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: 'Gelöschte zeigen' }));
    expect(zuletzt.geloeschte_zeigen).toBe(true);

    expect(zeigen().textContent).toBe(`${zaehle(zuletzt)} Einträge zeigen`);
  });

  it('zweimal Tippen nimmt eine Wahl zurück', () => {
    render(<Probe umfang="auswertung" />);
    const sabine = within(gruppe('Bezahlt von')).getByRole('button', { name: 'Sabine' });
    fireEvent.click(sabine);
    fireEvent.click(sabine);
    expect(zuletzt.bezahlt_von).toBeNull();
  });

  it('Auswertung zeigt „Erfasst von“, „Mit Foto“ und „Gelöschte“ nicht', () => {
    render(<Probe umfang="auswertung" />);
    expect(screen.queryByRole('group', { name: 'Erfasst von' })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Nur mit Foto' })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Gelöschte zeigen' })).toBeNull();
  });

  it('„Zurücksetzen“ leert alle Kriterien', () => {
    const onZuruecksetzen = vi.fn();
    render(<Probe umfang="eintraege" onZuruecksetzen={onZuruecksetzen} />);
    fireEvent.click(within(gruppe('Kategorie')).getByRole('button', { name: 'Drogerie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zurücksetzen' }));
    expect(onZuruecksetzen).toHaveBeenCalledTimes(1);
    expect(zuletzt).toEqual(LEER);
    expect(zeigen().textContent).toBe('40 Einträge zeigen');
  });

  it('ein Treffer heißt „1 Eintrag zeigen“', () => {
    render(
      <FilterBlatt
        offen
        onSchliessen={() => {}}
        umfang="auswertung"
        filter={LEER}
        onAenderung={() => {}}
        trefferzahl={1}
        onZeigen={() => {}}
        onZuruecksetzen={() => {}}
        namen={NAMEN}
        kategorien={[]}
        zahlungsarten={[]}
        anlaesse={[]}
        haendlerVorschlaege={() => []}
      />,
    );
    expect(zeigen().textContent).toBe('1 Eintrag zeigen');
  });
});

describe('FilterLeiste', () => {
  it('leer: nur „Filter hinzufügen“ und der Stern', () => {
    const onFilter = vi.fn();
    render(<FilterLeiste kriterien={[]} onEntfernen={() => {}} onFilter={onFilter} gespeichert={false} onSpeichern={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Filter hinzufügen' }));
    expect(onFilter).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Filter speichern' })).toBeNull();
  });

  it('mit Kriterien: Chips entfernbar, Stern speichert', () => {
    const onEntfernen = vi.fn();
    const onSpeichern = vi.fn();
    render(
      <FilterLeiste
        kriterien={[{ schluessel: 'zahlungsarten', text: 'Bar, Pluxee' }]}
        onEntfernen={onEntfernen}
        onFilter={() => {}}
        gespeichert={false}
        onSpeichern={onSpeichern}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Filter „Bar, Pluxee“ entfernen' }));
    expect(onEntfernen).toHaveBeenCalledWith('zahlungsarten');
    const stern = screen.getByRole('button', { name: 'Filter speichern' });
    expect(stern.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(stern);
    expect(onSpeichern).toHaveBeenCalled();
  });

  it('gespeichert: Stern gefüllt', () => {
    render(
      <FilterLeiste kriterien={[{ schluessel: 'k', text: 'Lebensmittel' }]} onEntfernen={() => {}} onFilter={() => {}} gespeichert onSpeichern={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Filter speichern' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('ZeitraumWahl', () => {
  it('blättert, Pfeil nach vorn gesperrt, Art wählbar, Name öffnet das Blatt', () => {
    const onZurueck = vi.fn();
    const onArt = vi.fn();
    const onNameTippen = vi.fn();
    render(
      <ZeitraumWahl
        name="November 2026"
        art="monat"
        onArt={onArt}
        onZurueck={onZurueck}
        onVor={() => {}}
        vorGesperrt
        onNameTippen={onNameTippen}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum davor' }));
    expect(onZurueck).toHaveBeenCalled();
    expect((screen.getByRole('button', { name: 'Zeitraum danach' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Quartal' }));
    expect(onArt).toHaveBeenCalledWith('quartal');
    expect(screen.getByRole('button', { name: 'Monat' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'November 2026, Zeitraum wählen' }));
    expect(onNameTippen).toHaveBeenCalled();
  });

  it('Zeitraum-Blatt: Schnellwahl und eigener Bereich', () => {
    const onSchnellwahl = vi.fn();
    const onBereich = vi.fn();
    render(
      <ZeitraumBlatt
        offen
        onSchliessen={() => {}}
        gewaehlt="letztes_quartal"
        onSchnellwahl={onSchnellwahl}
        von="2026-07-01"
        bis="2026-09-30"
        onBereich={onBereich}
      />,
    );
    expect(screen.getByRole('button', { name: 'Letztes Quartal' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Dieser Monat' }));
    expect(onSchnellwahl).toHaveBeenCalledWith('dieser_monat');
    fireEvent.input(screen.getByLabelText('Von'), { target: { value: '2026-08-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zeitraum übernehmen' }));
    expect(onBereich).toHaveBeenCalledWith('2026-08-01', '2026-09-30');
  });
});
