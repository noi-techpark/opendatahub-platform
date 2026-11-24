import { describe, expect, it } from 'vitest'
import { uiLocales } from './keycloak.ts'
import { locales } from './locales.ts'

describe('uiLocales', () => {
  it('is the locale itself, a tag Keycloak matches against its supported locales', () => {
    expect(locales.map(uiLocales)).toEqual(['en', 'it', 'de'])
  })
})
