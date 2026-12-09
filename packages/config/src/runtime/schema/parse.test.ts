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

  it('defaults the documentation link and the help address', () => {
    const config = parseConfig(localConfig)
    expect(config.docsUrl).toBe('https://docs.opendatahub.com')
    expect(config.helpEmail).toBe('help@opendatahub.com')
  })

  it('defaults the single sign-on timeout, and takes one that is given as a number or as the text of an environment variable', () => {
    expect(parseConfig(localConfig).ssoTimeoutMs).toBe(4_000)
    expect(
      parseConfig({ ...localConfig, ssoTimeoutMs: 2500 }).ssoTimeoutMs,
    ).toBe(2_500)
    expect(
      parseConfig({ ...localConfig, ssoTimeoutMs: '6000' }).ssoTimeoutMs,
    ).toBe(6_000)
  })

  it('takes a cookie domain that holds every app host, and none by default', () => {
    expect(parseConfig(localConfig).cookieDomain).toBeUndefined()
    const config = parseConfig({
      ...secureConfig('prod', 'app'),
      cookieDomain: 'Opendatahub.com',
    })
    expect(config.cookieDomain).toBe('opendatahub.com')
  })

  it.each([
    'https://opendatahub.com',
    '.opendatahub.com',
    'opendatahub.com:443',
    'localhost',
    'example.org',
  ])('refuses the cookie domain %s', (value) => {
    expect(
      issuesOf({ ...secureConfig('prod', 'app'), cookieDomain: value }),
    ).toEqual(['cookieDomain'])
  })

  it.each(['0', '499', '30001', '1.5', '4s', '-1', 'NaN'])(
    'refuses the single sign-on timeout %s',
    (value) => {
      expect(issuesOf({ ...localConfig, ssoTimeoutMs: value })).toEqual([
        'ssoTimeoutMs',
      ])
    },
  )

  it.each([
    'help@example.org',
    'first.last+tag@sub.example.org',
    'a_b-c@x-y.org',
  ])('takes the help address %s', (address) => {
    expect(parseConfig({ ...localConfig, helpEmail: address }).helpEmail).toBe(
      address,
    )
  })

  it('takes a documentation link and a help address that are given', () => {
    const config = parseConfig({
      ...localConfig,
      docsUrl: 'http://docs.localhost:8800/guide/',
      helpEmail: 'support@example.org',
    })
    expect(config.docsUrl).toBe('http://docs.localhost:8800/guide')
    expect(config.helpEmail).toBe('support@example.org')
  })

  it.each([
    ['docsUrl', 'javascript:alert(1)'],
    ['docsUrl', 'https://user:pw@docs.example'],
    ['helpEmail', 'not an address'],
    ['helpEmail', 'a@example.org,b@example.org'],
    ['helpEmail', 'a@example.org?bcc=b@example.org'],
    ['helpEmail', 'a%0d%0abcc@example.org'],
    ['helpEmail', '"a"@example.org'],
    ['helpEmail', 'a b@example.org'],
    ['helpEmail', 'a/b@example.org'],
  ])('refuses %s = %s', (key, value) => {
    expect(issuesOf({ ...localConfig, [key]: value })).toEqual([key])
  })

  it('wants an https documentation link outside the local environment', () => {
    expect(
      issuesOf({
        ...secureConfig('prod', 'app'),
        docsUrl: 'http://docs.x.org',
      }),
    ).toEqual(['docsUrl'])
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
      'appUrls.website',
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

  describe('the map style', () => {
    const prod = secureConfig('prod', 'app')

    it('is absent unless given, so an app without a map is unchanged', () => {
      expect(parseConfig(prod)).not.toHaveProperty('mapStyleUrl')
      expect(parseConfig({ ...prod, mapStyleUrl: '  ' })).not.toHaveProperty(
        'mapStyleUrl',
      )
    })

    it('keeps a normalised URL with its path', () => {
      expect(
        parseConfig({
          ...prod,
          mapStyleUrl: 'https://Tiles.example/styles/positron/',
        }).mapStyleUrl,
      ).toBe('https://tiles.example/styles/positron')
    })

    it('must be https outside the local environment and carry no query', () => {
      expect(
        issuesOf({ ...prod, mapStyleUrl: 'http://tiles.example/style' }),
      ).toEqual(['mapStyleUrl'])
      expect(
        issuesOf({ ...prod, mapStyleUrl: 'https://tiles.example/s?key=1' }),
      ).toEqual(['mapStyleUrl'])
      expect(
        parseConfig({ ...localConfig, mapStyleUrl: 'http://tiles.localhost/s' })
          .mapStyleUrl,
      ).toBe('http://tiles.localhost/s')
    })
  })
})

