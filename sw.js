// Cambia VERSION (y la de app.js) en cada entrega para que salte el aviso de actualización
const VERSION = 'mpdx-2.1'
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'grupos.js', 'cardtrader.js', 'extras.js', 'api.js', 'catalog.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))))
self.addEventListener('message', e => e.data === 'skip' && self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('mpdx-') && k !== VERSION).map(k => caches.delete(k))))
  .then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (url.origin !== location.origin || e.request.method !== 'GET') return
  // El catálogo se actualiza solo: primero la red, y la caché si no hay conexión
  if (url.pathname.endsWith('catalog.json')) {
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put('catalog.json', copy)) }
      return r
    }).catch(() => caches.match('catalog.json')))
  } else {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)))
  }
})
