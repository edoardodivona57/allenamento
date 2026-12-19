import { tr, locale, fmtDate } from './i18n.js'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { saveSnapshot, requestPersistence } from './autoBackup.js'
import { initialSetsLog } from './techniques.js'
import { activeMs } from './restGaps.js'

const KEY = 'allenamento-data-v1'


export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

// Feedback sul peso: dice cosa fare la prossima volta
export const WEIGHT_FEEDBACK = [
  { id: 'light', icon: '🪶', label: tr('Leggero', 'Light'), hint: tr('Aumenta', 'Increase') },
  { id: 'ok', icon: '✅', label: tr('Giusto', 'Right'), hint: tr('Mantieni', 'Keep') },
  { id: 'heavy', icon: '🔥', label: tr('Pesante', 'Heavy'), hint: tr('Diminuisci', 'Decrease') },
]

// Feedback sull'esercizio: come è andato
export const EXERCISE_FEEDBACK = [
  { id: 'great', icon: '💪', label: tr('Ottimo', 'Great') },
  { id: 'good', icon: '🙂', label: tr('Bene', 'Good') },
  { id: 'meh', icon: '😐', label: tr('Così così', 'So-so') },
  { id: 'hard', icon: '😮‍💨', label: tr('Faticoso', 'Tough') },
  { id: 'pain', icon: '🤕', label: tr('Dolore', 'Pain') },
]

export const findFeedback = (list, id) => list.find((f) => f.id === id)

const sampleProgram = () => ({
  id: uid(),
  name: tr('Esempio: Full body 2 giorni', 'Sample: Full body 2 days'),
  days: [
    {
      id: uid(),
      name: tr('Giorno A', 'Day A'),
      exercises: [
        { id: uid(), name: 'Squat', sets: 4, reps: '8', rest: 120, notes: '' },
        { id: uid(), name: 'Panca piana', sets: 4, reps: '8', rest: 120, notes: '' },
        { id: uid(), name: 'Rematore con bilanciere', sets: 3, reps: '10', rest: 90, notes: '' },
      ],
    },
    {
      id: uid(),
      name: tr('Giorno B', 'Day B'),
      exercises: [
        { id: uid(), name: 'Stacco da terra', sets: 3, reps: '5', rest: 180, notes: '' },
        { id: uid(), name: 'Military press', sets: 3, reps: '8', rest: 90, notes: '' },
        { id: uid(), name: 'Trazioni', sets: 3, reps: 'max', rest: 90, notes: '' },
      ],
    },
  ],
})

// welcomePending: al primo avvio su questo dispositivo/icona propongo di ripristinare un backup
const initial = () => ({ programs: [sampleProgram()], history: [], active: null, profile: {}, measurements: [], settings: { welcomePending: true } })

// Ripara dati incompleti (backup di versioni vecchie, file modificati a mano, salvataggi interrotti):
// un solo allenamento senza serie bastava a lasciare bianca la schermata a ogni apertura.
// Toglie solo ciò che non è un oggetto; il resto viene completato con valori vuoti.
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
const arr = (v) => (Array.isArray(v) ? v : [])
const text = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v))
const fixSet = (s) => ({ weight: '', reps: '', done: false, ...s, ...(s.drops !== undefined ? { drops: arr(s.drops).filter(isObj) } : {}) })
const fixExercise = (e) => ({ ...e, name: text(e.name), setsLog: arr(e.setsLog).filter(isObj).map(fixSet) })
export function repairWorkout(w) {
  if (!isObj(w)) return null
  const startedAt = w.startedAt || w.finishedAt || null
  return { ...w, startedAt, programName: text(w.programName), dayName: text(w.dayName), exercises: arr(w.exercises).filter(isObj).map(fixExercise) }
}
const fixProgram = (p) => ({
  ...p,
  id: p.id || uid(),
  name: text(p.name),
  days: arr(p.days).filter(isObj).map((d) => ({ ...d, id: d.id || uid(), name: text(d.name), exercises: arr(d.exercises).filter(isObj).map((e) => ({ ...e, id: e.id || uid(), name: text(e.name) })) })),
})
export function repairData(d) {
  return {
    ...d,
    programs: arr(d.programs).filter(isObj).map(fixProgram),
    history: arr(d.history).map(repairWorkout).filter((w) => w && w.startedAt), // senza nessuna data non è mostrabile
    active: repairWorkout(d.active),
    profile: isObj(d.profile) ? d.profile : {},
    measurements: arr(d.measurements).filter(isObj),
    settings: isObj(d.settings) ? d.settings : {},
  }
}

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return initial()
    const data = JSON.parse(raw)
    if (!isObj(data)) return initial()
    return repairData(data)
  } catch {
    return initial()
  }
}

