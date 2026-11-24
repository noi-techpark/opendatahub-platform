import { describe, expect, it } from 'vitest'
import { localConfig, secureConfig } from '../../../test/fixtures.ts'
import { ConfigError } from './errors.ts'
import { parseConfig } from './parse.ts'

function issuesOf(raw: unknown): string[] {
  try {
    parseConfig(raw)
  } catch (error) {
    if (error instanceof ConfigError) {
      return error.issues.map((issue) => issue.key)
    }
    throw error
  }
  return []
}

describe('parseConfig', () => {
  it('derives the issuer from the Keycloak URL and realm', () => {
    expect(parseConfig(localConfig).keycloak.issuer).toBe(
      'http://auth.localhost:8800/auth/realms/noi',
    )
  })

  it.each([
    ['local', localConfig, 'LOCAL', 'noindex'],
    ['test', secureConfig('test', 'app'), 'TEST', 'noindex'],
    ['prod', secureConfig('prod', 'app'), null, 'index'],
  ])('derives badge and robots for %s', (_name, raw, badge, robots) => {
    const config = parseConfig(raw)
    expect(config.badge).toBe(badge)
    expect(config.robots).toBe(robots)
  })

  it('drops trailing slashes', () => {
    const config = parseConfig({
      ...secureConfig('prod', 'app'),
      catalogApiUrl: 'https://catalog.opendatahub.com/',
      keycloak: {
        ...secureConfig('prod', 'app').keycloak,
        url: 'https://auth.opendatahub.com/auth/',
      },
    })
    expect(config.catalogApiUrl).toBe('https://catalog.opendatahub.com')
    expect(config.keycloak.issuer).toBe(
      'https://auth.opendatahub.com/auth/realms/noi',
    )
  })

  it('lists every missing key at once', () => {
    expect(issuesOf({ environment: 'test' })).toEqual([
      'catalogApiUrl',
      'iamUrl',
      'keycloak.url',
      'keycloak.realm',
      'keycloak.clientId',
      'appUrls.discovery',
      'appUrls.console',
      'appUrls.backoffice',
    ])
  })

  it('names the file as the problem when nothing was loaded', () => {
    expect(issuesOf(undefined)).toEqual(['window.__OPENDATAHUB_CONFIG__'])
    expect(issuesOf('text')).toEqual(['window.__OPENDATAHUB_CONFIG__'])
  })

  it('writes the issues into the error message', () => {
    expect(() => parseConfig({ ...localConfig, environment: 'x' })).toThrow(
      /environment: "x" is not one of local, test, prod/,
    )
  })

  it('reports an unknown environment alone, without judging the URLs by it', () => {
    expect(issuesOf({ ...localConfig, environment: 'staging' })).toEqual([
      'environment',
    ])
  })
})

describe('traceUrlTemplate', () => {
  const grafana = 'https://grafana.example/explore?trace={traceId}'

  it('is left out when unset, empty or blank', () => {
    for (const traceUrlTemplate of [undefined, '', '  ']) {
      const config = parseConfig({ ...localConfig, traceUrlTemplate })
      expect(config).not.toHaveProperty('traceUrlTemplate')
    }
  })

  it('keeps a template with {traceId} and the optional {spanId}', () => {
    const traceUrlTemplate = `${grafana}&span={spanId}`
    expect(
      parseConfig({ ...secureConfig('prod', 'app'), traceUrlTemplate })
        .traceUrlTemplate,
    ).toBe(traceUrlTemplate)
  })

  it.each([
    ['no {traceId}', 'https://grafana.example/explore'],
    ['another placeholder', 'https://grafana.example/?t={traceId}&x={other}'],
    ['a whitespace', 'https://grafana.example/?t={traceId} x'],
    ['not a URL', 'grafana {traceId}'],
    ['a scheme that is not http', 'ftp://grafana.example/{traceId}'],
  ])('refuses a template with %s', (_name, traceUrlTemplate) => {
    expect(issuesOf({ ...localConfig, traceUrlTemplate })).toEqual([
      'traceUrlTemplate',
    ])
  })

  it('requires https outside the local environment', () => {
    expect(
      issuesOf({
        ...secureConfig('test', 'app'),
        traceUrlTemplate: 'http://grafana.example/?t={traceId}',
      }),
    ).toEqual(['traceUrlTemplate'])
    expect(
      parseConfig({
        ...localConfig,
        traceUrlTemplate: 'http://grafana.localhost:3000/?t={traceId}',
      }).traceUrlTemplate,
    ).toBe('http://grafana.localhost:3000/?t={traceId}')
  })
})
