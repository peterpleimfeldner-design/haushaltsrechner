/**
 * Werte aus dem Bau (Repo-Variablen der GitHub Actions, lokal aus `.env.local`).
 * Beide sind keine Geheimnisse, stehen aber nicht im Quelltext (Befund B15).
 */
export const konfig = {
  /** Adresse der Apps-Script-Web-App (endet auf `/exec`); leer = nicht gesetzt. */
  apiUrl: import.meta.env.VITE_API_URL ?? '',
  /** OAuth-Client-ID für Google Identity Services; leer = nicht gesetzt. */
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '',
  /** Entwicklungsmodus (Galerie, Prüfungen im Vorführmodus). */
  entwicklung: import.meta.env.DEV,
} as const;