// Salvataggio sul telefono. Se la memoria è piena l'errore non deve bloccare l'app: lo segnalo.
const saveListeners = new Set()
let saveFailed = false
function persist(data) {
  let ok = true
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    ok = false
  }
  if (ok === !saveFailed) return
  saveFailed = !ok
  saveListeners.forEach((l) => l())
}
export const useSaveFailed = () => useSyncExternalStore((l) => (saveListeners.add(l), () => saveListeners.delete(l)), () => saveFailed)

export function useData() {
  const [data, setRaw] = useState(load)
  // Se cambia un programma, l'allenamento in corso si aggiorna subito
  const setData = useCallback((f) => setRaw((d) => {
    const n = typeof f === 'function' ? f(d) : f
    if (!n?.active || n.programs === d.programs) return n
    const active = syncActive(n.active, n.programs)
    return active === n.active ? n : { ...n, active }
  }), [])
  useEffect(() => persist(data), [data])
  useEffect(requestPersistence, [])
  // Copia automatica interna: sovrascritta a ogni modifica, dopo 2 s di calma
  useEffect(() => {
    // (mai sovrascrivere la copia con dati vuoti, es. dopo una cancellazione di Safari)
    if (!data.history?.length && !hasUserData(data)) return
    if (!autoBackupOn(data)) return
    const t = setTimeout(() => saveSnapshot(data).catch(() => {}), 2000)
    return () => clearTimeout(t)
  }, [data])
  return [data, setData]
}

// Ultima sessione registrata per un esercizio (per nome, così vale anche tra programmi diversi)
export function lastPerformance(history, exerciseName) {
  const name = exerciseName.trim().toLowerCase()
  for (const w of history) {
    if (w.deload) continue // le settimane di scarico non contano per la progressione
    const ex = w.exercises.find((e) => e.name.trim().toLowerCase() === name)
    if (ex && ex.setsLog.some((s) => s.weight !== '' || s.done)) return { workout: w, exercise: ex }
  }
  return null
}

// Mesociclo: { weeks, deload, start } → settimana corrente (1..weeks), si ripete a cicli
export function mesoWeek(program, date = new Date()) {
  const m = program.meso
  if (!m?.start || !m.weeks) return null
  const monday = (d) => {
    const x = new Date(d)
    x.setHours(0, 0, 0, 0)
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
    return x
  }
  const diff = Math.round((monday(date) - monday(m.start)) / (7 * 86400000))
  if (diff < 0) return null
  const week = (diff % m.weeks) + 1
  return { week, weeks: m.weeks, cycle: Math.floor(diff / m.weeks) + 1, deload: !!m.deload && week === m.weeks }
}

// Campi di un esercizio dell'allenamento che vengono dal programma (in scarico: metà serie, RIR 3, niente drop).
// "sets" è il numero di serie di oggi (serve a "solo oggi", ripristino e Storico)
export const PLAN_FIELDS = ['name', 'sets', 'reps', 'rest', 'notes', 'rirTarget', 'muscles', 'superset', 'drops', 'dropOn', 'dropFrom', 'dropPct', 'backoff', 'backoffPct', 'backoffReps']
export function planOf(e, deload) {
  return {
    name: e.name,
    sets: deload ? Math.ceil((Number(e.sets) || 1) / 2) : Number(e.sets) || 1,
    reps: e.reps,
    rest: e.rest,
    notes: e.notes,
    rirTarget: deload ? '3' : e.rir ?? '',
    muscles: e.muscles,
    superset: !!e.superset,
    drops: deload ? 0 : Number(e.drops) || 0,
    dropOn: e.dropOn || 'last',
    dropFrom: e.dropFrom,
    dropPct: e.dropPct,
    backoff: !!e.backoff && !(Number(e.drops) > 0),
    backoffPct: e.backoffPct,
    backoffReps: e.backoffReps,
  }
}

