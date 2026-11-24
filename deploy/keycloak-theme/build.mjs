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
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const ui = resolve(
  process.env.ODH_DESIGN_UI ??
    join(here, '../../../opendatahub-design/packages/ui'),
)
const target = join(here, 'opendatahub/login/resources/design')

const files = ['tokens.css', 'fonts.css'].map((file) => `dist/${file}`)
const sources = [...files, 'dist/fonts', 'src/assets/odh-logo.svg']

// The target is committed: nothing is deleted before every source is known to exist.
const missing = sources.filter((source) => !existsSync(join(ui, source)))
if (missing.length > 0) {
  console.error(`${ui} lacks ${missing.join(', ')}; the theme is unchanged`)
  process.exit(1)
}

rmSync(target, { recursive: true, force: true })
mkdirSync(join(target, 'fonts'), { recursive: true })

for (const file of files) {
  copyFileSync(join(ui, file), join(target, file.replace('dist/', '')))
}
cpSync(join(ui, 'dist/fonts'), join(target, 'fonts'), { recursive: true })
copyFileSync(join(ui, 'src/assets/odh-logo.svg'), join(target, 'odh-logo.svg'))

console.log(`copied from ${ui}: ${readdirSync(target).join(', ')}`)
