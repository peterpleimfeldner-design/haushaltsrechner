/**
 * B7 Mehr: Zustände leer, lädt, Fehler, offline (U12); Zahlungsarten pflegen und Darstellung (U25);
 * Avatar-Wahl (AV3); Zusatzfunktionen; Nicht gesendet mit `ZU_GROSS`; Abmelden und „Auf allen Geräten abmelden“.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Datenquelle } from '../../../src/daten/quelle';
import { EINSTELLUNGEN_SCHLUESSEL } from '../../../src/einstellungen/typen';
import { aktionen, falscheQuelle, OK, VORLAGE, warte, type FalscheQuelle } from './hilfen';

vi.mock('../../../src/zustand/aktionen', async () => (await import('./hilfen')).aktionen);
const meldeAbUndLoesche = vi.fn(async () => undefined);
let echteQuelle: FalscheQuelle | null = null;
vi.mock('../../../src/zustand/start', () => ({ meldeAbUndLoesche: () => meldeAbUndLoesche(), echte: () => echteQuelle }));
const geheZu = vi.fn();
vi.mock('../../../src/router', () => ({ geheZu: (...a: unknown[]) => geheZu(...a) }));

const { default: MehrSeite } = await import('../../../src/seiten/mehr/index');
const { setzeAktiveQuelle, geladen } = await import('../../../src/zustand/index');
const { geraetOnline, setzePwaZurueck } = await import('../../../src/pwa/registrierung');

async function mitQuelle(q: FalscheQuelle): Promise<FalscheQuelle> {
  await setzeAktiveQuelle(q as unknown as Datenquelle);
  echteQuelle = q;
  return q;
}

function zeige(unterseite?: string) {
  return render(<MehrSeite params={unterseite ? { unterseite } : {}} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setzePwaZurueck();
});
afterEach(async () => {
  cleanup();
  await setzeAktiveQuelle(null);
  echteQuelle = null;
  document.documentElement.removeAttribute('data-thema');
  document.documentElement.removeAttribute('data-modus');
});

describe('Übersicht', () => {
  it('zeigt die Unterseiten; „Nicht gesendet“ nur, wenn etwas im Fehler liegt', async () => {
    const q = await mitQuelle(falscheQuelle());
    zeige();
    expect(screen.getByRole('heading', { name: 'Mehr' })).toBeTruthy();
    for (const name of ['Kategorien', 'Zahlungsarten', 'Wiederkehrende Ausgaben', 'Gespeicherte Filter', 'Abrechnungen', 'Aussehen', 'Avatare', 'Zusatzfunktionen', 'Hilfe', 'Über die App']) {
      expect(screen.getByRole('link', { name: new RegExp(name) }), name).toBeTruthy();
    }
    expect(screen.queryByRole('link', { name: /Nicht gesendet/ })).toBeNull();
    q.wartende.value = [warte({ zustand: 'fehler', fehler: { code: 'UNGUELTIG', text: 'x' } })];
    await screen.findByRole('link', { name: /Nicht gesendet/ });
  });

  it('Abmelden fragt nach, warnt vor Wartendem und meldet ab', async () => {
    const q = await mitQuelle(falscheQuelle());
    q.wartende.value = [warte(), warte()];
    zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));
    const blatt = await screen.findByRole('dialog');
    expect(within(blatt).getByText(/2 Änderungen sind noch nicht gesendet/)).toBeTruthy();
    fireEvent.click(within(blatt).getByRole('button', { name: 'Abmelden' }));
    await waitFor(() => expect(meldeAbUndLoesche).toHaveBeenCalledOnce());
    expect(geheZu).toHaveBeenCalledWith('/anmelden', {}, { ersetzen: true });
  });

  it('„Auf allen Geräten abmelden“: erst senden, dann lokal abmelden', async () => {
    const q = await mitQuelle(falscheQuelle());
    const reihenfolge: string[] = [];
    aktionen.meldeUeberallAb.mockImplementationOnce(async () => {
      reihenfolge.push('ueberall');
      q.wartende.value = [warte({ aktion: 'abmelden_ueberall', bezug: 'abmelden_ueberall' })];
      return OK;
    });
    aktionen.sendeJetzt.mockImplementationOnce(async () => {
      reihenfolge.push('senden');
      q.wartende.value = [];
    });
    meldeAbUndLoesche.mockImplementationOnce(async () => {
      reihenfolge.push('lokal');
    });
    zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Auf allen Geräten abmelden' }));
    const blatt = await screen.findByRole('dialog');
    fireEvent.click(within(blatt).getByRole('button', { name: 'Auf allen Geräten abmelden' }));
    await waitFor(() => expect(geheZu).toHaveBeenCalledWith('/anmelden', {}, { ersetzen: true }));
    expect(reihenfolge).toEqual(['ueberall', 'senden', 'lokal']);
  });

  it('„Auf allen Geräten abmelden“ scheitert beim Senden: nicht lokal abmelden, Satz zeigen', async () => {
    const q = await mitQuelle(falscheQuelle());
    aktionen.meldeUeberallAb.mockImplementationOnce(async () => {
      q.wartende.value = [warte({ aktion: 'abmelden_ueberall', bezug: 'abmelden_ueberall' })];
      return OK;
    });
    zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Auf allen Geräten abmelden' }));
    const blatt = await screen.findByRole('dialog');
    fireEvent.click(within(blatt).getByRole('button', { name: 'Auf allen Geräten abmelden' }));
    await within(blatt).findByText(/Das Abmelden hat nicht geklappt/);
    expect(meldeAbUndLoesche).not.toHaveBeenCalled();
    // Die hängende Aktion wird zurückgenommen, damit sie nicht später von selbst alle Geräte abmeldet.
    expect(aktionen.verwerfeAktion).toHaveBeenCalledWith(q.wartende.value[0]!.op_id);
  });

  it('offline: „Auf allen Geräten abmelden“ ist gesperrt und sagt warum', async () => {
    await mitQuelle(falscheQuelle());
    geraetOnline.value = false;
    zeige();
    expect((screen.getByRole('button', { name: 'Auf allen Geräten abmelden' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Dazu brauchst du Netz/)).toBeTruthy();
  });

  it('in der Vorführung lässt sich nicht abmelden', async () => {
    await mitQuelle(falscheQuelle({}, 'vorfuehrung'));
    zeige();
    expect((screen.getByRole('button', { name: 'Abmelden' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Das geht in der Vorführung nicht.')).toBeTruthy();
  });
});

describe('Zahlungsarten und Kategorien (U25, U12)', () => {
  it('lädt: Gerippe, solange der Bestand fehlt', () => {
    geladen.value = false;
    zeige('zahlungsarten');
    expect(screen.getByLabelText('Wird geladen')).toBeTruthy();
  });

  it('leer: Satz, was man hier einträgt, und „Neue Zahlungsart“', async () => {
    await mitQuelle(falscheQuelle({ zahlungsarten: [] }));
    zeige('zahlungsarten');
    expect(screen.getByText(/Trage hier ein, womit ihr bezahlt/)).toBeTruthy();
    expect(screen.getByText('Noch nichts eingetragen.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neue Zahlungsart' })).toBeTruthy();
  });

  it('„Konto/Karte“ lässt sich nicht abschalten; „Bar“ schon', async () => {
    await mitQuelle(falscheQuelle());
    zeige('zahlungsarten');
    const konto = screen.getByRole('switch', { name: /Verwenden: Konto\/Karte/ }) as HTMLButtonElement;
    expect(konto.disabled).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: /Verwenden: Bar/ }));
    await waitFor(() => expect(aktionen.speichereZahlungsarten).toHaveBeenCalled());
    const liste = aktionen.speichereZahlungsarten.mock.calls[0]![0] as { id: string; aktiv: boolean }[];
    expect(liste.find((z) => z.id === 'bar')!.aktiv).toBe(false);
    expect(liste.find((z) => z.id === 'konto')!.aktiv).toBe(true);
    await screen.findByText('Gespeichert.');
  });

  it('neue Zahlungsart anlegen; doppelter Name wird abgelehnt', async () => {
    await mitQuelle(falscheQuelle());
    zeige('zahlungsarten');
    fireEvent.click(screen.getByRole('button', { name: 'Neue Zahlungsart' }));
    const blatt = await screen.findByRole('dialog');
    const feld = within(blatt).getByRole('textbox');
    fireEvent.input(feld, { target: { value: 'bar' } });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    await within(blatt).findByText('Diesen Namen gibt es schon.');
    expect(aktionen.speichereZahlungsarten).not.toHaveBeenCalled();
    fireEvent.input(feld, { target: { value: 'Gutschein Bauhaus' } });
    fireEvent.click(within(blatt).getByRole('button', { name: /Geschenk/ }));
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(aktionen.speichereZahlungsarten).toHaveBeenCalled());
    const liste = aktionen.speichereZahlungsarten.mock.calls[0]![0] as { name: string; symbol: string; reihenfolge: number }[];
    expect(liste.at(-1)).toMatchObject({ name: 'Gutschein Bauhaus', symbol: 'geschenk', reihenfolge: 3 });
  });

  it('umsortieren mit „Nach unten“ ohne Ziehen', async () => {
    await mitQuelle(falscheQuelle());
    zeige('kategorien');
    fireEvent.click(screen.getByRole('button', { name: 'Nach unten: Lebensmittel' }));
    await waitFor(() => expect(aktionen.speichereKategorien).toHaveBeenCalled());
    const liste = aktionen.speichereKategorien.mock.calls[0]![0] as { id: string; reihenfolge: number }[];
    expect(liste.map((k) => k.id)).toEqual(['energie', 'lebensmittel', 'sonstiges']);
    expect(liste.map((k) => k.reihenfolge)).toEqual([0, 1, 2]);
  });

  it('Fehler beim Speichern: Satz statt stiller Fehler; Vorführung sagt es', async () => {
    await mitQuelle(falscheQuelle());
    aktionen.speichereKategorien.mockResolvedValueOnce({ ok: false, code: 'VORFUEHRUNG' } as never);
    zeige('kategorien');
    fireEvent.click(screen.getByRole('switch', { name: /Verwenden: Energie/ }));
    await screen.findByText('Das geht in der Vorführung nicht.');
    aktionen.speichereKategorien.mockResolvedValueOnce({ ok: false, code: 'SERVER' } as never);
    fireEvent.click(screen.getByRole('switch', { name: /Verwenden: Energie/ }));
    await screen.findByText('Das hat nicht geklappt. Bitte noch einmal versuchen.');
  });

  it('offline gespeichert: Satz, dass später gesendet wird', async () => {
    await mitQuelle(falscheQuelle());
    geraetOnline.value = false;
    zeige('kategorien');
    fireEvent.click(screen.getByRole('switch', { name: /Verwenden: Energie/ }));
    await screen.findByText('Gespeichert. Die Änderung wird gesendet, sobald du Netz hast.');
  });
});

describe('Darstellung (U25)', () => {
  it('wechselt Aussehen, Modus und Bewegung und schreibt die Einstellungen dieses Geräts', async () => {
    await mitQuelle(falscheQuelle());
    const { container } = zeige('darstellung');
    expect(container.querySelector('[data-tour="themen"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Petrol und Honig' }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(EINSTELLUNGEN_SCHLUESSEL)!).thema).toBe('petrol'));
    expect(document.documentElement.getAttribute('data-thema')).toBe('petrol');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Petrol und Honig' }).getAttribute('aria-pressed')).toBe('true'));

    fireEvent.click(screen.getByRole('button', { name: 'Dunkel' }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(EINSTELLUNGEN_SCHLUESSEL)!).modus).toBe('dunkel'));
    expect(document.documentElement.getAttribute('data-modus')).toBe('dunkel');

    fireEvent.click(screen.getByRole('switch', { name: /Bewegung reduzieren/ }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(EINSTELLUNGEN_SCHLUESSEL)!).bewegung_reduzieren).toBe(true));

    fireEvent.click(screen.getByRole('switch', { name: /Stand als Seilzug zeigen/ }));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(EINSTELLUNGEN_SCHLUESSEL)!).zusatz.stand_als_seilzug).toBe(false));
  });

  it('ist „Bewegung reduzieren“ am Handy an, ist der Schalter fest an', async () => {
    const alt = globalThis.matchMedia;
    globalThis.matchMedia = ((q: string) => ({ matches: q.includes('reduced-motion'), media: q, addEventListener() {}, removeEventListener() {} })) as never;
    try {
      zeige('darstellung');
      const s = screen.getByRole('switch', { name: /Bewegung reduzieren/ }) as HTMLButtonElement;
      expect(s.disabled).toBe(true);
      expect(s.getAttribute('aria-checked')).toBe('true');
      expect(screen.getByText(/Die App hält sich daran/)).toBeTruthy();
    } finally {
      globalThis.matchMedia = alt;
    }
  });
});

describe('Avatare (AV3)', () => {
  it('Wahl speichert avatar_A bzw. avatar_B', async () => {
    await mitQuelle(falscheQuelle());
    zeige('avatare');
    fireEvent.click(screen.getByRole('radio', { name: 'Peter: Berg' }));
    await waitFor(() => expect(aktionen.speichereEinstellungen).toHaveBeenCalledWith({ avatar_A: 'berg' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sabine: Marille' }));
    await waitFor(() => expect(aktionen.speichereEinstellungen).toHaveBeenCalledWith({ avatar_B: 'marille' }));
  });

  it('nach dem Abgleich am zweiten Gerät erscheint die Wahl', async () => {
    const q = await mitQuelle(falscheQuelle());
    zeige('avatare');
    expect(screen.getByRole('radio', { name: 'Peter: Initialen' }).getAttribute('aria-checked')).toBe('true');
    q.bestand = { ...q.bestand, einstellungen: { ...q.bestand.einstellungen, avatar_A: 'mond' } };
    await setzeAktiveQuelle(q as unknown as Datenquelle);
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Peter: Mond' }).getAttribute('aria-checked')).toBe('true'));
  });
});

describe('Zusatzfunktionen', () => {
  it('Schalter schreibt den gemeinsamen Schalter; Unterpunkte nur bei eingeschalteter Funktion', async () => {
    await mitQuelle(falscheQuelle({ einstellungen: { ...(await import('./hilfen')).EINSTELLUNGEN, funktion_sparpotenzial: 'aus' } }));
    zeige('zusatzfunktionen');
    fireEvent.click(screen.getByRole('switch', { name: /^Budget/ }));
    await waitFor(() => expect(aktionen.speichereEinstellungen).toHaveBeenCalledWith({ funktion_budget: 'an' }));
    expect((screen.getByRole('switch', { name: /Vergleich mit Haushalten/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Am 3. des Monats um 18 Uhr, mit offenem Betrag.')).toBeTruthy();
    expect(screen.getByText(/Ausschalten blendet nur aus, es wird nichts gelöscht/)).toBeTruthy();
  });

  it('Vergleich an, Richtwerte noch nicht geprüft: „Die Richtwerte liegen noch nicht vor.“', async () => {
    await mitQuelle(falscheQuelle({ einstellungen: { ...(await import('./hilfen')).EINSTELLUNGEN, richtwerte: 'an' } }));
    zeige('zusatzfunktionen');
    expect(screen.getByText('Die Richtwerte liegen noch nicht vor.')).toBeTruthy();
  });

  it('Tag und Uhrzeit der Erinnerung', async () => {
    await mitQuelle(falscheQuelle());
    zeige('zusatzfunktionen');
    fireEvent.click(screen.getByRole('button', { name: 'Tag und Uhrzeit' }));
    const blatt = await screen.findByRole('dialog');
    const [tag, uhr] = within(blatt).getAllByRole('combobox') as HTMLSelectElement[];
    fireEvent.change(tag!, { target: { value: '5' } });
    fireEvent.change(uhr!, { target: { value: '19' } });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(aktionen.speichereEinstellungen).toHaveBeenCalledWith({ erinnerung_tag: '5', erinnerung_uhrzeit: '19' }));
  });
});

describe('Wiederkehrende Ausgaben (U12)', () => {
  it('leer: Satz mit Beispiel', async () => {
    await mitQuelle(falscheQuelle());
    zeige('wiederkehrend');
    expect(screen.getByText(/zum Beispiel den Strom/)).toBeTruthy();
  });

  it('Liste: „Energie AG, 89,00 €, monatlich am 5., nächste am 05.01.“', async () => {
    await mitQuelle(falscheQuelle({ wiederkehrend: [VORLAGE] }));
    zeige('wiederkehrend');
    expect(screen.getByText('Energie AG, 89,00 €, monatlich am 5., nächste am 05.01.')).toBeTruthy();
  });

  it('anlegen: prüft Betrag, speichert mit basis_version null', async () => {
    await mitQuelle(falscheQuelle());
    zeige('wiederkehrend');
    fireEvent.click(screen.getByRole('button', { name: 'Neue wiederkehrende Ausgabe' }));
    const blatt = await screen.findByRole('dialog');
    const [haendler, betrag] = within(blatt).getAllByRole('textbox') as HTMLInputElement[];
    fireEvent.input(haendler!, { target: { value: 'Energie AG' } });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    await within(blatt).findByText(/Bitte einen Betrag über 0 eintragen/);
    fireEvent.input(betrag!, { target: { value: '89,00' } });
    fireEvent.click(within(blatt).getByRole('button', { name: 'vierteljährlich' }));
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(aktionen.speichereVorlage).toHaveBeenCalled());
    const [eingabe, basis] = aktionen.speichereVorlage.mock.calls[0]! as [Record<string, unknown>, unknown];
    expect(basis).toBeNull();
    expect(eingabe).toMatchObject({ haendler: 'Energie AG', betrag_cent: 8900, intervall_monate: 3, zahlungsart_id: 'konto', aktiv: true });
  });

  it('ändern übergibt die Version', async () => {
    await mitQuelle(falscheQuelle({ wiederkehrend: [VORLAGE] }));
    zeige('wiederkehrend');
    fireEvent.click(screen.getByRole('button', { name: /Energie AG/ }));
    const blatt = await screen.findByRole('dialog');
    fireEvent.click(within(blatt).getByRole('switch', { name: /Eintragen/ }));
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(aktionen.speichereVorlage).toHaveBeenCalled());
    expect(aktionen.speichereVorlage.mock.calls[0]![1]).toBe(3);
    expect((aktionen.speichereVorlage.mock.calls[0]![0] as { aktiv: boolean }).aktiv).toBe(false);
  });
});

describe('Gespeicherte Filter', () => {
  const filter = (id: string, name: string, reihenfolge: number) => ({
    id,
    name,
    definition: '{}',
    ansicht: 'ueberblick',
    reihenfolge,
    geloescht: false,
    geaendert_von: 'A' as const,
    geaendert_am: '2026-12-01T10:00:00Z',
    rev: 1,
  });

  it('leer: Satz mit Weg zum Stern', async () => {
    await mitQuelle(falscheQuelle());
    zeige('filter');
    expect(screen.getByText(/tippst du auf den Stern/)).toBeTruthy();
  });

  it('löschen mit „Rückgängig“, umbenennen', async () => {
    await mitQuelle(falscheQuelle({ filter: [filter('f1', 'Urlaub 2026', 0), filter('f2', 'Pluxee', 1)] }));
    zeige('filter');
    fireEvent.click(screen.getByRole('button', { name: 'Löschen: Urlaub 2026' }));
    await waitFor(() => expect(aktionen.speichereFilter).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', geloescht: true })));
    fireEvent.click(await screen.findByRole('button', { name: 'Rückgängig' }));
    await waitFor(() => expect(aktionen.speichereFilter).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'f1', geloescht: false })));

    fireEvent.click(screen.getByRole('button', { name: 'Umbenennen: Pluxee' }));
    const blatt = await screen.findByRole('dialog');
    fireEvent.input(within(blatt).getByRole('textbox'), { target: { value: 'Gutscheine' } });
    fireEvent.click(within(blatt).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(aktionen.speichereFilter).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'f2', name: 'Gutscheine' })));
  });
});

describe('Nicht gesendet', () => {
  it('leer: „Alles ist gesendet.“', async () => {
    await mitQuelle(falscheQuelle());
    zeige('nicht-gesendet');
    expect(screen.getByText('Alles ist gesendet.')).toBeTruthy();
  });

  it('ZU_GROSS: sagt, dass das Foto zu groß ist; nur „Verwerfen“', async () => {
    const q = await mitQuelle(falscheQuelle());
    const w = warte({ aktion: 'beleg_auslesen', daten: {}, zustand: 'fehler', fehler: { code: 'ZU_GROSS', text: 'Bild über 3 MB' } });
    q.wartende.value = [w];
    zeige('nicht-gesendet');
    expect(screen.getByText('Foto eines Belegs')).toBeTruthy();
    expect(screen.getByText(/Das Foto ist zu groß zum Senden/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Bearbeiten' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Noch einmal senden' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Verwerfen' }));
    await waitFor(() => expect(aktionen.verwerfeAktion).toHaveBeenCalledWith(w.op_id));
  });

  it('Eintrag: „Bearbeiten“ öffnet den Eintrag; Konflikt bietet beide Fassungen', async () => {
    const q = await mitQuelle(falscheQuelle());
    const a = warte({ zustand: 'fehler', fehler: { code: 'UNGUELTIG', text: 'Datum fehlt' } });
    const k = warte({ op_id: 'k1', daten: { basis_version: 2, eintrag: { id: 'e2' } }, zustand: 'fehler', fehler: { code: 'KONFLIKT', text: '' } });
    q.wartende.value = [a, k];
    q.konflikte.value = [{ op_id: 'k1', aktion: 'eintrag_speichern', bezug: 'eintrag:e2', basis_version: 2, aktuelle_version: 3, meine: {}, andere: {} }];
    zeige('nicht-gesendet');
    expect(screen.getByText('Neuer Eintrag: Billa, 23,45 €')).toBeTruthy();
    expect(screen.getByText('Eine Angabe passt nicht: Datum fehlt')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    expect(geheZu).toHaveBeenCalledWith('/eintrag/:id', { id: 'e1' });
    fireEvent.click(screen.getByRole('button', { name: 'Meine Fassung' }));
    await waitFor(() => expect(aktionen.loeseKonflikt).toHaveBeenCalledWith('k1', 'meine'));
  });
});

describe('Über', () => {
  it('„Alles neu laden“ nur mit Netz und ohne Wartendes', async () => {
    const q = await mitQuelle(falscheQuelle());
    zeige('ueber');
    const knopf = () => screen.getByRole('button', { name: 'Alles neu laden' }) as HTMLButtonElement;
    expect(knopf().disabled).toBe(false);
    fireEvent.click(knopf());
    await screen.findByText('Alles ist neu geladen.');
    expect(q.gleicheAb).toHaveBeenCalledWith({ voll: true });

    q.wartende.value = [warte()];
    await waitFor(() => expect(knopf().disabled).toBe(true));
    expect(screen.getByText(/Es wartet noch etwas/)).toBeTruthy();
    q.wartende.value = [];
    geraetOnline.value = false;
    await waitFor(() => expect(screen.getByText('Dazu brauchst du Netz.')).toBeTruthy());
  });
});

describe('unbekannte Unterseite', () => {
  it('sagt es und führt zurück', () => {
    zeige('gibtsnicht');
    expect(screen.getByRole('link', { name: 'Zurück zu „Mehr“' })).toBeTruthy();
  });
});
