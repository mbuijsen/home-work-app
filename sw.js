// Minimale service worker: nodig om de pagina als app te kunnen installeren. Slaat niets op.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () { /* alles gewoon via het netwerk */ });
