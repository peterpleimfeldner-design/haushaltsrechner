/**
 * Theme und Modus anwenden (Teil 3, 3.3): `data-thema` und `data-modus` am `<html>`, Meta-Tag
 * `theme-color` (= `--grund`), Bewegung über `bewegung/`. Den ersten Stand vor dem Zeichnen setzt
 * `public/thema-start.js`; dieses Modul übernimmt danach und folgt Handy und Einstellungen.
 */
import { starteBewegung, uebergang, wendeBewegungAn } from '../bewegung/index';
import { aendereEinstellungen, beobachteEinstellungen, leseEinstellungen } from '../einstellungen/index';
import type { Einstellungen, Modus, ThemaId } from '../einstellungen/typen';

const ABFRAGE_DUNKEL = '(prefers-color-scheme: dark)';

/** Name und Idee je Theme für „Mehr → Darstellung“ und die `ThemaVorschau` (Teil 3, 3.2). */
export const THEMA_INFO: Record<ThemaId, { name: string; satz: string }> = {
  enzian: { name: 'Enzian und Marille', satz: 'Kühles, helles Papier, klares Enzianblau, reife Marille.' },
  petrol: { name: 'Petrol und Honig', satz: 'Das Kassabuch am Küchentisch: mattes Papier, dunkles Petrol, Honiggelb.' },
  schiefer: { name: 'Schiefer und Kupfer', satz: 'Die leise Fassung: Schiefergrau, Blaugrau und Kupfer, breite Ziffern.' },
  kobalt: { name: 'Kobalt und Zinnober', satz: 'Höchster Kontrast, gut lesbar in der Sonne: reines Weiß oder echtes Schwarz, Kobaltblau und Zinnober.' },
};

/** Satz, wenn die Schrift eines Themes ohne Netz noch fehlt (Teil 3, 3.4; in der App heißt es „Aussehen“). */
export const SCHRIFT_FEHLT_TEXT = 'Die Schrift für dieses Aussehen wird geladen, sobald du Netz hast.';

/** Schriften je Theme als Angabe für `document.fonts.load` (Familien aus `stil/schriften.css`). */
const SCHRIFTEN: Record<ThemaId, string[]> = {
  enzian: ['600 1em "HR Bricolage"', '400 1em "HR Atkinson"'],
  petrol: ['600 1em "HR Fraunces"', '400 1em "HR Source Sans"'],
  schiefer: ['600 1em "HR Archivo Breit"', '400 1em "HR Archivo"'],
  kobalt: ['800 1em "HR Atkinson Zahl"', '400 1em "HR Atkinson"'],
};

function medium(abfrage: string): MediaQueryList | null {
  return typeof matchMedia === 'function' ? matchMedia(abfrage) : null;
}

/** Wirksamer Modus nach Auflösung von `system`. Ohne `matchMedia` gilt hell. */
export function wirksamerModus(modus: Modus): 'hell' | 'dunkel' {
  if (modus !== 'system') return modus;
  return medium(ABFRAGE_DUNKEL)?.matches ? 'dunkel' : 'hell';
}

function setzeThemeColor(): void {
  const wert = getComputedStyle(document.documentElement).getPropertyValue('--grund').trim();
  if (!wert) return;
  let meta = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  meta.content = wert;
}

/** Zuhörer für „Wie das Handy“; es gibt höchstens einen. */
let handyZuhoerer: { mq: MediaQueryList; fn: () => void } | null = null;

function loeseHandyZuhoerer(): void {
  if (!handyZuhoerer) return;
  handyZuhoerer.mq.removeEventListener?.('change', handyZuhoerer.fn);
  handyZuhoerer = null;
}

function setzeAttribute(thema: ThemaId, modus: Modus): void {
  const html = document.documentElement;
  html.setAttribute('data-thema', thema);
  html.setAttribute('data-modus', wirksamerModus(modus));
  setzeThemeColor();
}

/** Setzt Theme und Modus. „Wie das Handy“ folgt danach Änderungen von `prefers-color-scheme`. */
export function wendeThemaAn(thema: ThemaId, modus: Modus): void {
  if (typeof document === 'undefined') return;
  loeseHandyZuhoerer();
  setzeAttribute(thema, modus);
  if (modus !== 'system') return;
  const mq = medium(ABFRAGE_DUNKEL);
  if (!mq?.addEventListener) return;
  const fn = (): void => setzeAttribute(thema, 'system');
  mq.addEventListener('change', fn);
  handyZuhoerer = { mq, fn };
}

function wende(einstellungen: Einstellungen): void {
  wendeThemaAn(einstellungen.thema, einstellungen.modus);
  wendeBewegungAn();
}

/**
 * Beim Start der App einmal aufrufen: wendet Theme, Modus und Bewegung aus den Einstellungen an und
 * folgt danach Handy, Einstellungen und anderen Tabs. Liefert eine Funktion zum Beenden.
 */
export function starteThema(): () => void {
  wende(leseEinstellungen());
  const stoppBewegung = starteBewegung();
  const stoppEinstellungen = beobachteEinstellungen(wende);
  return () => {
    stoppEinstellungen();
    stoppBewegung();
    loeseHandyZuhoerer();
  };
}

/**
 * Wahl unter „Mehr → Darstellung“ und in der Galerie: schreibt die Einstellungen dieses Geräts und
 * wechselt mit Überblenden (M4). Liefert die neuen Einstellungen, sobald der Wechsel sichtbar ist.
 */
export async function setzeAussehen(
  teil: Partial<Pick<Einstellungen, 'thema' | 'modus' | 'bewegung_reduzieren'>>,
): Promise<Einstellungen> {
  let neu: Einstellungen | null = null;
  await uebergang(() => {
    neu = aendereEinstellungen((alt) => ({ ...alt, ...teil }));
    // Beobachter (starteThema) wenden schon an; das hier gilt auch ohne gestartetes Thema.
    wende(neu);
  });
  return neu ?? leseEinstellungen();
}

/**
 * Lädt die Schriften eines Themes. Falsch, wenn sie fehlen (z. B. ohne Netz und noch nicht im
 * Vorrat); dann zeigt die App das Theme mit der Systemschrift und `SCHRIFT_FEHLT_TEXT`.
 */
export async function ladeSchriften(thema: ThemaId): Promise<boolean> {
  if (typeof document === 'undefined' || !('fonts' in document)) return true;
  try {
    const geladen = await Promise.all(SCHRIFTEN[thema].map((s) => document.fonts.load(s)));
    return geladen.every((liste) => liste.length > 0);
  } catch {
    return false;
  }
}
