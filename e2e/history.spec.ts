import { expect, test } from '@playwright/test'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

test('keeps documents on the device, finds, renames and deletes them', async ({ page }) => {
  test.setTimeout(90_000)
  // The PDF has a text layer, so no OCR is needed.
  await page.goto('/')
  await page
    .getByTestId('files-input')
    .first()
    .setInputFiles([fixture('two-pages.pdf')])
  await expect(page.getByTestId('pages').getByRole('img')).toHaveCount(2)
  await page.getByRole('button', { name: 'Convert' }).click()
  await expect(page.getByTestId('rendered-page')).toHaveCount(2, { timeout: 60_000 })

  // Still there after a reload.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Water Cycle')
  await expect(page.getByTestId('rendered-page')).toHaveCount(2, { timeout: 60_000 })

  await page.goto('/')
  const history = page.getByTestId('history')
  await expect(history.getByRole('link')).toHaveCount(1)
  await expect(history).toContainText('The Water Cycle')
  await expect(history).toContainText('2 pages')

  // Search covers the text of every page.
  const search = page.getByRole('searchbox', { name: 'Search your documents' })
  await search.fill('nuages')
  await expect(history.getByRole('link')).toHaveCount(1)
  await search.fill('volcano')
  await expect(history.getByRole('link')).toHaveCount(0)
  await expect(page.getByText('No document matches your search.')).toBeVisible()
  await search.fill('')

  await history.getByRole('link').click()
  // Tap the title to rename the document.
  await page.getByRole('heading', { level: 1 }).getByRole('button').click()
  const titleField = page.getByRole('textbox', { name: 'New name for this document' })
  await titleField.fill('Science homework')
  await titleField.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Science homework')

  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByTestId('history')).toHaveCount(0)
})

test('has a privacy page in both languages', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'How your data is handled' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy')
  await page.getByRole('combobox').selectOption('fr')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Confidentialité')
})
