// Turns the curated widget catalogue of @opendatahub/widgets (packages/widgets) into the console's own:
// `src/dashboard/catalogue.generated.json`, the list the console reads, and `public/widgets/`, the
// built files it serves under immutable paths `/widgets/<tag>@<version>.js` on its own origin.
//
// A widget of the webcomponent store (the map) is not served from here: its entry carries the
// options schema of its own app (apps/map-element) and no file, and the console loads it from the
// address and with the hash its environment names (`mapElement` of the runtime configuration).
//
// The generated JSON is committed. `--check` regenerates it in memory, recomputes the SHA-384 of
// every built file and fails on any difference, so a widget file or a catalogue entry cannot change
// without a reviewed change here. A published file is never replaced: the same `tag@version` with a
// different hash is an error, a change is a new version.
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const generated = join(root, 'src/dashboard/catalogue.generated.json')
const served = join(root, 'public/widgets')
const check = process.argv.includes('--check')

const widgetsRoot = dirname(
  createRequire(import.meta.url).resolve('@opendatahub/widgets/catalogue.json'),
)
const source = JSON.parse(
  readFileSync(join(widgetsRoot, 'catalogue.json'), 'utf8'),
)

const sha384 = (file) =>
  `sha384-${createHash('sha384').update(readFileSync(file)).digest('base64')}`

const pathOf = (entry) => `/widgets/${entry.tag}@${entry.version}.js`

const stored = {
  'odh-map-view': {
    app: '../map-element',
    category: 'Maps',
    defaultSize: { w: 8, h: 6 },
    minSize: { w: 4, h: 4 },
  },
}

const storeEntries = Object.entries(stored).map(([tag, entry]) => {
  const app = join(root, entry.app)
  const schema = JSON.parse(readFileSync(join(app, 'src/schema.json'), 'utf8'))
  const { version } = JSON.parse(
    readFileSync(join(app, 'package.json'), 'utf8'),
  )
  return {
    source: 'webcomponent',
    tag,
    version,
    store: true,
    title: schema.title,
    description: schema.description,
    category: entry.category,
    defaultSize: entry.defaultSize,
    minSize: entry.minSize,
    options: schema,
  }
})

const entries = source.widgets
  .filter((entry) => entry.source === 'webcomponent' && !(entry.tag in stored))
  .map((entry) => {
    const built = join(widgetsRoot, 'dist', `${entry.tag}.js`)
    if (!existsSync(built)) {
      throw new Error(
        `${entry.tag}: ${built} is missing; build it with pnpm --filter @opendatahub/widgets run build.`,
      )
    }
    const actual = sha384(built)
    if (actual !== entry.integrity) {
      throw new Error(
        `${entry.tag}@${entry.version}: the built file is ${actual} but the widget catalogue says ${entry.integrity}. Rebuild the widgets, and publish a changed file as a new version.`,
      )
    }
    return { ...entry, url: pathOf(entry), built }
  })

const catalogue = {
  schemaVersion: source.schemaVersion,
  widgets: [
    ...storeEntries,
    ...entries.map((entry) => ({ ...entry, built: undefined })),
  ],
}
const text = `${JSON.stringify(catalogue, null, 2)}\n`

if (check) {
  const committed = existsSync(generated) ? readFileSync(generated, 'utf8') : ''
  const stale = committed !== text
  const published = new Map(
    existsSync(served)
      ? readdirSync(served).map((name) => [name, sha384(join(served, name))])
      : [],
  )
  const wrong = entries.filter(
    (entry) =>
      published.has(`${entry.tag}@${entry.version}.js`) &&
      published.get(`${entry.tag}@${entry.version}.js`) !== entry.integrity,
  )
  if (stale || wrong.length > 0) {
    console.error(
      stale
        ? 'src/dashboard/catalogue.generated.json is out of date; run pnpm --filter @opendatahub/console run catalogue.'
        : `public/widgets holds files that do not match the catalogue: ${wrong.map((entry) => entry.tag).join(', ')}.`,
    )
    process.exit(1)
  }
  console.log(`catalogue: ${catalogue.widgets.length} widgets, hashes match`)
} else {
  writeFileSync(generated, text)
  rmSync(served, { recursive: true, force: true })
  mkdirSync(served, { recursive: true })
  for (const entry of entries) {
    copyFileSync(entry.built, join(served, `${entry.tag}@${entry.version}.js`))
  }
  console.log(`catalogue: ${catalogue.widgets.length} widgets written`)
}
