/**
 * Ansicht „Liste“ (Teil 3, B6): die gefilterten Einträge nach Datum absteigend, mit Monatssummen,
 * oben „214 Einträge, 3.912,40 €“. Antippen öffnet den Eintrag (B3a). Welle 3, Agent 3F.
 */
import type { Bestand } from '@haushalt/shared/bestand';
import { wendeFilterAn } from '@haushalt/shared/filter';
import { zeigeBetrag } from '@haushalt/shared/geld';
import type { Eintrag, Filter, Zeitraum } from '@haushalt/shared/typen';
import { useMemo } from 'preact/hooks';
import { Zeile } from '../../../ui/Zeile';
import type { AnsichtProps } from '../vertrag';
import { LeerAnsicht, MONATE, eintraegeText, zeitraumVon } from './gemeinsam';

const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;

/** „Mo 30.11.“ */
export function kurzDatum(datum: string): string {
  const [j, m, t] = datum.split('-').map(Number) as [number, number, number];
  const tag = WOCHENTAGE[new Date(Date.UTC(j, m - 1, t)).getUTCDay()] ?? '';
  return `${tag} ${String(t).padStart(2, '0')}.${String(m).padStart(2, '0')}.`;
}

/** Ausgewählte Einträge (ohne gelöschte), jüngste zuerst. */
export function gefilterteEintraege(eintraege: readonly Eintrag[], filter: Filter, heute: string, zeitraum: Zeitraum): Eintrag[] {
  const liste = wendeFilterAn(eintraege, { ...filter, geloeschte_zeigen: false }, heute, zeitraum);
  return liste.sort((a, b) =>
    a.datum !== b.datum ? (a.datum < b.datum ? 1 : -1) : a.erfasst_am < b.erfasst_am ? 1 : a.erfasst_am > b.erfasst_am ? -1 : 0,
  );
}

interface Monat {
  schluessel: string;
  name: string;
  summe_cent: number;
  eintraege: Eintrag[];
}

function nachMonaten(liste: readonly Eintrag[]): Monat[] {
  const monate: Monat[] = [];
  for (const e of liste) {
    const schluessel = e.datum.slice(0, 7);
    let m = monate[monate.length - 1];
    if (!m || m.schluessel !== schluessel) {
      const nr = Number(schluessel.slice(5, 7));
      m = { schluessel, name: `${MONATE[nr - 1] ?? ''} ${schluessel.slice(0, 4)}`, summe_cent: 0, eintraege: [] };
      monate.push(m);
    }
    m.summe_cent += e.betrag_cent;
    m.eintraege.push(e);
  }
  return monate;
}

/** Die Liste selbst; auch eingebettet in Einzelkategorie und Verlauf („Einträge ansehen“). */
export function EintragsListe({
  eintraege,
  bestand,
  oeffneEintrag,
}: {
  eintraege: readonly Eintrag[];
  bestand: Bestand;
  oeffneEintrag: (id: string) => void;
}) {
  const summe = eintraege.reduce((s, e) => s + e.betrag_cent, 0);
  const kategorien = new Map(bestand.kategorien.map((k) => [k.id, k]));
  const zahlungsarten = new Map(bestand.zahlungsarten.map((z) => [z.id, z]));
  return (
    <div class="ansicht-liste">
      <p class="ansicht-liste-kopf">
        <span>{eintraegeText(eintraege.length)}</span>
        <span class="ansicht-betrag">{zeigeBetrag(summe)}</span>
      </p>
      {nachMonaten(eintraege).map((m) => (
        <section key={m.schluessel} class="ansicht-monat" aria-label={m.name}>
          <h3 class="ansicht-monat-kopf">
            <span>{m.name}</span>
            <span class="ansicht-betrag">{zeigeBetrag(m.summe_cent)}</span>
          </h3>
          <ul class="liste">
            {m.eintraege.map((e) => {
              const k = kategorien.get(e.kategorie_id);
              const za = e.zahlungsart_id !== 'konto' ? zahlungsarten.get(e.zahlungsart_id) : undefined;
              return (
                <Zeile
                  key={e.id}
                  symbol={k?.symbol ?? 'punkt'}
                  haendler={e.haendler.trim() || k?.name || 'Ohne Händler'}
                  datum={kurzDatum(e.datum)}
                  bezahlt_von_name={bestand.namen[e.bezahlt_von]}
                  betrag_cent={e.betrag_cent}
                  anteile={{ a: e.anteil_a_cent, b: e.anteil_b_cent }}
                  namen={bestand.namen}
                  status={e.abrechnung_id ? 'abgerechnet' : 'offen'}
                  zahlungsart={za ? { name: za.name, symbol: za.symbol } : undefined}
                  onClick={() => oeffneEintrag(e.id)}
                />
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function Liste(p: AnsichtProps) {
  const liste = useMemo(() => gefilterteEintraege(p.eintraege, p.filter, p.heute, zeitraumVon(p)), [p.eintraege, p.filter, p.heute]);
  if (liste.length === 0) return <LeerAnsicht filter={p.filter} setzeFilter={p.setzeFilter} />;
  return <EintragsListe eintraege={liste} bestand={p.bestand} oeffneEintrag={p.oeffneEintrag} />;
}
