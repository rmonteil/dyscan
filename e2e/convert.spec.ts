import { expect, test } from '@playwright/test'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

test('reads the text of photos with OCR and of PDFs from their text layer', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await page
    .getByTestId('files-input')
    .first()
    .setInputFiles([fixture('page-fr.jpg'), fixture('two-pages.pdf')])
  await expect(page.getByTestId('pages').getByRole('img')).toHaveCount(3)

  await page.getByRole('button', { name: 'Convert' }).click()
  await expect(page).toHaveURL(/\/documents\//)

  const pages = page.getByTestId('document-page')
  await expect(pages).toHaveCount(3)
  // Photo, read by Tesseract.
  await expect(pages.nth(0).getByRole('heading')).toHaveText(/Le cycle de l.eau/, {
    timeout: 60_000,
  })
  await expect(pages.nth(0)).toContainText('le ciel et la terre')
  // PDF pages, read from the text layer.
  await expect(pages.nth(1).getByRole('heading')).toHaveText('The Water Cycle')
  await expect(pages.nth(2)).toContainText('la vapeur d’eau forme les nuages')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Le cycle de l.eau/)
})
