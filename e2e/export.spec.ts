import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

test('downloads the rewritten pages as a PDF', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await page
    .getByTestId('files-input')
    .first()
    .setInputFiles([fixture('two-pages.pdf')])
  await expect(page.getByTestId('pages').getByRole('img')).toHaveCount(2)
  await page.getByRole('button', { name: 'Convert' }).click()
  await expect(page.getByTestId('rendered-page')).toHaveCount(2, { timeout: 60_000 })

  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('The Water Cycle.pdf')

  const path = await download.path()
  const bytes = await readFile(path)
  const text = bytes.toString('latin1')
  expect(text.startsWith('%PDF-1.4')).toBe(true)
  expect(text).toContain('/Count 2')
  expect(text.match(/\/Filter \/DCTDecode/g)).toHaveLength(2)
  // The text is in the PDF too, invisible, so it can be selected and read aloud.
  expect(text).toContain('(The Water Cycle) Tj')
  // The pages are real images, not empty placeholders.
  expect(bytes.length).toBeGreaterThan(20_000)
})
