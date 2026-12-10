import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

async function convert(page: Page, files: string[]): Promise<void> {
  await page.goto('/')
  await page.getByTestId('files-input').first().setInputFiles(files.map(fixture))
  await expect(page.getByTestId('pages').getByRole('img')).not.toHaveCount(0)
  await page.getByRole('button', { name: 'Convert' }).click()
  await expect(page).toHaveURL(/\/documents\//)
}

/** Settings are grouped in tabs, one shown at a time. */
async function openSection(page: Page, name: string): Promise<void> {
  await page.getByRole('tab', { name, exact: true }).click()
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
  await openSection(page, 'Text')
  await page.getByRole('radio', { name: 'Lexend' }).check()
  await page.reload()
  await page.goto('/')
  await convert(page, ['page-en.png'])
  await page.getByRole('button', { name: 'Settings' }).click()
  await openSection(page, 'Text')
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
  await openSection(page, 'Text')
  await expect(page.getByRole('radio', { name: 'Atkinson Hyperlegible' })).toBeChecked()
  // Very spaced text no longer fits in place: the page grows instead of the text shrinking.
  await expect.poll(ratio).toBeGreaterThan(original * 1.03)

  await page.getByRole('checkbox', { name: /Keep the text size/ }).uncheck()
  await expect.poll(ratio).toBeCloseTo(original, 2)

  await openSection(page, 'Presets')
  await page.getByRole('textbox', { name: 'Save these settings as a preset' }).fill('Homework')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: /^Comfort/ }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  const homework = page.getByRole('button', { name: /^Homework/ })
  await expect(homework).toHaveAttribute('aria-pressed', 'false')
  await homework.click()
  await openSection(page, 'Text')
  await expect(page.getByRole('radio', { name: 'Atkinson Hyperlegible' })).toBeChecked()
  await openSection(page, 'Presets')
  await page.getByRole('button', { name: 'Delete the preset Homework' }).click()
  await expect(homework).toHaveCount(0)
})

test('enlarges the page, remembers the size, and sets the height of the reading ruler', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await convert(page, ['page-en.png'])
  const rendered = page.getByTestId('rendered-page')
  await expect(rendered).toHaveCount(1, { timeout: 60_000 })
  const width = async () => (await rendered.boundingBox())?.width ?? 0
  const normal = await width()

  await page.getByRole('button', { name: 'Show the page at 200%' }).click()
  await expect(page.getByRole('button', { name: 'Show the page at 200%' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect.poll(width).toBeCloseTo(normal * 2, -1)
  await page.reload()
  await expect(rendered).toHaveCount(1, { timeout: 60_000 })
  await expect.poll(width).toBeCloseTo(normal * 2, -1)

  await page.getByRole('button', { name: 'Reading ruler', exact: true }).click()
  await page.getByRole('button', { name: '1 line', exact: true }).click()
  await expect(page.getByRole('button', { name: '1 line', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('shows the value of each slider and a live preview', async ({ page }) => {
  test.setTimeout(90_000)
  await convert(page, ['page-en.png'])
  await page.getByRole('button', { name: 'Settings' }).click()
  await openSection(page, 'Text')
  await expect(page.getByText('0.12 em')).toBeVisible()
  await page.getByRole('slider', { name: /Space between lines/ }).fill('2')
  await expect(page.getByText('× 2.0')).toBeVisible()
})

test('offers to hear a single paragraph in the reading view', async ({ page }) => {
  test.setTimeout(90_000)
  // Headless browsers have no voices: record what would be said instead.
  await page.addInitScript(
    'window.spoken = []; window.speechSynthesis.speak = (u) => { window.spoken.push(u.text) }',
  )
  await convert(page, ['page-en.png'])
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  const listen = page.getByRole('button', { name: /Listen to the paragraph “The Water Cycle/ })
  await expect(listen).toBeVisible({ timeout: 60_000 })
  await listen.click()
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  expect(await page.evaluate('window.spoken')).toEqual(['The Water Cycle'])
})

test('shows the settings one tab at a time in a sheet that keeps the page in view', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await convert(page, ['page-en.png'])
  await page.getByRole('button', { name: 'Settings' }).click()
  const sheet = page.getByRole('region', { name: 'Reading settings' })
  await expect(page.getByRole('tab', { name: 'Presets' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('radio', { name: 'Lexend' })).toHaveCount(0)
  // The sheet covers at most part of the screen.
  const viewport = page.viewportSize()
  const box = await sheet.boundingBox()
  expect(box && viewport ? box.height / viewport.height : 1).toBeLessThan(0.62)

  // Keyboard: arrow keys move between tabs.
  await page.getByRole('tab', { name: 'Presets' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Text' })).toBeFocused()
  await expect(page.getByRole('radio', { name: 'Lexend' })).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused()
})

test('rewrites a photographed worksheet: table cells, centred sentences, no show-through', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await convert(page, ['worksheet-fr.jpg'])
  await expect(page.getByTestId('rendered-page')).toHaveCount(1, { timeout: 90_000 })
  await page.getByRole('button', { name: 'Reading', exact: true }).click()
  const blocks = page.getByTestId('document-page').locator('p, h2')
  const texts = (await blocks.allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim())

  // Table borders and dotted lines are not read as letters, and each cell is its own word.
  expect(texts.join(' ')).not.toMatch(/[|[\]…]|\.{3}/)
  const cells = ['mange', 'court', 'regarde', 'téléphone', 'danse', 'nage', 'écrit', 'dort']
  expect(texts.filter((text) => cells.includes(text)).length).toBeGreaterThanOrEqual(6)
  expect(
    texts.some((text) => text.split(' ').filter((word) => cells.includes(word)).length > 1),
  ).toBe(false)
  // Centred sentences stay one per paragraph.
  for (const sentence of [
    /^Nathan joue aux billes avec ses comme camarades\.$/,
    /^Le pêcheur a attrapé pendant plusieurs poissons\.$/,
    /^Dimanche le dernier, je suis allé au cinéma\.$/,
  ]) {
    expect(texts.some((text) => sentence.test(text))).toBe(true)
  }
  // The text showing through from the back of the sheet is not read.
  expect(texts.join(' ')).not.toMatch(/loup|oiseaux|boulanger|chaperon/)
})
