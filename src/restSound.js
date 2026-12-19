// Avviso di fine recupero: suono (Web Audio) + vibrazione dove il telefono la supporta (Android).
// Su iPhone le app web non possono vibrare, e con il tasto silenzioso attivo il suono non esce.
// Web Audio va "sbloccato" da un tocco: unlockRestSound() si chiama quando parte il timer.
let audioCtx = null

export const restSoundOn = (data) => data?.settings?.restSound !== false // attivo di default

export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'

export function unlockRestSound() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
    // su iPhone dopo un passaggio in background il contesto resta "interrupted"/"suspended"
    if (audioCtx.state !== 'running') audioCtx.resume()
  } catch {
    /* audio non disponibile */
  }
}

function tones() {
  const t0 = audioCtx.currentTime + 0.02
  ;[0, 0.25, 0.5].forEach((t, i) => {
    const o = audioCtx.createOscillator()
    const g = audioCtx.createGain()
    o.frequency.value = i === 2 ? 1320 : 880
    g.gain.setValueAtTime(0.0001, t0 + t)
    g.gain.exponentialRampToValueAtTime(0.4, t0 + t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t + 0.18)
    o.connect(g).connect(audioCtx.destination)
    o.start(t0 + t)
    o.stop(t0 + t + 0.2)
  })
}

export function playRestSound() {
  try {
    navigator.vibrate?.([200, 100, 200])
  } catch {
    /* vibrazione non disponibile */
  }
  if (!audioCtx) return
  try {
    if (audioCtx.state === 'running') tones()
    else audioCtx.resume().then(tones, () => {})
  } catch {
    /* audio non disponibile */
  }
}
