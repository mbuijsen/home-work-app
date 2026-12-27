// Service worker: nodig om de pagina als app te kunnen installeren en om foto's op de achtergrond te versturen. Slaat geen pagina's op.
importScripts('verzend.js');
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () { /* alles gewoon via het netwerk */ });
self.addEventListener('message', function (e) { if (e.data === 'verzend?' && e.ports[0]) e.ports[0].postMessage('ja'); });
// Alles verstuurd, of een deel mislukt: controleren, zo nodig aanvullen, en pas dan de oude foto's vervangen
function rond(e) {
  e.waitUntil(self.hwaVerzend.afronden().then(function (r) {
    if (r !== 'bezig' && e.updateUI) return e.updateUI({ title: r === 'klaar' ? 'Je foto\'s staan in Google Drive' : 'Niet alle foto\'s zijn verstuurd. Open Foto\'s beheren.' });
  }).catch(function () {}));
}
self.addEventListener('backgroundfetchsuccess', rond);
self.addEventListener('backgroundfetchfail', rond);
self.addEventListener('backgroundfetchabort', function (e) { e.waitUntil(self.hwaVerzend.status('gestopt')); });
self.addEventListener('backgroundfetchclick', function (e) { e.waitUntil(self.clients.openWindow('./#fotos')); });
