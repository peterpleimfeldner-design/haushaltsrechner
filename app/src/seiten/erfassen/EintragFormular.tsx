/**
 * Das Blatt „Neuer Eintrag“ (B2) und „Eintrag“ (B3a) in einem: oben rollt der Inhalt, unten stehen Ziffernblock
 * und „Speichern“ fest im Daumenbereich. Die Seite entscheidet, was beim Speichern passiert (anlegen, ändern,
 * Korrektur); das Formular kümmert sich um Felder, Vorschläge, Foto, Duplikat-Warnung und Bestätigung (M1).
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FeldFehler } from '@haushalt/shared/api';
import { istGueltigesDatum, plusTage } from '@haushalt/shared/datum';
import { findeDuplikate } from '@haushalt/shared/duplikat';
import { notizMitVermerk, trenneHaendler } from '@haushalt/shared/haendlername';
import { stichwortKategorie } from '@haushalt/shared/kategorie_stichworte';
import { eingabeAusBetrag, tippeBetrag, zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag } from '@haushalt/shared/typen';
import { haeufigeKategorien, haeufigeZahlungsarten, vorbelegungFuerKategorie } from '@haushalt/shared/vorbelegung';
import {
  anlassVorschlaege,
  betragVorschlaege,
  haendlerVorschlaege,
  normalisiere,
  notizVorschlaege,
  schnellvorlagen,
  vorbelegungFuerHaendler,
  type Schnellvorlage,
} from '@haushalt/shared/vorschlaege';
import { bewegungErlaubt, haptik } from '../../bewegung/index';
import { aktiveErweiterungen, erweiterungen, type EintragEntwurf } from '../../erweiterungen/index';
import { melde } from '../../tipps/index';
import { ANKER } from '../../tour/anker';
import {
  Auswahl,
  Betragsfeld,
  Blatt,
  Knopf,
  PersonWahl,
  Schnellvorlagen,
  Symbol,
  Teilungsbalken,
  TeilungWahl,
  Vorschlagsliste,
  ZahlungsartWahl,
  Ziffernblock,
  type AuswahlOption,
} from '../../ui/index';
import * as z from '../../zustand/index';
import { liesFoto } from './beleg';
import { DuplikatBlatt } from './DuplikatBlatt';
import { loescheEntwurf, sichereEntwurf } from './entwurf';
import './erfassen.css';
import {
  anteileFuer,
  betragCent,
  fasseAn,
  fehlerTexte,
  hatWertvolles,
  kannSpeichern,
  pruefeFormular,
  waehleKategorie,
  wendeBelegAn,
  wendeVorbelegungAn,
  type Feld,
  type Formular,
} from './formular';
import { oeffneHilfe } from '../hilfe/blatt';
import { bestandAusZustand, heute as heuteJetzt, zeigeTag } from './hilfen';

/** So lange steht das Häkchen (M1), bevor das Blatt schließt. */
export const BESTAETIGUNG_MS = 400;

export type SpeicherErgebnis = { ok: true } | { ok: false; code: string; text?: string; felder?: FeldFehler[] };

export interface EintragFormularProps {
  offen: boolean;
  titel: string;
  /** `neu`: Vorlagen, Foto, Entwurf, Duplikat-Warnung. `korrektur`: alle Felder frei, ohne Duplikat-Warnung. */
  art: 'neu' | 'bearbeiten' | 'korrektur';
  start: Formular;
  /** Abgerechnet: Betrag, Datum, Bezahlt von und Teilung gesperrt. */
  gesperrt?: boolean;
  speichernText?: string;
  /** Zeigt „Speichern und nächster“ (aus „Prüfen“). */
  mitNaechster?: boolean;
  /** Kurzbefehl „Beleg fotografieren“ (`?foto=1`): Kamera gleich öffnen, sonst den Knopf „Foto“ in den Fokus. */
  fotoZuerst?: boolean;
  onSpeichern: (f: Formular) => Promise<SpeicherErgebnis>;
  /** Nach der Bestätigung; `naechster` = Blatt bleibt offen und wird geleert. */
  onFertig: (f: Formular, naechster: boolean) => void;
  /** Schließen ohne Speichern (nach der Rückfrage). */
  onAbbrechen: () => void;
  /** Zusätzliches oben im Inhalt (z. B. Hinweis „abgerechnet“). */
  oben?: ComponentChildren;
  /** Zusätzliches am Ende des Inhalts (z. B. „Erfasst von …“, „Löschen“). */
  unten?: ComponentChildren;
  /** Satz unter dem Datum, solange das Startdatum unverändert ist (z. B. „Tag vom letzten Eintrag übernommen.“). */
  datumHinweis?: string;
}

/** So lange (ms) darf Speichern dauern, bevor der Knopf wieder frei wird und ein Hinweis erscheint. */
export const SPEICHERN_HOECHSTENS_MS = 15000;

type BelegZustand = null | 'liest' | 'fehler' | 'zeit' | 'offline' | 'kein_beleg' | 'ausgefallen' | 'ohne_foto';

const SICHTBARE_KATEGORIEN = 5;

