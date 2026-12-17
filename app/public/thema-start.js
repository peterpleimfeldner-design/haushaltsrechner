// Setzt Theme, Modus, Bewegung und die Farbe der Browserleiste vor dem ersten Zeichnen, damit nichts
// aufblitzt (Teil 3, 3.3). Eigene Datei statt Inline-Skript wegen der CSP. Danach übernimmt
// `src/thema/index.ts` (starteThema). Die Grundfarben unten müssen zu `--grund` in
// `src/stil/themes/*.css` passen; das prüft der Test TH3.
(function () {
  var GRUND = {
    enzian: { hell: '#f4f6f8', dunkel: '#10151c' },
    petrol: { hell: '#f3f2ee', dunkel: '#121615' },
    schiefer: { hell: '#eff0f1', dunkel: '#15181b' },
    kobalt: { hell: '#f2f2f2', dunkel: '#000000' }
  };
  var thema = 'enzian';
  var modus = 'system';
  var reduzieren = false;
  var e = null;
  try {
    e = JSON.parse(localStorage.getItem('hr.einstellungen') || '{}');
  } catch (fehler) {
    // Kaputte oder gesperrte Einstellungen: Startwerte bleiben.
  }
  if (e && typeof e === 'object') {
    if (GRUND.hasOwnProperty(e.thema)) thema = e.thema;
    if (e.modus === 'system' || e.modus === 'hell' || e.modus === 'dunkel') modus = e.modus;
    reduzieren = e.bewegung_reduzieren === true;
  }
  var mm = typeof window.matchMedia === 'function' ? window.matchMedia : null;
  if (modus === 'system') modus = mm && mm('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell';
  if (!reduzieren && mm && mm('(prefers-reduced-motion: reduce)').matches) reduzieren = true;
  var html = document.documentElement;
  html.setAttribute('data-thema', thema);
  html.setAttribute('data-modus', modus);
  html.setAttribute('data-bewegung', reduzieren ? 'aus' : 'an');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', GRUND[thema][modus]);
})();
