// Tecniche di intensità: superserie e drop set.
//
// Programma (esercizio):
//   superset: true  → l'esercizio è unito in superserie al precedente dello stesso giorno.
//                     Una superserie è una sequenza di esercizi consecutivi uniti così.
//   drops: N        → numero di riduzioni di peso (0 = nessun drop set)
//   dropOn: 'last' | 'from' | 'all' → drop set solo sull'ultima serie (default), dalla serie dropFrom in poi, o su tutte
//   dropFrom: 2     → con dropOn 'from', prima serie (da 1) che ha i drop
//   dropPct: 20     → riduzione di peso a ogni drop, in %
//
// Allenamento (serie registrata): { weight, reps, done, rir, drops?: [{ weight, reps, done, doneAt }] }
// I dati salvati prima di questa funzione non hanno questi campi e restano validi.

import { roundTo } from './progression.js'
import { showW, wUnit } from './i18n.js'

export const DROP_PCT_OPTIONS = [10, 15, 20, 25, 30]
export const DEFAULT_DROP_PCT = 20

// Ogni drop conta mezza serie nel volume per muscolo (vedi info.js → dropSets)
export const DROP_SET_WEIGHT = 0.5

export const dropCount = (ex) => Math.max(0, Math.min(5, Number(ex?.drops) || 0))
export const dropPct = (ex) => Number(ex?.dropPct) || DEFAULT_DROP_PCT
export const hasDrop = (ex) => dropCount(ex) > 0

// Quante serie dell'esercizio (pianificato) sono drop set
// Indice (da 0) della prima serie con drop, su un totale di count serie
export function dropStart(ex, count) {
  if (ex?.dropOn === 'all') return 0
  if (ex?.dropOn === 'from') return Math.max(0, Math.min(count - 1, (Number(ex.dropFrom) || 2) - 1))
  return Math.max(0, count - 1)
}
export const dropSetsPlanned = (ex) => {
  const n = Number(ex.sets) || 0
  return hasDrop(ex) && n ? n - dropStart(ex, n) : 0
}

const emptyDrops = (n) => Array.from({ length: n }, () => ({ weight: '', reps: '', done: false }))

// Serie iniziali per l'allenamento. In scarico niente drop set (si resta lontani dal cedimento).
export function initialSetsLog(ex, count, deload) {
  const n = deload ? 0 : dropCount(ex)
  const start = dropStart(ex, count)
  return Array.from({ length: count }, (_, i) => ({
    weight: '',
    reps: '',
    done: false,
    rir: null,
    ...(n && i >= start ? { drops: emptyDrops(n) } : {}),
  }))
}

// Aggiunge una serie rispettando i drop set ("ultima": i drop passano alla nuova ultima serie se quella vecchia non è iniziata)
export function addSet(ex) {
  const log = ex.setsLog
  const n = dropCount(ex)
  const next = { weight: '', reps: '', done: false, rir: null }
  if (!n || !log.some((s) => s.drops)) return [...log, next] // nessun drop (o settimana di scarico)
  if (ex.dropOn === 'all' || ex.dropOn === 'from') return [...log, { ...next, drops: emptyDrops(n) }]
  const last = log[log.length - 1]
  const untouched = last.drops && !last.done && !last.drops.some((d) => d.done || d.weight !== '' || d.reps !== '')
  if (!untouched) return [...log, next]
  const { drops, ...rest } = last
  return [...log.slice(0, -1), rest, { ...next, drops }]
}

export function removeSet(ex) {
  const log = ex.setsLog
  const removed = log[log.length - 1]
  const out = log.slice(0, -1)
  if ((ex.dropOn || 'last') === 'last' && removed.drops && out.length) {
    const prev = out[out.length - 1]
    if (!prev.done && !prev.drops) out[out.length - 1] = { ...prev, drops: removed.drops.map(() => ({ weight: '', reps: '', done: false })) }
  }
  return out
}

