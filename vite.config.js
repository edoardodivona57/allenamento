import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { PUSH_URL } from './src/pushConfig.js'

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
// Google Picker (approvazione delle schede private): script da apis.google.com, finestra in un frame di docs.google.com.
// oauth2.googleapis.com serve a revocare l'accesso quando si scollega Drive.
// Solo nella build: in sviluppo Vite usa script inline che la regola bloccherebbe.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://apis.google.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://ssl.gstatic.com https://www.gstatic.com",
  "font-src 'self' data:",
  // PUSH_URL: server delle notifiche di fine recupero (worker/, Cloudflare)
  `connect-src 'self' https://www.googleapis.com https://oauth2.googleapis.com https://content.googleapis.com${PUSH_URL ? ' ' + new URL(PUSH_URL).origin : ''}`,
  "frame-src https://docs.google.com https://drive.google.com",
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
