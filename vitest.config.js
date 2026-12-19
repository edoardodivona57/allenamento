import { defineConfig } from 'vitest/config'

// Test delle funzioni (dati, tecniche, recap, schede): npm test
export default defineConfig({
  test: { environment: 'jsdom', include: ['tests/unit/**/*.test.js'], setupFiles: ['tests/unit/setup.js'] },
})
