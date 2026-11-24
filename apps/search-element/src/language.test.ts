import { describe, expect, it } from 'vitest'
import { resolveLanguage } from './language.ts'

describe('resolveLanguage', () => {
  it('prefers what the page declares, then the browser, then English', () => {
    expect(resolveLanguage('de', ['en'])).toBe('de')
    expect(resolveLanguage('it-IT', ['de'])).toBe('it')
    expect(resolveLanguage('', ['fr', 'de-AT'])).toBe('de')
    expect(resolveLanguage('fr', ['ja'])).toBe('en')
    expect(resolveLanguage(undefined)).toBe('en')
  })

  it('skips a declared language the catalog has none for', () => {
    expect(resolveLanguage('fr', ['it'])).toBe('it')
  })
})