export function newWorkout(program, day) {
  const meso = mesoWeek(program)
  const deload = !!meso?.deload
  return {
    mesoWeek: meso?.week ?? null,
    deload,
    id: uid(),
    programId: program.id,
    programName: program.name,
    dayId: day.id,
    dayName: day.name,
    startedAt: new Date().toISOString(),
    lastActivityAt: new Date().toISOString(),
    finishedAt: null,
    exercises: day.exercises.map((e) => {
      const plan = planOf(e, deload)
      return {
        exerciseId: e.id,
        ...plan,
        setsLog: initialSetsLog(e, plan.sets, deload),
        weightFeedback: null,
        exerciseFeedback: null,
        comment: '',
      }
    }),
  }
}

// Esercizio aggiunto durante l'allenamento (extra, fuori programma)
export function newExtraExercise(fields) {
  const plan = planOf({ ...fields, rir: fields.rirTarget }, false)
  return {
    exerciseId: null,
    extra: true,
    ...plan,
    muscles: undefined, // i muscoli vengono dalla libreria
    setsLog: initialSetsLog(plan, plan.sets, false),
    weightFeedback: null,
    exerciseFeedback: null,
    comment: '',
  }
}

const sameVal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const touched = (s) => s.done || String(s.reps ?? '') !== '' || (String(s.weight ?? '') !== '' && !s.autoWeight) || (s.drops || []).some((d) => d.done || d.weight !== '' || d.reps !== '')
const hasEntries = (e) => e.setsLog.some(touched) || !!e.weightFeedback || !!e.exerciseFeedback || !!e.comment

// Porta le serie dell'allenamento al numero e alla tecnica del programma, senza toccare quelle già fatte
function fitSets(e, n, deload) {
  let log = e.setsLog.slice()
  while (log.length > Math.max(n, 1) && !touched(log[log.length - 1])) log.pop()
  const fresh = initialSetsLog(e, Math.max(n, log.length), deload)
  // serie non ancora fatte: drop come da tecnica (pesi/reps già scritti restano)
  return fresh.map((f, i) => {
    const s = log[i]
    if (!s) return f
    if (s.done) return s
    const { drops, ...rest } = s
    if (!f.drops) return rest
    return { ...rest, drops: f.drops.map((d, k) => drops?.[k] || d) }
  })
}

