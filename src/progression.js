import { tr, fmtNum, isLb, showW, wUnit } from './i18n.js'
// Progressione suggerita ("doppia progressione" con autoregolazione tramite RIR e feedback).
// Regole:
// 1. Se l'ultima volta il peso era "pesante", hai mancato il minimo di reps o sei andato a cedimento
//    con reps sotto il minimo → riduci (~5%).
// 2. Se hai fatto il massimo delle reps in tutte le serie e il RIR medio non era sotto il target
//    (oppure il peso era "leggero") → aumenta.
// 3. Altrimenti → stesso peso, prova ad aggiungere una ripetizione.

export const repRange = (reps) => {
  const n = String(reps ?? '').match(/\d+/g)?.map(Number)
  if (!n?.length) return null
  return { lo: Math.min(...n), hi: Math.max(...n) }
}

// Arrotonda un peso in kg al passo più vicino. In libbre il passo è in libbre (1,25 kg → 2,5 lb, 2,5 kg → 5 lb),
// così i carichi suggeriti sono numeri tondi nell'unità che usi.
const LB = 2.20462262
export const roundTo = (x, step = 1.25) => {
  if (!isLb()) return Math.round(x / step) * step
  const s = step * 2
  return Math.round(((Math.round((x * LB) / s) * s) / LB) * 10000) / 10000
}
const increment = (w) => (w >= 40 ? 2.5 : w >= 10 ? 1 : 0.5)

export function suggestProgression(ex, last) {
  if (!last) return null
  const sets = last.exercise.setsLog.filter((s) => s.done && Number(s.weight) > 0)
  if (!sets.length) return null
  const range = repRange(ex.reps)
  const weight = Math.max(...sets.map((s) => Number(s.weight)))
  const work = sets.filter((s) => Number(s.weight) === weight)
  const reps = work.map((s) => Number(s.reps) || 0)
  // le serie con drop set sono a cedimento per scelta: non contano per il RIR medio
  const rirs = work.filter((s) => !s.drops?.length).map((s) => s.rir).filter((r) => r !== null && r !== undefined)
  const avgRir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null
  const target = ex.rirTarget !== '' && ex.rirTarget != null ? Number(ex.rirTarget) : null
  const fb = last.exercise.weightFeedback

  const minReps = Math.min(...reps)
  const down = Math.max(0, roundTo(weight * 0.95))

  if (fb === 'heavy' || (range && minReps < range.lo - 1) || (range && minReps < range.lo && avgRir === 0)) {
    return {
      kind: 'down',
      weight: down,
      label: kgLabel(down),
      reason:
        fb === 'heavy'
          ? tr('L\'ultima volta il peso era pesante: scendi un po\' e lavora bene nel range di ripetizioni.', 'Last time the weight felt heavy: go down a little and work well within the rep range.')
          : tr('L\'ultima volta sei rimasto sotto le {0} ripetizioni: riduci leggermente il carico.', 'Last time you stayed below {0} reps: reduce the load slightly.', [range.lo]),
    }
  }

  const topReached = range ? reps.every((r) => r >= range.hi) : false
  const rirOk = avgRir == null || target == null ? true : avgRir >= target
  if (fb === 'light' || (topReached && rirOk)) {
    const up = weight + increment(weight)
    return {
      kind: 'up',
      weight: up,
      label: kgLabel(up),
      reason:
        fb === 'light'
          ? tr('L\'ultima volta il peso era leggero: aumenta il carico.', 'Last time the weight felt light: increase the load.')
          : avgRir != null
            ? tr('Hai fatto {0} ripetizioni in tutte le serie con RIR medio {1}: è il momento di aumentare.', 'You did {0} reps on all sets with an average RIR of {1}: time to increase.', [range.hi, fmtNum(avgRir, 2)])
            : tr('Hai fatto {0} ripetizioni in tutte le serie: è il momento di aumentare.', 'You did {0} reps on all sets: time to increase.', [range.hi]),
    }
  }

  return {
    kind: 'same',
    weight,
    label: kgLabel(weight),
    reason: range
      ? tr('Stesso peso: punta a +1 ripetizione per serie finché arrivi a {0} in tutte.', 'Same weight: aim for +1 rep per set until you reach {0} on all sets.', [range.hi])
      : tr('Stesso peso: prova a fare qualche ripetizione in più.', 'Same weight: try to do a few more reps.'),
  }
}

// Serie di avvicinamento: 40% × 8, 60% × 5, 80% × 3 del carico di lavoro (solo carichi da 40 kg in su)
export function warmupSets(workWeight) {
  const w = Number(workWeight)
  if (!(w >= 40)) return []
  return [
    { pct: 40, reps: 8 },
    { pct: 60, reps: 5 },
    { pct: 80, reps: 3 },
  ].map((s) => ({ ...s, weight: Math.max(20, roundTo((w * s.pct) / 100, 2.5)) }))
}

// Peso salvato in kg → testo nell'unità scelta
export const fmtKg = (x) => showW(x)
export const kgLabel = (x) => `${showW(x)} ${wUnit()}`
