import { test, expect } from '@playwright/test'
import { openApp, saved, expectScreen } from './helpers.js'
import { seedData } from '../fixtures/seed.js'

const noMeso = () => {
  const d = seedData()
  d.programs[0].meso = null
  return d
}

test('allenamento completo: avvio, serie spuntate su ogni esercizio, salva e termina', async ({ page }) => {
  const errors = await openApp(page, { data: noMeso() })
  await page.getByText('Push', { exact: true }).first().click()
  const start = page.getByRole('button', { name: /Inizia|Avvia/ })
  if (await start.count()) await start.first().click()
  await expect(page.locator('.page').first()).toBeVisible()

  const pages = page.locator('.page')
  const dots = page.locator('.dot')
  const n = (await dots.count()) - 1 // l'ultimo pallino è la pagina finale
  expect(n).toBe(5)
  for (let p = 0; p < n; p++) {
    const checks = pages.nth(p).locator('button.check')
    const c = await checks.count()
    for (let i = 0; i < c; i++) await checks.nth(i).click()
    await dots.nth(p + 1).click()
  }
  await page.getByRole('button', { name: 'Salva e termina' }).click()
  await expectScreen(page)

  const d = await saved(page)
  expect(d.active).toBeNull()
  expect(d.history).toHaveLength(15)
  const w = d.history[0]
  expect(w.dayName).toBe('Push')
  expect(w.finishedAt).toBeTruthy()
  expect(w.exercises.every((e) => e.setsLog.every((s) => s.done))).toBe(true)
  // le serie spuntate senza scrivere nulla prendono il peso suggerito dall'ultima volta
  expect(w.exercises[0].setsLog[0].weight).not.toBe('')
  expect(errors).toEqual([])
})

test('l\'allenamento in corso resta dopo aver ricaricato l\'app', async ({ page }) => {
  const errors = await openApp(page, { data: noMeso() })
  await page.getByText('Pull', { exact: true }).first().click()
  const start = page.getByRole('button', { name: /Inizia|Avvia/ })
  if (await start.count()) await start.first().click()
  await page.locator('.page').first().locator('button.check').first().click()
  await page.reload()
  const d = await saved(page)
  expect(d.active?.dayName).toBe('Pull')
  expect(d.active.exercises[0].setsLog[0].done).toBe(true)
  expect(errors).toEqual([])
})
