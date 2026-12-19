import { describe, it, expect } from 'vitest'
import { recap, period, workoutMuscles, recoveryStatus, recoveryHours } from '../../src/recap.js'
import { seedData } from '../fixtures/seed.js'

describe('recap', () => {
  it('settimana e mese corrente contano sedute e serie', () => {
    const { history } = seedData()
    for (const kind of ['week', 'month']) {
      const r = recap(history, period(kind, 0))
      expect(r.workouts.length).toBeGreaterThanOrEqual(0)
      expect(r.trainedDays).toBe(Object.keys(r.days).length)
      expect(r.totalSets).toBeGreaterThanOrEqual(0)
    }
    const past = recap(history, period('week', 1))
    expect(past.workouts.length).toBeGreaterThan(0)
    expect(past.muscles.length).toBeGreaterThan(0)
  })

  it('serie per muscolo: dirette e indirette (×0,5)', () => {
    const w = { exercises: [{ name: 'Panca piana', setsLog: [{ done: true }, { done: true }, { done: false }] }] }
    const m = workoutMuscles(w)
    expect(m.petto.direct).toBe(2)
    expect(Object.values(m).every((v) => v.stim === v.direct + v.indirect * 0.5)).toBe(true)
  })

  it('stato di recupero dei muscoli allenati negli ultimi 7 giorni', () => {
    const { history } = seedData()
    const r = recoveryStatus(history)
    expect(r.length).toBeGreaterThan(0)
    expect(r.every((x) => x.pct >= 0 && x.pct <= 1)).toBe(true)
    expect(recoveryHours(10)).toBe(72)
  })
})
