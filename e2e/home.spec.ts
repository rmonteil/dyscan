import { expect, test } from '@playwright/test'

test('shows the home page in French for a French browser', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'fr-FR' })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByText('La lecture devient plus facile')).toBeVisible()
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

test('shows a before and after example in the reader’s language', async ({ page }) => {
  await page.goto('/')
  const slider = page.getByRole('slider', { name: 'Compare before and after' })
  await expect(page.getByRole('img', { name: /school worksheet printed/ })).toBeVisible()
  await slider.focus()
  await page.keyboard.press('End')
  await expect(slider).toHaveValue('100')
  await page.getByTestId('locale-switcher').selectOption('fr')
  await expect(page.getByRole('heading', { name: 'Voyez la différence' })).toBeVisible()
  await expect(page.getByRole('img', { name: /fiche d’école imprimée/ })).toHaveAttribute(
    'src',
    /before-fr/,
  )
})

test('links to the source code in the footer', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('contentinfo').getByRole('link', { name: 'Open-source code on GitHub' }),
  ).toHaveAttribute('href', 'https://github.com/rmonteil/dyscan')
})
