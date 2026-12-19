import { tr } from './i18n.js'
// Backup su Google Drive, senza server.
// - Accesso con OAuth "token" via redirect (in una PWA sulla Home di iPhone i popup non sono affidabili).
// - Permesso minimo: drive.file = l'app vede solo i file e le cartelle che crea lei.
// - Un solo file, gym-bro-backup.json, nella cartella scelta: sovrascritto a ogni modifica.
// - Il token dura un'ora e senza server non si può rinnovare in silenzio: quando scade e ci sono
//   modifiche da salvare, all'apertura dell'app faccio un rinnovo rapido (redirect con prompt=none).
import { useSyncExternalStore } from 'react'
import { GOOGLE_CLIENT_ID } from './googleConfig.js'

export const CLIENT_ID = GOOGLE_CLIENT_ID || import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
export const driveAvailable = () => !!CLIENT_ID

const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const FILE_NAME = 'gym-bro-backup.json'
const FOLDER_MIME = 'application/vnd.google-apps.folder'
export const DEFAULT_FOLDER = 'Gym Bro'

const TOKEN_KEY = 'gym-bro-drive-token'
const STATE_KEY = 'gym-bro-drive'
const INTENT_KEY = 'gym-bro-drive-intent'
const SILENT_KEY = 'gym-bro-drive-silent-at'

const read = (k, fb) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? fb
  } catch {
    return fb
  }
}
const write = (k, v) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)))

// ---- Stato (fuori dai dati dell'app, così il backup non cambia a ogni salvataggio) ----
// { folderId, folderName, fileId, email, lastSyncAt, syncedHash, status: 'ok'|'pending'|'syncing'|'reconnect'|'error', error }
let state = read(STATE_KEY, {})
const listeners = new Set()
function setState(patch) {
  state = { ...state, ...patch }
  write(STATE_KEY, state)
  listeners.forEach((l) => l())
}
export const driveState = () => state
export const useDrive = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  )
export const driveConnected = () => !!state.folderId

// ---- Token ----
const token = () => {
  const t = read(TOKEN_KEY, null)
  return t && t.exp > Date.now() + 60000 ? t.value : null
}
export const tokenValid = () => !!token()

const redirectUri = () => window.location.origin + window.location.pathname.replace(/index\.html$/, '')

// intent: { type: 'connect', folderName } | { type: 'restore' } | { type: 'sync' } | { type: 'folder', folderName }
export function startAuth(intent, { silent = false } = {}) {
  const nonce = Math.random().toString(36).slice(2)
  write(INTENT_KEY, { ...intent, nonce, silent })
  // riapro la stessa schermata al ritorno
  try {
    if (window.__gymBroView) sessionStorage.setItem('gym-bro-view', JSON.stringify(window.__gymBroView))
  } catch {
    /* non disponibile */
  }
  const p = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPE,
    state: nonce,
    include_granted_scopes: 'true',
    prompt: silent ? 'none' : 'select_account',
  })
  // per il backup propongo subito l'account del backup (per approvare una scheda invece si sceglie liberamente)
  if (state.email && intent.type !== 'approve') p.set('login_hint', state.email)
  window.location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + p)
}

// Al caricamento: legge il risultato del login dall'indirizzo (#access_token=... oppure #error=...)
// Restituisce l'azione da completare, oppure null.
export function consumeAuthRedirect() {
  const h = window.location.hash
  if (!/(access_token|error)=/.test(h) || !/state=/.test(h)) return null
  const p = new URLSearchParams(h.slice(1))
  history.replaceState(null, '', window.location.pathname + window.location.search)
  const intent = read(INTENT_KEY, null)
  write(INTENT_KEY, null)
  if (!intent || intent.nonce !== p.get('state')) return null
  if (p.get('access_token')) {
    write(TOKEN_KEY, { value: p.get('access_token'), exp: Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 })
    return intent
  }
  // rinnovo silenzioso non riuscito (sessione Google scaduta): serve un tocco su "Ricollega"
  if (intent.silent) setState({ status: 'reconnect' })
  else if (p.get('error') !== 'access_denied') setState({ status: 'error', error: tr('Accesso a Google non riuscito.', 'Google sign-in failed.') })
  return null
}

