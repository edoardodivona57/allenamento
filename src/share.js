import { tr } from './i18n.js'
import { uid } from './store.js'
import { muscleById } from './exercises.js'

// Una scheda condivisa contiene solo la struttura: nome, giorni, esercizi.
// Niente storico, pesi, misure o profilo.
const strip = (p) => ({
  v: 1,
  name: p.name,
  sessionsPerWeek: p.sessionsPerWeek,
  meso: p.meso ? { weeks: p.meso.weeks, deload: p.meso.deload } : undefined,
  days: p.days.map((d) => ({
    name: d.name,
    exercises: d.exercises.map(({ name, sets, reps, rest, rir, notes, muscles, superset, drops, dropOn, dropFrom, dropPct, backoff, backoffPct, backoffReps }) => ({
      name, sets, reps, rest, rir, notes, muscles,
      ...(superset ? { superset: true } : {}),
      ...(Number(drops) > 0 ? { drops, dropOn, dropFrom, dropPct } : {}),
      ...(backoff && !(Number(drops) > 0) ? { backoff: true, backoffPct, backoffReps } : {}),
    })),
  })),
})

const toB64url = (bytes) => {
  let s = ''
  bytes.forEach((b) => (s += String.fromCharCode(b)))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const fromB64url = (str) => {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream))
  return new Uint8Array(await res.arrayBuffer())
}

// Codice: "z" + deflate compresso (se il browser lo supporta), altrimenti "j" + JSON
export async function encodeProgram(program) {
  const bytes = new TextEncoder().encode(JSON.stringify(strip(program)))
  if (typeof CompressionStream !== 'undefined') {
    try {
      return 'z' + toB64url(await pipe(bytes, new CompressionStream('deflate-raw')))
    } catch {
      /* uso il formato semplice */
    }
  }
  return 'j' + toB64url(bytes)
}

export async function decodeProgram(code) {
  const raw = code.trim()
  // "d" + id: link corto, la scheda è un file pubblico su Google Drive
  // "p" + id: scheda privata, condivisa solo con un account Google (la gestisce ImportSheet)
  if (raw[0] === 'p') throw Object.assign(new Error('privateFile'), { code: 'privateFile' })
  if (raw[0] === 'd') {
    const { fetchDriveFile } = await import('./driveLink.js')
    return validate(JSON.parse(await fetchDriveFile({ kind: 'file', id: raw.slice(1) })))
  }
  let bytes = fromB64url(raw.slice(1))
  if (raw[0] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'))
  else if (raw[0] !== 'j') throw new Error('formato')
  const data = JSON.parse(new TextDecoder().decode(bytes))
  return validate(data)
}

// Limiti per le schede importate (link, codice, file, Drive): ogni campo viene controllato e ripulito,
// così un file malformato non può mettere valori strani nell'app.
export const LIMITS = { name: 40, dayName: 30, days: 14, exPerDay: 30, exName: 80, sets: 20, reps: 20, rest: 1800, notes: 500, rir: 10, drops: 5, mesoWeeks: 16 }

// eslint-disable-next-line no-control-regex -- toglie di proposito i caratteri di controllo dai testi importati
const str = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '')
const int = (v, min, max, fb) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb
}
const strList = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && Object.hasOwn(muscleById, x)))].slice(0, 20) : [])

function cleanExercise(e) {
  if (!e || typeof e !== 'object') return null
  const name = str(e.name, LIMITS.exName)
  if (!name) return null
  const drops = int(e.drops, 0, LIMITS.drops, 0)
  const out = {
    name,
    sets: int(e.sets, 1, LIMITS.sets, 3),
    reps: str(e.reps, LIMITS.reps) || '10',
    rest: int(e.rest, 0, LIMITS.rest, 0),
    rir: str(e.rir, LIMITS.rir),
    notes: str(e.notes, LIMITS.notes),
  }
  if (e.muscles && typeof e.muscles === 'object') {
    const primary = strList(e.muscles.primary)
    const secondary = strList(e.muscles.secondary)
    if (primary.length || secondary.length) out.muscles = { primary, secondary }
  }
  if (e.superset === true) out.superset = true
  if (drops > 0) {
    out.drops = drops
    out.dropOn = ['all', 'from'].includes(e.dropOn) ? e.dropOn : 'last'
    out.dropFrom = int(e.dropFrom, 1, LIMITS.sets, 2)
    out.dropPct = int(e.dropPct, 5, 50, 20)
  } else if (e.backoff === true) {
    out.backoff = true
    out.backoffPct = int(e.backoffPct, 5, 50, 10)
    out.backoffReps = str(e.backoffReps, LIMITS.reps)
  }
  return out
}

