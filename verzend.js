// Foto's versturen op de achtergrond (Background Fetch). Wordt gebruikt door de pagina's én door sw.js.
// Werkwijze: de pagina zet alle foto's klaar in de opslag van dit toestel, Chrome verstuurt ze, en daarna wordt aan de hand van
// de lijst op Drive gecontroleerd of alles er is. Pas dan worden de oude foto's vervangen.
self.hwaVerzend = (function () {
  'use strict';
  function open() { return new Promise(function (ok, mis) { var r = indexedDB.open('hwa-verzend', 1); r.onupgradeneeded = function () { r.result.createObjectStore('k'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { mis(r.error); }; }); }
  async function doe(schrijf, werk) {
    var d = await open();
    try { return await new Promise(function (ok, mis) { var t = d.transaction('k', schrijf ? 'readwrite' : 'readonly'), q = werk(t.objectStore('k')); t.oncomplete = function () { ok(q && q.result); }; t.onerror = t.onabort = function () { mis(t.error || new Error('OPSLAG')); }; }); } finally { d.close(); }
  }
  function lees(k) { return doe(false, function (s) { return s.get(k); }); }
  function zet(k, v) { return doe(true, function (s) { s.put(v, k); }); }
  function wis() { return doe(true, function (s) { s.clear(); }); }
  async function stuur(url, body) {
    var r = await fetch(url, { method: 'POST', body: body }), t = await r.text(), d;
    try { d = JSON.parse(t); } catch (x) { throw new Error('GEEN_ANTWOORD'); }
    if (d.fout) throw new Error(d.fout); return d;
  }
  // stand: { set, url, namen, lijst, klaar } waarbij lijst en klaar kant-en-klare verzoeken zijn; foto's: verzoek per naam
  async function klaarzetten(stand, fotos) {
    await wis(); for (var i = 0; i < fotos.length; i++) await zet(i, fotos[i]);
    stand.status = 'bezig'; stand.beurt = 0; stand.t = Date.now(); await zet('stand', stand);
  }
  async function ontbreekt(s) {
    var er = {}; (await stuur(s.url, s.lijst)).fotos.forEach(function (f) { if (f.set === s.set) er[f.naam] = 1; });
    return s.namen.map(function (n, i) { return er[n + '.jpg'] ? -1 : i; }).filter(function (i) { return i >= 0; });
  }
  async function status(st, extra) { var s = await lees('stand'); if (s) { Object.assign(s, { status: st, t: Date.now() }, extra || {}); await zet('stand', s); } }
  async function reg() { var r = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration(); return r && r.active && r.backgroundFetch ? r : null; }
  // Kan het hier, en is de service worker al de nieuwe?
  async function kan() {
    try {
      var r = await reg(); if (!r) return false;
      return await new Promise(function (ok) { var c = new MessageChannel(); c.port1.onmessage = function () { ok(true); }; setTimeout(function () { ok(false); r.update().catch(function () {}); }, 1500); r.active.postMessage('verzend?', [c.port2]); });
    } catch (e) { return false; }
  }
  // Moet vanuit de hoofdpagina komen (niet uit een iframe), anders vraagt Chrome steeds om toestemming
  async function start(alles) {
    var s = await lees('stand'), r = await reg(); if (!s || !r) throw new Error('KAN_NIET');
    var nrs = alles ? s.namen.map(function (n, i) { return i; }) : await ontbreekt(s), q = [];
    if (!nrs.length) return afronden();
    for (var i = 0; i < nrs.length; i++) q.push(new Request(s.url, { method: 'POST', body: await lees(nrs[i]) }));
    s.beurt++; s.status = 'bezig'; s.t = Date.now(); s.bg = s.set + '_' + s.beurt; await zet('stand', s);
    await r.backgroundFetch.fetch(s.bg, q, { title: 'Foto\'s naar Google Drive', icons: [{ src: 'icoon-192.png?v=7', sizes: '192x192', type: 'image/png' }] });
  }
  function afronden() {
    return navigator.locks.request('hwa-verzend', { ifAvailable: true }, async function (slot) {
      if (!slot) return 'bezig';
      var s = await lees('stand'); if (!s || s.status === 'klaar') return 'klaar';
      var mis = [], laatste = '';
      try {
        for (var ronde = 0; ronde < 3; ronde++) {
          mis = await ontbreekt(s); if (!mis.length) break; if (ronde === 2) break;
          for (var i = 0; i < mis.length; i++) try { await stuur(s.url, await lees(mis[i])); } catch (e) { laatste = e.message; if (/OPSLAG_VOL|SCHRIJFRECHT|CODE|GEBLOK/.test(laatste)) throw e; }
        }
        if (mis.length) throw new Error(laatste || 'ONVOLLEDIG');
        await stuur(s.url, s.klaar);
        await wis(); await zet('stand', { status: 'klaar', set: s.set, n: s.namen.length, t: Date.now() }); return 'klaar';
      } catch (e) { await status('mislukt', { fout: e.message, mis: mis.length }); return 'mislukt'; }
    });
  }
  async function stand() {
    var s = await lees('stand'); if (!s) return null;
    var uit = { status: s.status, n: s.namen ? s.namen.length : s.n, mis: s.mis || 0, fout: s.fout || '', set: s.set, oud: Date.now() - s.t, actief: false, pct: 0 };
    if (s.status === 'bezig') { var r = await reg(), b = r && s.bg && await r.backgroundFetch.get(s.bg); if (b && !b.result) { uit.actief = true; uit.pct = b.uploadTotal ? Math.floor(100 * b.uploaded / b.uploadTotal) : 0; } }
    return uit;
  }
  return { kan: kan, klaarzetten: klaarzetten, start: start, afronden: afronden, stand: stand, status: status, wis: wis };
})();
