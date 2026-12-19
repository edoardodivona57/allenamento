// Google Picker: la finestra di Google in cui l'atleta approva la scheda privata che gli ha condiviso l'allenatore.
// Con il permesso drive.file Gym Bro può leggere solo i file scelti qui, non il resto del Drive.
// Serve il numero di progetto Google Cloud (è l'inizio del Client ID) e la chiave API con "Google Picker API" abilitata.
import { GOOGLE_API_KEY, GOOGLE_CLIENT_ID } from './googleConfig.js'
import { currentToken } from './drive.js'
import { locale } from './i18n.js'

const APP_ID = GOOGLE_CLIENT_ID.split('-')[0]
let loading = null

function loadPicker() {
  if (window.google?.picker) return Promise.resolve()
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://apis.google.com/js/api.js'
    s.onload = () => window.gapi.load('picker', { callback: resolve, onerror: reject })
    s.onerror = reject
    document.head.appendChild(s)
  }).catch((e) => {
    loading = null
    throw e
  })
  return loading
}

// Mostra solo il file del link. Restituisce l'id approvato, oppure null se l'atleta annulla.
export async function approveFile(fileId) {
  const token = currentToken()
  if (!token) throw Object.assign(new Error('expired'), { code: 401 })
  try {
    await loadPicker()
  } catch {
    throw Object.assign(new Error('picker'), { code: navigator.onLine === false ? 'network' : 'picker' })
  }
  const g = window.google.picker
  return new Promise((resolve) => {
    const view = new g.DocsView(g.ViewId.DOCS).setMode(g.DocsViewMode.LIST)
    if (fileId && view.setFileIds) view.setFileIds(fileId)
    new g.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(GOOGLE_API_KEY)
      .setAppId(APP_ID)
      .setLocale(String(locale()).slice(0, 2))
      .setOrigin(window.location.protocol + '//' + window.location.host)
      .setCallback((d) => {
        if (d.action === g.Action.PICKED) resolve(d.docs?.[0]?.id || null)
        else if (d.action === g.Action.CANCEL) resolve(null)
      })
      .build()
      .setVisible(true)
  })
}