const BELEG_TEXT: Record<Exclude<BelegZustand, null>, string> = {
  liest: 'Beleg wird gelesen. Du kannst schon weitertippen.',
  fehler: 'Der Beleg war nicht lesbar. Bitte Betrag und Datum eintippen. Das Foto ist gespeichert.',
  zeit: 'Der Beleg war nicht lesbar. Bitte Betrag und Datum eintippen. Das Foto ist gespeichert.',
  offline: 'Kein Netz. Das Foto wird später gespeichert, bitte Betrag und Datum eintippen.',
  kein_beleg: 'Auf dem Foto war kein Beleg zu erkennen. Bitte Betrag und Datum eintippen. Das Foto ist gespeichert.',
  // Das Auslesen selbst steht nicht bereit (nicht eingerichtet, Tagesmenge erreicht oder keine Antwort).
  ausgefallen: 'Belege lassen sich gerade nicht automatisch lesen. Bitte Betrag und Datum eintippen. Das Foto ist gespeichert.',
  ohne_foto: 'Das Foto ließ sich nicht speichern. Bitte Betrag und Datum eintippen.',
};

/** Welcher Hinweis nach einem Foto ohne Vorschlag passt. */
export function belegZustandNach(r: { beleg_datei_id: string; ki_fehler: string | null }): BelegZustand {
  if (!r.beleg_datei_id) return 'ohne_foto';
  switch (r.ki_fehler) {
    case null:
      return null;
    case 'KEIN_BELEG':
      return 'kein_beleg';
    case 'KEIN_SCHLUESSEL':
    case 'KONTINGENT':
    case 'ZEITUEBERSCHREITUNG':
      return 'ausgefallen';
    default:
      return 'fehler';
  }
}

function feldKlasse(f: Formular, feld: Feld): { 'data-feld': Feld; 'data-gefuellt'?: string; 'data-unsicher'?: string } {
  return {
    'data-feld': feld,
    'data-gefuellt': f.gefuellt.includes(feld) ? 'ja' : undefined,
    'data-unsicher': f.unsicher.includes(feld) ? 'ja' : undefined,
  };
}

function BittePruefen({ f, feld }: { f: Formular; feld: Feld }) {
  if (!f.unsicher.includes(feld)) return null;
  return (
    <p class="erfassen-unsicher">
      <Symbol name="warnung" groesse={16} />
      Bitte prüfen
    </p>
  );
}

