import { describe, expect, it } from 'vitest'
import { elementDefaultsFor } from './element-defaults.ts'

const defaults = {
  local: {
    apiUrl: 'http://catalog.localhost:8800',
    discoveryUrl: 'http://discovery.localhost:8800',
  },
  test: {
    apiUrl: 'https://catalog.test.example/',
    discoveryUrl: 'https://discovery.test.example',
  },
  prod: {
    apiUrl: 'https://catalog.example',
    discoveryUrl: 'https://discovery.example',
  },
}

describe('elementDefaultsFor', () => {
  it('takes the addresses of the named environment without a trailing slash', () => {
    expect(
      elementDefaultsFor({ ELEMENT_ENVIRONMENT: 'test' }, defaults),
    ).toEqual({
      apiUrl: 'https://catalog.test.example',
      discoveryUrl: 'https://discovery.test.example',
    })
    expect(
      elementDefaultsFor({ ELEMENT_ENVIRONMENT: 'prod' }, defaults).apiUrl,
    ).toBe('https://catalog.example')
  })

  it('fails when the environment is unset or unknown', () => {
    expect(() => elementDefaultsFor({}, defaults)).toThrow(
      'ELEMENT_ENVIRONMENT must be one of local, test, prod',
    )
    expect(() =>
      elementDefaultsFor({ ELEMENT_ENVIRONMENT: 'production' }, defaults),
    ).toThrow(/^ELEMENT_ENVIRONMENT must/)
  })

  it('fails on an address that is not an http(s) URL', () => {
    expect(() =>
      elementDefaultsFor(
        { ELEMENT_ENVIRONMENT: 'test' },
        {
          ...defaults,
          test: { ...defaults.test, discoveryUrl: 'javascript:alert(1)' },
        },
      ),
    ).toThrow('discoveryUrl of test must be an http(s) URL')
  })
})
