/** Bänder: offline, wartende Änderungen, nicht gesendet, Anmeldung, neue Version, Vorführung. */
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WarteAktion } from '../../src/daten/quelle';
import { quellenArt } from '../../src/daten/sperre';

vi.mock('../../src/zustand/quelle', () => ({ beendeVorfuehrung: vi.fn(async () => undefined) }));
vi.mock('../../src/tipps/index', () => ({ melde: vi.fn() }));

const { Baender, welcheBaender, wartetText, BAND_TEXT } = await import('../../src/pwa/Baender');
const { geraetOnline, neueVersionBereit, setzePwaZurueck } = await import('../../src/pwa/registrierung');
const { beendeVorfuehrung } = await import('../../src/zustand/quelle');
const { melde } = await import('../../src/tipps/index');

const nichts = { beende: () => {}, zuNichtGesendet: () => {}, zuAnmelden: () => {}, ladeNeu: () => {} };
const w = (aktion: WarteAktion['aktion'], zustand: WarteAktion['zustand'] = 'wartet') => ({ aktion, zustand });
const lage = { vorfuehrung: false, online: true, wartende: [], anmeldungNoetig: false, neueVersion: false };

afterEach(() => {
  cleanup();
  setzePwaZurueck();
  quellenArt.value = 'echt';
});

describe('welcheBaender', () => {
  it('ohne Besonderes: kein Band', () => {
    expect(welcheBaender(lage, nichts)).toEqual([]);
  });

  it('offline zeigt „Kein Netz“ statt „wird gesendet“', () => {
    const b = welcheBaender({ ...lage, online: false, wartende: [w('eintrag_speichern')] }, nichts);
    expect(b.map((x) => x.id)).toEqual(['offline']);
    expect(b[0]!.text).toBe(BAND_TEXT.offline);
  });

  it('mit Netz und Wartenden: „2 Einträge werden noch gesendet.“', () => {
    const b = welcheBaender({ ...lage, wartende: [w('eintrag_speichern'), w('eintrag_loeschen')] }, nichts);
    expect(b.map((x) => x.text)).toEqual(['2 Einträge werden noch gesendet.']);
    expect(wartetText([w('kategorien_speichern')])).toBe('Eine Änderung wird noch gesendet.');
  });

  it('nicht gesendete Aktionen führen zu „Nicht gesendet“', () => {
    const zu = vi.fn();
    const b = welcheBaender({ ...lage, wartende: [w('eintrag_speichern', 'fehler')] }, { ...nichts, zuNichtGesendet: zu });
    expect(b.map((x) => x.id)).toEqual(['nicht_gesendet']);
    b[0]!.aktion!.onClick();
    expect(zu).toHaveBeenCalled();
  });

  it('abgelaufene Sitzung: „Bitte melde dich neu an. Deine 3 Einträge sind gesichert.“', () => {
    const b = welcheBaender({ ...lage, anmeldungNoetig: true, wartende: [w('eintrag_speichern'), w('eintrag_speichern'), w('eintrag_speichern')] }, nichts);
    expect(b.map((x) => x.text)).toEqual(['Bitte melde dich neu an. Deine 3 Einträge sind gesichert.']);
  });

  it('die Vorführung ersetzt „Kein Netz“ und „wird gesendet“', () => {
    const b = welcheBaender({ ...lage, vorfuehrung: true, online: false, wartende: [w('eintrag_speichern')] }, nichts);
    expect(b.map((x) => x.id)).toEqual(['vorfuehrung']);
  });

  it('neue Version mit „Jetzt laden“', () => {
    const b = welcheBaender({ ...lage, neueVersion: true }, nichts);
    expect(b[0]).toMatchObject({ id: 'version', text: 'Neue Version.', aktion: { text: 'Jetzt laden' } });
  });
});

describe('Baender', () => {
  it('zeigt offline das Band und meldet den Tipp', () => {
    geraetOnline.value = false;
    render(<Baender />);
    expect(screen.getByRole('status').textContent).toContain('Kein Netz.');
    expect(melde).toHaveBeenCalledWith('offline_band');
  });

  it('Vorführung: „Beenden“ beendet die Vorführung', () => {
    quellenArt.value = 'vorfuehrung';
    render(<Baender />);
    expect(screen.getByRole('status').textContent).toContain('Vorführung mit erfundenen Daten.');
    fireEvent.click(screen.getByRole('button', { name: 'Beenden' }));
    expect(beendeVorfuehrung).toHaveBeenCalled();
  });

  it('neue Version erscheint als Band', () => {
    neueVersionBereit.value = true;
    render(<Baender />);
    expect(screen.getByRole('button', { name: 'Jetzt laden' })).toBeTruthy();
  });

  it('ohne Besonderes: nichts', () => {
    const { container } = render(<Baender />);
    expect(container.innerHTML).toBe('');
  });
});
