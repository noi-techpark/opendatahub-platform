import { describe, expect, it } from 'vitest'
import { localConfig, secureConfig } from '../../../test/fixtures.ts'
import { ConfigError } from './errors.ts'
import { parseConfig } from './parse.ts'

const prod = secureConfig('prod', 'opendatahub-console')

function parsed(change: object, base: object = prod) {
  try {
    return { config: parseConfig({ ...base, ...change }), keys: [] as string[] }
  } catch (error) {
    if (error instanceof ConfigError) {
      return { config: undefined, keys: error.issues.map((i) => i.key) }
    }
    throw error
  }
}

describe('an origin field', () => {
  it.each([
    ['https://API.opendatahub.com', 'https://api.opendatahub.com'],
    ['https://api.opendatahub.com:443', 'https://api.opendatahub.com'],
    ['https://api.opendatahub.com:8443/', 'https://api.opendatahub.com:8443'],
  ])('normalises %s', (given, expected) => {
    expect(parsed({ catalogApiUrl: given }).config?.catalogApiUrl).toBe(
      expected,
    )
  })

  it.each([
    ['credentials', 'https://user:pw@api.opendatahub.com'],
    ['a password with no user', 'https://:pw@api.opendatahub.com'],
    ['an empty userinfo', 'https://@api.opendatahub.com'],
    ['a backslash after the scheme', 'https:\\\\api.opendatahub.com'],
    ['a scheme with no slashes', 'https:api.opendatahub.com'],
    ['a backslash path', 'https://api.opendatahub.com\\x'],
    ['a tab inside the host', 'https://api.opendata\thub.com'],
    ['a dot path', 'https://api.opendatahub.com/.'],
    ['a path', 'https://api.opendatahub.com/v1'],
    ['extra slashes', 'https://api.opendatahub.com///'],
    ['an empty query', 'https://api.opendatahub.com/?'],
    ['a query', 'https://api.opendatahub.com/?a=1'],
    ['an empty fragment', 'https://api.opendatahub.com/#'],
    ['a fragment', 'https://api.opendatahub.com/#x'],
    ['a relative URL', '/v1'],
    ['a non-http URL', 'javascript:alert(1)'],
  ])('rejects %s', (_label, given) => {
    expect(parsed({ catalogApiUrl: given }).keys).toEqual(['catalogApiUrl'])
  })
})

describe('the Keycloak URL', () => {
  it('keeps a normalised path', () => {
    const { config } = parsed({
      keycloak: {
        ...prod.keycloak,
        url: 'https://AUTH.opendatahub.com/auth//',
      },
    })
    expect(config?.keycloak.url).toBe('https://auth.opendatahub.com/auth')
  })

  it.each([
    ['a dot segment', 'https://auth.opendatahub.com/auth/./x'],
    ['a parent segment', 'https://auth.opendatahub.com/auth/../x'],
    ['an encoded parent segment', 'https://auth.opendatahub.com/%2e%2e/x'],
    ['a mixed encoded segment', 'https://auth.opendatahub.com/.%2E/x'],
    ['a trailing dot segment', 'https://auth.opendatahub.com/.'],
    ['a query', 'https://auth.opendatahub.com/auth?x=1'],
    ['a fragment', 'https://auth.opendatahub.com/auth#x'],
    ['credentials', 'https://u:p@auth.opendatahub.com/auth'],
  ])('rejects %s', (_label, given) => {
    const { keys } = parsed({ keycloak: { ...prod.keycloak, url: given } })
    expect(keys).toEqual(['keycloak.url'])
  })
})

describe('names', () => {
  it.each(['noi', 'opendatahub-console', 'realm_1', 'a.b'])(
    'accepts the realm %s',
    (realm) => {
      expect(
        parsed({ keycloak: { ...prod.keycloak, realm } }).config?.keycloak
          .realm,
      ).toBe(realm)
    },
  )

  it.each(['.', '..', '', 'a/b', 'a b', '-x', '%2e%2e', 'ä', '../x'])(
    'rejects the realm "%s"',
    (realm) => {
      const { keys } = parsed({ keycloak: { ...prod.keycloak, realm } })
      expect(keys).toEqual(['keycloak.realm'])
    },
  )

  it('applies the same rule to the client', () => {
    const { keys } = parsed({
      keycloak: { ...prod.keycloak, clientId: '..' },
    })
    expect(keys).toEqual(['keycloak.clientId'])
  })
})

describe('https outside the local environment', () => {
  const insecure = {
    catalogApiUrl: 'http://catalog.opendatahub.com',
    iamUrl: 'http://account.opendatahub.com',
    keycloak: { ...prod.keycloak, url: 'http://auth.opendatahub.com/auth' },
    appUrls: {
      discovery: 'http://discovery.opendatahub.com',
      console: 'http://console.opendatahub.com',
      backoffice: 'http://backoffice.opendatahub.com',
      website: 'http://opendatahub.com',
    },
  }

  it.each(['test', 'prod'])(
    'is required in %s for every URL',
    (environment) => {
      expect(parsed({ ...insecure, environment }).keys).toEqual([
        'catalogApiUrl',
        'iamUrl',
        'keycloak.url',
        'appUrls.discovery',
        'appUrls.console',
        'appUrls.backoffice',
        'appUrls.website',
      ])
    },
  )

  it('is not required locally', () => {
    expect(parsed({}, localConfig).config?.environment).toBe('local')
  })
})
