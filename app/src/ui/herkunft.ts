/**
 * Merkt sich die Hauptseite, die unter einem Blatt liegt (Start, Einträge, Prüfen, Auswertung, Anlass …).
 * Die Hülle schreibt, Blatt-Seiten lesen: Wer einen Eintrag von der Startseite aus öffnet und schließt,
 * landet wieder auf der Startseite und nicht in der Liste.
 */
let pfad: string | null = null;

export function merkeHauptseite(neu: string | null): void {
  pfad = neu;
}

/** Pfad der Hauptseite unter dem Blatt; `ersatz`, wenn es keine gibt (Kurzbefehl, direkter Link). */
export function hauptseiteDarunter(ersatz: string): string {
  return pfad ?? ersatz;
}
