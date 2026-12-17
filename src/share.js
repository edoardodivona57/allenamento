import { uid } from './store.js'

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
  let bytes = fromB64url(raw.slice(1))
  if (raw[0] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'))
  else if (raw[0] !== 'j') throw new Error('formato')
  const data = JSON.parse(new TextDecoder().decode(bytes))
  return validate(data)
}

export function validate(data) {
  if (!data || typeof data.name !== 'string' || !Array.isArray(data.days)) throw new Error('scheda non valida')
  return data
}

// Da un link, un codice o un testo che li contiene, ricava il codice
export function extractCode(text) {
  const m = String(text).match(/import=([zj][A-Za-z0-9_-]+)/)
  if (m) return m[1]
  const t = String(text).trim()
  return /^[zj][A-Za-z0-9_-]+$/.test(t) ? t : null
}

export function shareUrl(code) {
  const base = window.location.href.split('#')[0]
  return `${base}#import=${code}`
}

// Trasforma la scheda condivisa in un programma nuovo, con id nuovi
export function toProgram(shared, existingNames = []) {
  let name = shared.name || 'Scheda importata'
  if (existingNames.includes(name)) name = `${name} (importata)`
  return {
    id: uid(),
    name,
    sessionsPerWeek: shared.sessionsPerWeek,
    meso: shared.meso ? { ...shared.meso, start: null } : null,
    days: shared.days.map((d) => ({
      id: uid(),
      name: d.name || 'Giorno',
      exercises: (d.exercises || []).map((e) => ({
        id: uid(),
        name: e.name || 'Esercizio',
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
  const name = `${program.name.replace(/[^\w\- ]+/g, '').trim() || 'scheda'}.json`
  return new File([json], name, { type: 'application/json' })
}
