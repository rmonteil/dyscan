import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

async function convert(page: Page, files: string[]): Promise<void> {
  await page.goto('/')
  await page.getByTestId('files-input').first().setInputFiles(files.map(fixture))
  await expect(page.getByTestId('pages').getByRole('img')).not.toHaveCount(0)
  await page.getByRole('button', { name: 'Convert' }).click()
  await expect(page).toHaveURL(/\/documents\//)
}

test('rewrites every page on its image, then shows the text in the reading view', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await convert(page, ['page-fr.jpg', 'two-pages.pdf'])

  const pages = page.getByTestId('document-page')
  await expect(pages).toHaveCount(3)
  await expect(page.getByTestId('rendered-page')).toHaveCount(3, { timeout: 60_000 })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Le cycle de l.eau/)

  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  // Photo, read by Tesseract.
  await expect(pages.nth(0).getByRole('heading')).toHaveText(/Le cycle de l.eau/)
  await expect(pages.nth(0)).toContainText('le ciel et la terre')
  // PDF pages, read from the text layer.
  await expect(pages.nth(1).getByRole('heading')).toHaveText('The Water Cycle')
  await expect(pages.nth(2)).toContainText('la vapeur d’eau forme les nuages')
})

test('lets the reader fix a misread paragraph', async ({ page }) => {
  test.setTimeout(90_000)
  await convert(page, ['page-en.png'])
  await expect(page.getByTestId('rendered-page')).toHaveCount(1, { timeout: 60_000 })

  await page.getByRole('button', { name: /Edit the paragraph “The Water Cycle/ }).click()
  const editor = page.getByTestId('paragraph-text')
  await expect(editor).toHaveValue('The Water Cycle')
  await editor.fill('The Great Water Cycle')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor).toBeHidden()

  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(page.getByTestId('document-page').getByRole('heading')).toHaveText(
    'The Great Water Cycle',
  )
})

test('remembers reading settings', async ({ page }) => {
  test.setTimeout(90_000)
  await convert(page, ['page-en.png'])
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('radio', { name: 'Lexend' }).check()
  await page.reload()
  await page.goto('/')
  await convert(page, ['page-en.png'])
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('radio', { name: 'Lexend' })).toBeChecked()
})
