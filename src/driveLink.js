import { tr } from './i18n.js'
// Import di una scheda da un link pubblico di Google Drive ("Chiunque abbia il link"), anche di altre persone.
// Non serve accedere a Google: si legge con la chiave API del progetto (src/googleConfig.js).
import { GOOGLE_API_KEY } from './googleConfig.js'

// Una scheda pesa pochi KB: oltre 1 MB non è un file di Gym Bro
export const MAX_SHEET_BYTES = 1024 * 1024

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
  private: tr('Non riesco ad aprire il file. Chiedi a chi lo ha condiviso di impostare l’accesso su “Chiunque abbia il link”.', 'I can\'t open the file. Ask the person who shared it to set access to “Anyone with the link”.'),
  folder: tr('Questo è il link di una cartella: apri il file .json dentro la cartella e copia il link del file.', 'This is a folder link: open the .json file inside the folder and copy the file\'s link.'),
  unknown: tr('Non riesco a leggere l’indirizzo del file da questo link di Drive.', 'I can\'t read the file address from this Drive link.'),
  gdoc: tr('Questo è un documento o un foglio Google: serve il file .json esportato da Gym Bro.', 'This is a Google Doc or Sheet: you need the .json file exported from Gym Bro.'),
  tooBig: tr('Il file è troppo grande per essere una scheda di Gym Bro (massimo 1 MB).', 'The file is too large to be a Gym Bro program (max 1 MB).'),
  format: tr('Il file non è in formato .json: serve il file esportato da Gym Bro.', 'The file isn\'t in .json format: you need the file exported from Gym Bro.'),
  network: tr('Nessuna connessione: riprova quando sei online.', 'No connection: try again when you\'re online.'),
  unavailable: tr('L’import da Google Drive non è ancora attivo in questa versione dell’app.', 'Import from Google Drive isn\'t active yet in this version of the app.'),
  generic: tr('Non sono riuscito a scaricare il file da Google Drive. Riprova.', 'I couldn\'t download the file from Google Drive. Try again.'),
}
export const driveLinkError = (code) => ERR[code] || ERR.generic
const fail = (code) => Object.assign(new Error(code), { code })

// Scarica il contenuto del file pubblico, dopo aver controllato tipo e dimensione
export async function fetchDriveFile(link) {
  if (link.kind !== 'file') throw fail(link.kind)
  if (!GOOGLE_API_KEY) throw fail('unavailable')
  const headers = link.resourceKey ? { 'X-Goog-Drive-Resource-Keys': `${link.id}/${link.resourceKey}` } : {}
  const get = async (q) => {
    const p = new URLSearchParams({ supportsAllDrives: 'true', key: GOOGLE_API_KEY, ...q })
    try {
      return await fetch(`https://www.googleapis.com/drive/v3/files/${link.id}?${p}`, { headers })
    } catch {
      throw fail('network')
    }
  }
  const httpFail = (res) => fail(res.status === 403 || res.status === 404 ? 'private' : 'generic')

  // 1) tipo e dimensione, prima di scaricare
  const mr = await get({ fields: 'name,mimeType,size' })
  if (!mr.ok) throw httpFail(mr)
  const meta = await mr.json()
  if (String(meta.mimeType || '').startsWith('application/vnd.google-apps')) throw fail('gdoc')
  const isJson = /\.json$/i.test(meta.name || '') || /json|text\/plain/.test(meta.mimeType || '')
  if (!isJson) throw fail('format')
  if (Number(meta.size) > MAX_SHEET_BYTES) throw fail('tooBig')

  // 2) contenuto, ricontrollando la dimensione reale
  const res = await get({ alt: 'media' })
  if (!res.ok) throw httpFail(res)
  const text = await res.text()
  if (text.length > MAX_SHEET_BYTES) throw fail('tooBig')
  return text
}