// ---- API Drive ----
async function api(path, { method = 'GET', body, headers = {}, raw = false, upload = false } = {}) {
  const t = token()
  if (!t) {
    const e = new Error('expired')
    e.code = 401
    throw e
  }
  const res = await fetch(`https://www.googleapis.com/${upload ? 'upload/' : ''}drive/v3/${path}`, {
    method,
    body,
    headers: { Authorization: `Bearer ${t}`, ...headers },
  })
  if (res.status === 401) {
    write(TOKEN_KEY, null)
    const e = new Error('expired')
    e.code = 401
    throw e
  }
  if (!res.ok) {
    const e = new Error(`Drive ${res.status}`)
    e.code = res.status
    throw e
  }
  return raw ? res.text() : res.json()
}
const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
const list = (query, fields = 'files(id,name,parents,modifiedTime,version)') =>
  api(`files?${new URLSearchParams({ q: query, fields, orderBy: 'modifiedTime desc', pageSize: '10', spaces: 'drive' })}`).then((r) => r.files || [])

async function ensureFolder(name) {
  const found = await list(`name='${q(name)}' and mimeType='${FOLDER_MIME}' and trashed=false`)
  if (found[0]) return found[0].id
  const f = await api('files?fields=id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME }),
  })
  return f.id
}

const findBackupIn = (folderId) => list(`name='${FILE_NAME}' and '${folderId}' in parents and trashed=false`).then((f) => f[0] || null)
export const findAnyBackup = () => list(`name='${FILE_NAME}' and trashed=false`).then((f) => f[0] || null)
export const downloadBackup = (fileId) => api(`files/${fileId}?alt=media`, { raw: true })

async function getEmail() {
  try {
    return (await api('about?fields=user(emailAddress)')).user?.emailAddress || ''
  } catch {
    return ''
  }
}

// Collega una cartella (la crea se non esiste). Restituisce l'eventuale backup già presente.
export async function linkFolder(folderName) {
  const name = folderName.trim() || DEFAULT_FOLDER
  const folderId = await ensureFolder(name)
  const existing = await findBackupIn(folderId)
  const email = state.email || (await getEmail())
  setState({ folderId, folderName: name, fileId: existing?.id || null, email, status: 'pending', error: null, syncedHash: null, remoteVersion: existing?.version || null, lastSyncAt: existing?.modifiedTime || null })
  return existing
}

// Sposta il backup in un'altra cartella (creata da Gym Bro)
export async function changeFolder(folderName) {
  const name = folderName.trim() || DEFAULT_FOLDER
  const folderId = await ensureFolder(name)
  if (state.fileId && state.folderId && folderId !== state.folderId) {
    try {
      await api(`files/${state.fileId}?addParents=${folderId}&removeParents=${state.folderId}&fields=id`, { method: 'PATCH' })
    } catch {
      setState({ fileId: null }) // file non più raggiungibile: ne creo uno nuovo
    }
  }
  setState({ folderId, folderName: name })
}

export function disconnect() {
  // Revoco l'accesso anche presso Google, non solo sul telefono (best practice OAuth)
  const t = read(TOKEN_KEY, null)?.value
  if (t) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'token=' + encodeURIComponent(t) }).catch(() => {})
  write(TOKEN_KEY, null)
  state = {}
  write(STATE_KEY, null)
  listeners.forEach((l) => l())
}

export function hashOf(json) {
  let h = 5381
  for (let i = 0; i < json.length; i++) h = ((h << 5) + h + json.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

// Carica il backup (crea il file la prima volta, poi lo sovrascrive)
// Account dell'accesso attuale (in cache nel token): il backup si salva solo con l'account del backup
async function tokenEmail() {
  const t = read(TOKEN_KEY, null)
  if (!t) return ''
  if (t.email) return t.email
  const email = await getEmail()
  if (email) write(TOKEN_KEY, { ...t, email })
  return email
}

// Drive tiene al massimo 100 versioni e il backup si salva a ogni modifica: fisso la prima versione
// di ogni giorno ("conserva per sempre"), così si può tornare indietro di giorni, non solo di ore. Ne tengo 30.
const KEEP_DAYS = 30
async function keepDaily(revId) {
  const day = new Date().toISOString().slice(0, 10)
  if (!revId || state.keptDay === day) return
  setState({ keptDay: day })
  try {
    await api(`files/${state.fileId}/revisions/${revId}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keepForever: true }) })
    const kept = [...(state.kept || []), revId]
    while (kept.length > KEEP_DAYS) {
      const old = kept.shift()
      api(`files/${state.fileId}/revisions/${old}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keepForever: false }) }).catch(() => {})
    }
    setState({ kept })
  } catch {
    /* non essenziale */
  }
}

