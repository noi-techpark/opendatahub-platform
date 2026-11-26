// Writes wcs-manifest.json, the record the webcomponent store reads, from the element's options
// schema (src/schema.json) so the configurator and the console's options form never drift apart.
// With --check it fails when the committed file is not what the schema gives.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const schema = JSON.parse(readFileSync(`${root}src/schema.json`, 'utf8'))
const check = process.argv.includes('--check')

// Set by the host that embeds the element, not by someone configuring it in the store.
const embedderOnly = new Set(['styleUrl', 'area', 'selected', 'query'])

const fallback = { string: '', number: 0, array: '', boolean: false }

function option(key, child, labels) {
  const label = [child.title, child.description].filter(Boolean).join('. ')
  if (child.type === 'string' && child.enum) {
    return {
      key: labels(key),
      type: 'select',
      label,
      required: false,
      options: { values: child.enum, default: child.default ?? child.enum[0] },
    }
  }
  if (child.type === 'number') {
    return {
      key: labels(key),
      type: 'number',
      label,
      required: false,
      options: {
        default: String(child.default ?? fallback.number),
        min: child.minimum,
        max: child.maximum,
        step: 'any',
      },
    }
  }
  const joined = Array.isArray(child.default)
    ? child.default.join(',')
    : child.default
  return {
    key: labels(key),
    type: 'text',
    label: child.type === 'array' ? `${label} Separated by commas.` : label,
    required: false,
    options: { default: joined ?? fallback[child.type] },
  }
}

const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const options = Object.entries(schema.properties)
  .filter(([key]) => !embedderOnly.has(key))
  .map(([key, child]) => option(key, child, kebab))

const person = {
  name: 'NOI',
  email: 'digital@noi.bz.it',
  organization: 'NOI S.p.A',
  organizationUrl: 'https://noi.bz.it',
}

const manifest = {
  title: 'Open Data Hub map',
  shortName: 'odh-map-view',
  description:
    "The Open Data Hub map: the catalog's geographic datasets and live vehicle feeds on one map, with the details of each place and the tools that open it.",
  descriptionAbstract:
    "The catalog's geographic datasets and live vehicle feeds on one map.",
  license: 'AGPL-3.0-or-later',
  repositoryUrl: 'https://github.com/noi-techpark/opendatahub-platform.git',
  copyrightHolders: [{ ...person, email: 'info@noi.bz.it' }],
  authors: [person],
  image: 'wcs-logo.png',
  searchTags: ['map', 'catalog'],
  hidden: true,
  dist: {
    basePath: 'dist',
    files: ['odh-map-view.js'],
    scripts: [{ file: 'odh-map-view.js', parameter: "type='module'" }],
  },
  configuration: { tagName: 'odh-map-view', options },
}
const text = `${JSON.stringify(manifest, null, 2)}\n`

if (check) {
  const committed = readFileSync(`${root}wcs-manifest.json`, 'utf8')
  if (committed !== text) {
    console.error(
      'wcs-manifest.json is out of date; run pnpm --filter @opendatahub/map-element run build.',
    )
    process.exit(1)
  }
  console.log('wcs-manifest.json matches src/schema.json')
} else {
  writeFileSync(`${root}wcs-manifest.json`, text)
  console.log('wcs-manifest.json written')
}
