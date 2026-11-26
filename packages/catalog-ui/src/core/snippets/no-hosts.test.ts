// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { locales, messages } from '@opendatahub/i18n'
import { describe, expect, it } from 'vitest'

const folder = new URL('.', import.meta.url)
const sources = readdirSync(folder).filter(
  (name) => name.endsWith('.ts') && !name.endsWith('.test.ts'),
)

// A host, a docs address or a rate limit is data of the catalog; the code only follows it.
const forbidden = [
  /https?:\/\//,
  /opendatahub\.com|testingmachine|noi\.bz\.it|readthedocs/i,
  /requests? (per|a) (second|minute|hour)/i,
  /rate limit/i,
]

describe('the snippet generators', () => {
  it('has sources to read', () => {
    expect(sources.length).toBeGreaterThan(10)
  })

  it.each(sources)('hold no host, address or limit: %s', (name) => {
    const text = readFileSync(new URL(name, folder), 'utf8')
    for (const pattern of forbidden) {
      expect(text.match(pattern)?.[0], `${name} ${pattern}`).toBeUndefined()
    }
  })

  it.each(locales)('and their messages in %s state none either', (locale) => {
    const text = JSON.stringify(messages[locale].discovery.distribution.getData)
    for (const pattern of forbidden) {
      expect(text.match(pattern)?.[0], `${locale} ${pattern}`).toBeUndefined()
    }
  })
})
