import { describe, expect, it } from 'vitest'
import { localConfig, secureConfig } from '../../../test/fixtures.ts'
import { ConfigError, type ConfigIssue } from './errors.ts'
import { parseConfig } from './parse.ts'

const testStore = {
  storeWidgets: 'on',
  storeWidgetOrigins:
    'https://cdn.webcomponents.opendatahub.testingmachine.eu, https://cdn.webcomponents.opendatahub.testingmachine.eu',
  storeApiUrl: 'https://api.webcomponents.opendatahub.testingmachine.eu',
  storeWidgetHost:
    'https://widgets.webcomponents.opendatahub.testingmachine.eu/widget-host',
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
        'https://widgets.webcomponents.opendatahub.testingmachine.eu/widget-host',
      storeUrl: 'https://webcomponents.opendatahub.testingmachine.eu',
      isolation: 'frame',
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
          storeWidgetHost: 'https://widgets.example/widget-host',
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

  it('put the host page on an origin of its own outside local, and allow the console origin there', () => {
    const prodStore = {
      ...testStore,
      storeWidgetOrigins: 'https://cdn.webcomponents.opendatahub.com',
    }
    const ownOrigin = expect.objectContaining({
      key: 'storeWidgetHost',
      problem: expect.stringContaining('origin other than the console'),
    })
    expect(
      issuesOf({
        ...secureConfig('prod', 'console'),
        ...prodStore,
        storeWidgetHost: 'https://console.opendatahub.com/widget-host',
      }),
    ).toEqual([ownOrigin])
    expect(
      issuesOf({
        ...secureConfig('test', 'console'),
        ...testStore,
        storeWidgetHost:
          'https://console.opendatahub.testingmachine.eu/widget-host',
      }),
    ).toEqual([ownOrigin])
    expect(
      parseConfig({
        ...secureConfig('prod', 'console'),
        ...prodStore,
        storeWidgetHost:
          'https://widgets.webcomponents.opendatahub.com/widget-host',
      }).storeWidgets?.hostUrl,
    ).toBe('https://widgets.webcomponents.opendatahub.com/widget-host')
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
