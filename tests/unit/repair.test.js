import { describe, it, expect } from 'vitest'
import { repairData, parseBackup } from '../../src/store.js'
import { recap, period, recoveryStatus } from '../../src/recap.js'
import { seedData } from '../fixtures/seed.js'

// Backup di versioni vecchie o rovinati: prima bastava un allenamento senza serie per lasciare l'app bianca
const broken = () => {
  const d = seedData()
  d.history[1].exercises[0] = { name: 'Panca piana' } // niente setsLog
  d.history[2].exercises[1].name = undefined
  d.history[3].exercises[0].setsLog[0].drops = 'x'
  d.history.push(null, 'testo', { id: 'senza-data', exercises: [] })
  d.history[4].exercises = undefined
  d.programs.push({ name: 'Senza giorni' })
  d.measurements = 'no'
  return d
}

describe('dati rovinati', () => {
  it('vengono riparati senza perdere gli allenamenti validi', () => {
    const r = repairData(broken())
    expect(r.history).toHaveLength(14)
    expect(r.history[1].exercises[0].setsLog).toEqual([])
    expect(r.history[2].exercises[1].name).toBe('')
    expect(r.history[3].exercises[0].setsLog[0].drops).toEqual([])
    expect(r.history[4].exercises).toEqual([])
    expect(r.programs[2]).toMatchObject({ name: 'Senza giorni', days: [] })
    expect(r.programs[2].id).toBeTruthy()
    expect(r.measurements).toEqual([])
    expect(r.active).toBeNull()
  })

  it('il ripristino di un backup rovinato restituisce dati utilizzabili da recap e recupero', () => {
    const b = parseBackup(JSON.stringify(broken()))
    expect(() => recap(b.history, period('month', 0))).not.toThrow()
    expect(() => recap(b.history, period('week', 1))).not.toThrow()
    expect(() => recoveryStatus(b.history)).not.toThrow()
  })

  it('dati già corretti restano uguali', () => {
    const d = seedData()
    const r = repairData(d)
    expect(r.history).toEqual(d.history.map((w) => ({ ...w })))
    expect(r.programs.map((p) => p.id)).toEqual(d.programs.map((p) => p.id))
  })
})
