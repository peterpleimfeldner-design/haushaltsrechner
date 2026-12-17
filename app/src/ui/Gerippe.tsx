/**
 * `Gerippe` (Teil 3, 3.7): graue Platzhalter in Form der Inhalte beim ersten Laden.
 * Bewegt sich nicht (kein Schimmern, Teil 3, 3.5: nichts pulsiert).
 */
export interface GerippeProps {
  /** `zeilen`: Liste; `betrag`: Stand der Startseite; `diagramm`: Auswertung. */
  form: 'zeilen' | 'betrag' | 'diagramm';
  anzahl?: number;
}

export function Gerippe({ form, anzahl = 4 }: GerippeProps) {
  return (
    <div class="gerippe" role="status" aria-label="Wird geladen" aria-busy="true" data-form={form}>
      {form === 'zeilen'
        ? Array.from({ length: anzahl }, (_, i) => (
            <div key={i} class="gerippe-zeile">
              <span class="gerippe-kreis" />
              <span class="gerippe-text">
                <span class="gerippe-strich" style={{ '--breite': `${55 + ((i * 17) % 30)}%` }} />
                <span class="gerippe-strich gerippe-strich-klein" />
              </span>
              <span class="gerippe-strich gerippe-betrag" />
            </div>
          ))
        : null}
      {form === 'betrag' ? (
        <div class="gerippe-stand">
          <span class="gerippe-strich" style={{ '--breite': '40%' }} />
          <span class="gerippe-strich gerippe-gross" />
          <span class="gerippe-strich gerippe-balken" />
        </div>
      ) : null}
      {form === 'diagramm' ? (
        <div class="gerippe-diagramm">
          {Array.from({ length: anzahl }, (_, i) => (
            <span key={i} class="gerippe-saeule" style={{ '--hoehe': `${40 + ((i * 23) % 50)}%` }} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
