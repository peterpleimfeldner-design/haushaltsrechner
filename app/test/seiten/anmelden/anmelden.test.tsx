/** B0 Anmelden: Zustände lädt, offline, kein Zugriff, Fehler (U12); „Erst einmal ansehen“; Weiterleitung mit Sitzung. */
import { signal } from '@preact/signals';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Antwort = { credential: string };
const gis = {
  initialize: vi.fn(),
  renderButton: vi.fn(),
  callback: null as null | ((a: Antwort) => void),
};
let gisBereit: { ja: () => void; nein: (e: Error) => void } | null = null;
let sitzung: object | null = null;

vi.mock('../../../src/konfig', () => ({ konfig: { apiUrl: '', googleClientId: 'test-client.apps.googleusercontent.com', entwicklung: false } }));
vi.mock('../../../src/anmeldung/index', () => ({
  leseSitzung: () => sitzung,
  ladeGis: () =>
    new Promise((ja, nein) => {
      gisBereit = {
        ja: () =>
          ja({
            initialize: (cfg: { callback: (a: Antwort) => void }) => {
              gis.initialize(cfg);
              gis.callback = cfg.callback;
            },
            renderButton: (el: HTMLElement, o: unknown) => {
              gis.renderButton(el, o);
              el.innerHTML = '<div role="button">Mit Google anmelden</div>';
            },
          }),
        nein,
      };
    }),
}));
const zugriff = signal<'unbekannt' | 'abgemeldet' | 'angemeldet' | 'kein_zugriff' | 'gedrosselt'>('abgemeldet');
const meldeAnUndStarte = vi.fn();
vi.mock('../../../src/zustand/start', () => ({ zugriff, meldeAnUndStarte: (t: string) => meldeAnUndStarte(t) }));
const anmeldungNoetig = signal(false);
vi.mock('../../../src/zustand/index', () => ({ anmeldungNoetig }));
const starte = vi.fn(async () => undefined);
vi.mock('../../../src/tour/index', () => ({ starte: () => starte() }));
const geheZu = vi.fn();
vi.mock('../../../src/router', () => ({ geheZu: (...a: unknown[]) => geheZu(...a) }));

const { default: AnmeldenSeite } = await import('../../../src/seiten/anmelden/index');
const { geraetOnline } = await import('../../../src/pwa/registrierung');

beforeEach(() => {
  sitzung = null;
  zugriff.value = 'abgemeldet';
  anmeldungNoetig.value = false;
  geraetOnline.value = true;
  gisBereit = null;
  vi.clearAllMocks();
});
afterEach(() => cleanup());

async function bereit() {
  render(<AnmeldenSeite params={{}} />);
  await waitFor(() => expect(gisBereit).not.toBeNull());
  gisBereit!.ja();
  await waitFor(() => expect(gis.renderButton).toHaveBeenCalled());
}

