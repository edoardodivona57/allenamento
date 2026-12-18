// Lingua e unità di misura.
// I testi sono scritti nel codice in italiano e inglese: tr('Testo', 'Text').
// Tedesco, francese e spagnolo stanno in src/locales/<lingua>.js, con la frase italiana come chiave
// (se manca una traduzione si usa l'inglese).
// I dati restano sempre salvati in kg e cm: le unità cambiano solo come i numeri vengono mostrati e inseriti.
const STORE_KEY = 'allenamento-data-v1'

export const LANGS = [
  { id: 'it', name: 'Italiano', locale: 'it-IT' },
  { id: 'en', name: 'English', locale: 'en-GB' },
  { id: 'de', name: 'Deutsch', locale: 'de-DE' },
  { id: 'fr', name: 'Français', locale: 'fr-FR' },
  { id: 'es', name: 'Español', locale: 'es-ES' },
]

const phoneLang = () => {
  const list = typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : []
  for (const l of list) {
    const id = String(l || '').slice(0, 2).toLowerCase()
    if (LANGS.some((x) => x.id === id)) return id
  }
  return 'it'
}
const usesImperial = () => typeof navigator !== 'undefined' && /^en-US$/i.test(navigator.language || '')

export const prefsOf = (data) => {
  const s = data?.settings || {}
  const lang = LANGS.some((x) => x.id === s.lang) ? s.lang : phoneLang()
  return {
    lang,
    dateOrder: s.dateOrder === 'dmy' || s.dateOrder === 'mdy' ? s.dateOrder : 'auto',
    clock: s.clock === '12' || s.clock === '24' ? s.clock : 'auto',
    weight: s.weightUnit === 'lb' || s.weightUnit === 'kg' ? s.weightUnit : usesImperial() ? 'lb' : 'kg',
    length: s.lengthUnit === 'in' || s.lengthUnit === 'cm' ? s.lengthUnit : usesImperial() ? 'in' : 'cm',
  }
}

const readStored = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {}
  } catch {
    return {}
  }
}

let current = prefsOf(readStored())
let dict = null

// Da chiamare prima di disegnare l'app: carica il dizionario della lingua scelta
export async function loadLocale() {
  current = prefsOf(readStored())
  if (typeof document !== 'undefined') document.documentElement.lang = current.lang
  if (current.lang === 'de') dict = (await import('./locales/de.js')).default
  else if (current.lang === 'fr') dict = (await import('./locales/fr.js')).default
  else if (current.lang === 'es') dict = (await import('./locales/es.js')).default
  else dict = null
}

// Salva lingua o unità e riapre l'app (i testi calcolati all'avvio si aggiornano tutti)
export function applyPrefs(patch, reopen = { name: 'settings' }) {
  const d = readStored()
  d.settings = { ...(d.settings || {}), ...patch }
  localStorage.setItem(STORE_KEY, JSON.stringify(d))
  try {
    sessionStorage.setItem('gym-bro-view', JSON.stringify(reopen))
  } catch {
    /* niente */
  }
  window.location.reload()
}

export const prefs = () => current
export const lang = () => current.lang
export const locale = () => (current.lang === 'en' && current.weight === 'lb' ? 'en-US' : LANGS.find((x) => x.id === current.lang).locale)

// tr('Ultimo backup {0} giorni fa', 'Last backup {0} days ago', [n])
export const tr = (it, en, vars) => {
  let s = current.lang === 'it' ? it : current.lang === 'en' ? en : dict?.[it] ?? en
  if (vars) s = s.replace(/\{(\d+)\}/g, (_, i) => vars[i])
  return s
}

