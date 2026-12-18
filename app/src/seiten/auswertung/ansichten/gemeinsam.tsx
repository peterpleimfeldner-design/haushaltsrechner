/**
 * Gemeinsame Hilfen der Ansichten (Teil 3, B6). Welle 3, Agent 3F.
 * Rechnen nur über `shared/src/statistik.ts` und `filter.ts`; hier stehen Namen, Texte und kleine Bausteine.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { fruehestesDatum, istLeer, leererFilter, loeseZeitraum, type Schritt } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Gruppe, Kreuztabelle } from '@haushalt/shared/statistik';
import type { Filter, Zeitraum } from '@haushalt/shared/typen';
import type { ComponentChildren } from 'preact';
import { DiagrammRahmen } from '../../../ui/DiagrammRahmen';
import { Leer } from '../../../ui/Leer';
import { FARBE_UEBRIGE, kategorieFarben, zahlungsartFarben } from '../../../ui/kategorieFarben';
import { Rangbalken, type RangZeile } from '../../../ui/Rangbalken';
import type { AnsichtProps } from '../vertrag';
import './ansichten.css';

export const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'] as const;
export const MONATE_KURZ = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'] as const;

/** Name eines Zeitschritts aus seinem Schlüssel (`2026-09`, `2026-Q3`, `2026`). */
export function schrittName(schluessel: string): { name: string; langname: string } {
  const q = /^(\d{4})-Q([1-4])$/.exec(schluessel);
  if (q) return { name: `Q${q[2]}`, langname: `${q[2]}. Quartal ${q[1]}` };
  const m = /^(\d{4})-(\d{2})$/.exec(schluessel);
  if (m) {
    const i = Number(m[2]) - 1;
    return { name: MONATE_KURZ[i] ?? m[2] ?? '', langname: `${MONATE[i] ?? m[2]} ${m[1]}` };
  }
  return { name: schluessel, langname: schluessel };
}

/** Der aufgelöste Zeitraum des Filters, wie `statistik.ts` ihn bildet. */
export function zeitraumVon(p: Pick<AnsichtProps, 'eintraege' | 'filter' | 'heute'>): Zeitraum {
  return loeseZeitraum(p.filter.zeitraum, p.heute, fruehestesDatum(p.eintraege));
}

/** Vorschlag für die Einteilung nach Länge des Zeitraums. */
export function passenderSchritt(monate: number, grenzeMonat: number): Schritt {
  if (monate <= grenzeMonat) return 'monat';
  return monate <= 36 ? 'quartal' : 'jahr';
}

export const SCHRITT_MEHRZAHL: Record<Schritt, string> = { monat: 'Monate', quartal: 'Quartale', jahr: 'Jahre' };
export const SCHRITT_EINZAHL: Record<Schritt, string> = { monat: 'Monat', quartal: 'Quartal', jahr: 'Jahr' };

/** Anzeigename einer Gruppe aus `rangliste` oder `kreuztabelle`. */
export function gruppenName(gruppe: Gruppe, schluessel: string, bestand: Bestand): string {
  switch (gruppe) {
    case 'kategorie':
      return bestand.kategorien.find((k) => k.id === schluessel)?.name ?? schluessel;
    case 'zahlungsart':
      return bestand.zahlungsarten.find((z) => z.id === schluessel)?.name ?? schluessel;
    case 'haendler':
      return schluessel === '' ? 'Ohne Händler' : schluessel;
    case 'anlass':
      return schluessel === '' ? 'Ohne Anlass' : schluessel;
    case 'person_bezahlt':
      return schluessel === 'A' ? bestand.namen.A : schluessel === 'B' ? bestand.namen.B : schluessel;
  }
}

/** Feste Farbe einer Gruppe (Kategorie, Zahlungsart); andere Gruppen haben keine eigene Farbe. */
export function gruppenFarbe(gruppe: Gruppe, bestand: Bestand): ((schluessel: string) => string) | undefined {
  if (gruppe === 'kategorie') return kategorieFarben(bestand.kategorien);
  if (gruppe === 'zahlungsart') return zahlungsartFarben(bestand.zahlungsarten);
  return undefined;
}

