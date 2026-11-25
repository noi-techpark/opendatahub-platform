// Fails the build when the element's file is over its budget: the console widget it replaces,
// `odh-map-view.js` 0.2.0, was 505,095 bytes gzipped, and the map's design allows 15 % more.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const file = fileURLToPath(new URL('../dist/odh-map-view.js', import.meta.url))
const budget = Math.floor(505_095 * 1.15)
const size = gzipSync(readFileSync(file), { level: 9 }).length
const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`

if (size > budget) {
  console.error(
    `odh-map-view.js is ${kb(size)} gzipped, over its budget of ${kb(budget)}.`,
  )
  process.exit(1)
}
console.log(`odh-map-view.js is ${kb(size)} gzipped, within ${kb(budget)}`)
