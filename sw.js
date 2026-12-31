// Cambia VERSION (y la de app.js) en cada entrega para que salte el aviso de actualización
const VERSION = 'mpdx-2.10.5'
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'grupos.js', 'mejoras.js', 'cardtrader.js', 'extras.js', 'api.js', 'catalog.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))))
self.addEventListener('message', e => e.data === 'skip' && self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('mpdx-') && k !== VERSION).map(k => caches.delete(k))))
  .then(() => self.clients.claim())))
// Imágenes de cartas: se guardan al verlas (cache aparte, no se borra al actualizar la app)
const IMG_HOSTS = ['assets.tcgdex.net', 'images.pokemontcg.io', 'product-images.tcgplayer.com', 'tcgplayer-cdn.tcgplayer.com', 'raw.githubusercontent.com']
const IMG_CACHE = 'img-mpdx', IMG_MAX = 2500
async function cardImage(req) {
  const cache = await caches.open(IMG_CACHE), hit = await cache.match(req.url)
  if (hit) return hit
  try {
    // Con CORS se puede guardar sin gastar cuota; si el sitio no lo permite, pasa tal cual
    const r = await fetch(req.url, { mode: 'cors', credentials: 'omit' })
    if (r.ok) {
      cache.put(req.url, r.clone())
      cache.keys().then(k => { if (k.length > IMG_MAX) k.slice(0, k.length - IMG_MAX).forEach(x => cache.delete(x)) })
    }
    return r
  } catch { return fetch(req) }
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method === 'GET' && e.request.destination === 'image' && IMG_HOSTS.includes(url.hostname)) return void e.respondWith(cardImage(e.request))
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
