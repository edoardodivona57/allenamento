import { test, expect } from '@playwright/test'
import { openApp, expectScreen } from './helpers.js'
import { seedData } from '../fixtures/seed.js'

test('dati rovinati (backup vecchio): l\'app si apre lo stesso su tutte le schede', async ({ page }) => {
  const d = seedData()
  d.history[1].exercises[0] = { name: 'Panca piana' }
  d.history[2].exercises[1].name = undefined
  const errors = await openApp(page, { data: d })
  await expectScreen(page)
  for (const tab of ['Programmi', 'Storico', 'Profilo', 'Allenati']) {
    await page.locator('.tabbar').getByText(tab, { exact: true }).click()
    await expectScreen(page)
  }
  await page.locator('.tabbar').getByText('Storico', { exact: true }).click()
  await page.getByRole('button', { name: 'Analisi', exact: true }).click()
  await expectScreen(page)
  expect(errors).toEqual([])
})

test('memoria piena: avviso invece della pagina bianca', async ({ page }) => {
  const d = seedData()
  d.programs[0].meso = null
  const errors = await openApp(page, { data: d })
  await expectScreen(page)
  await page.evaluate(() => {
    Storage.prototype.setItem = function () {
      throw new DOMException('quota', 'QuotaExceededError')
    }
  })
  await page.getByText('Push', { exact: true }).first().click()
  const start = page.getByRole('button', { name: /Inizia|Avvia/ })
  if (await start.count()) await start.first().click()
  await expect(page.getByText('Memoria del telefono piena.')).toBeVisible()
  await expectScreen(page)
  expect(errors).toEqual([])
})
