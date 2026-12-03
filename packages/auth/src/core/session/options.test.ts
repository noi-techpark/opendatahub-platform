import { describe, expect, it } from 'vitest'
import { normaliseOrigins, sessionOptions } from './options.ts'

describe('normaliseOrigins', () => {
  it('reduces every entry to what URL.origin yields', () => {
    expect(
      normaliseOrigins([
        'https://API.opendatahub.com',
        'https://catalog.opendatahub.com:443/v1/',
        'http://catalog.localhost:8800',
      ]),
    ).toEqual([
      'https://api.opendatahub.com',
      'https://catalog.opendatahub.com',
      'http://catalog.localhost:8800',
    ])
  })

  it('refuses a value that is not a URL', () => {
    expect(() => normaliseOrigins(['catalog'])).toThrow(TypeError)
  })
})

describe('sessionOptions', () => {
  it('lets the bearer go to the catalog API and IAM', () => {
    const options = sessionOptions({
      keycloak: {
        url: 'https://auth.example/auth',
        realm: 'noi',
        clientId: 'app',
        issuer: 'https://auth.example/auth/realms/noi',
      },
      catalogApiUrl: 'https://catalog.example',
      iamUrl: 'https://account.example',
      ssoTimeoutMs: 2_500,
    })
    expect(options.apiOrigins).toEqual([
      'https://catalog.example',
      'https://account.example',
    ])
    expect(options.issuer).toBe('https://auth.example/auth/realms/noi')
    expect(options.ssoTimeout).toBe(2_500)
  })
})
