/**
 * B2 Erfassen (`#/erfassen`): Blatt über volle Höhe. Legt neue Einträge an (`basis_version: null`).
 * Nach dem Speichern: Häkchen (M1), Blatt schließt, Hinweis „Gespeichert. Rückgängig“.
 *
 * Abfrage im Hash (Zusammenbau Welle 4):
 * - `?betrag=<Cent>&datum=<JJJJ-MM-TT>&quelle=nachtrag&zurueck=pruefen` (Prüfen → Nachtragen): Betrag, Datum und
 *   `quelle = nachtrag` sind gesetzt; „Speichern und nächster“ führt zurück zu Prüfen.
 * - `?von=pruefen` zeigt ebenfalls „Speichern und nächster“; `?zurueck=/pfad` bestimmt das Ziel nach dem Schließen.
 * - `?foto=1` (Kurzbefehl „Beleg fotografieren“) öffnet gleich die Kamera.
 */
import { useState } from 'preact/hooks';
import type { SeitenProps } from '../../router';
import { loescheEintrag, neueId, speichereEintrag } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { EintragFormular } from './EintragFormular';
import { leseEntwurf, leseLetztenTag, merkeLetztenTag } from './entwurf';
import { eingabeAusBetrag } from '@haushalt/shared/geld';
import { leseNachtragen } from '../pruefen/nachtragen';
import { alsEingabe, neuesFormular, type Formular } from './formular';
import { fotoZuerst, heute, verlasseBlattSeite, vonPruefen, zielAusHash } from './hilfen';
import { zeigeRueckmeldung } from './rueckmeldung';

function frischesFormular(): Formular {
  return neuesFormular(neueId(), z.person.value, heute());
}

/** Hinweis unter dem Datum, wenn der Tag vom letzten Eintrag stammt. */
export const DATUM_UEBERNOMMEN = 'Gleicher Tag wie beim letzten Eintrag.';

/** Neues Formular; beim Nachtragen mit dem Tag des letzten Eintrags (siehe `merkeLetztenTag`). */
function startFormular(): Formular {
  const f = frischesFormular();
  const tag = leseLetztenTag(f.datum);
  return tag ? { ...f, datum: tag, gefuellt: ['datum'] } : f;
}

/** Formular mit Betrag, Datum und Quelle aus „Nachtragen“ (Prüfen); sonst `null`. */
export function formularAusNachtragen(hash: string): Formular | null {
  const n = leseNachtragen(hash);
  if (!n) return null;
  const f = frischesFormular();
  return { ...f, betrag_text: eingabeAusBetrag(n.betrag_cent), datum: n.datum, quelle: 'nachtrag', angefasst: [...f.angefasst, 'betrag', 'datum'] };
}

export default function ErfassenSeite(_props: SeitenProps) {
  const [offen, setzeOffen] = useState(true);
  const [start, setzeStart] = useState<{ nr: number; f: Formular }>(() => ({
    nr: 0,
    f: formularAusNachtragen(location.hash) ?? leseEntwurf() ?? startFormular(),
  }));
  const ziel = zielAusHash('/');
  const zuPruefen = ziel === '/pruefen';

  const schliesse = () => {
    setzeOffen(false);
    verlasseBlattSeite(ziel, '/erfassen');
  };

  return (
    <EintragFormular
      key={start.nr}
      offen={offen}
      titel="Neuer Eintrag"
      art="neu"
      start={start.f}
      mitNaechster={vonPruefen()}
      fotoZuerst={fotoZuerst()}
      datumHinweis={DATUM_UEBERNOMMEN}
      onSpeichern={async (f) => {
        const r = await speichereEintrag(alsEingabe(f), null);
        if (r.ok) return { ok: true };
        return { ok: false, code: r.code, text: r.text, felder: r.details?.felder };
      }}
      onFertig={(f, naechster) => {
        merkeLetztenTag(f.datum, heute());
        zeigeRueckmeldung('gut', 'Gespeichert.', {
          text: 'Rückgängig',
          onClick: () => {
            const e = z.eintraege.value.find((x) => x.id === f.id);
            if (e) void loescheEintrag(e.id, e.version, true);
          },
        });
        // Aus Prüfen: „Speichern und nächster“ führt zurück zur Suche (Betrag leer, Datum bleibt).
        if (naechster && !zuPruefen) setzeStart((s) => ({ nr: s.nr + 1, f: startFormular() }));
        else schliesse();
      }}
      onAbbrechen={schliesse}
    />
  );
}
