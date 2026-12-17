// Copia automatica interna (IndexedDB, separata da localStorage).
// - "latest": sovrascritta a ogni modifica (dopo 2 s senza altre modifiche)
// - una copia per giorno, tenute le ultime 7
// Protegge da errori e modifiche sbagliate; non sopravvive alla cancellazione dell'app.

const DB = 'gym-bro-backup'
const STORE = 'snapshots'
const DAYS_KEPT = 7

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'))
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx(mode, fn) {
  return open().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode)
        const out = fn(t.objectStore(STORE))
        t.oncomplete = () => {
          db.close()
          resolve(out?.result ?? out)
        }
        t.onerror = () => reject(t.error)
      }),
  )
}

const dayKey = (iso) => 'day-' + iso.slice(0, 10)

export async function saveSnapshot(data) {
  const savedAt = new Date().toISOString()
  const snap = { savedAt, data }
  await tx('readwrite', (s) => {
    s.put(snap, 'latest')
    s.put(snap, dayKey(savedAt))
  })
  const keys = (await tx('readonly', (s) => s.getAllKeys())) || []
  const days = keys.filter((k) => String(k).startsWith('day-')).sort()
  const old = days.slice(0, Math.max(0, days.length - DAYS_KEPT))
  if (old.length) await tx('readwrite', (s) => old.forEach((k) => s.delete(k)))
  return savedAt
}

// Elenco copie: ultima + giornaliere (più recente prima), senza duplicare la giornaliera di oggi
export async function listSnapshots() {
  try {
    const keys = (await tx('readonly', (s) => s.getAllKeys())) || []
    const all = await Promise.all(keys.map(async (k) => ({ key: k, ...(await tx('readonly', (s) => s.get(k))) })))
    const latest = all.find((x) => x.key === 'latest')
    const days = all
      .filter((x) => String(x.key).startsWith('day-'))
      .sort((a, b) => (a.key < b.key ? 1 : -1))
      .filter((x) => !latest || x.savedAt !== latest.savedAt)
    return [...(latest ? [latest] : []), ...days].filter((x) => x.data)
  } catch {
    return []
  }
}

// Chiede al browser di non cancellare i dati dell'app in automatico
export function requestPersistence() {
  try {
    navigator.storage?.persist?.()
  } catch {
    /* non supportato */
  }
}
