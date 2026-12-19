// Timer di recupero condiviso da tutta l'app: continua a girare (e suona) anche se esci
// dalla schermata dell'allenamento e navighi nelle altre schede.
import { useEffect, useSyncExternalStore } from 'react'
import { unlockRestSound, playRestSound } from './restSound.js'

let state = { endsAt: null, total: 0, now: Date.now() }
const subs = new Set()
const set = (patch) => {
  state = { ...state, ...patch }
  subs.forEach((f) => f())
}
const subscribe = (f) => {
  subs.add(f)
  return () => subs.delete(f)
}
const snapshot = () => state

export const restTimer = {
  start(sec, soundOn = true) {
    if (!(sec > 0)) return
    if (soundOn) unlockRestSound()
    const n = Date.now()
    set({ now: n, total: sec, endsAt: n + sec * 1000 })
  },
  add(sec) {
    if (!state.endsAt) return
    set({ endsAt: Math.max(Date.now() + 1000, state.endsAt + sec * 1000), total: Math.max(1, state.total + sec) })
  },
  stop() {
    if (state.endsAt) set({ endsAt: null })
  },
}

export function useRestTimer() {
  const s = useSyncExternalStore(subscribe, snapshot)
  const left = s.endsAt ? Math.max(0, Math.ceil((s.endsAt - s.now) / 1000)) : 0
  return { left, total: s.total, running: !!s.endsAt, ...restTimer }
}

// Da montare una sola volta in App: fa avanzare il timer e suona alla fine, in qualunque schermata
export function useRestTimerTicker({ soundOn, loud, active }) {
  const { running } = useRestTimer()
  useEffect(() => {
    if (!active) restTimer.stop() // allenamento terminato o annullato
  }, [active])
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      const n = Date.now()
      if (state.endsAt && n >= state.endsAt) {
        if (soundOn) playRestSound(loud)
        set({ now: n, endsAt: null })
      } else set({ now: n })
    }, 250)
    return () => clearInterval(t)
  }, [running, soundOn, loud])
}
