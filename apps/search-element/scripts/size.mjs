// Fails the build when the element's file is over its budget. It sits at the top of the website's
// home page: 0.1.0 is 67.7 KB gzipped, and the budget of 80,000 bytes leaves it 18 % to grow.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const file = fileURLToPath(new URL('../dist/odh-search.js', import.meta.url))
const budget = 80_000
const size = gzipSync(readFileSync(file), { level: 9 }).length
const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`

if (size > budget) {
  console.error(
    `odh-search.js is ${kb(size)} gzipped, over its budget of ${kb(budget)}.`,
  )
  process.exit(1)
}
console.log(`odh-search.js is ${kb(size)} gzipped, within ${kb(budget)}`)
