// SPDX-FileCopyrightText: NOI Techpark <digital@noi.bz.it>
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Recomputes `integrity` (SHA-384 of the built module) and `options` (the schema next to the widget)
// of every entry in catalogue.json. Add an entry by hand with its tag, title, size and url, then run `pnpm --filter @opendatahub/widgets run catalogue`.
// `--check` only compares and exits 1 on a difference, for CI.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const file = `${root}catalogue.json`
const catalogue = JSON.parse(readFileSync(file, 'utf8'))
const folders = { 'odh-timeseries-chart': 'timeseries-chart' }
const check = process.argv.includes('--check')
let changed = false

for (const entry of catalogue.widgets) {
  if (entry.source !== 'webcomponent') continue
  const built = `${root}dist/${entry.tag}.js`
  if (!existsSync(built))
    throw new Error(`${entry.tag}: ${built} is missing, run the build first`)
  const integrity = `sha384-${createHash('sha384').update(readFileSync(built)).digest('base64')}`
  const options = JSON.parse(
    readFileSync(`${root}src/${folders[entry.tag]}/schema.json`, 'utf8'),
  )
  if (
    entry.integrity !== integrity ||
    JSON.stringify(entry.options) !== JSON.stringify(options)
  )
    changed = true
  entry.integrity = integrity
  entry.options = options
  entry.bytes = readFileSync(built).length
}

if (check) {
  if (changed) {
    console.error(
      'catalogue.json is out of date; run pnpm --filter @opendatahub/widgets run catalogue',
    )
    process.exit(1)
  }
} else {
  writeFileSync(file, `${JSON.stringify(catalogue, null, 2)}\n`)
  console.log(
    `catalogue.json: ${catalogue.widgets.length} entries, ${changed ? 'updated' : 'unchanged'}`,
  )
}