export async function uploadBackup(json, hash) {
  if (!state.folderId) return
  setState({ status: 'syncing' })
  try {
    // 1) accesso fatto con un altro account Google (es. per approvare una scheda): non tocco il backup
    if (state.email) {
      const who = await tokenEmail()
      if (who && who.toLowerCase() !== state.email.toLowerCase()) {
        setState({ status: 'otherAccount', otherEmail: who })
        return
      }
    }
    // 2) il backup su Drive è stato cambiato da un altro dispositivo (o da Safari, che su iPhone ha una memoria separata):
    //    non lo sovrascrivo con dati che potrebbero essere più vecchi, chiedo cosa fare
    if (state.fileId && !state.force) {
      let remote = null
      try {
        remote = await api(`files/${state.fileId}?fields=version,modifiedTime,trashed`)
      } catch (e) {
        if (e.code !== 404) throw e
      }
      if (remote && !remote.trashed) {
        const changed = state.remoteVersion
          ? String(remote.version) !== String(state.remoteVersion)
          : !state.lastSyncAt || new Date(remote.modifiedTime) - new Date(state.lastSyncAt) > 60000
        if (changed) {
          setState({ status: 'conflict', remoteModified: remote.modifiedTime })
          return
        }
      }
    }
    if (state.fileId) {
      try {
        const r = await api(`files/${state.fileId}?uploadType=media&fields=id,version,headRevisionId`, {
          method: 'PATCH',
          upload: true,
          headers: { 'Content-Type': 'application/json' },
          body: json,
        })
        setState({ remoteVersion: r.version || null })
        keepDaily(r.headRevisionId)
      } catch (e) {
        if (e.code !== 404) throw e
        setState({ fileId: null }) // il file è stato cancellato su Drive: lo ricreo
      }
    }
    if (!state.fileId) {
      const boundary = 'gymbro' + Math.random().toString(36).slice(2)
      const meta = JSON.stringify({ name: FILE_NAME, parents: [state.folderId], mimeType: 'application/json' })
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`
      const f = await api('files?uploadType=multipart&fields=id,version', {
        method: 'POST',
        upload: true,
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      })
      setState({ fileId: f.id, remoteVersion: f.version || null })
    }
    setState({ status: 'ok', lastSyncAt: new Date().toISOString(), syncedHash: hash, error: null, force: false, remoteModified: null, otherEmail: null })
  } catch (e) {
    if (e.code === 401) setState({ status: 'pending' })
    else if (e.code === 404) setState({ status: 'error', error: tr('Cartella non trovata su Drive. Scegli di nuovo la cartella.', 'Folder not found on Drive. Choose the folder again.') })
    else setState({ status: 'error', error: navigator.onLine === false ? tr('Offline: salverò appena torna la connessione.', 'Offline: I\'ll save as soon as the connection is back.') : tr('Salvataggio su Drive non riuscito.', 'Saving to Drive failed.') })
  }
}

export const setDriveStatus = (patch) => setState(patch)

// Versioni precedenti del backup: Drive le tiene per 30 giorni (fino a 100). Le più recenti prima.
export async function listRevisions() {
  if (!state.fileId) return []
  const r = await api(`files/${state.fileId}/revisions?${new URLSearchParams({ fields: 'revisions(id,modifiedTime,size)', pageSize: '200' })}`)
  return (r.revisions || []).reverse()
}
export const downloadRevision = (revId) => api(`files/${state.fileId}/revisions/${revId}?alt=media`, { raw: true })

// Collega il backup trovato su Drive (es. dopo un ripristino su un telefono nuovo)
export async function adoptBackup(file) {
  const folderId = file.parents?.[0] || null
  let folderName = DEFAULT_FOLDER
  try {
    if (folderId) folderName = (await api(`files/${folderId}?fields=name`)).name || folderName
  } catch {
    /* cartella non leggibile: tengo il nome predefinito */
  }
  const email = state.email || (await getEmail())
  setState({ folderId, folderName, fileId: file.id, email, status: 'ok', error: null, syncedHash: null, remoteVersion: file.version || null, lastSyncAt: file.modifiedTime || null, force: false })
}

// Rinnovo silenzioso: al massimo una volta ogni 10 minuti, per non entrare in un ciclo
export function silentRenewAllowed() {
  const last = Number(localStorage.getItem(SILENT_KEY)) || 0
  return Date.now() - last > 10 * 60 * 1000
}
export function silentRenew() {
  localStorage.setItem(SILENT_KEY, String(Date.now()))
  startAuth({ type: 'sync' }, { silent: true })
}

// Risultato del login letto una sola volta, al caricamento della pagina
let initialIntent = typeof window !== 'undefined' ? consumeAuthRedirect() : null
export function takeInitialIntent() {
  const i = initialIntent
  initialIntent = null
  return i
}

// Salva una scheda nella cartella di Gym Bro (creata dall'app) e la rende leggibile da chiunque abbia il link.
// Restituisce il link da condividere. Il permesso drive.file basta: file e cartella li crea l'app.
export async function uploadSharedFile(file) {
  if (!state.folderId) {
    const e = new Error('noDrive')
    e.code = 'noDrive'
    throw e
  }
  const boundary = 'gymbro' + Math.random().toString(36).slice(2)
  const meta = JSON.stringify({ name: file.name, parents: [state.folderId], mimeType: 'application/json' })
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${await file.text()}\r\n--${boundary}--`
  const f = await api('files?uploadType=multipart&fields=id,name,webViewLink', {
    method: 'POST',
    upload: true,
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })
  await api(`files/${f.id}/permissions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  })
  return { id: f.id, name: f.name, folderName: state.folderName, url: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view?usp=sharing` }
}

// ---- Condivisione privata: la scheda la vede solo l'account Google indicato ----
// Il file sta nella cartella Gym Bro dell'allenatore (creato dall'app, quindi basta drive.file)
// e viene condiviso con permissions type "user". Aggiornare la scheda riscrive lo stesso file:
// l'atleta, che lo ha già approvato una volta, non deve approvarlo di nuovo.
function multipart(meta, text) {
  const boundary = 'gymbro' + Math.random().toString(36).slice(2)
  return {
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`,
  }
}

// Crea il file e lo condivide con l'email. Niente mail automatica di Google (lì il link non è cliccabile):
// l'invito con il link di Gym Bro lo manda l'allenatore dalla sua app di posta o di messaggi.
export async function sharePrivately({ text, name, email }) {
  if (!state.folderId) throw Object.assign(new Error('noDrive'), { code: 'noDrive' })
  const f = await api('files?uploadType=multipart&fields=id', { method: 'POST', upload: true, ...multipart({ name, parents: [state.folderId], mimeType: 'application/json' }, text) })
  try {
    await api(`files/${f.id}/permissions?${new URLSearchParams({ sendNotificationEmail: 'false' })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'user', emailAddress: email }),
    })
  } catch (e) {
    api(`files/${f.id}`, { method: 'DELETE', raw: true }).catch(() => {})
    if (e.code === 400) e.code = 'badEmail'
    throw e
  }
  return f.id
}

