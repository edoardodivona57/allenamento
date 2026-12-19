import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { loadLocale } from './i18n.js'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './styles.css'

// Niente zoom con le dita: la pagina resta sempre a misura dello schermo.
// iOS ignora user-scalable=no, quindi blocco il pizzico (gesture* sono eventi solo Safari)
// e, se uno zoom passa comunque, al rilascio riporto la pagina a scala 1.
const stopPinch = (e) => e.preventDefault()
document.addEventListener('gesturestart', stopPinch, { passive: false })
document.addEventListener('gesturechange', stopPinch, { passive: false })
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
const resetZoom = () => {
  if (!window.visualViewport || window.visualViewport.scale <= 1.01) return
  const meta = document.querySelector('meta[name=viewport]')
  const base = meta.content
  meta.content = base.replace('maximum-scale=1', 'maximum-scale=1.01')
  requestAnimationFrame(() => { meta.content = base })
}
document.addEventListener('gestureend', resetZoom)
document.addEventListener('touchend', (e) => { if (e.touches.length === 0) resetZoom() })

// Prima carico la lingua scelta, poi l'app (alcuni testi sono calcolati quando i moduli vengono caricati)
loadLocale()
  .catch(() => {})
  .then(() => Promise.all([import('./App.jsx'), import('./ErrorBoundary.jsx')]))
  .then(([{ default: App }, { default: ErrorBoundary }]) => {
    createRoot(document.getElementById('root')).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>
    )
  })

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => reg.update())
  })
  // Quando arriva una versione nuova del service worker, ricarico una volta per mostrare subito gli aggiornamenti
  let reloaded = false
  const hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) {
      reloaded = true
      window.location.reload()
    }
  })
  // Al ritorno nell'app controllo se c'è una versione nuova
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') navigator.serviceWorker.getRegistration().then((r) => r?.update())
  })
}
