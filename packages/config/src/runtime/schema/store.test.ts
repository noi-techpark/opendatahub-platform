import { describe, expect, it } from 'vitest'
import { localConfig, secureConfig } from '../../../test/fixtures.ts'
import { ConfigError, type ConfigIssue } from './errors.ts'
import { parseConfig } from './parse.ts'
import { hasComponentOrigins, storeFrameUrl } from '../store-frame.ts'

const testStore = {
  storeWidgets: 'on',
  storeWidgetOrigins:
    'https://cdn.webcomponents.opendatahub.testingmachine.eu, https://cdn.webcomponents.opendatahub.testingmachine.eu',
  storeApiUrl: 'https://api.webcomponents.opendatahub.testingmachine.eu',
  storeWidgetHost:
    'https://*.console-widgets.opendatahub.testingmachine.eu/widget-host',
  storeUrl: 'https://webcomponents.opendatahub.testingmachine.eu',
}

function issuesOf(raw: unknown): ConfigIssue[] {
  try {
    parseConfig(raw)
  } catch (error) {
    if (error instanceof ConfigError) return error.issues
    throw error
  }
  return []
}

describe('store widgets', () => {
  it('are off when nothing is set, whatever the companion settings say', () => {
    expect(parseConfig(localConfig).storeWidgets).toBeUndefined()
    expect(
      parseConfig({ ...localConfig, storeWidgets: 'off', storeUrl: 'x' })
        .storeWidgets,
    ).toBeUndefined()
  })

  it('take the origins once, the API, the host page, the store and frame isolation when on', () => {
    expect(
      parseConfig({ ...secureConfig('test', 'console'), ...testStore })
        .storeWidgets,
    ).toEqual({
      origins: ['https://cdn.webcomponents.opendatahub.testingmachine.eu'],
      apiUrl: 'https://api.webcomponents.opendatahub.testingmachine.eu',
      hostUrl:
        'https://*.console-widgets.opendatahub.testingmachine.eu/widget-host',
      storeUrl: 'https://webcomponents.opendatahub.testingmachine.eu',
      isolation: 'frame',
      blocked: [],
    })
  })

  it('refuse to start without origins while on', () => {
    expect(
      issuesOf({
        ...secureConfig('test', 'console'),
        ...testStore,
        storeWidgetOrigins: ' , ',
      }),
    ).toEqual([
      expect.objectContaining({
        key: 'storeWidgetOrigins',
        problem: expect.stringMatching(/^required/),
      }),
    ])
  })

  it('require the API, the host page and the store while on', () => {
    expect(
      issuesOf({
        ...localConfig,
        storeWidgets: 'on',
        storeWidgetOrigins: 'http://webcomponents.localhost:8800',
      }).map((issue) => issue.key),
    ).toEqual(['storeApiUrl', 'storeWidgetHost', 'storeUrl'])
  })

  it('refuse a value of the switch that is neither on nor off', () => {
    expect(
      issuesOf({ ...localConfig, storeWidgets: 'yes' }).map((i) => i.key),
    ).toEqual(['storeWidgets'])
  })

  it('refuse an origin with a path, and plain http outside local', () => {
    const keys = issuesOf({
      ...secureConfig('test', 'console'),
      ...testStore,
      storeWidgetOrigins: 'https://cdn.example/dist,http://cdn.example',
    }).map((issue) => issue.key)
    expect(keys).toEqual(['storeWidgetOrigins', 'storeWidgetOrigins'])
  })

  it('serve the host page only where the image does', () => {
    expect(
      issuesOf({
        ...secureConfig('test', 'console'),
        ...testStore,
        storeWidgetHost: 'https://widgets.example/frame',
      }).map((issue) => issue.key),
    ).toEqual(['storeWidgetHost'])
  })

  it('run in the page itself in the local environment only', () => {
    expect(
      parseConfig({
        ...localConfig,
        storeWidgets: 'on',
        storeWidgetOrigins: 'http://webcomponents.localhost:8800',
        storeApiUrl: 'http://webcomponents.localhost:8800',
        storeWidgetHost: 'http://console.localhost:8800/widget-host',
        storeUrl: 'http://webcomponents.localhost:8800',
        storeWidgetIsolation: 'dom',
      }).storeWidgets?.isolation,
    ).toBe('dom')
    for (const environment of ['test', 'prod'] as const) {
      expect(
        issuesOf({
          ...secureConfig(environment, 'console'),
          ...testStore,
          storeWidgetHost: 'https://*.widgets.example/widget-host',
          storeWidgetIsolation: 'dom',
        }).map((issue) => issue.key),
      ).toEqual(['storeWidgetIsolation'])
    }
    expect(
      issuesOf({
        ...localConfig,
        storeWidgets: 'on',
        storeWidgetIsolation: 'shadow',
      }).map((issue) => issue.key),
    ).toContain('storeWidgetIsolation')
  })

  it("give every component an origin of its own outside local, under a host name other than the console's", () => {
    const prodStore = {
      ...testStore,
      storeWidgetOrigins: 'https://cdn.webcomponents.opendatahub.com',
    }
    const hostOf = (environment: 'test' | 'prod', storeWidgetHost: string) =>
      issuesOf({
        ...secureConfig(environment, 'console'),
        ...(environment === 'prod' ? prodStore : testStore),
        storeWidgetHost,
      })
    const perComponent = expect.objectContaining({
      key: 'storeWidgetHost',
      problem: expect.stringContaining('an origin of its own'),
    })
    const notConsole = expect.objectContaining({
      key: 'storeWidgetHost',
      problem: expect.stringContaining("other than the console's"),
    })
    expect(
      hostOf('prod', 'https://console.opendatahub.com/widget-host'),
    ).toEqual([perComponent])
    expect(
      hostOf(
        'test',
        'https://console-widgets.opendatahub.testingmachine.eu/widget-host',
      ),
    ).toEqual([perComponent])
    expect(
      hostOf('prod', 'https://*.console.opendatahub.com/widget-host'),
    ).toEqual([notConsole])
    expect(
      hostOf('prod', 'https://*.widgets.console.opendatahub.com/widget-host'),
    ).toEqual([notConsole])
    expect(
      hostOf('prod', 'https://*.com/widget-host').map((issue) => issue.key),
    ).toEqual(['storeWidgetHost'])
    expect(
      parseConfig({
        ...secureConfig('prod', 'console'),
        ...prodStore,
        storeWidgetHost:
          'https://*.console-widgets.opendatahub.com/widget-host/',
      }).storeWidgets?.hostUrl,
    ).toBe('https://*.console-widgets.opendatahub.com/widget-host')
  })

  it("may share one host, even the console's, in the local environment", () => {
    expect(
      parseConfig({
        ...localConfig,
        storeWidgets: 'on',
        storeWidgetOrigins: 'http://webcomponents.localhost:8800',
        storeApiUrl: 'http://webcomponents.localhost:8800',
        storeWidgetHost: 'http://console.localhost:8800/widget-host',
        storeUrl: 'http://webcomponents.localhost:8800',
      }).storeWidgets?.hostUrl,
    ).toBe('http://console.localhost:8800/widget-host')
  })
})