describe('databrowserUrl and analyticsUrl', () => {
  const prod = secureConfig('prod', 'app')

  it('are absent unless given, with no production address filled in', () => {
    const config = parseConfig(prod)
    expect(config).not.toHaveProperty('databrowserUrl')
    expect(config).not.toHaveProperty('analyticsUrl')
    expect(parseConfig({ ...prod, databrowserUrl: ' ' })).not.toHaveProperty(
      'databrowserUrl',
    )
  })

  it('keep a normalised origin', () => {
    const config = parseConfig({
      ...prod,
      databrowserUrl: 'https://Databrowser.example/',
      analyticsUrl: 'https://analytics.example',
    })
    expect(config.databrowserUrl).toBe('https://databrowser.example')
    expect(config.analyticsUrl).toBe('https://analytics.example')
  })

  it('must be https outside the local environment and carry no path or credentials', () => {
    expect(
      issuesOf({ ...prod, databrowserUrl: 'http://databrowser.example' }),
    ).toEqual(['databrowserUrl'])
    expect(issuesOf({ ...prod, analyticsUrl: 'https://a.example/x' })).toEqual([
      'analyticsUrl',
    ])
    expect(
      issuesOf({ ...prod, analyticsUrl: 'https://u:p@a.example' }),
    ).toEqual(['analyticsUrl'])
  })
})

describe('tours', () => {
  const test = secureConfig('test', 'app')
  const databrowserUrl = 'https://databrowser.example'

  it('are off unless an environment switches them on', () => {
    expect(parseConfig(test)).not.toHaveProperty('tours')
    expect(parseConfig({ ...test, tours: 'off' })).not.toHaveProperty('tours')
    expect(parseConfig({ ...test, tours: 'on', databrowserUrl }).tours).toBe(
      true,
    )
  })

  it('take only off or on', () => {
    expect(issuesOf({ ...test, tours: 'true', databrowserUrl })).toEqual([
      'tours',
    ])
  })

  it('need the Databrowser they hand over to', () => {
    expect(issuesOf({ ...test, tours: 'on' })).toEqual(['databrowserUrl'])
  })
})

describe('timeseriesApiUrl', () => {
  const prod = secureConfig('prod', 'app')

  it('is absent unless given, with no production address filled in', () => {
    expect(parseConfig(prod)).not.toHaveProperty('timeseriesApiUrl')
    expect(parseConfig({ ...prod, timeseriesApiUrl: ' ' })).not.toHaveProperty(
      'timeseriesApiUrl',
    )
  })

  it('keeps a normalised origin', () => {
    expect(
      parseConfig({ ...prod, timeseriesApiUrl: 'https://Timeseries.example/' })
        .timeseriesApiUrl,
    ).toBe('https://timeseries.example')
  })

  it('must be an https origin outside the local environment', () => {
    expect(
      issuesOf({ ...prod, timeseriesApiUrl: 'http://timeseries.example' }),
    ).toEqual(['timeseriesApiUrl'])
    expect(
      issuesOf({ ...prod, timeseriesApiUrl: 'https://timeseries.example/v2' }),
    ).toEqual(['timeseriesApiUrl'])
  })
})

