// Copies the Tesseract worker, its WebAssembly core and the English and French
// language data into public/tesseract, so OCR can run from our own origin in
// development and tests. Production loads the same pinned files from jsDelivr
// (see src/ocr/assets.ts) to save Netlify bandwidth.
import { copyFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const root = new URL('..', import.meta.url).pathname
const target = join(root, 'public', 'tesseract')

const packageDir = (name) => dirname(require.resolve(`${name}/package.json`))

const files = [
  [join(packageDir('tesseract.js'), 'dist', 'worker.min.js'), 'worker.min.js'],
  ...['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm'].map(
    (core) => [join(packageDir('tesseract.js-core'), `${core}.wasm.js`), `core/${core}.wasm.js`],
  ),
  ...['eng', 'fra'].map((lang) => [
    join(packageDir(`@tesseract.js-data/${lang}`), '4.0.0_best_int', `${lang}.traineddata.gz`),
    `lang/${lang}.traineddata.gz`,
  ]),
]

for (const [from, to] of files) {
  const destination = join(target, to)
  await mkdir(dirname(destination), { recursive: true })
  await copyFile(from, destination)
}
console.log(`Copied ${String(files.length)} OCR assets to public/tesseract`)
