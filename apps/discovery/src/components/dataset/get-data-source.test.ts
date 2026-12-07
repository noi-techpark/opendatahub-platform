// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const files = [
  'GetDataTab.vue',
  'CodeText.vue',
  'get-data.ts',
  '../../composables/use-snippet-language.ts',
  '../../views/get-data.url.ts',
]

// The addresses on the tab are the catalog's and the configuration's; none is written in the code.
describe('the API & download tab', () => {
  it.each(files)('writes no host or docs address: %s', (name) => {
    const text = readFileSync(new URL(name, import.meta.url), 'utf8')
    expect(text.match(/https?:\/\//)?.[0]).toBeUndefined()
    expect(
      text.match(/opendatahub\.com|testingmachine|readthedocs/i)?.[0],
    ).toBeUndefined()
  })
})
