import { expect, test } from '@playwright/test'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

test('opens the app and saved documents without a network', async ({ page, context }) => {
  test.setTimeout(90_000)
  await page.goto('/')
  // Wait for the service worker to take control, so the app is cached.
  await page.evaluate('navigator.serviceWorker.ready.then(() => true)')
  await page
    .getByTestId('files-input')
    .first()
    .setInputFiles([fixture('two-pages.pdf')])
  await expect(page.getByTestId('pages').getByRole('img')).toHaveCount(2)
  await page.getByRole('button', { name: 'Convert' }).click()
  await expect(page.getByTestId('rendered-page')).toHaveCount(2, { timeout: 60_000 })

  await context.setOffline(true)
  await page.goto('/')
  await page
    .getByTestId('history')
    .getByRole('link', { name: /The Water Cycle/ })
    .click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Water Cycle')
  await expect(page.getByTestId('rendered-page')).toHaveCount(2, { timeout: 30_000 })
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(page.getByTestId('document-page').first()).toContainText('The Water Cycle')
})
