// Avviso di fine recupero: suono (Web Audio) + vibrazione dove il telefono la supporta (Android).
// Su iPhone le app web non possono vibrare. Di base il suono rispetta il tasto silenzioso;
// con "Anche in silenzioso" la sessione audio passa a "playback" solo per il bip (Audio Session API, iOS 17+),
// poi torna "auto" per non tenere occupato l'audio del telefono (es. la musica).
// Web Audio va "sbloccato" da un tocco: unlockRestSound() si chiama quando parte il timer.
let audioCtx = null
let releaseTimer = null

export const restSoundOn = (data) => data?.settings?.restSound !== false // attivo di default
export const restSoundLoud = (data) => data?.settings?.restSoundSilent === true // spento di default

export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
export const hasAudioSession = () => typeof navigator !== 'undefined' && !!navigator.audioSession

const setSession = (type) => {
  try {
    if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type
  } catch {
    /* non supportato */
  }
}

export function unlockRestSound() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
    // su iPhone dopo un passaggio in background il contesto resta "interrupted"/"suspended"
    if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {})
  } catch {
    /* audio non disponibile */
  }
}

function tones() {
  const t0 = audioCtx.currentTime + 0.05
  ;[0, 0.25, 0.5].forEach((t, i) => {
    const o = audioCtx.createOscillator()
    const g = audioCtx.createGain()
    o.frequency.value = i === 2 ? 1320 : 880
    g.gain.setValueAtTime(0.0001, t0 + t)
    g.gain.exponentialRampToValueAtTime(0.5, t0 + t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t + 0.18)
    o.connect(g).connect(audioCtx.destination)
    o.start(t0 + t)
    o.stop(t0 + t + 0.2)
  })
  clearTimeout(releaseTimer)
  releaseTimer = setTimeout(() => setSession('auto'), 1200)
}

export function playRestSound(loud = false) {
  try {
    navigator.vibrate?.([200, 100, 200])
  } catch {
    /* vibrazione non disponibile */
  }
  if (!audioCtx) return
  try {
    setSession(loud ? 'playback' : 'auto')
    if (audioCtx.state === 'running') tones()
    else audioCtx.resume().then(tones, () => {})
  } catch {
    /* audio non disponibile */
  }
}
