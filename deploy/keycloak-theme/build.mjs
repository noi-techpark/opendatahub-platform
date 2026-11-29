// Copies the design system's tokens, fonts and logo into the theme so it renders with the same
// assets as the apps. Run after the design system changes: `make theme`, which also regenerates
// the theme's messages from @opendatahub/i18n.
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dist = dirname(
  createRequire(import.meta.url).resolve('opendatahub-vue-design/tokens.css'),
)
const target = join(here, 'opendatahub/login/resources/design')

const files = ['tokens.css', 'fonts.css']
// The package ships the logo only as the module its components import, a data: URL.
const logo = 'assets/odh-logo.svg.js'
const sources = [...files, 'fonts', logo]

// The target is committed: nothing is deleted before every source is known to exist.
const missing = sources.filter((source) => !existsSync(join(dist, source)))
if (missing.length > 0) {
  console.error(`${dist} lacks ${missing.join(', ')}; the theme is unchanged`)
  process.exit(1)
}
const { default: logoUrl } = await import(pathToFileURL(join(dist, logo)).href)
const svg = decodeURIComponent(logoUrl.replace(/^data:image\/svg\+xml,/, ''))

rmSync(target, { recursive: true, force: true })
mkdirSync(join(target, 'fonts'), { recursive: true })

for (const file of files) {
  copyFileSync(join(dist, file), join(target, file))
}
cpSync(join(dist, 'fonts'), join(target, 'fonts'), { recursive: true })
writeFileSync(join(target, 'odh-logo.svg'), svg)

console.log(`copied from ${dist}: ${readdirSync(target).join(', ')}`)
