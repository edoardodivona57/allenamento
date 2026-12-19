import { expect } from '@playwright/test'
import { seedData } from '../fixtures/seed.js'

// Apre l'app con i dati indicati già salvati sul "telefono", direttamente sulla schermata view
export async function openApp(page, { data = seedData(), view } = {}) {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('dialog', (d) => d.accept())
  await page.addInitScript(([d, v]) => {
    if (sessionStorage.getItem('test-seeded')) return
    localStorage.setItem('allenamento-data-v1', JSON.stringify(d))
    if (v) sessionStorage.setItem('gym-bro-view', JSON.stringify(v))
    sessionStorage.setItem('test-seeded', '1')
  }, [data, view])
  await page.goto('/')
  return errors
}

export const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('allenamento-data-v1')))

// La schermata ha contenuto (non è la pagina bianca di un errore)
export async function expectScreen(page) {
  await expect(page.locator('#root')).not.toBeEmpty()
  expect((await page.locator('#root').innerText()).trim().length).toBeGreaterThan(20)
}
