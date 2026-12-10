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

test('moves a paragraph, leaves another one as it is, and puts it back', async ({ page }) => {
  test.setTimeout(90_000)
  await convert(page, ['page-en.png'])
  const rendered = page.getByTestId('rendered-page')
  await expect(rendered).toHaveCount(1, { timeout: 60_000 })

  // Move the title lower on the page.
  const before = await rendered.getAttribute('src')
  await page.getByRole('button', { name: /Edit the paragraph “The Water Cycle/ }).click()
  await page.getByRole('button', { name: 'Move the text' }).click()
  const dialog = page.getByRole('dialog', { name: 'Move the text' })
  const area = dialog.getByTestId('area')
  const box = await area.boundingBox()
  if (!box) throw new Error('area not shown')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 120, { steps: 5 })
  await page.mouse.up()
  await dialog.getByRole('button', { name: 'Move', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(rendered).not.toHaveAttribute('src', before ?? '')

  // Leave it as it is: it is no longer rewritten, nor shown in the reading view.
  await page.getByRole('button', { name: /Edit the paragraph “The Water Cycle/ }).click()
  await page.getByRole('button', { name: 'Leave this part as it is' }).click()
  await expect(page.getByRole('button', { name: /Left as it is: “The Water Cycle/ })).toBeVisible()
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(page.getByTestId('document-page')).not.toContainText('The Water Cycle')

  // And back.
  await page.getByRole('button', { name: 'On the image', exact: true }).click()
  await page.getByRole('button', { name: /Left as it is: “The Water Cycle/ }).click()
  await page.getByRole('button', { name: 'Rewrite this part' }).click()
  await page.getByRole('button', { name: /Edit the paragraph “The Water Cycle/ }).click()
  await page.getByRole('button', { name: 'Put the text back' }).click()
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  await expect(page.getByTestId('document-page').getByRole('heading')).toHaveText('The Water Cycle')
})

test('applies a preset, keeps the text size by growing the page, and saves a personal preset', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await convert(page, ['page-en.png'])
  await expect(page.getByTestId('rendered-page')).toHaveCount(1, { timeout: 60_000 })
  const image = page.getByTestId('rendered-page')
  const ratio = () =>
    image.evaluate(
      (element: { naturalWidth: number; naturalHeight: number }) =>
        element.naturalHeight / element.naturalWidth,
    )
  // The fixture page is 800 × 1131 pixels.
  const original = 1131 / 800

  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('button', { name: /^Comfort/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByRole('button', { name: /^Extra spaced/ }).click()
  await expect(page.getByRole('button', { name: /^Extra spaced/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByRole('radio', { name: 'Atkinson Hyperlegible' })).toBeChecked()
  // Very spaced text no longer fits in place: the page grows instead of the text shrinking.
  await expect.poll(ratio).toBeGreaterThan(original * 1.03)

  await page.getByRole('checkbox', { name: /Keep the text size/ }).uncheck()
  await expect.poll(ratio).toBeCloseTo(original, 2)

  await page.getByRole('textbox', { name: 'Save these settings as a preset' }).fill('Homework')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Comfort/ }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  const homework = page.getByRole('button', { name: /^Homework/ })
  await expect(homework).toHaveAttribute('aria-pressed', 'false')
  await homework.click()
  await expect(page.getByRole('radio', { name: 'Atkinson Hyperlegible' })).toBeChecked()
  await page.getByRole('button', { name: 'Delete the preset Homework' }).click()
  await expect(homework).toHaveCount(0)
})