// Peso suggerito per un drop: peso precedente − dropPct%
export function dropWeight(prevWeight, pct) {
  const w = Number(prevWeight)
  if (!(w > 0)) return ''
  const x = w * (1 - pct / 100)
  const r = x >= 20 ? roundTo(x, 2.5) : roundTo(x, 1)
  return String(Math.max(0, r < w ? r : w - (w >= 20 ? 2.5 : 1)))
}

// Drop eseguiti di una serie
export const doneDrops = (s) => (s.drops || []).filter((d) => d.done)

// Volume (kg × reps) di una serie, drop compresi
export const setTonnage = (s) =>
  (Number(s.weight) || 0) * (Number(s.reps) || 0) + doneDrops(s).reduce((a, d) => a + (Number(d.weight) || 0) * (Number(d.reps) || 0), 0)

// Serie "equivalenti" di un esercizio eseguito: serie fatte + 0,5 per ogni drop fatto
export const effectiveSets = (e) =>
  e.setsLog.filter((s) => s.done).reduce((a, s) => a + 1 + doneDrops(s).length * DROP_SET_WEIGHT, 0)

// Testo compatto: "80kg×8 ↘ 64×6 ↘ 52×5"
export function setText(s) {
  const main = `${showW(s.weight) || '–'}${wUnit()}×${s.reps || '–'}`
  const d = doneDrops(s).map((x) => `${showW(x.weight) || '–'}×${x.reps || '–'}`)
  return d.length ? `${main} ↘ ${d.join(' ↘ ')}` : main
}

// ---------- Superserie ----------

// Gruppi di esercizi consecutivi: [[0], [1, 2], [3]]. Funziona sia per il programma sia per l'allenamento.
export function groupsOf(exercises) {
  const groups = []
  exercises.forEach((e, i) => {
    if (i > 0 && e.superset && groups.length) groups[groups.length - 1].push(i)
    else groups.push([i])
  })
  return groups
}

// Per ogni esercizio: { group, pos, size, letter } — letter = lettera della superserie (A, B…) solo se size > 1
export function supersetInfo(exercises) {
  const info = []
  let n = 0
  for (const g of groupsOf(exercises)) {
    const letter = g.length > 1 ? String.fromCharCode(65 + n++) : null
    g.forEach((idx, pos) => (info[idx] = { group: g, pos, size: g.length, letter }))
  }
  return info
}

// Prossimo esercizio da fare in una superserie dopo idx: il successivo del gruppo che ha ancora serie,
// ripartendo dal primo. null se la superserie è finita.
export function nextInSuperset(exercises, idx) {
  const info = supersetInfo(exercises)[idx]
  if (!info || info.size < 2) return null
  const g = info.group
  for (let k = 1; k <= g.length; k++) {
    const j = g[(info.pos + k) % g.length]
    if (j !== idx && exercises[j].setsLog.some((s) => !s.done)) return j
  }
  return null
}

// ---------- Top set + backoff ----------
//   backoff: true      → la prima serie è il top set (la più pesante), le altre sono backoff
//   backoffPct: 10     → le backoff usano il peso del top set − backoffPct%
//   backoffReps: '8'   → ripetizioni delle backoff (vuoto = come il top set)
export const BACKOFF_PCT_OPTIONS = [5, 10, 15, 20, 25]
export const DEFAULT_BACKOFF_PCT = 10
export const isBackoff = (ex) => !!ex?.backoff && !dropCount(ex)
export const backoffPct = (ex) => Number(ex?.backoffPct) || DEFAULT_BACKOFF_PCT
export const backoffReps = (ex) => String(ex?.backoffReps ?? '').trim() || ex?.reps || ''
export function backoffWeight(topWeight, pct) {
  const w = Number(topWeight)
  if (!(w > 0)) return ''
  const x = w * (1 - pct / 100)
  return String(x >= 20 ? roundTo(x, 2.5) : roundTo(x, 1))
}
