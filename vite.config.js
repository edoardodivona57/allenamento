import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Identificativo della build: l'app lo confronta con version.json per capire se è uscita una versione nuova
const BUILD_ID = new Date().toISOString()

const versionFile = () => ({
  name: 'version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) })
  },
})

// Content Security Policy: la pagina può eseguire solo il codice dell'app e collegarsi solo a sé stessa
// e alle API Google (Drive). Il login Google è una navigazione verso accounts.google.com, non serve elencarlo.
// Solo nella build: in sviluppo Vite usa script inline che la regola bloccherebbe.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://www.googleapis.com",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

const csp = () => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
})

// base './' così l'app funziona anche se pubblicata in una sottocartella (es. GitHub Pages)
export default defineConfig({
  base: './',
  plugins: [react(), versionFile(), csp()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
})
