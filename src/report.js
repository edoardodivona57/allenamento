// Dati del report PDF (Storico › Esporta in PDF): andamenti nel periodo scelto.
// Solo calcoli, niente disegno: il PDF lo crea pdfReport.js.
import { exName, musclesOf } from './exercises.js'
import { groupsOf, doneDrops } from './techniques.js'
import { recap, weekStart, addDays, dayStart } from './recap.js'
import { activeMs, cappedRest } from './restGaps.js'

const DAY = 86400000
const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v))
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const epley = (w, r) => w * (1 + r / 30)
// Durata senza le pause dimenticate (oltre il doppio del recupero valgono il recupero massimo del programma)
const minutes = (w) => activeMs(w, w.finishedAt || w.lastActivityAt || w.startedAt) / 60000

// Periodi rapidi del foglio di esportazione: { from, to } con to escluso (fine del giorno di oggi)
export function presetRange(id, history, now = new Date()) {
  const to = addDays(dayStart(now), 1)
  if (id === 'week') return { from: addDays(to, -7), to }
  if (id === 'month') return { from: addDays(to, -30), to }
  if (id === '3m') return { from: addDays(to, -91), to }
  const first = history.reduce((m, w) => (w.startedAt < m ? w.startedAt : m), now.toISOString())
  return { from: dayStart(first), to }
}

export const sessionsIn = (history, { from, to }, prog) =>
  history
    .filter((w) => w.startedAt && w.exercises && (!prog || w.programName === prog))
    .filter((w) => {
      const t = new Date(w.startedAt)
      return t >= from && t < to
    })
    .sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))

// Settimane (da lunedì) che toccano il periodo
function weeksOf({ from, to }) {
  const out = []
  for (let d = weekStart(from); d < to; d = addDays(d, 7)) out.push(d)
  return out
}
// Periodi brevi (meno di 4 settimane): un punto per giorno di allenamento invece che per settimana
let byDay = false
const keyOf = (iso) => (byDay ? dayStart(iso) : weekStart(iso)).getTime()
const weekIdx = (weeks, iso) => {
  const k = keyOf(iso)
  return weeks.findIndex((w) => w.getTime() === k)
}

// Media della prima e dell'ultima parte del periodo (un quarto dei valori, almeno 1): per "da … a …"
const ends = (vals) => {
  const v = vals.filter((x) => x != null)
  if (v.length < 2) return null
  const n = Math.max(1, Math.round(v.length / 4))
  return { first: avg(v.slice(0, n)), last: avg(v.slice(-n)) }
}

// Pause reali tra le serie dello stesso esercizio (dall'orario di spunta). Dopo un drop set la pausa parte dall'ultimo drop.
// Una pausa oltre il doppio del recupero previsto (timer dimenticato) vale il recupero previsto.
// Senza recupero nel programma contano le pause tra 10 secondi e 10 minuti (oltre è una sosta).
function restsOf(w) {
  const out = []
  const inSuperset = new Set()
  for (const g of groupsOf(w.exercises)) if (g.length > 1) g.forEach((i) => inSuperset.add(w.exercises[i]))
  for (const e of w.exercises) {
    const sets = e.setsLog.filter((s) => s.done && s.doneAt).map((s) => ({ start: new Date(s.doneAt), end: new Date(doneDrops(s).map((d) => d.doneAt).filter(Boolean).sort().pop() || s.doneAt) }))
    sets.sort((a, b) => a.start - b.start)
    for (let i = 1; i < sets.length; i++) {
      const planned = num(e.rest)
      const sec = cappedRest((sets[i].start - sets[i - 1].end) / 1000, planned)
      if (sec >= 10 && (planned > 0 || sec <= 600)) out.push({ name: e.name.trim(), sec, planned, superset: inSuperset.has(e) })
    }
  }
  return out
}

function timeSection(sessions, weeks) {
  const hours = weeks.map(() => 0)
  const durW = weeks.map(() => [])
  const restW = weeks.map(() => [])
  const planW = weeks.map(() => [])
  const perEx = new Map()
  for (const w of sessions) {
    const i = weekIdx(weeks, w.startedAt)
    const m = minutes(w)
    if (i >= 0) {
      hours[i] += m / 60
      durW[i].push(m)
    }
    for (const r of restsOf(w)) {
      if (i >= 0) {
        restW[i].push(r.sec)
        if (r.planned) planW[i].push(r.planned)
      }
      const key = r.name
      const x = perEx.get(key) || { name: key, rests: [], planned: [], superset: r.superset }
      x.rests.push(r.sec)
      if (r.planned) x.planned.push(r.planned)
      perEx.set(key, x)
    }
  }
  const durs = sessions.map(minutes)
  const allRests = sessions.flatMap(restsOf)
  const exRows = [...perEx.values()]
    .filter((x) => x.rests.length >= 2)
    .sort((a, b) => b.rests.length - a.rests.length)
    .slice(0, 6)
    .map((x) => ({ name: exName(x.name), planned: avg(x.planned), actual: avg(x.rests), n: x.rests.length, superset: x.superset }))
  return {
    totalMin: durs.reduce((a, b) => a + b, 0),
    avgMin: avg(durs),
    durEnds: ends(durs),
    hours,
    duration: durW.map(avg),
    rest: restW.map(avg),
    restPlanned: avg(allRests.map((r) => r.planned).filter(Boolean)),
    avgRest: avg(allRests.map((r) => r.sec)),
    restEnds: ends(restW.map(avg)),
    restRows: exRows,
  }
}