/** Vorschläge über der Tastatur; anders als der Baustein auch schon vor dem ersten Buchstaben. */
function VorschlagZeile({ name, anfang, liste, onWahl }: { name: string; anfang: string; liste: readonly string[]; onWahl: (t: string) => void }) {
  if (liste.length === 0) return null;
  if (anfang.trim() !== '') return <Vorschlagsliste beschriftung={name} anfang={anfang} vorschlaege={liste} onWahl={onWahl} />;
  return (
    <div class="vorschlagsliste auswahl" data-anordnung="wischen" role="group" aria-label={name}>
      {liste.slice(0, 5).map((v) => (
        <button key={v} type="button" class="chip chip-rand" data-wahl="" onPointerDown={(e) => e.preventDefault()} onClick={() => onWahl(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}

export function EintragFormular(props: EintragFormularProps) {
  const { offen, titel, art, gesperrt = false, start } = props;
  const [f, setzeF] = useState<Formular>(start);
  const aktuell = useRef(f);
  aktuell.current = f;
  const [serverFehler, setzeServerFehler] = useState<{ text: string | null; felder: FeldFehler[] }>({ text: null, felder: [] });
  // Jede Änderung nimmt die Meldung des letzten Speicherversuchs weg. Sonst blieben deren Feldfehler stehen und
  // „Speichern“ wäre gesperrt, obwohl das Feld längst stimmt (Rückmeldung 18.12.2026: Knopf ließ sich nicht drücken).
  const aendere = (neu: Formular | ((alt: Formular) => Formular)) => {
    setzeServerFehler((alt) => (alt.text === null && alt.felder.length === 0 ? alt : { text: null, felder: [] }));
    setzeF((alt) => {
      const n = typeof neu === 'function' ? neu(alt) : neu;
      aktuell.current = n;
      return n;
    });
  };

  // Beim Bearbeiten bleibt der Ziffernblock zu, bis der Betrag angetippt wird: Händler und Teilung sind sofort
  // sichtbar. Neu und Korrektur beginnen beim Betrag, dort steht der Block offen.
  const [blockSichtbar, setzeBlockSichtbar] = useState(art !== 'bearbeiten');
  const [fokus, setzeFokus] = useState<null | 'haendler' | 'notiz' | 'anlass'>(null);
  const mehrInhalt = useRef<HTMLDivElement>(null);
  const mehrVonHand = useRef(false);
  const [mehrOffen, setzeMehrOffen] = useState(start.notiz !== '' || start.anlass !== '' || start.gutschrift);
  // „Mehr Angaben“ öffnet auch, wenn Anlass, Notiz oder Gutschrift erst später gefüllt werden (z. B. Anlass
  // aus der Vorbelegung im Zeitraum, Beleg, Vorschlag). Zugeklappt von Hand bleibt es, solange sich nichts ändert.
  const mehrWerte = `${f.anlass}\u0000${f.notiz}\u0000${f.gutschrift ? 1 : 0}`;
  const mehrVorher = useRef(mehrWerte);
  useEffect(() => {
    if (mehrVorher.current === mehrWerte) return;
    mehrVorher.current = mehrWerte;
    if (f.anlass !== '' || f.notiz !== '' || f.gutschrift) setzeMehrOffen(true);
  }, [mehrWerte]);
  // Von Hand aufgeklappt: Inhalt ins Bild holen, sonst liegt er unter dem festen Fuß und man sieht „nichts“.
  useEffect(() => {
    if (!mehrOffen || !mehrVonHand.current) return;
    mehrVonHand.current = false;
    const el = mehrInhalt.current;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', behavior: bewegungErlaubt() ? 'smooth' : 'auto' });
  }, [mehrOffen]);
  const [alleKategorien, setzeAlleKategorien] = useState(false);
  const [knopf, setzeKnopf] = useState<'normal' | 'laedt' | 'bestaetigt'>('normal');
  const [duplikat, setzeDuplikat] = useState<Eintrag | null>(null);
  const [verwerfen, setzeVerwerfen] = useState(false);
  const [beleg, setzeBeleg] = useState<BelegZustand>(null);
  const [vorschau, setzeVorschau] = useState<string | null>(null);
  const fotoEingabe = useRef<HTMLInputElement>(null);
  const fertigUhr = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (fertigUhr.current) clearTimeout(fertigUhr.current);
  }, []);
  /** Händler beim Verlassen in Händler und Notiz geteilt („Amazon Ernst“ → „Amazon“ + „Ernst“); `vorher` für „Rückgängig“. */
  const [trennung, setzeTrennung] = useState<{ haendler: string; notiz: string; vermerk: string } | null>(null);
  /** Nach „Rückgängig“ bleibt der Händler, wie er getippt wurde. */
  const trennungAus = useRef(false);
  const kategorieGemeldet = useRef(false);
  const vorlagenGemeldet = useRef(false);

  const eintraege = z.eintraege.value;
  const kategorien = z.kategorien.value;
  const zahlungsarten = z.zahlungsarten.value;
  const namen = z.namen.value;
  const stamm = z.stamm.value;
  const h = heuteJetzt();
  const neu = art === 'neu';

  useEffect(() => {
    if (neu) melde('erfassen_offen');
  }, []);
  // Kurzbefehl „Beleg fotografieren“: Ohne Tipp des Menschen darf der Browser die Kamera verweigern;
  // dann steht wenigstens der Fokus auf „Foto“.
  useEffect(() => {
    if (!neu || !props.fotoZuerst) return;
    const uhr = setTimeout(() => {
      const knopf = document.querySelector<HTMLElement>(`[data-tour="${ANKER.foto}"]`);
      knopf?.focus();
      try {
        fotoEingabe.current?.click();
      } catch {
        // ohne Nutzergeste gesperrt
      }
    }, 0);
    return () => clearTimeout(uhr);
  }, []);
  useEffect(() => () => {
    if (vorschau) URL.revokeObjectURL(vorschau);
  }, [vorschau]);

  // ───── abgeleitete Listen ─────
  const vorlagen: Schnellvorlage[] = useMemo(
    () => (neu ? schnellvorlagen(eintraege, z.person.value, h, stamm) : []),
    [neu, eintraege, h, stamm],
  );
  /** „Bäckerei 4,80 €“: mit üblichem Betrag steht er dabei (Teil 3, 3.7). */
  const vorlagenChips = vorlagen.map((v) => ({
    schluessel: v.schluessel,
    text: v.vorbelegung.betrag_cent ? `${v.text} ${zeigeBetrag(v.vorbelegung.betrag_cent)}` : v.text,
    vorlage: v,
  }));
  useEffect(() => {
    if (vorlagen.length > 0 && !vorlagenGemeldet.current) {
      vorlagenGemeldet.current = true;
      melde('schnellvorlagen_sichtbar');
    }
  }, [vorlagen.length]);

  const haeufig = useMemo(() => haeufigeKategorien(eintraege, kategorien, h), [eintraege, kategorien, h]);
  const kategorieListe = useMemo(() => {
    const liste = alleKategorien ? haeufig : haeufig.slice(0, SICHTBARE_KATEGORIEN);
    const gewaehlt = kategorien.find((k) => k.id === f.kategorie_id);
    return gewaehlt && !liste.includes(gewaehlt) ? [...liste, gewaehlt] : liste;
  }, [haeufig, alleKategorien, f.kategorie_id, kategorien]);
  const kategorieOptionen: AuswahlOption[] = kategorieListe.map((k) => ({
    wert: k.id,
    name: k.name,
    symbol: k.symbol,
    grau: !k.aktiv,
    zusatz: k.aktiv ? undefined : '(abgeschaltet)',
  }));

  const zahlungsartListe = useMemo(() => {
    const aktiv = haeufigeZahlungsarten(eintraege, zahlungsarten, h);
    return [...aktiv, ...zahlungsarten.filter((x) => !x.aktiv)];
  }, [eintraege, zahlungsarten, h]);

  const betragVorschlagListe = useMemo(
    () =>
      gesperrt
        ? []
        : betragVorschlaege(eintraege, f.betrag_text, h, { haendler: f.haendler, kategorie_id: f.kategorie_id || undefined }).map((cent) => ({ cent })),
    [eintraege, f.betrag_text, f.haendler, f.kategorie_id, h, gesperrt],
  );

  const haendlerListe = useMemo(() => {
    if (fokus !== 'haendler') return [];
    const anfang = f.haendler;
    const opt = anfang.trim() === '' && f.kategorie_id ? { kategorie_id: f.kategorie_id, stamm } : { stamm };
    return haendlerVorschlaege(eintraege, anfang, h, opt);
  }, [fokus, f.haendler, f.kategorie_id, eintraege, h, stamm]);
  const notizListe = useMemo(
    () => (fokus === 'notiz' ? notizVorschlaege(eintraege, f.notiz, h, { haendler: f.haendler, kategorie_id: f.kategorie_id || undefined }) : []),
    [fokus, f.notiz, f.haendler, f.kategorie_id, eintraege, h],
  );
  const anlassListe = useMemo(() => (fokus === 'anlass' ? anlassVorschlaege(eintraege, f.anlass, h) : []), [fokus, f.anlass, eintraege, h]);

  // ───── Erweiterungen ─────
  const aktive = aktiveErweiterungen(erweiterungen, z.gemeinsameEinstellungen.value as unknown as Record<string, string>);
  const entwurfFuerErweiterung = (): EintragEntwurf => {
    const { angefasst: _a, gefuellt: _g, unsicher: _u, betrag_text: _b, gutschrift: _s, ...rest } = f;
    return { ...rest, betrag_cent: betragCent(f) };
  };
  const erweiterungsHinweise = aktive
    .map((e) => e.erfassenHinweis?.(entwurfFuerErweiterung(), bestandAusZustand(), h) ?? null)
    .filter((t): t is string => !!t);
  useEffect(() => {
    if (!neu) return;
    const hooks = aktive.filter((e) => e.erfassenVorbelegung);
    if (hooks.length === 0) return;
    aendere((alt) => {
      let n = alt;
      for (const e of hooks) {
        const v = e.erfassenVorbelegung!(entwurfFuerErweiterung(), bestandAusZustand());
        if (v.anlass !== undefined && !n.angefasst.includes('anlass')) n = { ...n, anlass: v.anlass, gefuellt: [...n.gefuellt, 'anlass'] };
        if (v.kategorie_id && !n.angefasst.includes('kategorie')) n = { ...n, kategorie_id: v.kategorie_id, gefuellt: [...n.gefuellt, 'kategorie'] };
        if (v.notiz !== undefined && !n.angefasst.includes('notiz')) n = { ...n, notiz: v.notiz, gefuellt: [...n.gefuellt, 'notiz'] };
      }
      return n;
    });
  }, [f.datum]);

  // ───── Prüfung ─────
  const fehler = { ...fehlerTexte(pruefeFormular(f, kategorien, zahlungsarten, h, neu || art === 'korrektur')), ...fehlerTexte(serverFehler.felder) };
  const hatFehler = Object.keys(fehler).length > 0;
  const darfSpeichern = kannSpeichern(f) && !hatFehler;

  // Warum „Speichern“ gesperrt ist, steht direkt darüber: Der Fehler am Feld liegt oft unter dem Ziffernblock.
  const hatBetrag = betragCent(f) !== 0;
  const warumGesperrt =
    darfSpeichern || knopf !== 'normal' || (!hatBetrag && !f.kategorie_id)
      ? null
      : !hatBetrag
        ? 'Es fehlt noch der Betrag.'
        : !f.kategorie_id
          ? 'Bitte wähle noch eine Kategorie.'
          : (Object.values(fehler)[0] ?? null);

  // ───── Handlungen ─────
  const fuelle = (n: Formular, alt: Formular) => {
    if (n.gefuellt.length > alt.gefuellt.length) melde('vorschlag_gefuellt');
  };

  const waehleVorlage = (v: Schnellvorlage) => {
    const alt = aktuell.current;
    let n = alt.angefasst.includes('haendler') ? alt : { ...alt, haendler: v.haendler, gefuellt: [...alt.gefuellt, 'haendler' as Feld] };
    n = wendeVorbelegungAn(n, v.vorbelegung);
    aendere(n);
    fuelle(n, alt);
  };

  const waehleHaendler = (name: string) => {
    const alt = aktuell.current;
    const treffer = haendlerListe.find((x) => x.haendler === name);
    let n = fasseAn({ ...alt, haendler: name }, 'haendler');
    if (treffer) n = wendeVorbelegungAn(n, treffer.vorbelegung);
    aendere(n);
    fuelle(n, alt);
    setzeFokus(null);
    (document.activeElement as HTMLElement | null)?.blur?.();
  };

  /** Formular mit getrenntem Händler, oder `null`, wenn nichts zu trennen ist. Nur beim Anlegen. */
  const mitTrennung = (alt: Formular): Formular | null => {
    if (!neu || gesperrt || trennungAus.current || !alt.haendler.trim()) return null;
    const t = trenneHaendler(alt.haendler, z.eintraege.value, 0);
    if (!t) return null;
    let n = fasseAn({ ...alt, haendler: t.haendler, notiz: notizMitVermerk(t.notiz, alt.notiz) }, 'haendler', 'notiz');
    // Mit dem richtigen Händler greift auch seine Gewohnheit (Kategorie, Teilung, Zahlungsart), soweit nicht schon gewählt.
    n = wendeVorbelegungAn(n, vorbelegungFuerHaendler(z.eintraege.value, t.haendler, h, z.stamm.value));
    return n;
  };
  /**
   * Stichwort in Händler oder Notiz („Christbaum“, „Spende“, „Fasching“) wählt die passende Kategorie vor, solange noch
   * keine gewählt ist. Wie jede Vorbelegung leuchtet sie kurz auf und lässt sich ändern.
   */
  const mitStichwort = (alt: Formular): Formular | null => {
    // Von Hand gewählt bleibt; aus der Gewohnheit des Händlers vorbelegt darf das Stichwort ersetzen („Amazon Baum“).
    if (!neu || gesperrt || alt.angefasst.includes('kategorie') || (alt.kategorie_id && !alt.gefuellt.includes('kategorie'))) return null;
    const id = stichwortKategorie(alt.haendler, alt.notiz, alt.datum, z.kategorien.value);
    if (!id) return null;
    return { ...alt, kategorie_id: id, gefuellt: [...new Set([...alt.gefuellt, 'kategorie' as Feld])] };
  };
  const pruefeStichwort = () => {
    const alt = aktuell.current;
    const n = mitStichwort(alt);
    if (!n) return alt;
    aendere(n);
    fuelle(n, alt);
    return n;
  };
  const trenneJetzt = () => {
    const alt = aktuell.current;
    const n0 = mitTrennung(alt);
    if (!n0) return pruefeStichwort();
    const n = mitStichwort(n0) ?? n0;
    aendere(n);
    setzeTrennung({ haendler: alt.haendler, notiz: alt.notiz, vermerk: n.notiz });
    fuelle(n, alt);
    return n;
  };

  const fokussiere = (feld: 'haendler' | 'notiz' | 'anlass') => {
    setzeFokus(feld);
    setzeBlockSichtbar(false);
    aendere((alt) => ({ ...alt, unsicher: alt.unsicher.filter((x) => x !== feld) }));
  };

  const fotoTippen = () => {
    melde('foto_getippt');
    if (neu) sichereEntwurf(aktuell.current);
    fotoEingabe.current?.click();
  };

  const fotoGewaehlt = async (datei: File | undefined) => {
    if (!datei) return;
    if (vorschau) URL.revokeObjectURL(vorschau);
    try {
      setzeVorschau(URL.createObjectURL(datei));
    } catch {
      setzeVorschau(null);
    }
    setzeBeleg('liest');
    const r = await liesFoto(datei);
    if ('zeit' in r) {
      setzeBeleg('zeit');
      return;
    }
    if (r.beleg_datei_id) aendere((alt) => ({ ...alt, beleg_datei_id: r.beleg_datei_id, quelle: alt.quelle === 'hand' ? 'foto' : alt.quelle }));
    if (r.vorschlag) {
      const v = r.vorschlag;
      const bestand = z.eintraege.value;
      const schluessel = v.haendler ? normalisiere(v.haendler) : '';
      const eigene = schluessel
        ? bestand.filter((x) => !x.geloescht && (x.quelle === 'hand' || x.quelle === 'foto' || x.quelle === 'nachtrag') && normalisiere(x.haendler) === schluessel)
        : [];
      const gewohnheit = eigene.length > 0 && v.haendler ? vorbelegungFuerHaendler(bestand, v.haendler, h, z.stamm.value) : null;
      aendere((alt) => wendeBelegAn(alt, v, gewohnheit, eigene.length, h));
      setzeBeleg(null);
      return;
    }
    if (r.beleg_datei_id.startsWith('lokal:') || z.netz.value === 'offline') setzeBeleg('offline');
    else setzeBeleg(belegZustandNach(r));
  };

  const speichere = async (mitDuplikatPruefung: boolean, naechster: boolean) => {
    // Wer direkt aus dem Händlerfeld auf „Speichern“ tippt: auch dann Händler und Vermerk trennen.
    const jetzt = knopf === 'normal' ? trenneJetzt() : aktuell.current;
    if (!kannSpeichern(jetzt) || knopf !== 'normal') return;
    if (neu && mitDuplikatPruefung && !jetzt.kein_duplikat) {
      const treffer = findeDuplikate({ id: jetzt.id, datum: jetzt.datum, betrag_cent: betragCent(jetzt) }, z.eintraege.value);
      if (treffer.length > 0) {
        setzeDuplikat(treffer[0]!);
        return;
      }
    }
    setzeKnopf('laedt');
    setzeServerFehler({ text: null, felder: [] });
    // Ein früherer Versuch kann geklappt haben, obwohl er zu lange brauchte: dann nicht noch einmal anlegen.
    const schonDa = neu && z.eintraege.value.some((e) => e.id === jetzt.id);
    let uhr: ReturnType<typeof setTimeout> | undefined;
    const zuLange = new Promise<SpeicherErgebnis>((fertig) => {
      uhr = setTimeout(() => fertig({ ok: false, code: 'ZEIT' }), SPEICHERN_HOECHSTENS_MS);
    });
    const r: SpeicherErgebnis = schonDa ? { ok: true } : await Promise.race([props.onSpeichern(jetzt), zuLange]);
    clearTimeout(uhr);
    if (!r.ok) {
      setzeKnopf('normal');
      const text =
        r.code === 'VORFUEHRUNG'
          ? 'Das geht in der Vorführung nicht.'
          : r.code === 'GESPERRT'
            ? 'Dieser Eintrag ist abgerechnet. Betrag, Datum und Teilung lassen sich nicht mehr ändern.'
            : r.code === 'UNGUELTIG'
              ? 'Bitte prüfe die markierten Felder.'
              : r.code === 'ZEIT'
                ? 'Das Speichern dauert zu lange. Bitte tippe noch einmal auf „Speichern“.'
                : `Nicht gespeichert. ${r.text ?? 'Bitte versuche es noch einmal.'}`;
      setzeServerFehler({ text, felder: r.felder ?? [] });
      return;
    }
    if (neu) loescheEntwurf();
    haptik('speichern');
    setzeKnopf('bestaetigt');
    fertigUhr.current = setTimeout(
      () => {
        fertigUhr.current = null;
        props.onFertig(jetzt, naechster);
        if (naechster) setzeKnopf('normal');
      },
      bewegungErlaubt() ? BESTAETIGUNG_MS : 0,
    );
  };

  const schliessen = () => {
    if (knopf === 'bestaetigt') return;
    if (neu && hatWertvolles(aktuell.current)) {
      setzeVerwerfen(true);
      return;
    }
    props.onAbbrechen();
  };

  // ───── Teile ─────
  const anteile = anteileFuer(f);
  const betragAbs = Math.abs(betragCent(f));
  const tagText = zeigeTag(f.datum, h);

  const andererTag = f.datum !== h && f.datum !== plusTage(h, -1) && f.datum !== plusTage(h, -2);
  const setzeDatum = (d: string) => {
    if (istGueltigesDatum(d)) aendere(fasseAn({ ...aktuell.current, datum: d }, 'datum'));
  };
  // Ein Tipp genügt: Heute, Gestern, Vorgestern direkt; jeder andere Tag öffnet sofort die Datumswahl des Handys
  // (früher: erst Datum aufklappen, dann „Kalender“ antippen, dann wählen).
  const datumFeld = gesperrt ? (
    <p class="erfassen-gesperrt-wert">
      <Symbol name="kalender" groesse={18} />
      {tagText}
    </p>
  ) : (
    <div class="erfassen-datum" {...feldKlasse(f, 'datum')}>
      <Auswahl
        beschriftung={`Datum: ${tagText}`}
        optionen={[
          { wert: h, name: 'Heute' },
          { wert: plusTage(h, -1), name: 'Gestern' },
          { wert: plusTage(h, -2), name: 'Vorgestern' },
        ]}
        gewaehlt={[f.datum]}
        onWahl={(w) => {
          if (w[0]) setzeDatum(w[0]);
        }}
        nachsatz={
          <label class="chip chip-rand erfassen-kalender" data-gewaehlt={andererTag ? 'ja' : undefined}>
            <Symbol name="kalender" groesse={18} />
            <span aria-hidden="true">{andererTag ? tagText : 'Tag wählen'}</span>
            <input
              type="date"
              aria-label="Datum wählen"
              value={f.datum}
              max={h}
              onClick={(e) => {
                // Am Computer öffnet ein Klick auf das Feld die Wahl nicht von selbst.
                try {
                  (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
                } catch {
                  // ohne Nutzergeste oder nicht unterstützt: das Feld bleibt bedienbar
                }
              }}
              onInput={(e) => setzeDatum(e.currentTarget.value)}
              onChange={(e) => setzeDatum(e.currentTarget.value)}
            />
          </label>
        }
      />
      {props.datumHinweis && start.datum !== h && start.gefuellt.includes('datum') && !f.angefasst.includes('datum') && f.datum === start.datum ? (
        <p class="nebentext erfassen-datum-hinweis">{props.datumHinweis}</p>
      ) : null}
      <BittePruefen f={f} feld="datum" />
      {fehler['datum'] ? <p class="feld-fehler" role="alert">{fehler['datum']}</p> : null}
    </div>
  );

  const haendlerFeld = (
    <div class="erfassen-haendler" {...feldKlasse(f, 'haendler')}>
      <input
        class="feld-eingabe"
        type="text"
        aria-label="Händler"
        placeholder="Händler"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={80}
        value={f.haendler}
        data-tour={ANKER.haendler}
        onFocus={() => fokussiere('haendler')}
        onBlur={() => {
          setzeFokus((x) => (x === 'haendler' ? null : x));
          trenneJetzt();
        }}
        onInput={(e) => {
          if (trennung) setzeTrennung(null);
          aendere(fasseAn({ ...aktuell.current, haendler: e.currentTarget.value }, 'haendler'));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
        }}
      />
      {trennung && f.haendler !== trennung.haendler ? (
        <p class="nebentext erfassen-trennung" role="status">
          <span>„{trennung.vermerk}“ steht jetzt in der Notiz.</span>
          <button
            type="button"
            class="erfassen-trennung-zurueck"
            onClick={() => {
              trennungAus.current = true;
              aendere(fasseAn({ ...aktuell.current, haendler: trennung.haendler, notiz: trennung.notiz }, 'haendler', 'notiz'));
              setzeTrennung(null);
            }}
          >
            Rückgängig
          </button>
        </p>
      ) : null}
      <BittePruefen f={f} feld="haendler" />
      {fehler['haendler'] ? <p class="feld-fehler" role="alert">{fehler['haendler']}</p> : null}
    </div>
  );

  const fuss = (
    <div class="erfassen-fuss">
      {fokus === 'haendler' ? (
        <VorschlagZeile name="Vorschläge für Händler" anfang={f.haendler} liste={haendlerListe.map((x) => x.haendler)} onWahl={waehleHaendler} />
      ) : null}
      {fokus === 'notiz' ? (
        <VorschlagZeile
          name="Vorschläge für Notiz"
          anfang={f.notiz}
          liste={notizListe}
          onWahl={(t) => {
            aendere(fasseAn({ ...aktuell.current, notiz: t }, 'notiz'));
            setzeFokus(null);
          }}
        />
      ) : null}
      {fokus === 'anlass' ? (
        <VorschlagZeile
          name="Vorschläge für Anlass"
          anfang={f.anlass}
          liste={anlassListe}
          onWahl={(t) => {
            aendere(fasseAn({ ...aktuell.current, anlass: t }, 'anlass'));
            setzeFokus(null);
          }}
        />
      ) : null}
      {!gesperrt && blockSichtbar ? (
        <button type="button" class="erfassen-zuklappen" onClick={() => setzeBlockSichtbar(false)}>
          Ziffern ausblenden
          <Symbol name="aufklappen" groesse={18} />
        </button>
      ) : null}
      {!gesperrt && blockSichtbar ? (
        <Ziffernblock
          text={f.betrag_text}
          data-tour={ANKER.ziffernblock}
          vorschlaege={betragVorschlagListe}
          onVorschlag={(cent) => aendere(fasseAn({ ...aktuell.current, betrag_text: eingabeAusBetrag(cent) }, 'betrag'))}
          onTaste={(t) => {
            if (t === 'loeschen') melde('loeschen_getippt');
            aendere((alt) => {
              const text = tippeBetrag(alt.betrag_text, t);
              return fasseAn({ ...alt, betrag_text: text }, 'betrag');
            });
          }}
        />
      ) : null}
      {serverFehler.text ? (
        <p class="feld-fehler" role="alert">
          {serverFehler.text}
        </p>
      ) : warumGesperrt ? (
        <p class="nebentext erfassen-warum" role="status">
          {warumGesperrt}
        </p>
      ) : null}
      <div class="erfassen-knoepfe">
        {props.mitNaechster ? (
          <Knopf art="neben" gesperrt={!darfSpeichern} onClick={() => void speichere(true, true)}>
            Speichern und nächster
          </Knopf>
        ) : null}
        <Knopf art="haupt" breit gesperrt={!darfSpeichern} zustand={knopf} data-tour={ANKER.speichern} onClick={() => void speichere(true, false)}>
          {props.speichernText ?? 'Speichern'}
        </Knopf>
      </div>
    </div>
  );

  return (
    <>
      <Blatt
        offen={offen}
        titel={titel}
        hoehe="voll"
        onSchliessen={schliessen}
        onHilfe={oeffneHilfe}
        fuss={fuss}
      >
        <div
          class="erfassen"
          onPointerDown={(e) => {
            // Wer woanders hintippt (Kategorie, Datum, Teilung …), braucht die Ziffern nicht mehr; sie machen sonst
            // den sichtbaren Teil des Blatts so klein, dass man ständig scrollen muss. Antippen des Betrags holt sie zurück.
            const ziel = e.target as Element | null;
            if (ziel?.closest?.('.erfassen-betrag, .erfassen-oben')) return;
            setzeBlockSichtbar(false);
          }}
        >
          {neu ? (
            <div class="erfassen-oben">
              <div class="erfassen-vorlagen">
                <Schnellvorlagen vorlagen={vorlagenChips} onWahl={(c) => waehleVorlage(c.vorlage)} data-tour={ANKER.schnellvorlagen} />
              </div>
              <Knopf art="neben" symbol="kamera" data-tour={ANKER.foto} onClick={fotoTippen}>
                Foto
              </Knopf>
              <input
                ref={fotoEingabe}
                class="erfassen-foto-eingabe"
                type="file"
                accept="image/*"
                capture="environment"
                aria-label="Foto vom Beleg"
                tabIndex={-1}
                onChange={(e) => {
                  const datei = e.currentTarget.files?.[0];
                  void fotoGewaehlt(datei);
                  e.currentTarget.value = '';
                }}
              />
            </div>
          ) : null}
          {props.oben}

          <div
            class="erfassen-betrag"
            {...feldKlasse(f, 'betrag')}
            onClick={() => {
              if (!gesperrt) setzeBlockSichtbar(true);
              aendere((alt) => ({ ...alt, unsicher: alt.unsicher.filter((x) => x !== 'betrag') }));
            }}
          >
            {vorschau ? <img class="erfassen-vorschau" src={vorschau} alt="Foto des Belegs" /> : null}
            <Betragsfeld
              text={f.betrag_text}
              gutschrift={f.gutschrift}
              mitZiffernblock={false}
              fehler={fehler['betrag_cent']}
              onText={(text) => {
                if (!gesperrt) aendere(fasseAn({ ...aktuell.current, betrag_text: text }, 'betrag'));
              }}
            />
            {gesperrt ? <Symbol name="schloss" groesse={20} beschriftung="Gesperrt" /> : null}
          </div>
          <BittePruefen f={f} feld="betrag" />
          {beleg ? (
            <div class={`erfassen-beleg${beleg === 'liest' ? ' erfassen-beleg-liest' : ''}`} role="status">
              <span>{BELEG_TEXT[beleg]}</span>
              {beleg === 'liest' ? <span class="erfassen-beleg-balken" aria-hidden="true" /> : null}
            </div>
          ) : null}
          {datumFeld}
          {erweiterungsHinweise.map((t) => (
            <p key={t} class="nebentext erfassen-zusatz">
              {t}
            </p>
          ))}

          <div class="erfassen-kategorie" {...feldKlasse(f, 'kategorie')}>
            <Auswahl
              beschriftung="Kategorie"
              optionen={kategorieOptionen}
              gewaehlt={f.kategorie_id ? [f.kategorie_id] : []}
              onWahl={(w) => {
                const id = w[0];
                if (!id) return;
                aendere(waehleKategorie(aktuell.current, id, vorbelegungFuerKategorie(z.eintraege.value, id)));
                if (!kategorieGemeldet.current) {
                  kategorieGemeldet.current = true;
                  melde('kategorie_gewaehlt');
                }
              }}
              nachsatz={
                haeufig.length > SICHTBARE_KATEGORIEN ? (
                  <button
                    type="button"
                    class="chip chip-rand"
                    aria-expanded={alleKategorien ? 'true' : 'false'}
                    aria-label={alleKategorien ? 'Weniger Kategorien' : 'Weitere Kategorien'}
                    onClick={() => setzeAlleKategorien(!alleKategorien)}
                  >
                    {alleKategorien ? 'weniger' : 'mehr'}
                  </button>
                ) : null
              }
            />
            <BittePruefen f={f} feld="kategorie" />
            {fehler['kategorie_id'] ? <p class="feld-fehler" role="alert">{fehler['kategorie_id']}</p> : null}
          </div>

          {gesperrt ? (
            <div class="erfassen-gesperrt">
              <p class="erfassen-gesperrt-wert">
                <Symbol name="schloss" groesse={18} />
                Bezahlt von {namen[f.bezahlt_von]}
              </p>
              <Teilungsbalken a_cent={anteile.a} b_cent={anteile.b} namen={namen} groesse="gross" />
            </div>
          ) : (
            <>
              <PersonWahl
                namen={namen}
                beschriftung="Bezahlt von"
                gewaehlt={f.bezahlt_von}
                onWahl={(p) => aendere(fasseAn({ ...aktuell.current, bezahlt_von: p }, 'bezahlt_von'))}
              />
              <div class="erfassen-teilung" {...feldKlasse(f, 'teilung')}>
                <TeilungWahl
                  namen={namen}
                  betrag_cent={betragAbs}
                  teilung={{ teil_art: f.teil_art, teil_a: f.teil_a, teil_b: f.teil_b }}
                  anteile={anteile}
                  data-tour={ANKER.teilung}
                  onWahl={(t) => aendere(fasseAn({ ...aktuell.current, ...t }, 'teilung'))}
                />
                {fehler['teilung'] ? <p class="feld-fehler" role="alert">{fehler['teilung']}</p> : null}
              </div>
            </>
          )}

          <div class="erfassen-zahlungsart" {...feldKlasse(f, 'zahlungsart')}>
            <ZahlungsartWahl
              arten={zahlungsartListe}
              gewaehlt={f.zahlungsart_id}
              data-tour={ANKER.zahlungsart}
              onWahl={(id) => aendere(fasseAn({ ...aktuell.current, zahlungsart_id: id }, 'zahlungsart'))}
            />
            {fehler['zahlungsart_id'] ? <p class="feld-fehler" role="alert">{fehler['zahlungsart_id']}</p> : null}
          </div>

          {haendlerFeld}

          <button
            type="button"
            class="erfassen-mehr"
            aria-expanded={mehrOffen ? 'true' : 'false'}
            onClick={() => {
              mehrVonHand.current = !mehrOffen;
              setzeMehrOffen(!mehrOffen);
            }}
          >
            <span>
              Mehr Angaben
              <span class="nebentext erfassen-mehr-zusatz">Notiz, Anlass, Gutschrift</span>
            </span>
            <Symbol name="aufklappen" groesse={18} />
          </button>
          {mehrOffen ? (
            <div class="erfassen-mehr-inhalt" ref={mehrInhalt}>
              <label class="feld" {...feldKlasse(f, 'notiz')}>
                <span class="feld-titel">Notiz</span>
                <input
                  class="feld-eingabe"
                  type="text"
                  placeholder="Zum Beispiel: für wen oder wofür"
                  enterKeyHint="done"
                  maxLength={200}
                  value={f.notiz}
                  onFocus={() => fokussiere('notiz')}
                  onBlur={() => {
                    setzeFokus((x) => (x === 'notiz' ? null : x));
                    pruefeStichwort();
                  }}
                  onInput={(e) => aendere(fasseAn({ ...aktuell.current, notiz: e.currentTarget.value }, 'notiz'))}
                />
                {fehler['notiz'] ? <span class="feld-fehler" role="alert">{fehler['notiz']}</span> : null}
              </label>
              <label class="feld" {...feldKlasse(f, 'anlass')}>
                <span class="feld-titel">Anlass (z. B. Urlaub, Weihnachten)</span>
                <input
                  class="feld-eingabe"
                  type="text"
                  enterKeyHint="done"
                  maxLength={40}
                  value={f.anlass}
                  onFocus={() => fokussiere('anlass')}
                  onBlur={() => setzeFokus((x) => (x === 'anlass' ? null : x))}
                  onInput={(e) => aendere(fasseAn({ ...aktuell.current, anlass: e.currentTarget.value }, 'anlass'))}
                />
                {fehler['anlass'] ? <span class="feld-fehler" role="alert">{fehler['anlass']}</span> : null}
              </label>
              {gesperrt ? null : (
                <button
                  type="button"
                  class="schalter"
                  role="switch"
                  aria-checked={f.gutschrift ? 'true' : 'false'}
                  onClick={() => aendere(fasseAn({ ...aktuell.current, gutschrift: !aktuell.current.gutschrift }, 'betrag'))}
                >
                  <span class="schalter-name">
                    Gutschrift oder Rückgabe
                    <span class="nebentext erfassen-schalter-zusatz">Der Betrag zählt dann mit Minus.</span>
                  </span>
                  <span class="schalter-bahn" aria-hidden="true">
                    <span class="schalter-knopf" />
                  </span>
                </button>
              )}
            </div>
          ) : null}

          {props.unten}
        </div>
      </Blatt>

      <DuplikatBlatt
        offen={duplikat !== null}
        vorhanden={duplikat}
        neu={{ haendler: f.haendler, betrag_cent: betragCent(f), datum: f.datum }}
        kategorien={kategorien}
        namen={namen}
        heute={h}
        onNichtSpeichern={() => setzeDuplikat(null)}
        onTrotzdem={() => {
          setzeDuplikat(null);
          aendere((alt) => ({ ...alt, kein_duplikat: true }));
          void speichere(false, false);
        }}
      />

      <Blatt offen={verwerfen} titel="Eingaben verwerfen?" onSchliessen={() => setzeVerwerfen(false)}>
        <p>Betrag und Foto gehen verloren.</p>
        <div class="duplikat-knoepfe">
          <Knopf art="haupt" breit onClick={() => setzeVerwerfen(false)}>
            Weiter bearbeiten
          </Knopf>
          <Knopf
            art="gefahr"
            breit
            onClick={() => {
              setzeVerwerfen(false);
              loescheEntwurf();
              props.onAbbrechen();
            }}
          >
            Verwerfen
          </Knopf>
        </div>
      </Blatt>
    </>
  );
}
