import { describe, expect, it } from 'vitest'
import { elementDefaultsFromEnv } from './element-defaults.ts'

const variables = { apiUrl: 'X_API_URL', discoveryUrl: 'X_DISCOVERY_URL' }
const env = {
  X_API_URL: 'https://catalog.example/',
  X_DISCOVERY_URL: 'https://discovery.example',
}

describe('elementDefaultsFromEnv', () => {
  it('takes every URL without a trailing slash', () => {
    expect(elementDefaultsFromEnv(env, variables)).toEqual({
      apiUrl: 'https://catalog.example',
      discoveryUrl: 'https://discovery.example',
    })
  })

  it('fails naming every variable that is missing', () => {
    expect(() => elementDefaultsFromEnv({}, variables)).toThrow(
      'X_API_URL and X_DISCOVERY_URL',
    )
  })

  it('fails on an empty value or one that is not an http(s) URL', () => {
    expect(() =>
      elementDefaultsFromEnv({ ...env, X_API_URL: '' }, variables),
    ).toThrow(/^X_API_URL must/)
    expect(() =>
      elementDefaultsFromEnv(
        { ...env, X_DISCOVERY_URL: 'javascript:alert(1)' },
        variables,
      ),
    ).toThrow(/^X_DISCOVERY_URL must/)
  })
})
