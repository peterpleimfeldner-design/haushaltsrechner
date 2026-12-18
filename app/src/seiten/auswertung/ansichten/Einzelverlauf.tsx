/**
 * Einzelkategorie im Zeitverlauf (Teil 3, B6), auch für einen Händler, eine Zahlungsart oder einen
 * Anlass: 12 Monate bis zum Ende des Zeitraums (höchstens bis heute) mit Vorjahr und Mittel über
 * 3 Monate, Durchschnitt je Monat, größter Monat, auf Wunsch die größten Händler, „Einträge ansehen“.
 * Welle 3, Agent 3F.
 */
import { zeigeBetrag } from '@haushalt/shared/geld';
import { kennzahlen, rangliste, verlauf } from '@haushalt/shared/statistik';
import { letzterTagImMonat } from '@haushalt/shared/datum';
import type { Filter } from '@haushalt/shared/typen';
import { useMemo, useState } from 'preact/hooks';
import { Balkendiagramm } from '../../../ui/Balkendiagramm';
import { Symbol } from '../../../ui/Symbol';
import { Vergleichszeile } from '../../../ui/Vergleichszeile';
import type { AnsichtProps } from '../vertrag';
import { Abschnitt, RangMitTabelle, gruppenName, schrittName, zeitraumVon } from './gemeinsam';
import { EintragsListe, gefilterteEintraege } from './Liste';

const zwei = (n: number) => String(n).padStart(2, '0');

/** Die 12 Monate bis zum letzten Monat des Zeitraums, höchstens bis zum laufenden Monat. */
export function zwoelfMonate(p: Pick<AnsichtProps, 'eintraege' | 'filter' | 'heute'>): { von: string; bis: string } {
  const z = zeitraumVon(p);
  const ende = z.bis < p.heute ? z.bis : p.heute;
  const jahr = Number(ende.slice(0, 4));
  const monat = Number(ende.slice(5, 7));
  const index = jahr * 12 + monat - 1 - 11;
  const von = `${Math.floor(index / 12)}-${zwei((index % 12) + 1)}-01`;
  return { von, bis: `${jahr}-${zwei(monat)}-${zwei(letzterTagImMonat(jahr, monat))}` };
}

export interface EinzelverlaufProps {
  ansicht: AnsichtProps;
  titel: string;
  /** Der Filter mit dem Kriterium dieser Kategorie bzw. dieses Händlers (Zeitraum wie gewählt). */
  filter: Filter;
  /** Text des Zurück-Knopfs, z. B. „Zurück zu Kategorien“. */
  zurueck: string;
  onZurueck: () => void;
  mitHaendlern?: boolean;
  /** Farbe der Säulen, z. B. die Farbe der Kategorie. */
  farbe?: string;
}