describe('the trusted store widgets', () => {
  const prod = secureConfig('prod', 'app')
  const integrity = `sha384-${'A'.repeat(64)}`
  const id = '0b1f5e2e-7f0a-4d7c-9c52-2f6a8b1c9d10'
  const url = `https://cdn.webcomponents.example/dist/${id}/1.0.0/odh-map-view.js`
  const pin = { id, version: '1.0.0', scripts: [{ url, integrity }] }
  const cdn = 'https://cdn.webcomponents.example'
  const withPins = (base: object, pins: unknown) => ({
    ...base,
    trustedStoreCdnUrl: cdn,
    trustedStoreWidgets: typeof pins === 'string' ? pins : JSON.stringify(pins),
  })

  it('are absent unless given', () => {
    expect(parseConfig(prod)).not.toHaveProperty('trustedStoreWidgets')
    expect(
      parseConfig({ ...prod, trustedStoreWidgets: ' ' }),
    ).not.toHaveProperty('trustedStoreWidgets')
  })

  it('keep the uuid, the version and every file with its hash, by element tag, from JSON', () => {
    expect(
      parseConfig(withPins(prod, { 'odh-map-view': pin })).trustedStoreWidgets,
    ).toEqual({ 'odh-map-view': pin })
  })

  it('refuses what is not JSON or not an object', () => {
    expect(issuesOf(withPins(prod, '{'))).toEqual(['trustedStoreWidgets'])
    expect(issuesOf(withPins(prod, '[]'))).toEqual(['trustedStoreWidgets'])
  })

  it('refuses a pin without its uuid, its version or a hashed file', () => {
    const with_ = (value: unknown) =>
      issuesOf(withPins(prod, { 'odh-map-view': value }))
    expect(with_({ ...pin, id: 'map' })).toEqual([
      'trustedStoreWidgets.odh-map-view.id',
    ])
    expect(with_({ ...pin, version: '' })).toEqual([
      'trustedStoreWidgets.odh-map-view.version',
    ])
    expect(with_({ ...pin, scripts: [] })).toEqual([
      'trustedStoreWidgets.odh-map-view.scripts',
    ])
    expect(
      with_({ ...pin, scripts: [{ url, integrity: 'sha256-abc' }] }),
    ).toEqual(['trustedStoreWidgets.odh-map-view.scripts[0].integrity'])
    expect(issuesOf(withPins(prod, { map: pin }))).toEqual([
      'trustedStoreWidgets.map',
    ])
    expect(
      issuesOf(withPins(prod, { [`odh-${'x'.repeat(100)}`]: pin })),
    ).toHaveLength(1)
  })

  it('wants https outside the local environment', () => {
    const local = 'http://webcomponents.localhost:8800'
    const http = {
      ...pin,
      scripts: [
        { url: `${local}/dist/${id}/1.0.0/odh-map-view.js`, integrity },
      ],
    }
    expect(
      issuesOf({
        ...withPins(prod, { 'odh-map-view': http }),
        trustedStoreCdnUrl: local,
      }),
    ).toEqual(['trustedStoreCdnUrl'])
    expect(
      issuesOf({
        ...withPins(localConfig, { 'odh-map-view': http }),
        trustedStoreCdnUrl: local,
      }),
    ).toEqual([])
  })

  it('want the CDN of the store with them', () => {
    expect(
      issuesOf({
        ...withPins(prod, { 'odh-map-view': pin }),
        trustedStoreCdnUrl: '',
      }),
    ).toEqual(['trustedStoreCdnUrl'])
  })

  it.each([
    ['another origin', `https://evil.example/dist/${id}/1.0.0/odh-map-view.js`],
    [
      'another uuid',
      `${'https://cdn.webcomponents.example'}/dist/0b1f5e2e-7f0a-4d7c-9c52-2f6a8b1c9d11/1.0.0/odh-map-view.js`,
    ],
    [
      'another version',
      `https://cdn.webcomponents.example/dist/${id}/2.0.0/odh-map-view.js`,
    ],
    [
      'the version before the uuid',
      `https://cdn.webcomponents.example/dist/1.0.0/${id}/odh-map-view.js`,
    ],
    [
      'no file under the version',
      `https://cdn.webcomponents.example/dist/${id}/1.0.0/`,
    ],
  ])('refuse a file on %s', (_case, address) => {
    expect(
      issuesOf(
        withPins(prod, {
          'odh-map-view': { ...pin, scripts: [{ url: address, integrity }] },
        }),
      ),
    ).toEqual(['trustedStoreWidgets.odh-map-view.scripts[0].url'])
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
