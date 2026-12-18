// Import di una scheda da un link pubblico di Google Drive ("Chiunque abbia il link"), anche di altre persone.
// Non serve accedere a Google: si legge con la chiave API del progetto (src/googleConfig.js).
import { GOOGLE_API_KEY } from './googleConfig.js'

export const driveImportAvailable = () => !!GOOGLE_API_KEY

// Riconosce un link di Google Drive e ne ricava l'id del file (ed eventuale resourcekey)
export function parseDriveLink(text) {
  const s = String(text).trim()
  if (!/(drive|docs)\.google\.com/.test(s)) return null
  if (/\/folders\//.test(s)) return { kind: 'folder' }
  const m = s.match(/\/d\/([A-Za-z0-9_-]{20,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{20,})/)
  if (!m) return { kind: 'unknown' }
  const rk = s.match(/[?&]resourcekey=([A-Za-z0-9_-]+)/)
  const gdoc = /docs\.google\.com\/(spreadsheets|document|presentation)/.test(s)
  return {
    kind: gdoc ? 'gdoc' : 'file',
    id: m[1],
    resourceKey: rk ? rk[1] : null,
  }
}

const ERR = {
  private: 'Non riesco ad aprire il file. Chiedi a chi lo ha condiviso di impostare l’accesso su “Chiunque abbia il link”.',
  folder: 'Questo è il link di una cartella: apri il file .json dentro la cartella e copia il link del file.',
  unknown: 'Non riesco a leggere l’indirizzo del file da questo link di Drive.',
  gdoc: 'Questo è un documento o un foglio Google: serve il file .json esportato da Gym Bro.',
  network: 'Nessuna connessione: riprova quando sei online.',
  unavailable: 'L’import da Google Drive non è ancora attivo in questa versione dell’app.',
  generic: 'Non sono riuscito a scaricare il file da Google Drive. Riprova.',
}
export const driveLinkError = (code) => ERR[code] || ERR.generic
const fail = (code) => Object.assign(new Error(code), { code })

// Scarica il contenuto del file pubblico
export async function fetchDriveFile(link) {
  if (link.kind !== 'file') throw fail(link.kind)
  if (!GOOGLE_API_KEY) throw fail('unavailable')
  const p = new URLSearchParams({
    alt: 'media',
    supportsAllDrives: 'true',
    key: GOOGLE_API_KEY,
  })
  const headers = link.resourceKey ? { 'X-Goog-Drive-Resource-Keys': `${link.id}/${link.resourceKey}` } : {}
  let res
  try {
    res = await fetch(`https://www.googleapis.com/drive/v3/files/${link.id}?${p}`, { headers })
  } catch {
    throw fail('network')
  }
  if (res.ok) return res.text()
  throw fail(res.status === 403 || res.status === 404 ? 'private' : 'generic')
}
