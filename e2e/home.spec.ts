import { expect, test } from '@playwright/test'

test('shows the home page in French for a French browser', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'fr-FR' })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByText("Transformez n'importe quel document")).toBeVisible()
  await context.close()
})

test('switches language and remembers the choice', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('locale-switcher').selectOption('fr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await page.reload()
  await expect(page.getByTestId('locale-switcher')).toHaveValue('fr')
})

test('shows a not-found page for unknown routes', async ({ page }) => {
  await page.goto('/does-not-exist')
  await expect(page.getByRole('heading', { name: /not found|introuvable/i })).toBeVisible()
})

test('exposes a web app manifest', async ({ page }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBeTruthy()
})
