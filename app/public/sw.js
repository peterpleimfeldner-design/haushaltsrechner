/*
 * Service Worker des Haushaltsrechners (Teil 3, „Überall gleich“; Welle 3, Agent 3E).
 *
 * - App-Hülle offline: Beim Einrichten holt er `index.html`, liest daraus Skripte und Stile und folgt deren
 *   Verweisen auf weitere Bündelteile (`./name-hash.js`, `assets/…`). Alles landet im Vorrat `hr-huelle`.
 * - Schriften: die von „Enzian und Marille“ (Bricolage Grotesque, Atkinson Hyperlegible Next) gleich beim
 *   Einrichten, alle anderen beim ersten Laden. Schriften liegen im eigenen Vorrat `hr-schriften`.
 * - Neue Version: Er vergleicht `index.html` im Hintergrund. Ist sie neu, legt er die neue Hülle vollständig
 *   in `hr-huelle-neu` und meldet `version_bereit`. Gewechselt wird erst auf Wunsch (`aktiviere`, Band
 *   „Neue Version. Jetzt laden“) oder beim nächsten Kaltstart ohne offenes Fenster. Nie von selbst neu laden.
 * - Nur Abrufe derselben Herkunft innerhalb des eigenen Bereichs. Google und der Server werden nie
 *   angefasst. Kein Push, keine Mitteilungen.
 * - Alle Adressen hängen am eigenen Bereich (`registration.scope`), deshalb klappt es auch unter
 *   `/haushaltsrechner/` auf GitHub Pages.
 */
'use strict';

var HUELLE = 'hr-huelle-v1';
var NEU = 'hr-huelle-neu';
var SCHRIFTEN = 'hr-schriften-v1';
var BEHALTEN = [HUELLE, NEU, SCHRIFTEN];
/** Schriften des Standard-Aussehens, die schon beim Einrichten in den Vorrat kommen. */
var SCHRIFT_VORRAT = /^(bricolage-grotesque|atkinson-hyperlegible-next)-/;
/** Verweise auf Bündelteile in Skripten und Stilen. */
var VERWEIS = /(?:\.\/|assets\/)[A-Za-z0-9_.-]+\.(?:js|css|woff2)/g;
/** Weitere Dateien der Hülle; fehlen sie, ist das kein Abbruch. */
var ZUSATZ = ['manifest.webmanifest', 'favicon.svg', 'thema-start.js'];
/** Merker im Vorrat `hr-huelle-neu`: die neue Hülle ist vollständig. */
var BEREIT = '__hr-bereit';

function bereich() {
  return self.registration.scope;
}

function adresse(pfad) {
  return new URL(pfad, bereich()).href;
}

function startAdresse() {
  return adresse('./');
}

function imBereich(url) {
  return url.indexOf(bereich()) === 0;
}

function istBuendelteil(url) {
  return url.indexOf(adresse('assets/')) === 0;
}

function istSchrift(url) {
  return /\.woff2?(\?|$)/.test(url);
}

function dateiname(url) {
  var pfad = new URL(url).pathname;
  return pfad.slice(pfad.lastIndexOf('/') + 1);
}

/** Verweise aus `index.html` (Attribute `src` und `href`), aufgelöst gegen die Startadresse. */
function verweiseAusHtml(html) {
  var muster = /(?:src|href)\s*=\s*["']([^"'#]+)["']/g;
  var liste = [];
  var treffer;
  while ((treffer = muster.exec(html))) {
    var url = new URL(treffer[1], startAdresse()).href;
    if (imBereich(url)) liste.push(url);
  }
  return liste;
}

/** Verweise in einem Skript oder Stil: `./x` gegen die Datei selbst, `assets/x` gegen den Bereich. */
function verweiseAusText(text, von) {
  var liste = [];
  var treffer = text.match(VERWEIS) || [];
  for (var i = 0; i < treffer.length; i++) {
    var t = treffer[i];
    var url = t.indexOf('./') === 0 ? new URL(t, von).href : adresse(t);
    if (istBuendelteil(url)) liste.push(url);
  }
  return liste;
}

/**
 * Alle Dateien der Hülle zu einer `index.html`. `holeText(url)` liefert den Text einer Datei.
 * Ergebnis: `pflicht` (Hülle) und `schriften` (nur die des Standard-Aussehens).
 */
async function findeDateien(html, holeText) {
  var pflicht = [];
  var schriften = [];
  var gesehen = {};
  var offen = verweiseAusHtml(html);
  while (offen.length > 0) {
    var url = offen.shift();
    if (gesehen[url]) continue;
    gesehen[url] = true;
    if (istSchrift(url)) {
      if (SCHRIFT_VORRAT.test(dateiname(url))) schriften.push(url);
      continue;
    }
    pflicht.push(url);
    if (/\.(js|css)$/.test(new URL(url).pathname)) {
      var text = await holeText(url);
      offen.push.apply(offen, verweiseAusText(text, url));
    }
  }
  return { pflicht: pflicht, schriften: schriften };
}

async function holeFrisch(url) {
  var antwort = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
  if (!antwort.ok) throw new Error('Nicht geladen: ' + url + ' (' + antwort.status + ')');
  return antwort;
}

