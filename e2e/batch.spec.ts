import { expect, test } from '@playwright/test'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('imports images and every page of a PDF in order', async ({ page }) => {
  await page
    .getByTestId('files-input')
    .first()
    .setInputFiles([fixture('page-en.png'), fixture('two-pages.pdf'), fixture('page-fr.jpg')])

  await expect(page).toHaveURL(/\/batch$/)
  const thumbnails = page.getByTestId('pages').getByRole('img')
  await expect(thumbnails).toHaveCount(4)
  await expect(thumbnails.nth(0)).toHaveAttribute('alt', /page-en\.png/)
  await expect(thumbnails.nth(1)).toHaveAttribute('alt', /two-pages\.pdf/)
  await expect(thumbnails.nth(2)).toHaveAttribute('alt', /two-pages\.pdf/)
  await expect(thumbnails.nth(3)).toHaveAttribute('alt', /page-fr\.jpg/)
  await expect(page.getByRole('status')).toHaveText('4 pages')
})

test('adds a camera photo, reorders, rotates and removes pages', async ({ page }) => {
  await page.getByTestId('camera-input').first().setInputFiles(fixture('page-en.png'))
  await expect(page).toHaveURL(/\/batch$/)
  await page.getByTestId('camera-input').first().setInputFiles(fixture('page-fr.jpg'))

  const thumbnails = page.getByTestId('pages').getByRole('img')
  await expect(thumbnails).toHaveCount(2)

  await page.getByRole('button', { name: 'Move page 2 earlier' }).click()
  await expect(thumbnails.nth(0)).toHaveAttribute('alt', /page-fr\.jpg/)

  const before = await thumbnails.nth(0).getAttribute('width')
  await page.getByRole('button', { name: 'Rotate page 1' }).click()
  await expect(thumbnails.nth(0)).not.toHaveAttribute('width', before ?? '')

  await page.getByRole('button', { name: 'Remove page 1' }).click()
  await expect(thumbnails).toHaveCount(1)
  await expect(thumbnails.nth(0)).toHaveAttribute('alt', /page-en\.png/)
})

test('reports files that are not images or PDFs', async ({ page }) => {
  await page
    .getByTestId('files-input')
    .first()
    .setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hello'),
    })
  await expect(page.getByRole('alert')).toContainText('notes.txt is not an image or a PDF.')
})
