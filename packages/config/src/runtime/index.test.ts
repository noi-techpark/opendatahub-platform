// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import {
  applyRobotsMeta,
  ConfigError,
  getConfig,
  loadConfig,
  robotsContent,
  robotsTxt,
} from './index.ts'
import { secureConfig } from '../../test/fixtures.ts'

const raw = secureConfig('prod', 'opendatahub-console')

afterEach(() => {
  delete window.__OPENDATAHUB_CONFIG__
  document.head.innerHTML = ''
})

describe('loadConfig', () => {
  it('reads window.__OPENDATAHUB_CONFIG__', () => {
    window.__OPENDATAHUB_CONFIG__ = raw
    expect(loadConfig().appUrls.console).toBe('https://console.opendatahub.com')
  })

  it('throws a ConfigError when config.js did not load', () => {
    expect(() => loadConfig()).toThrow(ConfigError)
    expect(() => loadConfig({})).toThrow(/config\.js must load before/)
  })

  it('getConfig reads once and keeps the result', () => {
    window.__OPENDATAHUB_CONFIG__ = raw
    const first = getConfig()
    delete window.__OPENDATAHUB_CONFIG__
    expect(getConfig()).toBe(first)
  })
})

describe('robots', () => {
  it('writes robots.txt from the same setting', () => {
    expect(robotsTxt({ robots: 'noindex' })).toBe(
      'User-agent: *\nDisallow: /\n',
    )
    expect(robotsTxt({ robots: 'index' })).toBe('User-agent: *\nAllow: /\n')
    expect(robotsTxt({ robots: 'index' }, { indexable: false })).toBe(
      'User-agent: *\nDisallow: /\n',
    )
  })

  it('is noindex outside production and for apps that are never indexed', () => {
    expect(robotsContent({ robots: 'noindex' })).toBe('noindex, nofollow')
    expect(robotsContent({ robots: 'index' }, { indexable: false })).toBe(
      'noindex, nofollow',
    )
    expect(robotsContent({ robots: 'index' })).toBe('index, follow')
  })

  it('writes one meta tag and updates it in place', () => {
    applyRobotsMeta({ robots: 'noindex' })
    applyRobotsMeta({ robots: 'index' })
    const tags = document.head.querySelectorAll('meta[name="robots"]')
    expect(tags).toHaveLength(1)
    expect(tags[0]?.getAttribute('content')).toBe('index, follow')
  })
})
