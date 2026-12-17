/**
 * Zeigt die Adresse auf einen Server auf diesem Rechner? Nur für die Entwicklungs-Anmeldung in `index.tsx`,
 * dort hinter `import.meta.env.DEV`: Im gebauten Bündel landet diese Datei nicht (Sicherheitstest Z2).
 */
export function istLokaleAdresse(url: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/.test(url.trim());
}
