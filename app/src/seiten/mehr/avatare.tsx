/**
 * Mehr → Avatare (Teil 3, B7 und 3.15; Mockup „Avatare“): je Person Initialen oder eines der zehn Zeichen,
 * Raster 4 × 3 in der Farbe der Person. Gilt auf allen Geräten (`avatar_A`, `avatar_B` im Blatt `Einstellungen`),
 * jeder darf beide ändern. Die Wahl kommt über den Abgleich auf das zweite Gerät (AV3).
 */
import { useSignal } from '@preact/signals';
import { AVATARE, type AvatarKennung, type Person } from '@haushalt/shared/typen';
import { Avatar, AVATAR_NAMEN } from '../../avatare/index';
import { speichereEinstellungen } from '../../zustand/aktionen';
import { gemeinsameEinstellungen, namen } from '../../zustand/index';
import { erfolgText, fehlerText, Kopf, Laedt, Meldung, type MeldungArt } from './gemeinsam';
import { TEXT } from './texte';

const WAHL: readonly AvatarKennung[] = ['initialen', ...AVATARE];

function nameVon(k: AvatarKennung): string {
  return k === 'initialen' ? TEXT.initialen : AVATAR_NAMEN[k];
}

export function Avatare() {
  const meldung = useSignal<{ art: MeldungArt; text: string } | null>(null);
  const waehle = async (p: Person, k: AvatarKennung) => {
    const r = await speichereEinstellungen(p === 'A' ? { avatar_A: k } : { avatar_B: k });
    const f = fehlerText(r);
    meldung.value = f ? { art: 'fehler', text: f } : { art: 'gut', text: erfolgText() };
  };

  return (
    <section class="seite mehr" aria-labelledby="mehr-titel">
      <Kopf titel={TEXT.avatare} />
      <p class="nebentext mehr-satz">{TEXT.avatareSatz}</p>
      {meldung.value ? <Meldung art={meldung.value.art}>{meldung.value.text}</Meldung> : null}
      <Laedt>
        {(['A', 'B'] as const).map((p) => {
          const name = namen.value[p];
          const aktuell = (p === 'A' ? gemeinsameEinstellungen.value.avatar_A : gemeinsameEinstellungen.value.avatar_B) as AvatarKennung;
          const gewaehlt = WAHL.includes(aktuell) ? aktuell : 'initialen';
          return (
            <div key={p} class="mehr-avatare" data-person={p}>
              <h2 class={`mehr-avatare-name betrag-${p === 'A' ? 'a' : 'b'}`} id={`avatare-${p}`}>
                {name}
              </h2>
              <div class="mehr-avatar-raster" role="radiogroup" aria-labelledby={`avatare-${p}`}>
                {WAHL.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    class="mehr-avatar-wahl"
                    aria-checked={gewaehlt === k ? 'true' : 'false'}
                    aria-label={`${name}: ${nameVon(k)}`}
                    onClick={() => void waehle(p, k)}
                  >
                    <Avatar person={p} name={name} kennung={k === 'initialen' ? undefined : k} groesse={40} />
                    <span class="mehr-avatar-text" aria-hidden="true">
                      {nameVon(k)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </Laedt>
    </section>
  );
}
