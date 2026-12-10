// Generates the small synthetic documents used by the end-to-end tests.
// Run with: node scripts/generate-e2e-fixtures.mjs
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const outDir = new URL('../e2e/fixtures/', import.meta.url)

const page = (title, paragraphs) => `<!doctype html><html><body style="margin:0;padding:48px;
  font-family:Georgia,serif;font-size:22px;line-height:1.5;background:#fff;color:#111">
  <h1 style="font-size:34px">${title}</h1>${paragraphs.map((p) => `<p>${p}</p>`).join('')}</body></html>`

const english = page('The Water Cycle', [
  'Water moves endlessly between the oceans, the sky and the land.',
  'The sun warms the sea, and water vapour rises to form clouds.',
])
const french = page('Le cycle de l’eau', [
  'L’eau circule sans cesse entre les océans, le ciel et la terre.',
  'Le soleil réchauffe la mer et la vapeur d’eau forme les nuages.',
])

await mkdir(outDir, { recursive: true })
const browser = await chromium.launch()
const tab = await browser.newPage({ viewport: { width: 800, height: 1131 } })

await tab.setContent(english)
await tab.screenshot({ path: new URL('page-en.png', outDir).pathname })
await tab.setContent(french)
await tab.screenshot({ path: new URL('page-fr.jpg', outDir).pathname, type: 'jpeg', quality: 80 })

await tab.setContent(
  `${english.replace('</body></html>', '')}<div style="break-before:page"></div>${french.replace(/^.*?<body[^>]*>/s, '')}`,
)
await tab.pdf({ path: new URL('two-pages.pdf', outDir).pathname, format: 'A4' })

await browser.close()
