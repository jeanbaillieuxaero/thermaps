// Version web : l'appli et les cartes enregistrées marchent sans réseau. VERSION et FICHIERS sont remplis par outils/site_web.py.
const VERSION = '95c302c992', FICHIERS = ["./", "index.html", "app.js", "modele.js", "vol.js", "vendor/three.min.js", "icone.png", "icone-192.png", "manifest.webmanifest", "cartes.json", "data/zones.json", "data/decos.json", "polices/barlow-latin-500-normal.woff2", "polices/barlow-latin-600-normal.woff2", "polices/barlow-latin-700-normal.woff2"], APPLI = 'appli-' + VERSION, CARTES = 'cartes';
self.addEventListener('install', e => e.waitUntil(caches.open(APPLI).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== APPLI && x !== CARTES).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('direct')) return;
  e.respondWith((async () => { const o = { ignoreSearch: true }, r = await (await caches.open(APPLI)).match(e.request, o) || await (await caches.open(CARTES)).match(e.request, o); return r || fetch(e.request); })());
});
