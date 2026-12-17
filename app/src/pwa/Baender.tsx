/**
 * Bänder unter dem Titel (Teil 3, „Überall gleich“; Texte aus 3.8). Welle 3, Agent 3E; eingebunden in Welle 4.
 *
 * - Vorführung: ersetzt alle anderen Bänder (in der Vorführung gibt es weder „Kein Netz“ noch „wird gesendet“).
 * - Kein Netz: solange das Gerät offline ist oder der letzte Aufruf am Netz scheiterte.
 * - Wartet: solange etwas wartet und Netz da ist.
 * - Nicht gesendet: Aktionen im Zustand `fehler`, führt zu „Mehr → Nicht gesendet“.
 * - Anmelden: Sitzung abgelaufen und still nicht erneuerbar.
 * - Neue Version: der Service Worker hat eine neue Fassung bereit; „Jetzt laden“ lädt nur auf Wunsch.
 */
import { useEffect } from 'preact/hooks';
import './pwa.css';
import type { WarteAktion } from '../daten/quelle';
import { geheZu } from '../router';
import { melde } from '../tipps/index';
import { Band, type BandArt } from '../ui/Band';
import { anmeldungNoetig, netz, quellenArt, wartende } from '../zustand/index';
import { beendeVorfuehrung } from '../zustand/quelle';
import { geraetOnline, ladeNeueVersion, neueVersionBereit } from './registrierung';

export interface BandDaten {
  /** Schlüssel für Liste und Tests. */
  id: 'vorfuehrung' | 'offline' | 'wartet' | 'nicht_gesendet' | 'anmelden' | 'version';
  art: BandArt;
  text: string;
  aktion?: { text: string; onClick: () => void };
}

export interface BandLage {
  vorfuehrung: boolean;
  online: boolean;
  wartende: readonly Pick<WarteAktion, 'aktion' | 'zustand'>[];
  anmeldungNoetig: boolean;
  neueVersion: boolean;
}

export const BAND_TEXT = {
  vorfuehrung: 'Vorführung mit erfundenen Daten. Eure echten Einträge bleiben unberührt.',
  offline: 'Kein Netz. Deine Einträge bleiben am Handy und werden später gesendet.',
  version: 'Neue Version.',
} as const;

function istEintrag(w: Pick<WarteAktion, 'aktion'>): boolean {
  return w.aktion.startsWith('eintrag_') || w.aktion === 'beleg_auslesen';
}

/** „2 Einträge werden noch gesendet.“ – bei anderen Änderungen „Änderungen“. */
export function wartetText(liste: readonly Pick<WarteAktion, 'aktion'>[]): string {
  const n = liste.length;
  const eintraege = liste.every(istEintrag);
  if (n === 1) return eintraege ? 'Ein Eintrag wird noch gesendet.' : 'Eine Änderung wird noch gesendet.';
  return eintraege ? `${n} Einträge werden noch gesendet.` : `${n} Änderungen werden noch gesendet.`;
}

export function nichtGesendetText(n: number): string {
  return n === 1 ? 'Eine Änderung wurde nicht gesendet.' : `${n} Änderungen wurden nicht gesendet.`;
}

export function anmeldenText(n: number): string {
  if (n === 0) return 'Bitte melde dich neu an.';
  return n === 1 ? 'Bitte melde dich neu an. Dein Eintrag ist gesichert.' : `Bitte melde dich neu an. Deine ${n} Einträge sind gesichert.`;
}

/** Welche Bänder gerade gelten, in der Reihenfolge von oben nach unten. */
export function welcheBaender(lage: BandLage, handlungen: {
  beende: () => void;
  zuNichtGesendet: () => void;
  zuAnmelden: () => void;
  ladeNeu: () => void;
}): BandDaten[] {
  const liste: BandDaten[] = [];
  if (lage.neueVersion) liste.push({ id: 'version', art: 'version', text: BAND_TEXT.version, aktion: { text: 'Jetzt laden', onClick: handlungen.ladeNeu } });
  if (lage.vorfuehrung) {
    liste.unshift({ id: 'vorfuehrung', art: 'vorfuehrung', text: BAND_TEXT.vorfuehrung, aktion: { text: 'Beenden', onClick: handlungen.beende } });
    return liste;
  }
  const offen = lage.wartende.filter((w) => w.zustand !== 'fehler');
  const fehler = lage.wartende.length - offen.length;
  if (lage.anmeldungNoetig) {
    liste.push({ id: 'anmelden', art: 'wartet', text: anmeldenText(offen.length), aktion: { text: 'Anmelden', onClick: handlungen.zuAnmelden } });
  }
  if (!lage.online) liste.push({ id: 'offline', art: 'offline', text: BAND_TEXT.offline });
  else if (offen.length > 0 && !lage.anmeldungNoetig) liste.push({ id: 'wartet', art: 'wartet', text: wartetText(offen) });
  if (fehler > 0) {
    liste.push({ id: 'nicht_gesendet', art: 'wartet', text: nichtGesendetText(fehler), aktion: { text: 'Ansehen', onClick: handlungen.zuNichtGesendet } });
  }
  return liste;
}

/**
 * Die Bänder der App; liest Zustand, Netz und Service Worker selbst.
 * `ohneVorfuehrung`: Die Tour zeigt ihr eigenes Vorführ-Band (mit „Überspringen“); dann hier keines, damit es nur
 * ein Vorführ-Band gibt. Die übrigen Bänder fallen in der Vorführung ohnehin weg.
 */
export function Baender({ ohneVorfuehrung = false }: { ohneVorfuehrung?: boolean } = {}) {
  const lage: BandLage = {
    vorfuehrung: quellenArt.value === 'vorfuehrung',
    online: geraetOnline.value && netz.value === 'online',
    wartende: wartende.value,
    anmeldungNoetig: anmeldungNoetig.value,
    neueVersion: neueVersionBereit.value,
  };
  const liste = welcheBaender(lage, {
    beende: () => void beendeVorfuehrung(),
    zuNichtGesendet: () => geheZu('/mehr/:unterseite', { unterseite: 'nicht-gesendet' }),
    zuAnmelden: () => geheZu('/anmelden'),
    ladeNeu: () => void ladeNeueVersion(),
  });
  if (ohneVorfuehrung) {
    const i = liste.findIndex((b) => b.id === 'vorfuehrung');
    if (i >= 0) liste.splice(i, 1);
  }
  const offline = liste.some((b) => b.id === 'offline');
  useEffect(() => {
    if (offline) melde('offline_band');
  }, [offline]);
  if (liste.length === 0) return null;
  return (
    <div class="baender">
      {liste.map((b) => (
        <Band key={b.id} art={b.art} text={b.text} aktion={b.aktion} />
      ))}
    </div>
  );
}