export function Einzelverlauf({ ansicht, titel, filter, zurueck, onZurueck, mitHaendlern = false, farbe }: EinzelverlaufProps) {
  const { eintraege, heute, bestand } = ansicht;
  const [gewaehlt, setzeGewaehlt] = useState<string | undefined>(undefined);
  const [listeOffen, setzeListeOffen] = useState(false);

  const daten = useMemo(() => {
    const bereich = zwoelfMonate({ eintraege, filter, heute });
    const f12: Filter = { ...filter, zeitraum: { art: 'bereich', ...bereich } };
    const monate = verlauf(eintraege, f12, heute, 'monat');
    let groesster = monate[0];
    for (const m of monate) if (groesster && m.summe_cent > groesster.summe_cent) groesster = m;
    return {
      bereich,
      monate,
      groesster,
      schnitt: kennzahlen(eintraege, f12, heute).durchschnitt_je_monat_cent,
      haendler: mitHaendlern ? rangliste(eintraege, filter, heute, 'haendler', 5) : [],
    };
  }, [eintraege, filter, heute, mitHaendlern]);

  const monat = daten.monate.find((m) => m.schluessel === gewaehlt);
  const listenZeitraum = monat ? { von: monat.von, bis: monat.bis } : zeitraumVon({ eintraege, filter, heute });
  const liste = useMemo(() => gefilterteEintraege(eintraege, filter, heute, listenZeitraum), [eintraege, filter, heute, listenZeitraum.von, listenZeitraum.bis]);
  const vonName = schrittName(daten.bereich.von.slice(0, 7)).langname;
  const bisName = schrittName(daten.bereich.bis.slice(0, 7)).langname;
  const mitVorjahr = daten.monate.some((m) => m.vorjahr_summe_cent !== null);

  return (
    <div class="ansicht ansicht-einzel" data-ansicht="einzel">
      <button type="button" class="textknopf ansicht-zurueck" onClick={onZurueck}>
        <Symbol name="zurueck" groesse={18} />
        {zurueck}
      </button>
      <h2 class="ansicht-gross">{titel}</h2>
      <p class="ansicht-neben">
        12 Monate, {vonName} bis {bisName}
      </p>
      <dl class="ansicht-zahlen">
        <div>
          <dt>im Schnitt je Monat</dt>
          <dd class="ansicht-betrag">{zeigeBetrag(daten.schnitt)}</dd>
        </div>
        {daten.groesster && daten.groesster.summe_cent > 0 ? (
          <div>
            <dt>größter Monat: {schrittName(daten.groesster.schluessel).langname}</dt>
            <dd class="ansicht-betrag">{zeigeBetrag(daten.groesster.summe_cent)}</dd>
          </div>
        ) : null}
      </dl>
      <Balkendiagramm
        titel={`${titel} je Monat`}
        schritte={daten.monate.map((m) => ({
          schluessel: m.schluessel,
          ...schrittName(m.schluessel),
          wert_cent: m.summe_cent,
          vorjahr_cent: m.vorjahr_summe_cent,
        }))}
        mitVorjahr={mitVorjahr}
        farbe={farbe}
        linien={[{ art: 'mittel', name: 'Mittel aus 3 Monaten', werte_cent: daten.monate.map((m) => m.gleitend_cent) }]}
        gewaehlt={gewaehlt}
        onWahl={(s) => {
          setzeGewaehlt(s === gewaehlt ? undefined : s);
          setzeListeOffen(false);
        }}
      />
      {monat ? (
        <div class="ansicht-auswahl" aria-live="polite">
          <p class="ansicht-auswahl-kopf">
            {schrittName(monat.schluessel).langname}: <span class="ansicht-betrag">{zeigeBetrag(monat.summe_cent)}</span>
          </p>
          <Vergleichszeile
            veraenderung_cent={monat.vorjahr_summe_cent === null ? null : monat.summe_cent - monat.vorjahr_summe_cent}
            veraenderung_promille={null}
            bezug={`im ${schrittName(`${Number(monat.schluessel.slice(0, 4)) - 1}${monat.schluessel.slice(4)}`).langname}`}
          />
        </div>
      ) : null}
      <button type="button" class="textknopf" aria-expanded={listeOffen ? 'true' : 'false'} onClick={() => setzeListeOffen(!listeOffen)}>
        {listeOffen ? 'Einträge ausblenden' : `Einträge ansehen (${liste.length})`}
      </button>
      {listeOffen ? <EintragsListe eintraege={liste} bestand={bestand} oeffneEintrag={ansicht.oeffneEintrag} /> : null}
      {mitHaendlern && daten.haendler.length > 0 ? (
        <Abschnitt>
          <RangMitTabelle
            titel="Größte Händler"
            spalte="Händler"
            zeilen={daten.haendler.map((h) => ({
              schluessel: h.gruppe,
              name: gruppenName('haendler', h.gruppe, bestand),
              betrag_cent: h.summe_cent,
            }))}
          />
        </Abschnitt>
      ) : null}
    </div>
  );
}