describe('the frame of a store component', () => {
  const id = 'CB25F9FF-DE41-4D26-8B90-CF233C3A3B11'

  it("is on the component's own subdomain, its uuid as the label, under a wildcard host", () => {
    const host = 'https://*.console-widgets.example/widget-host'
    expect(hasComponentOrigins(host)).toBe(true)
    expect(storeFrameUrl(host, id)).toBe(
      'https://cb25f9ff-de41-4d26-8b90-cf233c3a3b11.console-widgets.example/widget-host',
    )
  })

  it('is the shared page under a host without a wildcard', () => {
    const host = 'http://console.localhost:8800/widget-host'
    expect(hasComponentOrigins(host)).toBe(false)
    expect(storeFrameUrl(host, id)).toBe(host)
  })

  it('refuses an id that is not a store uuid, so nothing but a uuid becomes a host name', () => {
    expect(() =>
      storeFrameUrl('https://*.w.example/widget-host', 'evil.example/x#'),
    ).toThrow(/uuid/)
  })
})

describe('blocked store widgets', () => {
  const component = '9C081309-EF5B-46AE-B725-4316DE74A461'
  const blockedOf = (value: unknown) =>
    parseConfig({
      ...secureConfig('test', 'console'),
      ...testStore,
      storeWidgetsBlocked:
        typeof value === 'string' ? value : JSON.stringify(value),
    }).storeWidgets?.blocked
  const keysOf = (value: unknown) =>
    issuesOf({
      ...secureConfig('test', 'console'),
      ...testStore,
      storeWidgetsBlocked: JSON.stringify(value),
    }).map((issue) => issue.key)

  it('are none when the setting is empty', () => {
    expect(blockedOf('')).toEqual([])
    expect(blockedOf('[]')).toEqual([])
  })

  it('take a component, or one version of it, with an optional reason', () => {
    expect(
      blockedOf([
        { id: component },
        { id: component, version: 'b1516d9e', reason: '  Leaks options. ' },
      ]),
    ).toEqual([
      { id: component.toLowerCase() },
      {
        id: component.toLowerCase(),
        version: 'b1516d9e',
        reason: 'Leaks options.',
      },
    ])
  })

  it('refuse a list that is not JSON or not a list', () => {
    expect(keysOf({ id: component })).toEqual(['storeWidgetsBlocked'])
    expect(
      issuesOf({
        ...secureConfig('test', 'console'),
        ...testStore,
        storeWidgetsBlocked: '[{',
      }).map((issue) => issue.key),
    ).toEqual(['storeWidgetsBlocked'])
  })

  it('refuse an entry without a store uuid, with a bad version, reason or field', () => {
    expect(
      keysOf([
        { id: 'parking' },
        { id: component, version: '../x' },
        { id: component, reason: 'x'.repeat(201) },
        { id: component, reason: '' },
        { id: component, tag: 'odh-map-view' },
        'x',
      ]),
    ).toEqual([
      'storeWidgetsBlocked[0].id',
      'storeWidgetsBlocked[1].version',
      'storeWidgetsBlocked[2].reason',
      'storeWidgetsBlocked[3].reason',
      'storeWidgetsBlocked[4]',
      'storeWidgetsBlocked[5]',
    ])
  })

  it('are not read while store widgets are off', () => {
    expect(
      parseConfig({ ...localConfig, storeWidgetsBlocked: '{' }).storeWidgets,
    ).toBeUndefined()
  })
})