// Controlla e ripulisce una scheda; lancia un errore se non è una scheda di Gym Bro
export function validate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(tr('scheda non valida', 'invalid program'))
  const name = str(data.name, LIMITS.name)
  if (!name || !Array.isArray(data.days) || !data.days.length) throw new Error(tr('scheda non valida', 'invalid program'))
  if (data.days.length > LIMITS.days) throw new Error(tr('troppi giorni', 'too many days'))
  const days = data.days.map((d, i) => {
    if (!d || typeof d !== 'object') throw new Error(tr('giorno non valido', 'invalid day'))
    if (Array.isArray(d.exercises) && d.exercises.length > LIMITS.exPerDay) throw new Error(tr('troppi esercizi', 'too many exercises'))
    return {
      name: str(d.name, LIMITS.dayName) || tr('Giorno {0}', 'Day {0}', [i + 1]),
      exercises: (Array.isArray(d.exercises) ? d.exercises : []).map(cleanExercise).filter(Boolean),
    }
  })
  const spw = int(data.sessionsPerWeek, 1, 14, undefined)
  const weeks = data.meso && typeof data.meso === 'object' ? int(data.meso.weeks, 1, LIMITS.mesoWeeks, null) : null
  return {
    name,
    ...(spw ? { sessionsPerWeek: spw } : {}),
    meso: weeks ? { weeks, deload: data.meso.deload === true } : undefined,
    days,
  }
}

// Da un link, un codice o un testo che li contiene, ricava il codice
export function extractCode(text) {
  if (String(text).length > 200000) return null
  const m = String(text).match(/import=([zjdp][A-Za-z0-9_-]+)/)
  if (m) return m[1]
  const t = String(text).trim()
  return /^[zjdp][A-Za-z0-9_-]+$/.test(t) ? t : null
}

export function shareUrl(code) {
  const base = window.location.href.split('#')[0]
  return `${base}#import=${code}`
}

// Trasforma la scheda condivisa in un programma nuovo, con id nuovi
export function toProgram(shared, existingNames = []) {
  let name = shared.name || tr('Scheda importata', 'Imported program')
  if (existingNames.includes(name)) name = tr('{0} (importata)', '{0} (imported)', [name])
  return {
    id: uid(),
    name,
    sessionsPerWeek: shared.sessionsPerWeek,
    meso: shared.meso ? { ...shared.meso, start: null } : null,
    days: shared.days.map((d) => ({
      id: uid(),
      name: d.name || tr('Giorno', 'Day'),
      exercises: (d.exercises || []).map((e) => ({
        id: uid(),
        name: e.name || tr('Esercizio', 'Exercise'),
        sets: Number(e.sets) || 3,
        reps: e.reps ?? '10',
        rest: Number(e.rest) || 0,
        rir: e.rir ?? '',
        notes: e.notes || '',
        ...(e.muscles ? { muscles: e.muscles } : {}),
        ...(e.superset ? { superset: true } : {}),
        ...(Number(e.drops) > 0 ? { drops: Math.min(5, Number(e.drops)), dropOn: ['all', 'from'].includes(e.dropOn) ? e.dropOn : 'last', dropFrom: Number(e.dropFrom) || 2, dropPct: Number(e.dropPct) || 20 } : {}),
        ...(e.backoff && !(Number(e.drops) > 0) ? { backoff: true, backoffPct: Number(e.backoffPct) || 10, backoffReps: e.backoffReps ?? '' } : {}),
      })),
    })),
  }
}

export const isStandalone = () =>
  window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches

export function programFile(program) {
  const json = JSON.stringify({ type: 'allenamento-scheda', ...strip(program) }, null, 2)
  const name = `${program.name.replace(/[^\w\- ]+/g, '').trim() || tr('scheda', 'program')}.json`
  return new File([json], name, { type: 'application/json' })
}
