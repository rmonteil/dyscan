import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname

async function audit(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const summary = results.violations.map((violation) => ({
    id: violation.id,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }))
  expect(summary).toEqual([])
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`every screen meets WCAG 2.2 AA automated checks (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    test.setTimeout(90_000)
    await page.goto('/')
    await audit(page)

    await page
      .getByTestId('files-input')
      .first()
      .setInputFiles([fixture('two-pages.pdf')])
    await expect(page.getByTestId('pages').getByRole('img')).toHaveCount(2)
    await audit(page)
    await page.getByRole('button', { name: 'Crop page 1' }).click()
    await audit(page)
    await page.getByRole('button', { name: 'Cancel' }).click()

    await page.getByRole('button', { name: 'Convert' }).click()
    await expect(page.getByTestId('rendered-page')).toHaveCount(2, { timeout: 60_000 })
    await audit(page)

    await page.getByRole('button', { name: 'Settings' }).click()
    for (const tab of await page.getByRole('tab').all()) {
      await tab.click()
      await audit(page)
    }
    await page.getByRole('button', { name: 'Close the settings' }).click()
    await page.getByRole('button', { name: 'Reading ruler', exact: true }).click()
    await audit(page)
    await page.getByRole('button', { name: 'Reading ruler', exact: true }).click()
    await page.getByRole('button', { name: 'Reading', exact: true }).click()
    await audit(page)

    await page.goto('/')
    await expect(page.getByTestId('history')).toBeVisible()
    await audit(page)

    await page.goto('/privacy')
    await audit(page)
  })
}
