// Fails the build when the element's file is over its budget. It loads in other people's pages beside
// their own scripts: 0.1.0 is 66.7 KB gzipped, and the budget of 90,000 bytes leaves it a third to grow.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const file = fileURLToPath(
  new URL('../dist/opendatahub-changelog.js', import.meta.url),
)
const budget = 90_000
const size = gzipSync(readFileSync(file), { level: 9 }).length
const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`

if (size > budget) {
  console.error(
    `opendatahub-changelog.js is ${kb(size)} gzipped, over its budget of ${kb(budget)}.`,
  )
  process.exit(1)
}
console.log(
  `opendatahub-changelog.js is ${kb(size)} gzipped, within ${kb(budget)}`,
)
