import { tr, locale, monthFirst } from './i18n.js'
// Recap settimanale / mensile: giorni allenati, muscoli allenati, recupero muscolare.
import { MUSCLES, musclesOf } from './exercises.js'
import { effectiveSets } from './techniques.js'

const DAY = 86400000
// Nomi di giorni e mesi nella lingua scelta (il 1° gennaio 2024 è un lunedì)
const wd = (style) => Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: style }).replace('.', ''))
export const WEEKDAYS = wd('narrow')
export const WEEKDAYS_LONG = wd('short').map((s) => s.charAt(0).toUpperCase() + s.slice(1))
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(locale(), { month: 'long' }))
const MONTHS_SHORT = Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(locale(), { month: 'short' }).replace('.', ''))

export const dayStart = (d) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
export const weekStart = (d) => {
  const x = dayStart(d)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}
export const monthStart = (d) => {
  const x = dayStart(d)
  x.setDate(1)
  return x
}
export const addDays = (d, n) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
export const dayKey = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`
}
export const weekdayIndex = (d) => (new Date(d).getDay() + 6) % 7

// Periodo: { kind: 'week' | 'month', from, to } con to escluso. offset = quanti periodi indietro (0 = attuale)
export function period(kind, offset = 0, now = new Date()) {
  if (kind === 'month') {
    const from = monthStart(now)
    from.setMonth(from.getMonth() - offset)
    const to = new Date(from)
    to.setMonth(to.getMonth() + 1)
    return { kind, from, to }
  }
  const from = addDays(weekStart(now), -7 * offset)
  return { kind, from, to: addDays(from, 7) }
}

export function periodLabel(p) {
  if (p.kind === 'month') return `${MONTHS[p.from.getMonth()]} ${p.from.getFullYear()}`.replace(/^./, (c) => c.toUpperCase())
  const last = addDays(p.to, -1)
  const sameMonth = last.getMonth() === p.from.getMonth()
  const m1 = MONTHS_SHORT[p.from.getMonth()]
  const m2 = MONTHS_SHORT[last.getMonth()]
  if (monthFirst()) return sameMonth ? `${m2} ${p.from.getDate()}–${last.getDate()}` : `${m1} ${p.from.getDate()} – ${m2} ${last.getDate()}`
  return sameMonth ? `${p.from.getDate()}–${last.getDate()} ${m2}` : `${p.from.getDate()} ${m1} – ${last.getDate()} ${m2}`
}

// Serie per muscolo di un allenamento: dirette (muscolo primario) e indirette (secondario), drop compresi.
// stim = dirette + indirette × 0,5 (stessa regola della dashboard Analisi)
// Serie di un esercizio per il recap. Se nell'allenamento nessuna serie è stata spuntata (per esempio una seduta
// registrata dopo, inserendo solo i pesi), contano le serie con peso o ripetizioni inseriti.
const anyDone = (w) => (w.exercises || []).some((e) => effectiveSets(e) > 0)
// (un peso copiato in automatico su una serie senza ripetizioni non è un dato reale)
const setsOf = (w, e, done = anyDone(w)) =>
  done
    ? effectiveSets(e)
    : e.setsLog.filter((s) => String(s.reps ?? '') !== '' || (String(s.weight ?? '') !== '' && !s.autoWeight)).length

export function workoutMuscles(w) {
  const out = {}
  const done = anyDone(w)
  for (const e of w.exercises || []) {
    const n = setsOf(w, e, done)
    if (!n) continue
    const m = musclesOf(e)
    for (const id of m.primary) (out[id] ||= { direct: 0, indirect: 0 }).direct += n
    for (const id of m.secondary) (out[id] ||= { direct: 0, indirect: 0 }).indirect += n
  }
  for (const v of Object.values(out)) v.stim = v.direct + v.indirect * 0.5
  return out
}

// Un muscolo conta come "allenato" in una seduta se ha almeno 1 serie diretta
// o almeno 2 serie equivalenti dagli esercizi in cui lavora come secondario.
const trained = (v) => v && (v.direct >= 1 || v.stim >= 2)

// Muscoli principali di una seduta (per l'etichetta): ordinati per serie dirette
export function mainMuscles(w, max = 3) {
  const m = workoutMuscles(w)
  return Object.entries(m)
    .filter(([, v]) => v.direct >= 1)
    .sort((a, b) => b[1].direct - a[1].direct)
    .slice(0, max)
    .map(([id]) => id)
}

// Ogni allenamento salvato nello storico conta come giorno di allenamento, anche senza serie spuntate
const finished = (history) => history.filter((w) => w.startedAt && w.exercises)

// Recupero stimato necessario dopo una seduta, in ore, in base a quanto è stato colpito il muscolo.
// Riferimenti: la sintesi proteica resta alta 24-48 h in chi è allenato (Damas 2015, MacDougall 1995);
// la forza torna ai valori di partenza in 48-72 h dopo un volume alto (Bartolomei 2017, Morán-Navarro 2017).
export const recoveryHours = (stim) => (stim >= 8 ? 72 : stim >= 4 ? 48 : 24)

// Stato di recupero attuale di ogni muscolo allenato negli ultimi 7 giorni
export function recoveryStatus(history, now = new Date()) {
  const out = []
  const since = now - 7 * DAY
  const seen = new Set()
  const recent = finished(history).sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
  for (const w of recent) {
    const t = new Date(w.finishedAt || w.startedAt)
    if (t < since) break
    for (const [id, v] of Object.entries(workoutMuscles(w))) {
      if (seen.has(id) || !trained(v)) continue
      seen.add(id)
      const need = recoveryHours(v.stim)
      const hours = Math.max(0, (now - t) / 3600000)
      out.push({ id, hours, need, pct: Math.min(1, hours / need), left: Math.max(0, Math.ceil(need - hours)), stim: v.stim, workout: w })
    }
  }
  const order = Object.fromEntries(MUSCLES.map((m, i) => [m.id, i]))
  return out.sort((a, b) => a.pct - b.pct || order[a.id] - order[b.id])
}

// Recap di un periodo: sedute, giorni allenati, serie per muscolo, frequenza e riposo medio tra sedute dello stesso muscolo
export function recap(history, p, now = new Date()) {
  const all = finished(history)
    .map((w) => ({ w, t: new Date(w.startedAt) }))
    .sort((a, b) => a.t - b.t)
  const inP = all.filter(({ t }) => t >= p.from && t < p.to)

  const days = {}
  for (const { w, t } of inP) (days[dayKey(t)] ||= []).push(w)

  // Date (giorno) in cui ogni muscolo è stato allenato, anche prima del periodo per il primo intervallo
  const muscleDays = {}
  for (const { w, t } of all) {
    if (t >= p.to) continue
    for (const [id, v] of Object.entries(workoutMuscles(w))) if (trained(v)) (muscleDays[id] ||= new Set()).add(dayStart(t).getTime())
  }

  const muscles = {}
  for (const { w } of inP) {
    for (const [id, v] of Object.entries(workoutMuscles(w))) {
      const m = (muscles[id] ||= { id, direct: 0, indirect: 0, stim: 0, sessions: 0, gaps: [] })
      m.direct += v.direct
      m.indirect += v.indirect
      m.stim += v.stim
      if (trained(v)) m.sessions++
    }
  }
  const from = p.from.getTime()
  const to = p.to.getTime()
  for (const m of Object.values(muscles)) {
    const ds = [...(muscleDays[m.id] || [])].sort((a, b) => a - b)
    for (let i = 1; i < ds.length; i++) {
      if (ds[i] < from || ds[i] >= to) continue
      const gap = Math.round((ds[i] - ds[i - 1]) / DAY)
      if (gap <= 21) m.gaps.push(gap) // pause lunghe (vacanze) non sono "recupero"
    }
    m.avgGap = m.gaps.length ? m.gaps.reduce((a, b) => a + b, 0) / m.gaps.length : null
    m.minGap = m.gaps.length ? Math.min(...m.gaps) : null
  }

  const end = Math.min(to, dayStart(now).getTime() + DAY)
  const elapsedDays = Math.max(0, Math.round((end - from) / DAY))
  const weeks = p.kind === 'month' ? Math.max(1, elapsedDays / 7) : 1
  const order = Object.fromEntries(MUSCLES.map((x, i) => [x.id, i]))
  const list = Object.values(muscles)
    .filter((m) => m.stim > 0)
    .map((m) => ({ ...m, perWeek: m.stim / weeks, freq: m.sessions / weeks }))
    .sort((a, b) => b.stim - a.stim || order[a.id] - order[b.id])

  return {
    workouts: inP.map(({ w }) => w),
    days,
    trainedDays: Object.keys(days).length,
    restDays: Math.max(0, elapsedDays - Object.keys(days).length),
    elapsedDays,
    totalSets: inP.reduce((a, { w }) => a + w.exercises.reduce((b, e) => b + setsOf(w, e), 0), 0),
    weeks,
    muscles: list,
  }
}
