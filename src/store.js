import { tr, locale } from './i18n.js'
import { useEffect, useState } from 'react'
import { saveSnapshot, requestPersistence } from './autoBackup.js'
import { initialSetsLog } from './techniques.js'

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

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return initial()
    const data = JSON.parse(raw)
    return { programs: [], history: [], active: null, profile: {}, measurements: [], ...data }
  } catch {
    return initial()
  }
}

export function useData() {
  const [data, setData] = useState(load)
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(data))
  }, [data])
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

export function newWorkout(program, day) {
  const meso = mesoWeek(program)
  const deload = !!meso?.deload
  // in scarico metà serie: "sets" è il numero di serie di oggi (serve a "solo oggi", ripristino e Storico)
  const setsToday = (e) => (deload ? Math.ceil((Number(e.sets) || 1) / 2) : Number(e.sets) || 1)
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
    exercises: day.exercises.map((e) => ({
      exerciseId: e.id,
      name: e.name,
      sets: setsToday(e),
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
      setsLog: initialSetsLog(e, setsToday(e), deload),
      weightFeedback: null,
      exerciseFeedback: null,
      comment: '',
    })),
  }
}

// RIR: ripetizioni in riserva. 3 = "3 o più"
export const RIR_OPTIONS = [
  { v: 0, label: '0', color: '#ff5d6c', text: tr('Cedimento', 'Failure') },
  { v: 1, label: '1', color: '#ff9a3d', text: tr('1 in riserva', '1 in reserve') },
  { v: 2, label: '2', color: '#f5c542', text: tr('2 in riserva', '2 in reserve') },
  { v: 3, label: '3+', color: '#34d399', text: tr('3+ in riserva', '3+ in reserve') },
]

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const formatDuration = (from, to) => {
  const min = Math.round((new Date(to) - new Date(from)) / 60000)
  return min < 60 ? `${min} min` : tr('{0} h {1} min', '{0} h {1} min', [Math.floor(min / 60), min % 60])
}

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
  return {
    programs: obj.programs,
    history: Array.isArray(obj.history) ? obj.history : [],
    active: obj.active ?? null,
    profile: obj.profile && typeof obj.profile === 'object' ? obj.profile : {},
    measurements: Array.isArray(obj.measurements) ? obj.measurements : [],
    settings: obj.settings && typeof obj.settings === 'object' ? obj.settings : {},
  }
}

export function backupSummary(b) {
  const parts = [tr('{0} programmi', '{0} programs', [b.programs.length]), tr('{0} allenamenti', '{0} workouts', [b.history.length]), tr('{0} misurazioni', '{0} measurements', [b.measurements.length])]
  if (b.profile?.name) parts.push(tr('profilo di {0}', 'profile of {0}', [b.profile.name]))
  return parts.join(', ')
}

export function confirmRestore(b) {
  return confirm(tr('Ripristinare il backup?\n\nContiene {0}.\n\nTutti i dati attuali su questo telefono verranno sostituiti.', 'Restore this backup?\n\nIt contains {0}.\n\nAll current data on this phone will be replaced.', [backupSummary(b)]))
}
