// Fails the build when the element's file is over its budget: the console widget it replaces,
// `odh-map-view.js` 0.2.0, was 505,095 bytes gzipped; the budget is 590,000, 17 % more, which the
// element's map, its stop symbols and its live feeds fit with 1.5 % to spare.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const file = fileURLToPath(new URL('../dist/odh-map-view.js', import.meta.url))
const budget = 590_000
const size = gzipSync(readFileSync(file), { level: 9 }).length
const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`

if (size > budget) {
  console.error(
    `odh-map-view.js is ${kb(size)} gzipped, over its budget of ${kb(budget)}.`,
  )
  process.exit(1)
}
console.log(`odh-map-view.js is ${kb(size)} gzipped, within ${kb(budget)}`)
