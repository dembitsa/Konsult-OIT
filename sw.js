/* KonsultOIT – praca offline. Zmiana WERSJA = nowa wersja aplikacji (baner „Zainstaluj”). */
const WERSJA = 'konsultoit-1.0.0';
const PLIKI = [ './', 'index.html', 'app.js', 'kroki.js', 'ekrany.js', 'silnik.js', 'testy.js', 'merytoryka.json', 'manifest.webmanifest', 'ikona-180.png', 'ikona-192.png', 'ikona-512.png' ];
self.addEventListener('install', e => { e.waitUntil(caches.open(WERSJA).then(c => c.addAll(PLIKI))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== WERSJA).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'aktualizuj') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
