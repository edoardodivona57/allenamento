// Notifica di fine recupero anche con l'app in background o lo schermo bloccato (Web Push, iOS 16.4+ dalla Home).
// Al server (worker/) vanno solo: un id casuale del telefono, l'indirizzo push del browser e l'orario di fine.
// Il testo della notifica ("Prossima: Panca piana · serie 3 di 4") resta sul telefono: lo legge il service worker
// dalla cache "gymbro-rest" che scrive l'app.
import { PUSH_URL } from './pushConfig.js'

const ID_KEY = 'gymbro-push-id'
export const INFO_CACHE = 'gymbro-rest'
const INFO_URL = './__rest-info'

export const pushAvailable = () => !!PUSH_URL
export const pushSupported = () =>
  pushAvailable() && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
// Su iPhone le notifiche esistono solo nell'app aperta dall'icona sulla Home
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
export const restPushOn = (data) => data?.settings?.restPush === true
export const permission = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)

function deviceId() {
  let id = localStorage.getItem(ID_KEY)
  if (!id) {
    const b = crypto.getRandomValues(new Uint8Array(18))
    id = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    localStorage.setItem(ID_KEY, id)
  }
  return id
}

const fromB64url = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
const sameKey = (a, b) => a && b && a.byteLength === b.byteLength && new Uint8Array(a).every((x, i) => x === b[i])

async function registration() {
  return navigator.serviceWorker.ready
}

// Da chiamare dentro un tocco (iPhone chiede il permesso solo così). Ritorna true se le notifiche sono attive.
export async function enablePush() {
  if (!pushSupported()) return false
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return false
  const reg = await registration()
  const { key } = await fetch(`${PUSH_URL}/key`).then((r) => r.json())
  const appKey = fromB64url(key)
  let sub = await reg.pushManager.getSubscription()
  // se il server ha chiavi nuove, l'iscrizione vecchia non vale più
  if (sub && !sameKey(sub.options?.applicationServerKey, appKey)) {
    await sub.unsubscribe().catch(() => {})
    sub = null
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey })
  return !!sub
}

export async function disablePush() {
  await cancelRestPush()
  try {
    const sub = await (await registration()).pushManager.getSubscription()
    await sub?.unsubscribe()
  } catch {
    /* niente da togliere */
  }
}

// Testo della notifica, salvato solo sul telefono
export async function saveRestInfo(info) {
  try {
    const c = await caches.open(INFO_CACHE)
    await c.put(INFO_URL, new Response(JSON.stringify(info), { headers: { 'Content-Type': 'application/json' } }))
  } catch {
    /* cache non disponibile */
  }
}

const post = (path, body) =>
  fetch(`${PUSH_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true })

export async function scheduleRestPush(endsAt) {
  if (!pushSupported() || permission() !== 'granted') return
  try {
    const sub = await (await registration()).pushManager.getSubscription()
    if (!sub) return
    await post('/schedule', { id: deviceId(), endpoint: sub.endpoint, at: endsAt })
  } catch {
    /* senza rete resta l'avviso dentro l'app */
  }
}

export async function cancelRestPush() {
  if (!pushSupported() || !localStorage.getItem(ID_KEY)) return
  try {
    await post('/cancel', { id: deviceId() })
  } catch {
    /* il server manderà comunque una notifica che il telefono può ignorare */
  }
}
