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

test('crops a page by dragging a corner or with the keyboard', async ({ page }) => {
  await page.getByTestId('files-input').first().setInputFiles(fixture('page-en.png'))
  const thumbnail = page.getByTestId('pages').getByRole('img')
  await expect(thumbnail).toHaveCount(1)
  const width = Number(await thumbnail.getAttribute('width'))
  const height = Number(await thumbnail.getAttribute('height'))

  await page.getByRole('button', { name: 'Crop page 1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Crop page 1' })
  await expect(dialog).toBeVisible()

  // Drag the top left corner to the middle of the image.
  const handle = dialog.getByRole('button', { name: 'Top left corner' })
  const image = await dialog.locator('img').boundingBox()
  if (!image) throw new Error('image not shown')
  const start = await handle.boundingBox()
  if (!start) throw new Error('handle not shown')
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(image.x + image.width / 2, image.y + image.height / 2, { steps: 5 })
  await page.mouse.up()

  // Then pull the bottom right corner up with the keyboard.
  const bottomRight = dialog.getByRole('button', { name: 'Bottom right corner' })
  await bottomRight.focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp')

  await dialog.getByRole('button', { name: 'Crop', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect
    .poll(async () => Number(await thumbnail.getAttribute('width')))
    .toBeCloseTo(width / 2, -1)
  await expect
    .poll(async () => Number(await thumbnail.getAttribute('height')))
    .toBeCloseTo(height * 0.4, -1)
})
