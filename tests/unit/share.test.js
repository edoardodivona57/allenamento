import { describe, it, expect } from 'vitest'
import { validate, toProgram, extractCode } from '../../src/share.js'

describe('schede condivise', () => {
  it('ripulisce una scheda e tiene le tecniche', () => {
    const s = validate({ name: '  Push\u0000 ', days: [{ name: 'A', exercises: [{ name: 'Panca', sets: 99, reps: '8', rest: 90, drops: 2, dropOn: 'from', dropFrom: 2 }, { name: 'Croci', superset: true }] }] })
    expect(s.name).toBe('Push')
    expect(s.days[0].exercises[0].sets).toBeLessThanOrEqual(20)
    expect(s.days[0].exercises[0].drops).toBe(2)
    const p = toProgram(s, ['Push'])
    expect(p.name).toMatch(/Push \(/)
    expect(p.days[0].exercises[1].superset).toBe(true)
    expect(p.days[0].id).toBeTruthy()
  })

  it('rifiuta ciò che non è una scheda', () => {
    expect(() => validate(null)).toThrow()
    expect(() => validate([])).toThrow()
    expect(() => validate({ name: 'x', days: [] })).toThrow()
    expect(() => validate({ name: 'x', days: Array.from({ length: 20 }, () => ({})) })).toThrow()
  })

  it('estrae il codice da un link', () => {
    expect(extractCode('guarda https://x.it/allenamento/#import=dAbc_12-3 ciao')).toBe('dAbc_12-3')
    expect(extractCode('niente')).toBeNull()
  })
})
