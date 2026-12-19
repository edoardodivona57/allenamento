import { test, expect } from '@playwright/test'
import { openApp, expectScreen } from './helpers.js'

// Ogni schermata si apre senza errori con dati realistici (superserie, drop, backoff, scarico, extra)
const VIEWS = [
  { name: 'train' },
  { name: 'programs' },
  { name: 'program', programId: 'p1' },
  { name: 'program', programId: 'p2' },
  { name: 'history' },
  { name: 'history', tab: 'analysis' },
  { name: 'recap' },
  { name: 'workout', workoutId: 'w0' },
  { name: 'workout', workoutId: 'w2' },
  { name: 'workout', workoutId: 'w3' },
  { name: 'compare' },
  { name: 'profile' },
  { name: 'settings' },
]

for (const locale of ['it-IT', 'en-US']) {
  test.describe(locale, () => {
    test.use({ locale })
    for (const view of VIEWS) {
      test(`${view.name}${view.tab ? ' ' + view.tab : ''}${view.programId || view.workoutId ? ' ' + (view.programId || view.workoutId) : ''}`, async ({ page }) => {
        const errors = await openApp(page, { view })
        await expectScreen(page)
        // Analisi: anche il mese e la settimana precedente
        for (const label of ['Mese', 'Month', 'Settimana', 'Week']) {
          const b = page.getByRole('button', { name: label, exact: true })
          if (await b.count()) await b.first().click()
        }
        await expectScreen(page)
        expect(errors).toEqual([])
      })
    }
  })
}
