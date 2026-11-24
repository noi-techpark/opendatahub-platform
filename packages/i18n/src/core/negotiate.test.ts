import { describe, expect, it } from 'vitest'
import { matchLocale } from './locales.ts'
import { negotiateLocale } from './negotiate.ts'

describe('matchLocale', () => {
  it.each([
    ['it', 'it'],
    ['it-IT', 'it'],
    ['de_AT', 'de'],
    ['DE', 'de'],
    ['en-GB', 'en'],
    ['fr', null],
    ['', null],
  ])('%s -> %s', (tag, expected) => {
    expect(matchLocale(tag)).toBe(expected)
  })
})

describe('negotiateLocale', () => {
  it('prefers the person’s choice over the browser', () => {
    expect(negotiateLocale({ chosen: 'de', languages: ['it'] })).toBe('de')
  })

  it('takes the first browser language that names a locale', () => {
    expect(negotiateLocale({ languages: ['fr-CH', 'it-IT', 'de'] })).toBe('it')
  })

  it('falls back to English', () => {
    expect(negotiateLocale({ languages: ['fr', 'es'] })).toBe('en')
    expect(negotiateLocale({})).toBe('en')
  })
})
