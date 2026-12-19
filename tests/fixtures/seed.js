// Dati di prova realistici per i test: un programma con top set + backoff, drop set "dalla serie 2" e "su tutte",
// superserie da 2 e 3 esercizi, mesociclo con scarico; 14 allenamenti in 6 settimane con una pausa dimenticata,
// un esercizio extra, una settimana di scarico e un allenamento chiuso in automatico.

// (tutto relativo a "adesso", così le settimane e i mesi dell'Analisi hanno sempre dati)
const id = (() => { let n = 0; return (p='x') => p + (++n) })()
const ex = (name, o = {}) => ({ id: id('e'), name, sets: 3, reps: '8', rest: 90, notes: '', ...o })
const dayA = { id: 'dA', name: 'Push', exercises: [
  ex('Panca piana', { sets: 4, rest: 150, backoff: true, backoffPct: 10, backoffReps: '10', rir: '1' }),
  ex('Croci ai cavi', { drops: 2, dropOn: 'from', dropFrom: 2, dropPct: 20 }),
  ex('Alzate laterali', { superset: false }),
  ex('Push down', { superset: true, rest: 60 }),
  ex('French press', { superset: true, rest: 60, drops: 1 }),
]}
const dayB = { id: 'dB', name: 'Pull', exercises: [
  ex('Stacco da terra', { sets: 3, reps: '5', rest: 180 }),
  ex('Trazioni', { reps: 'max' }),
  ex('Rematore con bilanciere', { drops: 1, dropOn: 'all' }),
  ex('Curl con bilanciere'), ex('Curl martello', { superset: true }),
]}
const program = { id: 'p1', name: 'PPL test', meso: { weeks: 4, deload: true, start: new Date(Date.now() - 40 * 864e5).toISOString() }, days: [dayA, dayB] }
const history = []
for (let i = 0; i < 14; i++) {
  const day = i % 2 ? dayB : dayA
  const start = new Date(Date.now() - (i * 3 + 1) * 864e5); start.setHours(18, 0, 0, 0)
  let t = start.getTime() + 5 * 60e3
  const exercises = day.exercises.map((e, k) => ({
    exerciseId: e.id, name: e.name, sets: e.sets, reps: e.reps, rest: e.rest, notes: '', rirTarget: e.rir ?? '', superset: !!e.superset,
    drops: e.drops || 0, dropOn: e.dropOn || 'last', dropFrom: e.dropFrom, dropPct: e.dropPct, backoff: !!e.backoff, backoffPct: e.backoffPct, backoffReps: e.backoffReps,
    setsLog: Array.from({ length: e.sets }, (_, s) => {
      t += (e.rest + 40) * 1000 * (i === 3 && s === 1 ? 8 : 1)
      const drops = e.drops && (e.dropOn === 'all' || (e.dropOn === 'from' && s >= (e.dropFrom - 1)) || (!e.dropOn || e.dropOn === 'last') && s === e.sets - 1)
        ? Array.from({ length: e.drops }, (_, d) => ({ weight: String(40 - d * 8), reps: '6', done: true, doneAt: new Date(t + (d + 1) * 20e3).toISOString() })) : undefined
      return { weight: String(60 + k * 5 - i), reps: e.reps === 'max' ? '9' : e.reps, done: !(i === 5 && k > 2), doneAt: new Date(t).toISOString(), rir: s % 4, ...(drops ? { drops } : {}) }
    }),
    weightFeedback: ['light', 'ok', 'heavy'][k % 3], exerciseFeedback: ['great', 'good', 'meh', 'hard', 'pain'][k % 5], comment: k === 0 ? 'ok' : '',
  }))
  if (i === 2) exercises.push({ exerciseId: null, extra: true, name: 'Crunch', sets: 2, reps: '15', rest: 60, setsLog: [{ weight: '', reps: '15', done: true, doneAt: new Date(t + 60e3).toISOString(), rir: null }, { weight: '', reps: '', done: false, rir: null }], weightFeedback: null, exerciseFeedback: null, comment: '' })
  history.push({ id: 'w' + i, programId: 'p1', programName: program.name, dayId: day.id, dayName: day.name, mesoWeek: 1, deload: i === 6,
    startedAt: start.toISOString(), lastActivityAt: new Date(t).toISOString(), finishedAt: new Date(t + 120e3).toISOString(), exercises, ...(i === 4 ? { autoClosed: true } : {}) })
}
export const seedData = () => structuredClone({
  programs: [program, { id: 'p2', name: 'Vuoto', days: [{ id: 'dz', name: 'Giorno 1', exercises: [] }] }],
  history, active: null,
  profile: { name: 'Test', height: 180, birth: '1995-03-02', sex: 'm' },
  measurements: [{ id: 'm1', date: '2026-11-01', weight: 80, waist: 82 }, { id: 'm2', date: '2026-12-01', weight: 81, waist: 81, bodyFat: 14 }],
  settings: { welcomePending: false, autoBackup: true, lastBackupAt: new Date().toISOString() },
})