// Serie migliore di ogni settimana per esercizio: carico più alto (con le sue ripetizioni) ed e1RM (fino a 12 ripetizioni)
function loadSection(sessions, weeks) {
  const map = new Map()
  for (const w of sessions) {
    const i = weekIdx(weeks, w.startedAt)
    if (i < 0) continue
    for (const e of w.exercises) {
      const key = e.name.trim()
      for (const s of e.setsLog) {
        const wt = num(s.weight)
        const r = num(s.reps)
        if (!s.done || !(wt > 0) || !(r > 0)) continue
        const x = map.get(key) || { key, name: exName(key), muscles: musclesOf(e).primary, sets: 0, weeks: weeks.map(() => null) }
        x.sets++
        const cur = x.weeks[i] || { w: 0, r: 0, e1: 0 }
        if (wt > cur.w || (wt === cur.w && r > cur.r)) Object.assign(cur, { w: wt, r })
        if (r <= 12) cur.e1 = Math.max(cur.e1, epley(wt, r))
        x.weeks[i] = cur
        map.set(key, x)
      }
    }
  }
  const list = [...map.values()]
    .map((x) => {
      const pts = x.weeks.map((p, i) => (p ? { i, ...p } : null)).filter(Boolean)
      const first = pts[0]
      const last = pts[pts.length - 1]
      const e1s = pts.filter((p) => p.e1 > 0)
      return {
        ...x,
        pts,
        first,
        last,
        e1First: e1s[0]?.e1 ?? null,
        e1Last: e1s[e1s.length - 1]?.e1 ?? null,
        change: first && last && first.w > 0 ? last.w / first.w - 1 : null,
      }
    })
    .filter((x) => x.pts.length >= 1)
    .sort((a, b) => b.pts.length - a.pts.length || b.sets - a.sets)
  const charted = list.filter((x) => x.pts.length >= 2).slice(0, 6)
  return { charted, others: list.filter((x) => !charted.includes(x)).slice(0, 14), total: list.length }
}

// Misure: quelle del periodo; se nel periodo ce n'è una sola, si parte dall'ultima precedente
const MEASURES = ['waist', 'chest', 'armR', 'thighR', 'hips', 'shoulders', 'armL', 'thighL', 'calf', 'neck', 'forearm']
function measureSection(measurements, profile, { from, to }) {
  const all = [...(measurements || [])].filter((m) => m.date).sort((a, b) => (a.date < b.date ? -1 : 1))
  const inP = all.filter((m) => new Date(m.date) >= from && new Date(m.date) < to)
  const before = all.filter((m) => new Date(m.date) < from).pop()
  const list = before && inP.length < 2 ? [before, ...inP] : inP
  const series = (id) => list.filter((m) => num(m[id]) != null).map((m) => ({ date: m.date, v: num(m[id]) }))
  const weight = series('weight')
  const circ = MEASURES.map((id) => ({ id, pts: series(id) })).filter((s) => s.pts.length >= 2).slice(0, 4)
  const h = num(profile?.height)
  const hm = h ? h / 100 : null
  const at = (m) => {
    if (!m) return {}
    const wt = num(m.weight)
    const bf = num(m.bodyFat)
    const lean = wt && bf != null ? wt * (1 - bf / 100) : null
    return {
      bmi: hm && wt ? wt / hm ** 2 : null,
      ffmi: hm && lean ? lean / hm ** 2 + 6.1 * (1.8 - hm) : null,
      whr: h && num(m.waist) ? num(m.waist) / h : null,
      bodyFat: bf,
    }
  }
  // Primo e ultimo valore disponibile di ogni indice
  const pick = (id) => {
    const vals = list.map((m) => ({ date: m.date, v: at(m)[id] })).filter((x) => x.v != null)
    return vals.length ? { first: vals[0], last: vals[vals.length - 1] } : null
  }
  return { count: list.length, weight, circ, idx: { bmi: pick('bmi'), ffmi: pick('ffmi'), whr: pick('whr'), bodyFat: pick('bodyFat') } }
}

export function buildReport(data, { from, to, prog }) {
  const sessions = sessionsIn(data.history || [], { from, to }, prog)
  const calWeeks = weeksOf({ from, to })
  byDay = calWeeks.length < 4
  const weeks = byDay ? [...new Set(sessions.map((w) => dayStart(w.startedAt).getTime()))].map((t) => new Date(t)) : calWeeks
  const nWeeks = Math.max(1, (to - from) / (7 * DAY))
  const hist = prog ? data.history.filter((w) => w.programName === prog) : data.history
  const rc = recap(hist, { kind: 'month', from, to }, to)
  const programs = [...new Set(sessions.map((w) => w.programName))]
  return {
    from,
    to,
    prog,
    programs,
    sessions,
    weeks,
    byDay,
    nWeeks,
    perWeek: sessions.length / nWeeks,
    time: timeSection(sessions, weeks),
    muscleRest: rc.muscles.filter((m) => m.avgGap != null).map((m) => ({ id: m.id, days: m.avgGap })),
    loads: loadSection(sessions, weeks),
    body: measureSection(data.measurements, data.profile, { from, to }),
  }
}