// Unità
const LB = 2.20462262
const IN = 2.54
const blank = (v) => v == null || v === ''
export const wUnit = () => current.weight
export const lUnit = () => current.length
export const isLb = () => current.weight === 'lb'
// kg salvati → numero da mostrare, e viceversa
export const toW = (kg) => (blank(kg) || isNaN(Number(kg)) ? kg : current.weight === 'lb' ? Number(kg) * LB : Number(kg))
export const fromW = (v) => (blank(v) || isNaN(Number(v)) ? v : current.weight === 'lb' ? Number(v) / LB : Number(v))
export const toL = (cm) => (blank(cm) || isNaN(Number(cm)) ? cm : current.length === 'in' ? Number(cm) / IN : Number(cm))
export const fromL = (v) => (blank(v) || isNaN(Number(v)) ? v : current.length === 'in' ? Number(v) * IN : Number(v))
export const fmtNum = (x, d = 1) => Number(x).toLocaleString(locale(), { maximumFractionDigits: d })

// Peso in kg salvato → testo da mostrare nell'unità scelta ("102,5" o "225")
export const showW = (kg, d) => (blank(kg) || isNaN(Number(kg)) ? '' : fmtNum(toW(kg), d ?? (current.weight === 'lb' ? 1 : 2)))
export const showL = (cm, d = 1) => (blank(cm) || isNaN(Number(cm)) ? '' : fmtNum(toL(cm), d))
// Numero semplice (senza separatori locali) per i campi di inserimento
const r = (x, d) => String(Math.round(x * 10 ** d) / 10 ** d)
export const inputW = (kg) => (blank(kg) || isNaN(Number(kg)) ? '' : r(toW(kg), current.weight === 'lb' ? 1 : 2))
export const inputL = (cm) => (blank(cm) || isNaN(Number(cm)) ? '' : r(toL(cm), 1))
// Testo scritto dall'utente nell'unità scelta → valore da salvare (kg o cm, stringa come nei dati)
const parseIn = (t, from, identity) => {
  if (identity || t === '') return t
  const n = Number(String(t).replace(',', '.'))
  return isNaN(n) ? '' : String(Math.round(from(n) * 10000) / 10000)
}
export const saveW = (t) => parseIn(t, fromW, current.weight === 'kg')
export const saveL = (t) => parseIn(t, fromL, current.length === 'cm')
// Altezza in piedi e pollici (5′ 11″)
export const feetInches = (cm) => {
  const inch = Math.round(Number(cm) / IN)
  return `${Math.floor(inch / 12)}′ ${inch % 12}″`
}

// Date e ore nella lingua scelta, con ordine giorno/mese e orologio 12/24 h dalle impostazioni.
// In inglese l'ordine sceglie la variante (16 Dec / Dec 16); nelle altre lingue scambio giorno e mese.
const dayFirst = (loc) => {
  const p = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }).formatToParts(new Date(2024, 0, 16)).map((x) => x.type)
  return p.indexOf('day') < p.indexOf('month')
}
const dateLocale = () => {
  if (current.lang === 'en' && current.dateOrder !== 'auto') return current.dateOrder === 'mdy' ? 'en-US' : 'en-GB'
  return current.lang === 'en' && /^en-US$/i.test(navigator.language || '') ? 'en-US' : locale()
}
export function fmtDate(d, opts) {
  const date = d instanceof Date ? d : new Date(d)
  const loc = dateLocale()
  const o = { ...opts }
  if (o.hour && current.clock !== 'auto') o.hour12 = current.clock === '12'
  const f = new Intl.DateTimeFormat(loc, o)
  const want = current.dateOrder === 'auto' ? null : current.dateOrder === 'dmy'
  if (want == null || !o.day || !o.month || dayFirst(loc) === want) return f.format(date)
  const parts = f.formatToParts(date)
  const i = parts.findIndex((p) => p.type === 'day')
  const j = parts.findIndex((p) => p.type === 'month')
  ;[parts[i], parts[j]] = [parts[j], parts[i]]
  return parts.map((p) => p.value).join('')
}
export const monthFirst = () => (current.dateOrder === 'auto' ? !dayFirst(dateLocale()) : current.dateOrder === 'mdy')
