/**
 * B2 Erfassen (`#/erfassen`): Blatt über volle Höhe. Legt neue Einträge an (`basis_version: null`).
 * Nach dem Speichern: Häkchen (M1), Blatt schließt, Hinweis „Gespeichert. Rückgängig“.
 * `?von=pruefen` zeigt „Speichern und nächster“, `?zurueck=/pfad` bestimmt das Ziel nach dem Schließen.
 */
import { useState } from 'preact/hooks';
import type { SeitenProps } from '../../router';
import { loescheEintrag, neueId, speichereEintrag } from '../../zustand/aktionen';
import * as z from '../../zustand/index';
import { EintragFormular } from './EintragFormular';
import { leseEntwurf } from './entwurf';
import { alsEingabe, neuesFormular, type Formular } from './formular';
import { heute, verlasseBlattSeite, vonPruefen, zielAusHash } from './hilfen';
import { zeigeRueckmeldung } from './rueckmeldung';

function frischesFormular(): Formular {
  return neuesFormular(neueId(), z.person.value, heute());
}

export default function ErfassenSeite(_props: SeitenProps) {
  const [offen, setzeOffen] = useState(true);
  const [start, setzeStart] = useState<{ nr: number; f: Formular }>(() => ({ nr: 0, f: leseEntwurf() ?? frischesFormular() }));
  const ziel = zielAusHash('/');

  const schliesse = () => {
    setzeOffen(false);
    verlasseBlattSeite(ziel);
  };

  return (
    <EintragFormular
      key={start.nr}
      offen={offen}
      titel="Neuer Eintrag"
      art="neu"
      start={start.f}
      mitNaechster={vonPruefen()}
      onSpeichern={async (f) => {
        const r = await speichereEintrag(alsEingabe(f), null);
        if (r.ok) return { ok: true };
        return { ok: false, code: r.code, text: r.text, felder: r.details?.felder };
      }}
      onFertig={(f, naechster) => {
        zeigeRueckmeldung('gut', 'Gespeichert.', {
          text: 'Rückgängig',
          onClick: () => {
            const e = z.eintraege.value.find((x) => x.id === f.id);
            if (e) void loescheEintrag(e.id, e.version, true);
          },
        });
        if (naechster) setzeStart((s) => ({ nr: s.nr + 1, f: frischesFormular() }));
        else schliesse();
      }}
      onAbbrechen={schliesse}
    />
  );
}
