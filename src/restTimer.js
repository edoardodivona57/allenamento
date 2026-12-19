// Timer di recupero condiviso da tutta l'app: continua a girare (e suona) anche se esci
// dalla schermata dell'allenamento e navighi nelle altre schede.
// È salvato come orario di fine anche sul telefono: se iPhone sospende o chiude l'app, al ritorno il tempo è giusto.
// Con "Notifica fuori dall'app" attiva, il server (worker/) avvisa all'orario di fine (src/restPush.js).
import { useEffect, useSyncExternalStore } from 'react'
import { unlockRestSound, playRestSound } from './restSound.js'
import { scheduleRestPush, cancelRestPush } from './restPush.js'

const KEY = 'gymbro-rest-timer'
const load = () => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY))
    return r && r.endsAt > Date.now() ? r : null
  } catch {
    return null
  }
}
const save = (endsAt, total) => {
  try {
    if (endsAt) localStorage.setItem(KEY, JSON.stringify({ endsAt, total }))
    else localStorage.removeItem(KEY)
  } catch {
    /* memoria piena */
  }
}

const saved = load()
let state = { endsAt: saved?.endsAt || null, total: saved?.total || 0, now: Date.now() }
let pushOn = false // impostato da useRestTimerTicker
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

// Cambio voluto dall'utente: salva e avvisa il server
const change = (patch) => {
  set(patch)
  save(state.endsAt, state.total)
  if (!pushOn) return
  if (state.endsAt) scheduleRestPush(state.endsAt)
  else cancelRestPush()
}

export const restTimer = {
  start(sec, soundOn = true) {
    if (!(sec > 0)) return
    if (soundOn) unlockRestSound()
    const n = Date.now()
    change({ now: n, total: sec, endsAt: n + sec * 1000 })
  },
  add(sec) {
    if (!state.endsAt) return
    change({ endsAt: Math.max(Date.now() + 1000, state.endsAt + sec * 1000), total: Math.max(1, state.total + sec) })
  },
  stop() {
    if (state.endsAt) change({ endsAt: null })
  },
}

export function useRestTimer() {
  const s = useSyncExternalStore(subscribe, snapshot)
  const left = s.endsAt ? Math.max(0, Math.ceil((s.endsAt - s.now) / 1000)) : 0
  return { left, total: s.total, endsAt: s.endsAt, running: !!s.endsAt, ...restTimer }
}

// Da montare una sola volta in App: fa avanzare il timer e suona alla fine, in qualunque schermata
export function useRestTimerTicker({ soundOn, loud, active, push }) {
  pushOn = !!push
  const { running } = useRestTimer()
  useEffect(() => {
    if (!active) restTimer.stop() // allenamento terminato o annullato
  }, [active])
  useEffect(() => {
    if (!running) return
    const tick = () => {
      const n = Date.now()
      if (state.endsAt && n >= state.endsAt) {
        // suona solo se l'app era davanti alla fine: se torni dopo, l'avviso è già arrivato (o è tardi)
        if (soundOn && n - state.endsAt < 3000) playRestSound(loud)
        set({ now: n, endsAt: null })
        save(null)
      } else set({ now: n })
    }
    tick()
    const t = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [running, soundOn, loud])
}