// Riscrive il contenuto del file già condiviso (stesso id, stessi permessi)
export const updateSharedFile = (fileId, text) =>
  api(`files/${fileId}?uploadType=media&fields=id`, { method: 'PATCH', upload: true, headers: { 'Content-Type': 'application/json' }, body: text })

// Toglie la condivisione: cancella il file (lo ha creato l'app), così l'atleta non lo vede più
export const deleteSharedFile = (fileId) =>
  api(`files/${fileId}`, { method: 'DELETE', raw: true }).catch((e) => {
    if (e.code !== 404) throw e
  })

// Atleta: legge un file privato che ha già approvato (o che ha creato lui). 404/403 = non ancora approvato
export async function fetchApprovedFile(fileId, maxBytes) {
  const meta = await api(`files/${fileId}?fields=name,mimeType,size,owners(emailAddress,displayName)`)
  if (String(meta.mimeType || '').startsWith('application/vnd.google-apps') || !/\.json$/i.test(meta.name || '')) throw Object.assign(new Error('format'), { code: 'format' })
  if (Number(meta.size) > maxBytes) throw Object.assign(new Error('tooBig'), { code: 'tooBig' })
  const text = await api(`files/${fileId}?alt=media`, { raw: true })
  if (text.length > maxBytes) throw Object.assign(new Error('tooBig'), { code: 'tooBig' })
  return { text, owner: meta.owners?.[0]?.emailAddress || '' }
}
export const currentToken = () => token()
