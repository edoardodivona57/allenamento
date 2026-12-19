import { describe, it, expect } from 'vitest'
import { initialSetsLog, addSet, removeSet, dropWeight, groupsOf, supersetInfo, nextInSuperset, effectiveSets, setTonnage, backoffWeight, dropStart } from '../../src/techniques.js'

describe('drop set', () => {
  it('mette i drop sull\'ultima serie, dalla serie N o su tutte', () => {
    const drops = (ex, n) => initialSetsLog(ex, n, false).map((s) => (s.drops || []).length)
    expect(drops({ drops: 2 }, 3)).toEqual([0, 0, 2])
    expect(drops({ drops: 1, dropOn: 'from', dropFrom: 2 }, 4)).toEqual([0, 1, 1, 1])
    expect(drops({ drops: 1, dropOn: 'all' }, 2)).toEqual([1, 1])
    expect(drops({ drops: 2 }, 3).length).toBe(3)
    expect(initialSetsLog({ drops: 2 }, 3, true).some((s) => s.drops)).toBe(false)
    expect(dropStart({ dropOn: 'from', dropFrom: 9 }, 3)).toBe(2)
  })

  it('aggiungendo e togliendo serie i drop restano sull\'ultima', () => {
    const ex = { drops: 2, setsLog: initialSetsLog({ drops: 2 }, 2, false) }
    const more = addSet(ex)
    expect(more.map((s) => !!s.drops)).toEqual([false, false, true])
    const less = removeSet({ ...ex, setsLog: more })
    expect(less.map((s) => !!s.drops)).toEqual([false, true])
  })

  it('peso del drop: −% arrotondato e sempre più basso', () => {
    expect(dropWeight('100', 20)).toBe('80')
    expect(dropWeight('10', 5)).toBe('9')
    expect(dropWeight('', 20)).toBe('')
    expect(Number(dropWeight('22.5', 5))).toBeLessThan(22.5)
  })

  it('volume e serie equivalenti contano i drop fatti', () => {
    const s = { weight: '100', reps: '5', done: true, drops: [{ weight: '80', reps: '5', done: true }, { weight: '60', reps: '5', done: false }] }
    expect(setTonnage(s)).toBe(900)
    expect(effectiveSets({ setsLog: [s, { done: false }] })).toBe(1.5)
  })
})

describe('superserie', () => {
  const exs = [{}, { superset: true }, {}, { superset: true }, { superset: true }].map((e) => ({ ...e, setsLog: [{ done: false }] }))

  it('raggruppa gli esercizi consecutivi (restituisce indici)', () => {
    expect(groupsOf(exs)).toEqual([[0, 1], [2, 3, 4]])
    const info = supersetInfo(exs)
    expect(info.map((i) => i.letter)).toEqual(['A', 'A', 'B', 'B', 'B'])
    expect(info[3]).toMatchObject({ pos: 1, size: 3 })
  })

  it('il prossimo esercizio del giro salta quelli finiti', () => {
    expect(nextInSuperset(exs, 2)).toBe(3)
    const done = exs.map((e, i) => (i === 3 ? { ...e, setsLog: [{ done: true }] } : e))
    expect(nextInSuperset(done, 2)).toBe(4)
    expect(nextInSuperset(done, 4)).toBe(2)
  })
})

it('peso delle backoff: top set − %', () => {
  expect(backoffWeight('100', 10)).toBe('90')
  expect(backoffWeight('0', 10)).toBe('')
})
