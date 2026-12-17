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

// base './' così l'app funziona anche se pubblicata in una sottocartella (es. GitHub Pages)
export default defineConfig({
  base: './',
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
})
