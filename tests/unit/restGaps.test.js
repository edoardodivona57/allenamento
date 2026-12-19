import { describe, it, expect } from 'vitest'
import { activeMs, isForgottenRest, maxPlannedRest } from '../../src/restGaps.js'

const at = (min) => new Date(Date.UTC(2026, 0, 1, 18, min)).toISOString()
const w = (ticks, rest = 90) => ({ startedAt: at(0), exercises: [{ rest, setsLog: ticks.map((m) => ({ done: true, doneAt: at(m) })) }] })

describe('pause dimenticate', () => {
  it('una pausa è anomala oltre il doppio del recupero e almeno 2 minuti in più', () => {
    expect(isForgottenRest(220, 90)).toBe(true)
    expect(isForgottenRest(170, 90)).toBe(false)
    expect(isForgottenRest(150, 60)).toBe(false) // meno di +2 min
  })

  it('la durata conta la pausa lunga come il recupero massimo', () => {
    // 5 min di riscaldamento, serie a 5, 7, 30 (pausa di 23 min), fine a 31
    const ms = activeMs(w([5, 7, 30]), at(31))
    expect(ms / 60000).toBe(5 + 2 + 1.5 + 1)
  })

  it('allenamento in corso: dopo l\'ultima serie conta tutto', () => {
    expect(activeMs(w([5]), at(25), true) / 60000).toBe(25)
  })

  it('senza serie fatte conta dall\'inizio alla fine; date non valide = 0', () => {
    expect(activeMs(w([]), at(40)) / 60000).toBe(40)
    expect(activeMs({ startedAt: 'x', exercises: [] }, at(1))).toBe(0)
    expect(maxPlannedRest({ exercises: [] })).toBe(180)
  })
})
