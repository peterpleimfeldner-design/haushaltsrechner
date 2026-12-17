/**
 * Blatt „Anlass bearbeiten“ bzw. „Neuer Anlass“: Name (ändert ihn an allen Einträgen), Von, Bis,
 * „Bei neuen Einträgen in diesem Zeitraum vorschlagen“, „Abgeschlossen“.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Anlass, AnlassEingabe } from '@haushalt/shared/typen';
import { normalisiere } from '@haushalt/shared/vorschlaege';
import { Blatt } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { neueId, speichereAnlass } from '../../zustand/aktionen';
import { anlaesse as alleAnlaesse } from '../../zustand/index';
import { anzahlText } from './uebersicht';

export interface BearbeitenStart {
  /** Zeile im Blatt; `null` = neu oder nur als Text an Einträgen. */
  anlass: Anlass | null;
  /** Name an den Einträgen (für Anlässe ohne Zeile). */
  name: string;
  anzahl: number;
}

interface Felder {
  name: string;
  von: string;
  bis: string;
  vorschlagen: boolean;
  abgeschlossen: boolean;
}

function startFelder(s: BearbeitenStart): Felder {
  return {
    name: s.anlass?.name ?? s.name,
    von: s.anlass?.von_datum ?? '',
    bis: s.anlass?.bis_datum ?? '',
    vorschlagen: s.anlass?.vorschlagen ?? true,
    abgeschlossen: s.anlass?.abgeschlossen ?? false,
  };
}

/** Fehlertexte je Feld, vor dem Senden geprüft. */
export function pruefeFelder(f: Felder, eigeneId: string | null, andere: readonly Anlass[]): Partial<Record<'name' | 'bis', string>> {
  const fehler: Partial<Record<'name' | 'bis', string>> = {};
  const name = f.name.trim();
  if (name === '') fehler.name = 'Bitte einen Namen eingeben.';
  else if (Array.from(name).length > 40) fehler.name = 'Höchstens 40 Zeichen.';
  else if (andere.some((a) => a.id !== eigeneId && !a.geloescht && normalisiere(a.name) === normalisiere(name))) fehler.name = 'Diesen Anlass gibt es schon.';
  if (f.von && f.bis && f.von > f.bis) fehler.bis = '„Bis“ liegt vor „Von“.';
  return fehler;
}

function Schalter({ name, an, onWechsel }: { name: string; an: boolean; onWechsel: (an: boolean) => void }) {
  return (
    <button type="button" class="schalter anlass-schalter" role="switch" aria-checked={an ? 'true' : 'false'} onClick={() => onWechsel(!an)}>
      <span>{name}</span>
      <span class="schalter-bahn" aria-hidden="true">
        <span class="schalter-knopf" />
      </span>
    </button>
  );
}

export interface BearbeitenProps {
  offen: boolean;
  start: BearbeitenStart;
  onSchliessen: () => void;
  /** Nach erfolgreichem Speichern mit dem gespeicherten Anlass. */
  onGespeichert: (anlass: Anlass) => void;
}

export function AnlassBearbeiten({ offen, start, onSchliessen, onGespeichert }: BearbeitenProps) {
  const [f, setzeF] = useState<Felder>(() => startFelder(start));
  const [gesendet, setzeGesendet] = useState(false);
  const [laedt, setzeLaedt] = useState(false);
  const [serverFehler, setzeServerFehler] = useState<string | null>(null);
  useEffect(() => {
    if (!offen) return;
    setzeF(startFelder(start));
    setzeGesendet(false);
    setzeServerFehler(null);
  }, [offen]);

  const eigeneId = start.anlass?.id ?? null;
  const fehler = pruefeFelder(f, eigeneId, alleAnlaesse.value);
  const alterName = start.anlass?.name ?? start.name;
  const umbenannt = alterName !== '' && f.name.trim() !== '' && f.name.trim() !== alterName;
  const neu = start.anlass === null && start.name === '';

  const speichere = async () => {
    setzeGesendet(true);
    if (Object.keys(fehler).length > 0) return;
    const eingabe: AnlassEingabe = {
      id: eigeneId ?? neueId(),
      name: f.name.trim(),
      von_datum: f.von as AnlassEingabe['von_datum'],
      bis_datum: f.bis as AnlassEingabe['bis_datum'],
      vorschlagen: f.vorschlagen,
      abgeschlossen: f.abgeschlossen,
      geloescht: false,
    };
    setzeLaedt(true);
    const e = await speichereAnlass(eingabe, umbenannt ? alterName : undefined);
    setzeLaedt(false);
    if (!e.ok) {
      setzeServerFehler(
        e.code === 'VORFUEHRUNG'
          ? 'In der Vorführung wird nichts gespeichert.'
          : e.code === 'UNGUELTIG'
            ? 'Bitte die Angaben prüfen. Vielleicht gibt es den Namen schon.'
            : 'Das hat nicht geklappt. Bitte später noch einmal versuchen.',
      );
      return;
    }
    onGespeichert(e.daten.anlass);
  };

  const zeige = (feld: 'name' | 'bis') => (gesendet ? fehler[feld] : undefined);

  return (
    <Blatt
      offen={offen}
      titel={neu ? 'Neuer Anlass' : 'Anlass bearbeiten'}
      onSchliessen={onSchliessen}
      fuss={
        <Knopf art="haupt" breit zustand={laedt ? 'laedt' : 'normal'} onClick={() => void speichere()}>
          Speichern
        </Knopf>
      }
    >
      <div class="anlass-formular">
        <label class="feld">
          <span class="feld-titel">Name</span>
          <input
            class="feld-eingabe"
            type="text"
            maxLength={40}
            enterKeyHint="done"
            placeholder="z. B. Urlaub Kroatien 2026"
            value={f.name}
            aria-invalid={zeige('name') ? 'true' : undefined}
            onInput={(e) => setzeF({ ...f, name: e.currentTarget.value })}
          />
          {zeige('name') ? (
            <span class="feld-fehler" role="alert">
              {zeige('name')}
            </span>
          ) : null}
          {umbenannt && start.anzahl > 0 ? <span class="nebentext">Der neue Name gilt für alle {anzahlText(start.anzahl)}.</span> : null}
        </label>
        <div class="feld-paar">
          <label class="feld">
            <span class="feld-titel">Von</span>
            <input class="feld-eingabe" type="date" value={f.von} onInput={(e) => setzeF({ ...f, von: e.currentTarget.value })} />
          </label>
          <label class="feld">
            <span class="feld-titel">Bis</span>
            <input
              class="feld-eingabe"
              type="date"
              value={f.bis}
              aria-invalid={zeige('bis') ? 'true' : undefined}
              onInput={(e) => setzeF({ ...f, bis: e.currentTarget.value })}
            />
          </label>
        </div>
        {zeige('bis') ? (
          <span class="feld-fehler" role="alert">
            {zeige('bis')}
          </span>
        ) : null}
        <Schalter name="Bei neuen Einträgen in diesem Zeitraum vorschlagen" an={f.vorschlagen} onWechsel={(an) => setzeF({ ...f, vorschlagen: an })} />
        {f.vorschlagen && !f.von && !f.bis ? <p class="nebentext">Ohne Von und Bis wird der Anlass nicht vorgeschlagen.</p> : null}
        <Schalter name="Abgeschlossen" an={f.abgeschlossen} onWechsel={(an) => setzeF({ ...f, abgeschlossen: an })} />
        {serverFehler ? (
          <p class="feld-fehler" role="alert">
            {serverFehler}
          </p>
        ) : null}
      </div>
    </Blatt>
  );
}
