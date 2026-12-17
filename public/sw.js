// Service worker minimale: rete prima, cache come riserva (così l'app si apre anche offline)
const CACHE = 'allenamento-v2'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
)

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  // Le pagine HTML saltano la cache HTTP (GitHub Pages la tiene 10 minuti): così gli aggiornamenti arrivano subito
  const fresh = req.mode === 'navigate' ? fetch(req, { cache: 'no-store' }) : fetch(req)
  e.respondWith(
    fresh
      .then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(req, copy))
        return res
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('./')))
  )
})
