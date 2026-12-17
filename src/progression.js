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

export const roundTo = (x, step = 1.25) => Math.round(x / step) * step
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
      label: `${fmtKg(down)} kg`,
      reason:
        fb === 'heavy'
          ? 'L\'ultima volta il peso era pesante: scendi un po\' e lavora bene nel range di ripetizioni.'
          : `L'ultima volta sei rimasto sotto le ${range.lo} ripetizioni: riduci leggermente il carico.`,
    }
  }

  const topReached = range ? reps.every((r) => r >= range.hi) : false
  const rirOk = avgRir == null || target == null ? true : avgRir >= target
  if (fb === 'light' || (topReached && rirOk)) {
    const up = weight + increment(weight)
    return {
      kind: 'up',
      weight: up,
      label: `${fmtKg(up)} kg`,
      reason:
        fb === 'light'
          ? 'L\'ultima volta il peso era leggero: aumenta il carico.'
          : `Hai fatto ${range.hi} ripetizioni in tutte le serie${avgRir != null ? ` con RIR medio ${fmtKg(avgRir)}` : ''}: è il momento di aumentare.`,
    }
  }

  return {
    kind: 'same',
    weight,
    label: `${fmtKg(weight)} kg`,
    reason: range
      ? `Stesso peso: punta a +1 ripetizione per serie finché arrivi a ${range.hi} in tutte.`
      : 'Stesso peso: prova a fare qualche ripetizione in più.',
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

export const fmtKg = (x) => x.toLocaleString('it-IT', { maximumFractionDigits: 2 })