describe('B0 Anmelden', () => {
  it('lädt: Gerippe, bis Google bereit ist; dann der Knopf von Google', async () => {
    render(<AnmeldenSeite params={{}} />);
    expect(screen.getByRole('heading', { name: 'Haushaltsrechner' })).toBeTruthy();
    expect(screen.getByLabelText('Wird geladen')).toBeTruthy();
    await waitFor(() => expect(gisBereit).not.toBeNull());
    gisBereit!.ja();
    await waitFor(() => expect(screen.queryByLabelText('Wird geladen')).toBeNull());
    expect(gis.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'test-client.apps.googleusercontent.com' }));
    expect(screen.getByText('Mit Google anmelden')).toBeTruthy();
    expect(screen.getByText('Nur für zwei Konten freigeschaltet.')).toBeTruthy();
  });

  it('angemeldet: weiter zur Startseite', async () => {
    meldeAnUndStarte.mockResolvedValue({ ok: true, daten: {} });
    await bereit();
    gis.callback!({ credential: 'id-token' });
    await waitFor(() => expect(geheZu).toHaveBeenCalledWith('/', {}, { ersetzen: true }));
    expect(meldeAnUndStarte).toHaveBeenCalledWith('id-token');
  });

  it('offline: „Zum Anmelden brauchst du Netz.“ und kein Laden von Google', () => {
    geraetOnline.value = false;
    render(<AnmeldenSeite params={{}} />);
    expect(screen.getByText('Zum Anmelden brauchst du Netz.')).toBeTruthy();
    expect(gisBereit).toBeNull();
    expect(screen.getByRole('button', { name: 'Erst einmal ansehen' })).toBeTruthy();
  });

  it('kein Zugriff: Satz und „Anderes Konto wählen“', async () => {
    meldeAnUndStarte.mockResolvedValue({ ok: false, code: 'NICHT_ERLAUBT' });
    await bereit();
    gis.callback!({ credential: 'fremd' });
    await screen.findByText('Dieses Konto hat keinen Zugriff.');
    fireEvent.click(screen.getByRole('button', { name: 'Anderes Konto wählen' }));
    await waitFor(() => expect(screen.queryByText('Dieses Konto hat keinen Zugriff.')).toBeNull());
    expect(zugriff.value).toBe('abgemeldet');
  });

  it('kein Zugriff, gemeldet vom Klienten', async () => {
    render(<AnmeldenSeite params={{}} />);
    zugriff.value = 'kein_zugriff';
    await screen.findByText('Dieses Konto hat keinen Zugriff.');
  });

  it('Fehler: Google lässt sich nicht laden → Satz und „Noch einmal versuchen“', async () => {
    render(<AnmeldenSeite params={{}} />);
    await waitFor(() => expect(gisBereit).not.toBeNull());
    gisBereit!.nein(new Error('kein Skript'));
    await screen.findByText('Die Anmeldung hat nicht geklappt. Bitte noch einmal versuchen.');
    gisBereit = null;
    fireEvent.click(screen.getByRole('button', { name: 'Noch einmal versuchen' }));
    await waitFor(() => expect(gisBereit).not.toBeNull());
  });

  it('Fehler des Servers bei der Anmeldung', async () => {
    meldeAnUndStarte.mockResolvedValue({ ok: false, code: 'SERVER' });
    await bereit();
    gis.callback!({ credential: 'x' });
    await screen.findByText('Die Anmeldung hat nicht geklappt. Bitte noch einmal versuchen.');
  });

  it('zu viele Versuche (Drossel) löscht nichts und sagt, wann es wieder geht', async () => {
    meldeAnUndStarte.mockResolvedValue({ ok: false, code: 'NICHT_ANGEMELDET', details: { grund: 'DROSSEL' } });
    await bereit();
    gis.callback!({ credential: 'x' });
    await screen.findByText(/in einer Stunde noch einmal/);
  });

  it('„Erst einmal ansehen“ startet die Tour im Vorführmodus', async () => {
    render(<AnmeldenSeite params={{}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Erst einmal ansehen' }));
    await waitFor(() => expect(starte).toHaveBeenCalledOnce());
  });

  it('scheitert die Vorführung, steht ein Satz da', async () => {
    starte.mockRejectedValueOnce(new Error('nicht umgesetzt'));
    render(<AnmeldenSeite params={{}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Erst einmal ansehen' }));
    await screen.findByText(/Vorführung lässt sich gerade nicht starten/);
  });

  it('mit gespeicherter Sitzung erscheint der Bildschirm nicht', () => {
    sitzung = { sitzung: 's', person: 'A' };
    render(<AnmeldenSeite params={{}} />);
    expect(geheZu).toHaveBeenCalledWith('/', {}, { ersetzen: true });
  });

  it('lehnt der Server die gespeicherte Sitzung ab („Neu anmelden“), bleibt der Bildschirm stehen', () => {
    sitzung = { sitzung: 's', person: 'A' };
    anmeldungNoetig.value = true;
    render(<AnmeldenSeite params={{}} />);
    expect(geheZu).not.toHaveBeenCalled();
  });
});

describe('Feinschliff: Entwicklungs-Anmeldung nur gegen einen Server auf diesem Rechner', () => {
  it('erkennt 127.0.0.1, localhost und [::1] mit beliebigem Port, sonst nichts', async () => {
    const { istLokaleAdresse } = await import('../../../src/seiten/anmelden/lokal');
    expect(istLokaleAdresse('http://127.0.0.1:8787/')).toBe(true);
    expect(istLokaleAdresse('http://localhost:9000')).toBe(true);
    expect(istLokaleAdresse('http://[::1]:5000/exec')).toBe(true);
    expect(istLokaleAdresse('http://localhost')).toBe(true);
    expect(istLokaleAdresse('https://script.google.com/macros/s/abc/exec')).toBe(false);
    expect(istLokaleAdresse('https://localhost.example.com/')).toBe(false);
    expect(istLokaleAdresse('')).toBe(false);
  });
});
