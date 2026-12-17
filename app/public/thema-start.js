// Setzt Theme, Modus und Bewegung vor dem ersten Zeichnen, damit nichts aufblitzt (Teil 3, 3.3).
// Eigene Datei statt Inline-Skript wegen der CSP. Agent 1I darf sie erweitern.
(function () {
  var thema = 'enzian';
  var modus = 'system';
  var reduzieren = false;
  try {
    var e = JSON.parse(localStorage.getItem('hr.einstellungen') || '{}');
    if (['enzian', 'petrol', 'schiefer', 'kobalt'].indexOf(e.thema) >= 0) thema = e.thema;
    if (['system', 'hell', 'dunkel'].indexOf(e.modus) >= 0) modus = e.modus;
    reduzieren = e.bewegung_reduzieren === true;
  } catch (fehler) {
    // Ungültige Einstellungen: Startwerte bleiben.
  }
  if (modus === 'system') {
    modus = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell';
  }
  if (!reduzieren && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) reduzieren = true;
  var html = document.documentElement;
  html.setAttribute('data-thema', thema);
  html.setAttribute('data-modus', modus);
  html.setAttribute('data-bewegung', reduzieren ? 'aus' : 'an');
})();
