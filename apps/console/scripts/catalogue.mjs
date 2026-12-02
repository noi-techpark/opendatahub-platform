// Turns the built widgets of @opendatahub/widgets (packages/widgets) into what the console reads:
// `src/dashboard/catalogue.generated.json`, their files, hashes and options, and `public/widgets/`,
// the built files it serves under immutable paths `/widgets/<tag>@<version>.js` on its own origin.
// Which of them the console offers, and how, is its trusted registration (src/dashboard/trusted.ts).
//
// An element this repository publishes to the webcomponent store (the map) is not served from
// here: only its options schema is copied from its app, under `elements`, and the console loads its
// files from the version the environment pins (`trustedStoreWidgets` of the runtime configuration).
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

// The app of each store element of this repository, by tag.
const publishedElements = { 'odh-map-view': '../map-element' }

const elements = Object.fromEntries(
  Object.entries(publishedElements).map(([tag, app]) => {
    const schema = JSON.parse(
      readFileSync(join(root, app, 'src/schema.json'), 'utf8'),
    )
    return [
      tag,
      {
        title: schema.title,
        description: schema.description,
        options: schema,
      },
    ]
  }),
)

const entries = source.widgets
  .filter((entry) => entry.source === 'webcomponent')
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
  widgets: entries.map((entry) => ({ ...entry, built: undefined })),
  elements,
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
