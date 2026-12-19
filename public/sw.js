// Service worker minimale: rete prima, cache come riserva (così l'app si apre anche offline)
const CACHE = 'allenamento-v3'
const REST_CACHE = 'gymbro-rest' // testo della notifica di fine recupero, scritto dall'app (src/restPush.js)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== REST_CACHE).map((k) => caches.delete(k))))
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

// Notifica di fine recupero: il server manda una push vuota all'orario di fine, il testo è salvato qui sul telefono.
// iPhone chiede di mostrare una notifica per ogni push: se il timer è stato annullato o l'app è già davanti
// (lì suona l'avviso dell'app), la notifica viene mostrata e tolta subito.
self.addEventListener('push', (e) =>
  e.waitUntil(
    (async () => {
      let info = null
      try {
        const r = await (await caches.open(REST_CACHE)).match('./__rest-info')
        info = r ? await r.json() : null
      } catch {
        /* nessun testo salvato */
      }
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const visible = wins.some((c) => c.visibilityState === 'visible')
      const stale = !info || info.cancelled || Math.abs(Date.now() - (info.at || 0)) > 5 * 60 * 1000
      await self.registration.showNotification((info && info.title) || 'Gym Bro', {
        body: (info && info.body) || '',
        tag: 'rest',
        renotify: true,
        icon: 'icon-192.png',
        badge: 'icon-192.png',
      })
      if (visible || stale) {
        const list = await self.registration.getNotifications({ tag: 'rest' })
        list.forEach((n) => n.close())
      }
    })()
  )
)

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const w = wins[0]
      return w ? w.focus() : self.clients.openWindow('./')
    })
  )
})
