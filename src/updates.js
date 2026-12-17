// Aggiornamento automatico alle nuove versioni.
// Ogni build pubblica version.json con il proprio identificativo. L'app lo confronta con il suo:
// - quando torni nell'app (o la riapri) e c'è una versione nuova → si ricarica da sola;
// - mentre la stai usando (controllo ogni 5 minuti) → mostra l'avviso "Aggiorna", per non interromperti.
// I dati sono in localStorage e vengono salvati a ogni modifica: ricaricare non perde nulla,
// nemmeno l'allenamento in corso.
/* global __BUILD_ID__ */
const CURRENT = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : null
const EVERY_MS = 5 * 60 * 1000

async function latestBuild() {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    return (await res.json()).build || null
  } catch {
    return null // offline: nessun aggiornamento
  }
}

export async function hasUpdate() {
  if (!CURRENT) return false
  const b = await latestBuild()
  return !!b && b !== CURRENT
}

export function reloadApp() {
  // riapre la stessa schermata (es. l'allenamento in corso) dopo il ricaricamento
  try {
    if (window.__gymBroView) sessionStorage.setItem('gym-bro-view', JSON.stringify(window.__gymBroView))
  } catch {
    /* non disponibile */
  }
  window.location.reload()
}

// onAvailable: chiamata quando c'è una versione nuova e l'app è in uso
export function watchUpdates(onAvailable) {
  if (!CURRENT) return () => {}
  let busy = false
  const check = async (auto) => {
    if (busy) return
    busy = true
    const up = await hasUpdate()
    busy = false
    if (!up) return
    // piccolo ritardo: lascia il tempo di salvare l'ultima modifica
    if (auto) setTimeout(reloadApp, 300)
    else onAvailable()
  }
  const onVis = () => document.visibilityState === 'visible' && check(true)
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('pageshow', onVis)
  const t = setInterval(() => document.visibilityState === 'visible' && check(false), EVERY_MS)
  check(true) // all'avvio
  return () => {
    document.removeEventListener('visibilitychange', onVis)
    window.removeEventListener('pageshow', onVis)
    clearInterval(t)
  }
}
