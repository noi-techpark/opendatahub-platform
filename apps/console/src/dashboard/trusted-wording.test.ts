import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Vitest runs in the console's own directory.
const repository = resolve(process.cwd(), '../..')

// Where the dashboard's widgets are built, offered, worded and decided. A "curated collection" of the
// catalog is another thing, and its files are not among these.
const scanned = [
  'apps/console/src',
  'apps/console/e2e',
  'apps/console/scripts',
  'apps/console/test',
  'packages/widgets/src',
  'packages/widgets/scripts',
  'packages/widgets/catalogue.json',
  'packages/widgets/package.json',
  'packages/widgets/README.md',
  'packages/i18n/messages/en/dashboard.json',
  'packages/i18n/messages/it/dashboard.json',
  'packages/i18n/messages/de/dashboard.json',
  'docs/adr',
  'deploy/chart/console',
  'deploy/local',
  'packages/config',
  'packages/auth',
  'apps/map-element',
  'README.md',
]

const skipped = new Set(['node_modules', 'dist', '.turbo', '.env'])

// The word in English, German and Italian, and never a longer word such as "accurate".
const curated = /\bcurated?\b|\bkuratiert|\bcurat[oaie]\b/i

function filesUnder(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path)
    .filter((name) => !skipped.has(name))
    .flatMap((name) => filesUnder(join(path, name)))
}

describe('the trusted widgets', () => {
  it('are found by a pattern that knows the word from a longer one', () => {
    expect(
      ['curated', 'Curate', 'kuratierte', 'curati', 'curato'].every((word) =>
        curated.test(word),
      ),
    ).toBe(true)
    expect(
      ['accurate', 'accurato', 'procurato'].some((word) => curated.test(word)),
    ).toBe(false)
  })

  it('are never called curated: one tier is trusted, the other is the store', () => {
    const self = join(
      repository,
      'apps/console/src/dashboard/trusted-wording.test.ts',
    )
    const found = scanned
      .flatMap((path) => filesUnder(join(repository, path)))
      .filter((file) => file !== self)
      .filter((file) => curated.test(readFileSync(file, 'utf8')))
      .map((file) => relative(repository, file))
    expect(found).toEqual([])
  })
})