// Allenamento in corso dopo una modifica del programma: serie, reps, recupero, tecnica, note,
// esercizi aggiunti/tolti/spostati seguono il programma. Restano: serie già fatte, modifiche
// "solo oggi" (sul singolo campo cambiato) ed esercizi extra.
export function syncActive(active, programs) {
  const program = programs?.find((p) => p.id === active?.programId)
  const day = program?.days.find((d) => d.id === active.dayId)
  if (!day) return active
  const deload = !!active.deload
  const byId = new Map(active.exercises.filter((e) => e.exerciseId).map((e) => [e.exerciseId, e]))
  const inDay = new Set(day.exercises.map((e) => e.id))

  const synced = (pe) => {
    const plan = planOf(pe, deload)
    const cur = byId.get(pe.id)
    if (!cur) {
      return { exerciseId: pe.id, ...plan, setsLog: initialSetsLog(pe, plan.sets, deload), weightFeedback: null, exerciseFeedback: null, comment: '' }
    }
    const o = cur.original
    const next = { ...cur }
    const orig = o ? { ...o } : null
    for (const k of PLAN_FIELDS) {
      const curVal = k === 'sets' ? cur.setsLog.length : cur[k]
      // campo cambiato "solo oggi": resta com'è, cambia solo il riferimento al programma
      if (o && k in o && !sameVal(curVal, o[k])) { orig[k] = plan[k]; continue }
      if (orig) orig[k] = plan[k]
      next[k] = plan[k]
    }
    const n = orig && !sameVal(cur.setsLog.length, o.sets) ? cur.setsLog.length : plan.sets
    next.setsLog = fitSets(next, n, deload)
    next.sets = next.setsLog.length
    if (next.name !== cur.name) next.setsLog = next.setsLog.map((s) => (s.done ? s : { ...s, weight: '', autoWeight: false }))
    if (orig) {
      const left = PLAN_FIELDS.some((k) => !sameVal(k === 'sets' ? next.setsLog.length : next[k], orig[k]))
      if (left) next.original = orig
      else delete next.original
    }
    return next
  }

  // esercizi extra (o tolti dal programma ma già iniziati) restano dopo l'esercizio che li precedeva
  const after = new Map([[null, []]])
  let anchor = null
  for (const e of active.exercises) {
    if (e.exerciseId && inDay.has(e.exerciseId)) { anchor = e.exerciseId; continue }
    if (!e.extra && !hasEntries(e)) continue // tolto dal programma e mai iniziato: via
    const keep = e.extra ? e : { ...e, extra: true, exerciseId: null, superset: false }
    if (!after.has(anchor)) after.set(anchor, [])
    after.get(anchor).push(keep)
  }
  const exercises = [...after.get(null)]
  for (const pe of day.exercises) exercises.push(synced(pe), ...(after.get(pe.id) || []))
  // un extra non può restare in superset con l'esercizio prima se è il primo
  if (exercises[0]?.superset) exercises[0] = { ...exercises[0], superset: false }

  const next = { ...active, programName: program.name, dayName: day.name, exercises }
  return sameVal(next, active) ? active : next
}

// RIR: ripetizioni in riserva. 3 = "3 o più"
export const RIR_OPTIONS = [
  { v: 0, label: '0', color: '#ff5d6c', text: tr('Cedimento', 'Failure') },
  { v: 1, label: '1', color: '#ff9a3d', text: tr('1 in riserva', '1 in reserve') },
  { v: 2, label: '2', color: '#f5c542', text: tr('2 in riserva', '2 in reserve') },
  { v: 3, label: '3+', color: '#34d399', text: tr('3+ in riserva', '3+ in reserve') },
]

export const formatDate = (iso) =>
  fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const formatMinutes = (ms) => {
  const min = Math.round(ms / 60000)
  return min < 60 ? `${min} min` : tr('{0} h {1} min', '{0} h {1} min', [Math.floor(min / 60), min % 60])
}
export const formatDuration = (from, to) => formatMinutes(new Date(to) - new Date(from))
// Durata dell'allenamento senza le pause dimenticate (src/restGaps.js)
export const formatWorkoutDuration = (w, to, live = false) => formatMinutes(activeMs(w, to, live))

// Chiusura automatica: dopo 10 minuti senza attività l'allenamento si chiude.
// La fine viene fissata all'ultima attività, così il tempo di inattività non conta.
export const IDLE_LIMIT_MS = 10 * 60 * 1000

export const lastActivity = (w) => {
  const times = [w.startedAt, w.lastActivityAt, ...w.exercises.flatMap((e) => e.setsLog.flatMap((s) => [s.doneAt, ...(s.drops || []).map((d) => d.doneAt)]))].filter(Boolean)
  return times.reduce((a, b) => (a > b ? a : b))
}

export function autoCloseIfIdle(data, now = Date.now()) {
  const w = data.active
  if (!w) return null
  const last = lastActivity(w)
  if (now - new Date(last).getTime() < IDLE_LIMIT_MS) return null
  // Salvato se hai spuntato una serie o scritto pesi/ripetizioni (i pesi copiati in automatico non contano)
  const entered = (s) => s.done || String(s.reps ?? '') !== '' || (String(s.weight ?? '') !== '' && !s.autoWeight)
  const keep = w.exercises.some((e) => e.setsLog.some(entered))
  const closed = { ...w, finishedAt: last, autoClosed: true }
  return {
    workout: closed,
    saved: keep,
    data: { ...data, active: null, history: keep ? [closed, ...data.history] : data.history },
  }
}

