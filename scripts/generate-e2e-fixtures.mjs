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

// A school worksheet photographed on thin paper: a title in a box, sentences to complete
// with dotted lines, rows of words in table cells, centred sentences, the text of the back
// page showing through, and the whole sheet a little crooked.
const cell = (word) =>
  `<td style="border:2px solid #222;width:150px;text-align:center;font-weight:bold;padding:4px">${word}</td>`
const exercise = (start, end, words) => `
  <p style="text-align:center;margin:22px 0 10px">${start} <span style="letter-spacing:2px">…………………</span> ${end}</p>
  <table style="border-collapse:collapse;margin:0 auto"><tr>${words.map(cell).join('')}</tr></table>`
const worksheet = `<!doctype html><html><body style="margin:0;background:#c9b28f">
  <div style="position:relative;margin:20px;padding:36px 48px;background:#ecebe6;color:#222;
    font-family:Arial,sans-serif;font-size:22px;transform:rotate(-1.2deg);overflow:hidden">
    <div style="position:absolute;inset:0;padding:60px 48px;color:#dedcd6;transform:scaleX(-1);
      font-size:21px;line-height:2">Souligne les verbes dans les phrases suivantes.<br>
      Le loup mange le petit chaperon rouge.<br>Les oiseaux chantent dans les arbres.<br>
      Hier soir, nous avons regardé un film.<br>Le boulanger prépare le pain du matin.</div>
    <div style="position:relative">
      <div style="border:2px solid #222;padding:8px;text-align:center;font-size:30px;font-weight:bold">Des mots et des phrases</div>
      <p>1./ Complète les phrases en recopiant le mot qui convient :</p>
      ${exercise('Valérie', 'la télévision.', ['mange', 'court', 'regarde', 'téléphone'])}
      ${exercise('Le chat', 'une souris.', ['danse', 'mange', 'nage', 'écrit'])}
      ${exercise('Papa', 'la vaisselle.', ['dort', 'nage', 'lave', 'dîne'])}
      <p style="margin-top:28px">2./ Souligne le mot de trop dans les phrases suivantes :</p>
      <div style="text-align:center;line-height:1.9">
        Le vieux de jardinier cueille les cerises mûres.<br>
        Nathan joue aux billes avec ses comme camarades.<br>
        Le pêcheur a attrapé pendant plusieurs poissons.<br>
        Dimanche le dernier, je suis allé au cinéma.</div>
    </div>
  </div></body></html>`

await mkdir(outDir, { recursive: true })
const browser = await chromium.launch()
const tab = await browser.newPage({ viewport: { width: 800, height: 1131 } })

await tab.setContent(english)
await tab.screenshot({ path: new URL('page-en.png', outDir).pathname })
await tab.setContent(french)
await tab.screenshot({ path: new URL('page-fr.jpg', outDir).pathname, type: 'jpeg', quality: 80 })

await tab.setContent(worksheet)
await tab.screenshot({
  path: new URL('worksheet-fr.jpg', outDir).pathname,
  type: 'jpeg',
  quality: 82,
  fullPage: true,
})

await tab.setContent(
  `${english.replace('</body></html>', '')}<div style="break-before:page"></div>${french.replace(/^.*?<body[^>]*>/s, '')}`,
)
await tab.pdf({ path: new URL('two-pages.pdf', outDir).pathname, format: 'A4' })

await browser.close()
