/**
 * Prüfung Z3 (Teil 4, 4.5) für die Testdaten: keine E-Mail-Adresse außer `@example.com` und `noreply@…`,
 * nichts, das wie ein Google-Schlüssel aussieht, keine Sheet- oder Ordner-ID.
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const GOOGLE_SCHLUESSEL = /AIza[0-9A-Za-z_-]{10,}/g;
/** Drive- und Sheet-IDs: lange Folgen aus Buchstaben, Ziffern, `-` und `_` mit Groß-, Kleinbuchstaben und Ziffern gemischt. */
const LANGE_ID = /[A-Za-z0-9_-]{25,}/g;

function siehtAusWieId(wort: string): boolean {
  return /[A-Z]/.test(wort) && /[a-z]/.test(wort) && /[0-9]/.test(wort);
}

/** Liefert je Fund eine kurze Beschreibung; leere Liste = sauber. */
export function findeGeheimnisse(text: string): string[] {
  const befunde: string[] = [];
  for (const m of text.matchAll(EMAIL)) {
    const adresse = m[0];
    if (/@example\.com$/i.test(adresse) || /^noreply@/i.test(adresse)) continue;
    befunde.push(`E-Mail-Adresse ${adresse}`);
  }
  for (const m of text.matchAll(GOOGLE_SCHLUESSEL)) befunde.push(`möglicher Google-Schlüssel ${m[0].slice(0, 8)}…`);
  for (const m of text.matchAll(LANGE_ID)) {
    if (m[0].startsWith('AIza')) continue;
    if (siehtAusWieId(m[0])) befunde.push(`mögliche Sheet- oder Ordner-ID ${m[0].slice(0, 8)}…`);
  }
  return befunde;
}
