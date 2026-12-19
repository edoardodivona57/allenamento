// Gym Bro: server delle notifiche di fine recupero.
// L'app manda "avvisa questo telefono alle HH:MM:SS" e a quell'ora parte una Web Push senza contenuto:
// il testo della notifica lo scrive il telefono stesso, quindi qui non passa nessun dato di allenamento.
// Ogni telefono ha un Durable Object (id casuale scelto dall'app) che tiene solo indirizzo push e orario,
// e si cancella da solo dopo l'invio. Le chiavi VAPID le crea il server alla prima richiesta.

import { DurableObject } from 'cloudflare:workers'

const ORIGINS = ['https://edoardodivona57.github.io', 'http://localhost:5173', 'http://localhost:4173']
// Solo i servizi push dei browser: il server non deve poter chiamare indirizzi qualsiasi
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/]
const MAX_AHEAD = 60 * 60 * 1000 // un recupero non dura più di un'ora
const SUBJECT = 'https://edoardodivona57.github.io/allenamento/'

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const enc = new TextEncoder()

function cors(req) {
  const o = req.headers.get('Origin')
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}
const json = (req, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(req) } })

const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(id)
function validEndpoint(ep) {
  try {
    const u = new URL(ep)
    return u.protocol === 'https:' && PUSH_HOSTS.some((r) => r.test(u.hostname))
  } catch {
    return false
  }
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) })
    const { pathname } = new URL(req.url)
    // le chiavi VAPID stanno in un oggetto fisso, i timer uno per telefono
    const keys = env.TIMERS.get(env.TIMERS.idFromName('vapid-keys'))
    if (req.method === 'GET' && pathname === '/key') {
      return json(req, { key: await keys.publicKey() })
    }
    if (req.method !== 'POST' || (pathname !== '/schedule' && pathname !== '/cancel')) return json(req, { error: 'not found' }, 404)
    let body
    try {
      body = await req.json()
    } catch {
      return json(req, { error: 'bad json' }, 400)
    }
    if (!validId(body?.id)) return json(req, { error: 'bad id' }, 400)
    const timer = env.TIMERS.get(env.TIMERS.idFromName('t:' + body.id))
    if (pathname === '/cancel') {
      await timer.cancel()
      return json(req, { ok: true })
    }
    const at = Number(body.at)
    const endpoint = body.endpoint
    if (!validEndpoint(endpoint)) return json(req, { error: 'bad endpoint' }, 400)
    if (!Number.isFinite(at) || at < Date.now() - 5000 || at > Date.now() + MAX_AHEAD) return json(req, { error: 'bad time' }, 400)
    await timer.schedule(endpoint, at)
    return json(req, { ok: true })
  },
}

export class RestTimer extends DurableObject {
  // --- chiavi VAPID (solo nell'oggetto "vapid-keys") ---
  async keyPair() {
    let k = await this.ctx.storage.get('vapid')
    if (!k) {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
      k = {
        priv: await crypto.subtle.exportKey('jwk', pair.privateKey),
        pub: b64url(await crypto.subtle.exportKey('raw', pair.publicKey)),
      }
      await this.ctx.storage.put('vapid', k)
    }
    return k
  }
  async publicKey() {
    return (await this.keyPair()).pub
  }
  // Firma VAPID (RFC 8292) per il servizio push di quell'indirizzo
  async vapidHeader(endpoint) {
    const k = await this.keyPair()
    const head = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
    const claims = b64url(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })))
    const key = await crypto.subtle.importKey('jwk', k.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`))
    return `vapid t=${head}.${claims}.${b64url(sig)}, k=${k.pub}`
  }

  // --- timer di un telefono ---
  async schedule(endpoint, at) {
    await this.ctx.storage.put('job', { endpoint, at })
    await this.ctx.storage.setAlarm(Math.max(at, Date.now()))
  }
  async cancel() {
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }
  async alarm() {
    const job = await this.ctx.storage.get('job')
    await this.ctx.storage.deleteAll()
    if (!job) return
    const keys = this.env.TIMERS.get(this.env.TIMERS.idFromName('vapid-keys'))
    const auth = await keys.vapidHeader(job.endpoint)
    // nessun contenuto: niente da cifrare e niente dati che escono dal telefono
    await fetch(job.endpoint, {
      method: 'POST',
      headers: { Authorization: auth, TTL: '120', Urgency: 'high', 'Content-Length': '0' },
    }).catch(() => {})
  }
}