/** Holt die Hülle vollständig in den Vorrat `ziel`. Wirft, wenn ein Pflichtteil fehlt. */
async function ladeHuelle(ziel, html) {
  if (html === undefined) html = await (await holeFrisch(startAdresse())).text();
  var vorrat = await caches.open(ziel);
  var antworten = {};
  var dateien = await findeDateien(html, async function (url) {
    var a = await holeFrisch(url);
    antworten[url] = a.clone();
    return a.text();
  });
  for (var i = 0; i < dateien.pflicht.length; i++) {
    var url = dateien.pflicht[i];
    await vorrat.put(url, antworten[url] || (await holeFrisch(url)));
  }
  var schriftVorrat = await caches.open(SCHRIFTEN);
  for (var j = 0; j < dateien.schriften.length; j++) {
    var s = dateien.schriften[j];
    if (!(await schriftVorrat.match(s))) await schriftVorrat.put(s, await holeFrisch(s));
  }
  for (var k = 0; k < ZUSATZ.length; k++) {
    try {
      var z = adresse(ZUSATZ[k]);
      if (!(await vorrat.match(z))) await vorrat.put(z, await holeFrisch(z));
    } catch (e) {
      // freiwillig
    }
  }
  await vorrat.put(startAdresse(), new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  return html;
}

async function gespeicherteHtml(name) {
  var vorrat = await caches.open(name);
  var a = await vorrat.match(startAdresse());
  return a ? a.text() : null;
}

async function istBereit() {
  if (!(await caches.has(NEU))) return false;
  return !!(await (await caches.open(NEU)).match(adresse(BEREIT)));
}

async function meldeAlle(nachricht) {
  var liste = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (var i = 0; i < liste.length; i++) liste[i].postMessage(nachricht);
}

var pruefung = null;

/** Sucht eine neue Fassung und legt sie bereit. Ohne Netz passiert nichts. */
function pruefeNeueVersion() {
  if (pruefung) return pruefung;
  pruefung = (async function () {
    try {
      var html = await (await holeFrisch(startAdresse())).text();
      var jetzt = await gespeicherteHtml(HUELLE);
      if (jetzt === null) {
        await ladeHuelle(HUELLE, html);
        return;
      }
      if (jetzt === html) return;
      if ((await istBereit()) && (await gespeicherteHtml(NEU)) === html) {
        await meldeAlle({ art: 'version_bereit' });
        return;
      }
      await caches.delete(NEU);
      await ladeHuelle(NEU, html);
      await (await caches.open(NEU)).put(adresse(BEREIT), new Response('1'));
      await meldeAlle({ art: 'version_bereit' });
    } catch (e) {
      // kein Netz oder unvollständig: beim nächsten Anlass wieder
    } finally {
      pruefung = null;
    }
  })();
  return pruefung;
}

/** Macht die bereitliegende Fassung zur Hülle. Alte Bündelteile verschwinden dabei. */
async function aktiviere() {
  if (!(await istBereit())) return false;
  var neu = await caches.open(NEU);
  var schluessel = await neu.keys();
  await caches.delete(HUELLE);
  var huelle = await caches.open(HUELLE);
  for (var i = 0; i < schluessel.length; i++) {
    if (schluessel[i].url === adresse(BEREIT)) continue;
    await huelle.put(schluessel[i], await neu.match(schluessel[i]));
  }
  await caches.delete(NEU);
  return true;
}

async function antwortSeite(request) {
  var fenster = await self.clients.matchAll({ type: 'window' });
  if (fenster.length <= 1 && (await istBereit())) await aktiviere();
  var vorrat = await caches.open(HUELLE);
  var html = await vorrat.match(startAdresse());
  if (html) return html;
  try {
    return await fetch(request);
  } catch (e) {
    return new Response('<!doctype html><meta charset="utf-8"><title>Haushaltsrechner</title><p>Kein Netz. Öffne die App einmal mit Netz, dann geht sie auch ohne.</p>', {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
}

async function antwortDatei(request) {
  var url = request.url;
  var schrift = istSchrift(url);
  var treffer = (await caches.match(url, { cacheName: schrift ? SCHRIFTEN : HUELLE })) || (await caches.match(url, { cacheName: NEU }));
  if (treffer) return treffer;
  var antwort = await fetch(request);
  if (antwort.ok && (schrift || istBuendelteil(url))) {
    var kopie = antwort.clone();
    var vorrat = await caches.open(schrift ? SCHRIFTEN : HUELLE);
    await vorrat.put(url, kopie);
  }
  return antwort;
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    ladeHuelle(HUELLE).then(function () {
      return self.skipWaiting();
    }),
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    (async function () {
      var namen = await caches.keys();
      for (var i = 0; i < namen.length; i++) {
        if (namen[i].indexOf('hr-') === 0 && BEHALTEN.indexOf(namen[i]) < 0) await caches.delete(namen[i]);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = request.url;
  if (!imBereich(url)) return;
  if (/\/sw\.js(\?|$)/.test(new URL(url).pathname)) return;
  if (request.mode === 'navigate') {
    event.respondWith(antwortSeite(request));
    event.waitUntil(pruefeNeueVersion());
    return;
  }
  event.respondWith(antwortDatei(request));
});

self.addEventListener('message', function (event) {
  var daten = event.data || {};
  var antwort = function (nachricht) {
    if (event.ports && event.ports[0]) event.ports[0].postMessage(nachricht);
    else if (event.source) event.source.postMessage(nachricht);
  };
  if (daten.art === 'pruefe') {
    event.waitUntil(pruefeNeueVersion());
  } else if (daten.art === 'aktiviere') {
    event.waitUntil(
      aktiviere().then(function (ok) {
        antwort({ art: 'aktiviert', ok: ok });
      }),
    );
  }
});
