import { describe, expect, it } from 'vitest'
import { buildDefaultsFromEnv } from './build-defaults.ts'

const env = {
  SEARCH_ELEMENT_DEFAULT_API_URL: 'https://catalog.example/',
  SEARCH_ELEMENT_DEFAULT_DISCOVERY_URL: 'https://discovery.example',
}

describe('buildDefaultsFromEnv', () => {
  it('takes both URLs without a trailing slash', () => {
    expect(buildDefaultsFromEnv(env)).toEqual({
      apiUrl: 'https://catalog.example',
      discoveryUrl: 'https://discovery.example',
    })
  })

  it('fails naming every variable that is missing', () => {
    expect(() => buildDefaultsFromEnv({})).toThrow(
      'SEARCH_ELEMENT_DEFAULT_API_URL and SEARCH_ELEMENT_DEFAULT_DISCOVERY_URL',
    )
  })

  it('fails on an empty value or one that is not an http(s) URL', () => {
    expect(() =>
      buildDefaultsFromEnv({ ...env, SEARCH_ELEMENT_DEFAULT_API_URL: '' }),
    ).toThrow(/^SEARCH_ELEMENT_DEFAULT_API_URL must/)
    expect(() =>
      buildDefaultsFromEnv({
        ...env,
        SEARCH_ELEMENT_DEFAULT_DISCOVERY_URL: 'javascript:alert(1)',
      }),
    ).toThrow(/^SEARCH_ELEMENT_DEFAULT_DISCOVERY_URL must/)
  })
})
