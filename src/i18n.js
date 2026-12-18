// Lingua e unità di misura.
// I dati restano sempre salvati in kg e cm: le unità cambiano solo come i numeri vengono mostrati e inseriti.
let current = { lang: 'it', weight: 'kg', length: 'cm' }

export const prefsOf = (data) => {
  const s = data?.settings || {}
  const guess = typeof navigator !== 'undefined' && !String(navigator.language || 'it').startsWith('it') ? 'en' : 'it'
  const lang = s.lang || guess
  return {
    lang,
    weight: s.weightUnit || (lang === 'en' && navigator.language === 'en-US' ? 'lb' : 'kg'),
    length: s.lengthUnit || (lang === 'en' && navigator.language === 'en-US' ? 'in' : 'cm'),
  }
}
export const setPrefs = (p) => {
  current = p
  if (typeof document !== 'undefined') document.documentElement.lang = p.lang
}
export const lang = () => current.lang
export const locale = () => (current.lang === 'en' ? 'en-GB' : 'it-IT')

// tr('Testo italiano', 'English text')
export const tr = (it, en) => (current.lang === 'en' ? en : it)

// Unità
const LB = 2.20462262
const IN = 2.54
export const wUnit = () => current.weight
export const lUnit = () => current.length
export const toWeight = (kg) => (kg == null || kg === '' ? kg : current.weight === 'lb' ? Number(kg) * LB : Number(kg))
export const fromWeight = (v) => (v == null || v === '' ? v : current.weight === 'lb' ? Number(v) / LB : Number(v))
export const toLength = (cm) => (cm == null || cm === '' ? cm : current.length === 'in' ? Number(cm) / IN : Number(cm))
export const fromLength = (v) => (v == null || v === '' ? v : current.length === 'in' ? Number(v) * IN : Number(v))
export const fmtNum = (x, d = 1) => Number(x).toLocaleString(locale(), { maximumFractionDigits: d })
