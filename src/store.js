import { useEffect, useState } from 'react'

const KEY = 'allenamento-data-v1'

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

// Feedback sul peso: dice cosa fare la prossima volta
export const WEIGHT_FEEDBACK = [
  { id: 'light', icon: '🪶', label: 'Leggero', hint: 'Aumenta' },
  { id: 'ok', icon: '✅', label: 'Giusto', hint: 'Mantieni' },
  { id: 'heavy', icon: '🔥', label: 'Pesante', hint: 'Diminuisci' },
]

// Feedback sull'esercizio: come è andato
export const EXERCISE_FEEDBACK = [
  { id: 'great', icon: '💪', label: 'Ottimo' },
  { id: 'good', icon: '🙂', label: 'Bene' },
  { id: 'meh', icon: '😐', label: 'Così così' },
  { id: 'hard', icon: '😮‍💨', label: 'Faticoso' },
  { id: 'pain', icon: '🤕', label: 'Dolore' },
]

export const findFeedback = (list, id) => list.find((f) => f.id === id)

const sampleProgram = () => ({
  id: uid(),
  name: 'Esempio: Full body 2 giorni',
  days: [
    {
      id: uid(),
      name: 'Giorno A',
      exercises: [
        { id: uid(), name: 'Squat', sets: 4, reps: '8', rest: 120, notes: '' },
        { id: uid(), name: 'Panca piana', sets: 4, reps: '8', rest: 120, notes: '' },
        { id: uid(), name: 'Rematore con bilanciere', sets: 3, reps: '10', rest: 90, notes: '' },
      ],
    },
    {
      id: uid(),
      name: 'Giorno B',
      exercises: [
        { id: uid(), name: 'Stacco da terra', sets: 3, reps: '5', rest: 180, notes: '' },
        { id: uid(), name: 'Military press', sets: 3, reps: '8', rest: 90, notes: '' },
        { id: uid(), name: 'Trazioni', sets: 3, reps: 'max', rest: 90, notes: '' },
      ],
    },
  ],
})

const initial = () => ({ programs: [sampleProgram()], history: [], active: null })

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return initial()
    const data = JSON.parse(raw)
    return { programs: [], history: [], active: null, ...data }
  } catch {
    return initial()
  }
}

export function useData() {
  const [data, setData] = useState(load)
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(data))
  }, [data])
  return [data, setData]
}

// Ultima sessione registrata per un esercizio (per nome, così vale anche tra programmi diversi)
export function lastPerformance(history, exerciseName) {
  const name = exerciseName.trim().toLowerCase()
  for (const w of history) {
    const ex = w.exercises.find((e) => e.name.trim().toLowerCase() === name)
    if (ex && ex.setsLog.some((s) => s.weight !== '' || s.done)) return { workout: w, exercise: ex }
  }
  return null
}

export function newWorkout(program, day) {
  return {
    id: uid(),
    programId: program.id,
    programName: program.name,
    dayId: day.id,
    dayName: day.name,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    exercises: day.exercises.map((e) => ({
      exerciseId: e.id,
      name: e.name,
      sets: e.sets,
      reps: e.reps,
      rest: e.rest,
      notes: e.notes,
      setsLog: Array.from({ length: Number(e.sets) || 1 }, () => ({ weight: '', reps: '', done: false })),
      weightFeedback: null,
      exerciseFeedback: null,
      comment: '',
    })),
  }
}

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const formatDuration = (from, to) => {
  const min = Math.round((new Date(to) - new Date(from)) / 60000)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
}
