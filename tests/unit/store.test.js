import { describe, it, expect } from 'vitest'
import { newWorkout, syncActive, autoCloseIfIdle, parseBackup, lastPerformance, mesoWeek, backupDue, planOf, IDLE_LIMIT_MS, isEmptyData, dataSignature } from '../../src/store.js'
import { seedData } from '../fixtures/seed.js'

const push = (d) => d.programs[0].days[0]

describe('newWorkout', () => {
  it('crea le serie del programma, con top set + backoff e drop dalla serie 2', () => {
    const d = seedData()
    d.programs[0].meso = null
    const w = newWorkout(d.programs[0], push(d))
    expect(w.finishedAt).toBeNull()
    expect(w.exercises.map((e) => e.setsLog.length)).toEqual([4, 3, 3, 3, 3])
    const croci = w.exercises[1]
    expect(croci.setsLog.map((s) => (s.drops || []).length)).toEqual([0, 2, 2])
    expect(w.exercises[0].backoff).toBe(true)
  })

  it('in settimana di scarico dimezza le serie, RIR 3 e niente drop', () => {
    const d = seedData()
    const p = d.programs[0]
    // la settimana corrente è l'ultima del mesociclo → scarico
    const monday = new Date()
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - 7 * (p.meso.weeks - 1))
    p.meso.start = monday.toISOString()
    expect(mesoWeek(p).deload).toBe(true)
    const w = newWorkout(p, push(d))
    expect(w.deload).toBe(true)
    expect(w.exercises[0].setsLog).toHaveLength(2)
    expect(w.exercises.every((e) => e.rirTarget === '3')).toBe(true)
    expect(w.exercises.flatMap((e) => e.setsLog).some((s) => s.drops)).toBe(false)
  })
})

describe('syncActive (programma modificato durante l\'allenamento)', () => {
  const start = () => {
    const d = seedData()
    d.programs[0].meso = null
    const active = newWorkout(d.programs[0], push(d))
    return { d, active }
  }

  it('applica serie e recupero nuovi, tenendo le serie già fatte', () => {
    const { d, active } = start()
    active.exercises[2].setsLog[0] = { ...active.exercises[2].setsLog[0], weight: '10', reps: '12', done: true, doneAt: new Date().toISOString() }
    const ex = d.programs[0].days[0].exercises[2]
    ex.sets = 5
    ex.rest = 45
    const next = syncActive(active, d.programs)
    expect(next.exercises[2].setsLog).toHaveLength(5)
    expect(next.exercises[2].rest).toBe(45)
    expect(next.exercises[2].setsLog[0]).toMatchObject({ weight: '10', done: true })
  })

  it('tiene gli esercizi extra dopo quello che li precedeva', () => {
    const { d, active } = start()
    active.exercises.splice(1, 0, { exerciseId: null, extra: true, name: 'Crunch', setsLog: [{ weight: '', reps: '', done: false }] })
    d.programs[0].days[0].exercises[3].rest = 30
    const next = syncActive(active, d.programs)
    expect(next.exercises.map((e) => e.name)).toEqual(['Panca piana', 'Crunch', 'Croci ai cavi', 'Alzate laterali', 'Push down', 'French press'])
  })

  it('un esercizio tolto dal programma e mai iniziato sparisce, se iniziato resta come extra', () => {
    const { d, active } = start()
    active.exercises[4].setsLog[0] = { ...active.exercises[4].setsLog[0], done: true, weight: '20', reps: '8' }
    d.programs[0].days[0].exercises.splice(3, 2) // tolgo Push down e French press
    const next = syncActive(active, d.programs)
    expect(next.exercises.map((e) => e.name)).toEqual(['Panca piana', 'Croci ai cavi', 'Alzate laterali', 'French press'])
    expect(next.exercises[3]).toMatchObject({ extra: true, superset: false })
  })

  it('rispetta le modifiche "solo oggi"', () => {
    const { d, active } = start()
    const e = active.exercises[2]
    e.original = planOf(d.programs[0].days[0].exercises[2], false)
    e.reps = '15' // cambiato solo per oggi
    d.programs[0].days[0].exercises[2].rest = 30
    const next = syncActive(active, d.programs)
    expect(next.exercises[2].reps).toBe('15')
    expect(next.exercises[2].rest).toBe(30)
  })

  it('restituisce lo stesso oggetto se non cambia nulla', () => {
    const { d, active } = start()
    expect(syncActive(active, d.programs)).toBe(active)
  })
})

describe('chiusura automatica', () => {
  it('dopo 10 minuti senza attività salva nello storico con la fine all\'ultima serie', () => {
    const d = seedData()
    d.programs[0].meso = null
    const active = newWorkout(d.programs[0], push(d))
    const t = new Date(Date.now() - 60 * 60000).toISOString()
    active.startedAt = active.lastActivityAt = t
    active.exercises[0].setsLog[0] = { ...active.exercises[0].setsLog[0], done: true, doneAt: t, weight: '80', reps: '5' }
    const r = autoCloseIfIdle({ ...d, active })
    expect(r.saved).toBe(true)
    expect(r.data.active).toBeNull()
    expect(r.data.history[0]).toMatchObject({ id: active.id, finishedAt: t, autoClosed: true })
  })

  it('non salva un allenamento senza dati e non chiude se c\'è attività recente', () => {
    const d = seedData()
    d.programs[0].meso = null
    const active = newWorkout(d.programs[0], push(d))
    expect(autoCloseIfIdle({ ...d, active })).toBeNull()
    const r = autoCloseIfIdle({ ...d, active }, Date.now() + IDLE_LIMIT_MS + 1000)
    expect(r.saved).toBe(false)
    expect(r.data.history).toHaveLength(d.history.length)
  })
})

describe('backup', () => {
  it('legge un backup valido, anche con BOM e campi mancanti', () => {
    const b = parseBackup('\uFEFF' + JSON.stringify({ programs: [], history: [{ id: 'x', startedAt: '2026-01-01T10:00:00Z' }] }))
    expect(b).toMatchObject({ programs: [], history: [{ id: 'x', exercises: [] }], active: null, profile: {}, measurements: [], settings: {} })
  })

  it('rifiuta file che non sono backup', () => {
    expect(parseBackup('ciao')).toBeNull()
    expect(parseBackup('{"name":"scheda"}')).toBeNull()
    expect(parseBackup('null')).toBeNull()
  })

  it('promemoria backup dopo 14 giorni', () => {
    const d = seedData()
    expect(backupDue(d)).toBe(false)
    d.settings.lastBackupAt = new Date(Date.now() - 15 * 86400000).toISOString()
    expect(backupDue(d)).toBe(true)
  })

  it('dati vuoti e firma dei dati', () => {
    expect(isEmptyData({ programs: [], history: [], measurements: [], profile: {} })).toBe(true)
    const d = seedData()
    expect(isEmptyData(d)).toBe(false)
    const sig = dataSignature(d)
    d.programs[0].name = 'Altro'
    expect(dataSignature(d)).not.toBe(sig)
  })
})

describe('ultima volta', () => {
  it('trova l\'ultima sessione per nome e salta le settimane di scarico', () => {
    const d = seedData()
    const r = lastPerformance(d.history, '  panca PIANA ')
    expect(r.workout.id).toBe('w0')
    d.history[0].deload = true
    expect(lastPerformance(d.history, 'Panca piana').workout.id).toBe('w2')
    expect(lastPerformance(d.history, 'Esercizio mai fatto')).toBeNull()
  })
})