/** Farbige Teile einer Säule aus einer Kreuztabelle nach Kategorie: die größten, dann „Übrige“. */
export function saeulenTeile(
  t: Kreuztabelle,
  schluessel: string,
  farbe: (id: string) => string,
): { schluessel: string; farbe: string; wert_cent: number }[] {
  const i = t.spalten.findIndex((s) => s.schluessel === schluessel);
  if (i < 0) return [];
  const teile = t.zeilen.map((z) => ({ schluessel: z.gruppe, farbe: farbe(z.gruppe), wert_cent: z.werte_cent[i] ?? 0 }));
  if (t.uebrige) teile.push({ schluessel: 'uebrige', farbe: FARBE_UEBRIGE, wert_cent: t.uebrige.werte_cent[i] ?? 0 });
  return teile;
}

/** Legende zu `saeulenTeile`. */
export function saeulenLegende(t: Kreuztabelle, name: (id: string) => string, farbe: (id: string) => string): { name: string; farbe: string }[] {
  const liste = t.zeilen.map((z) => ({ name: name(z.gruppe), farbe: farbe(z.gruppe) }));
  if (t.uebrige) liste.push({ name: 'Übrige', farbe: FARBE_UEBRIGE });
  return liste;
}

/** Filter mit einem zusätzlichen Kriterium (Antippen einer Gruppe). */
export function filterMit(filter: Filter, gruppe: Gruppe, schluessel: string): Filter {
  switch (gruppe) {
    case 'kategorie':
      return { ...filter, kategorien: [schluessel] };
    case 'zahlungsart':
      return { ...filter, zahlungsarten: [schluessel] };
    case 'haendler':
      return { ...filter, haendler: [schluessel] };
    case 'anlass':
      return { ...filter, anlaesse: [schluessel] };
    case 'person_bezahlt':
      return { ...filter, bezahlt_von: schluessel === 'B' ? 'B' : 'A' };
  }
}

export const LEER_SATZ = 'Zu diesem Zeitraum und Filter gibt es keine Einträge.';

/** Zustand „leer“ (B6): Satz und, wenn ein Kriterium aktiv ist, „Filter zurücksetzen“. */
export function LeerAnsicht({ filter, setzeFilter }: Pick<AnsichtProps, 'filter' | 'setzeFilter'>) {
  return (
    <Leer
      symbol="auswertung"
      satz={LEER_SATZ}
      knopf={istLeer(filter) ? undefined : { text: 'Filter zurücksetzen', onClick: () => setzeFilter(leererFilter(filter.zeitraum)) }}
    />
  );
}

/** „1 Eintrag“ / „276 Einträge“. */
export function eintraegeText(n: number): string {
  return n === 1 ? '1 Eintrag' : `${n.toLocaleString('de-AT')} Einträge`;
}

/** Differenz als Text mit Vorzeichen; `null` = kein Vergleich. */
export function differenzText(cent: number | null): string {
  if (cent === null) return '–';
  if (cent === 0) return 'gleich';
  return `${cent > 0 ? '+' : '−'}${zeigeBetrag(Math.abs(cent))}`;
}

export interface RangTabellenZeile extends RangZeile {
  /** Wert der Vorperiode; nur für die Tabelle. */
  vorperiode_cent?: number | null;
}

/** Rangbalken samt gleichwertiger Tabelle (Umschalter „Als Tabelle“). */
export function RangMitTabelle({
  titel,
  spalte,
  zeilen,
  mitVergleich = false,
}: {
  titel: string;
  spalte: string;
  zeilen: readonly RangTabellenZeile[];
  mitVergleich?: boolean;
}) {
  const tabelle = (
    <table class="tabelle">
      <caption>{titel}</caption>
      <thead>
        <tr>
          <th scope="col">{spalte}</th>
          <th scope="col">Betrag</th>
          {mitVergleich ? <th scope="col">Zum Zeitraum davor</th> : null}
        </tr>
      </thead>
      <tbody>
        {zeilen.map((z) => (
          <tr key={z.schluessel}>
            <th scope="row">{z.name}</th>
            <td>{zeigeBetrag(z.betrag_cent)}</td>
            {mitVergleich ? <td>{differenzText(z.vergleich_cent ?? null)}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return <DiagrammRahmen titel={titel} grafik={<Rangbalken titel={titel} zeilen={zeilen} />} tabelle={tabelle} />;
}

/** Abschnitt einer Ansicht mit Zwischentitel. */
export function Abschnitt({ titel, children }: { titel?: string; children: ComponentChildren }) {
  return (
    <section class="ansicht-abschnitt">
      {titel ? <h2 class="ansicht-titel">{titel}</h2> : null}
      {children}
    </section>
  );
}