// Backup automatico interno: attivo di default, disattivabile dallo Storico
export const autoBackupOn = (data) => data.settings?.autoBackup !== false

// Promemoria backup: dopo 14 giorni senza backup (da quando ci sono allenamenti salvati)
export const BACKUP_REMINDER_DAYS = 14
export function backupDue(data, now = Date.now()) {
  if (!data.history?.length) return false
  const st = data.settings || {}
  if (st.backupSnoozeUntil && now < new Date(st.backupSnoozeUntil).getTime()) return false
  const ref = st.lastBackupAt || data.history.reduce((m, w) => (w.finishedAt < m ? w.finishedAt : m), data.history[0].finishedAt)
  return now - new Date(ref).getTime() >= BACKUP_REMINDER_DAYS * 86400000
}
export function daysSince(iso, now = Date.now()) {
  return iso ? Math.floor((now - new Date(iso).getTime()) / 86400000) : null
}
// Firma dei dati "importanti" (programmi, mesocicli, profilo, misure): cambia a ogni modifica
export function dataSignature(data) {
  const str = JSON.stringify([data.programs, data.profile, data.measurements])
  let h = 5381
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}
export function hasUserData(data) {
  const p = data.profile || {}
  const noIds = (pr) => JSON.stringify(pr, (k, v) => (k === 'id' ? undefined : v))
  const sample = noIds(sampleProgram())
  const own = (data.programs || []).filter((pr) => noIds(pr) !== sample)
  return own.length > 0 || (data.measurements || []).length > 0 || !!(p.name || p.height || p.birth || p.photo)
}
export const backupPayload = (data, now = new Date().toISOString()) => ({ app: 'gym-bro', kind: 'backup', version: 1, exportedAt: now, ...data })
export const isEmptyData = (data) => !data.history?.length && !hasUserData(data)

// Backup completo: programmi (con mesocicli), storico, allenamento in corso, profilo (foto inclusa), misure, impostazioni
export async function exportBackup(data, setData) {
  const now = new Date().toISOString()
  const sig = dataSignature(data)
  const settings = { ...(data.settings || {}), lastBackupAt: now, backupSnoozeUntil: null, backupSig: sig }
  const payload = backupPayload({ ...data, settings }, now)
  // Nome fisso: salvandolo nella stessa cartella di File sostituisce il backup precedente
  const name = 'gym-bro-backup.json'
  const json = JSON.stringify(payload, null, 2)
  const markDone = () => setData((d) => ({ ...d, settings: { ...(d.settings || {}), lastBackupAt: now, backupSnoozeUntil: null, backupSig: sig } }))
  // Su iPhone il foglio di condivisione permette "Salva su File" in modo affidabile (anche dall'app sulla Home)
  const file = typeof File !== 'undefined' ? new File([json], name, { type: 'application/json' }) : null
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: tr('Backup Gym Bro', 'Gym Bro backup') })
      markDone()
      return true
    } catch (e) {
      if (e?.name === 'AbortError') return false
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  markDone()
  return true
}

// Legge un file di backup (anche dei backup vecchi) e restituisce i dati completi, oppure null
export function parseBackup(text) {
  let obj
  try {
    obj = JSON.parse(String(text).replace(/^\uFEFF/, '').trim())
  } catch {
    return null
  }
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.programs)) return null
  const { programs, history, active, profile, measurements, settings } = repairData(obj)
  return { programs, history, active, profile, measurements, settings }
}

export function backupSummary(b) {
  const parts = [tr('{0} programmi', '{0} programs', [b.programs.length]), tr('{0} allenamenti', '{0} workouts', [b.history.length]), tr('{0} misurazioni', '{0} measurements', [b.measurements.length])]
  if (b.profile?.name) parts.push(tr('profilo di {0}', 'profile of {0}', [b.profile.name]))
  return parts.join(', ')
}

export function confirmRestore(b) {
  return confirm(tr('Ripristinare il backup?\n\nContiene {0}.\n\nTutti i dati attuali su questo telefono verranno sostituiti.', 'Restore this backup?\n\nIt contains {0}.\n\nAll current data on this phone will be replaced.', [backupSummary(b)]))
}
