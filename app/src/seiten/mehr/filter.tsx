/** Mehr → Gespeicherte Filter (Teil 3, B7): umbenennen, löschen (mit „Rückgängig“), Reihenfolge. */
import { useSignal } from '@preact/signals';
import type { GespeicherterFilter, GespeicherterFilterEingabe } from '@haushalt/shared/typen';
import { Blatt } from '../../ui/Blatt';
import { Knopf } from '../../ui/Knopf';
import { Leer } from '../../ui/Leer';
import { Symbol } from '../../ui/Symbol';
import { speichereFilter } from '../../zustand/aktionen';
import { gespeicherteFilter } from '../../zustand/index';
import { erfolgText, fehlerText, Kopf, Laedt, Meldung, type MeldungArt } from './gemeinsam';
import { TEXT } from './texte';

function alsEingabe(f: GespeicherterFilter): GespeicherterFilterEingabe {
  return { id: f.id, name: f.name, definition: f.definition, ansicht: f.ansicht, reihenfolge: f.reihenfolge, geloescht: f.geloescht };
}

export function Filter() {
  const liste = gespeicherteFilter.value;
  const meldung = useSignal<{ art: MeldungArt; text: string; zurueck?: GespeicherterFilterEingabe } | null>(null);
  const umbenannt = useSignal<{ f: GespeicherterFilterEingabe; name: string; fehler: string | null } | null>(null);

  const sende = async (eingaben: GespeicherterFilterEingabe[], gut = erfolgText()): Promise<boolean> => {
    for (const e of eingaben) {
      const r = await speichereFilter(e);
      const f = fehlerText(r);
      if (f) {
        meldung.value = { art: 'fehler', text: f };
        return false;
      }
    }
    meldung.value = { art: 'gut', text: gut };
    return true;
  };

  const ruecke = (i: number, schritt: -1 | 1) => {
    const j = i + schritt;
    if (j < 0 || j >= liste.length) return;
    const a = liste[i]!;
    const b = liste[j]!;
    // Reihenfolge neu durchzählen, damit gleiche Werte eindeutig werden.
    const neu = liste.map((f, k) => alsEingabe({ ...f, reihenfolge: k === i ? j : k === j ? i : k }));
    void sende(neu.filter((f, k) => f.reihenfolge !== liste[k]!.reihenfolge || f.id === a.id || f.id === b.id));
  };

  const loesche = async (f: GespeicherterFilter) => {
    const ok = await sende([{ ...alsEingabe(f), geloescht: true }], TEXT.filterGeloescht);
    if (ok) meldung.value = { art: 'gut', text: TEXT.filterGeloescht, zurueck: alsEingabe(f) };
  };

  const speichereName = async () => {
    const u = umbenannt.value;
    if (!u) return;
    const name = u.name.trim();
    if (name === '') {
      umbenannt.value = { ...u, fehler: TEXT.nameLeer };
      return;
    }
    if (name.length > 40) {
      umbenannt.value = { ...u, fehler: 'Der Name darf höchstens 40 Zeichen haben.' };
      return;
    }
    if (await sende([{ ...u.f, name }])) umbenannt.value = null;
  };

  const m = meldung.value;
  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <Kopf titel={TEXT.filter} />
      {m ? (
        <div class="mehr-meldung-zeile">
          <Meldung art={m.art}>{m.text}</Meldung>
          {m.zurueck ? (
            <button type="button" class="textknopf" onClick={() => void sende([m.zurueck!])}>
              {TEXT.rueckgaengig}
            </button>
          ) : null}
        </div>
      ) : null}
      <Laedt>
        {liste.length === 0 ? (
          <Leer symbol="stern" satz={TEXT.filterLeer} />
        ) : (
          <ul class="liste mehr-liste" aria-label={TEXT.filter}>
            {liste.map((f, i) => (
              <li key={f.id} class="mehr-stamm">
                <button type="button" class="mehr-stamm-name" aria-label={`${TEXT.umbenennen}: ${f.name}`} onClick={() => (umbenannt.value = { f: alsEingabe(f), name: f.name, fehler: null })}>
                  <span class="mehr-symbol">
                    <Symbol name="stern" />
                  </span>
                  <span class="mehr-zeile-text">
                    <span class="mehr-zeile-titel">{f.name}</span>
                  </span>
                </button>
                <button type="button" class="symbolknopf" aria-label={`${TEXT.loeschen}: ${f.name}`} onClick={() => void loesche(f)}>
                  <Symbol name="schliessen" groesse={20} />
                </button>
                <span class="mehr-reihe">
                  <button type="button" class="symbolknopf" aria-label={`${TEXT.nachOben}: ${f.name}`} disabled={i === 0} onClick={() => ruecke(i, -1)}>
                    <Symbol name="mehr" groesse={20} />
                  </button>
                  <button type="button" class="symbolknopf" aria-label={`${TEXT.nachUnten}: ${f.name}`} disabled={i === liste.length - 1} onClick={() => ruecke(i, 1)}>
                    <Symbol name="weniger" groesse={20} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Laedt>
      <Blatt
        offen={umbenannt.value !== null}
        titel={TEXT.umbenennen}
        onSchliessen={() => (umbenannt.value = null)}
        fuss={
          <Knopf art="haupt" breit onClick={() => void speichereName()}>
            {TEXT.speichern}
          </Knopf>
        }
      >
        {umbenannt.value ? (
          <label class="feld">
            <span class="feld-titel">{TEXT.name}</span>
            <input
              class="feld-eingabe"
              type="text"
              maxLength={40}
              enterkeyhint="done"
              value={umbenannt.value.name}
              onInput={(e) => (umbenannt.value = { ...umbenannt.value!, name: (e.target as HTMLInputElement).value, fehler: null })}
            />
            {umbenannt.value.fehler ? <span class="feld-fehler">{umbenannt.value.fehler}</span> : null}
          </label>
        ) : null}
      </Blatt>
    </section>
  );
}
