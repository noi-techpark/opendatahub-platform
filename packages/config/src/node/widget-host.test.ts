import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  contentSecurityPolicy,
  widgetHostInclude,
  widgetHostPolicy,
} from './csp.ts'
import { renderCspFromEnv, renderWidgetHostFromEnv } from './render.ts'

const keycloak = {
  url: 'https://auth.example/auth',
  realm: 'noi',
  clientId: 'opendatahub-console',
  issuer: 'https://auth.example/auth/realms/noi',
}

const storeWidgets = {
  origins: ['https://cdn.store.example'],
  apiUrl: 'https://api.store.example',
  hostUrl: 'https://widgets.console.example/widget-host',
  storeUrl: 'https://store.example',
  isolation: 'frame' as const,
}

const config = {
  catalogApiUrl: 'https://catalog.example',
  iamUrl: 'https://account.example',
  keycloak,
  appUrls: {
    discovery: 'https://discovery.example',
    console: 'https://console.example',
    backoffice: 'https://backoffice.example',
    website: 'https://example',
  },
}

const directive = (policy: string, name: string) =>
  policy
    .split('; ')
    .find((part) => part === name || part.startsWith(`${name} `))
    ?.slice(name.length + 1)

const env = {
  OPENDATAHUB_ENVIRONMENT: 'test',
  OPENDATAHUB_CATALOG_API_URL: 'https://catalog.example',
  OPENDATAHUB_IAM_URL: 'https://account.example',
  OPENDATAHUB_KEYCLOAK_URL: 'https://auth.example/auth',
  OPENDATAHUB_KEYCLOAK_REALM: 'noi',
  OPENDATAHUB_KEYCLOAK_CLIENT_ID: 'opendatahub-console',
  OPENDATAHUB_DISCOVERY_URL: 'https://discovery.example',
  OPENDATAHUB_CONSOLE_URL: 'https://console.example',
  OPENDATAHUB_BACKOFFICE_URL: 'https://backoffice.example',
  OPENDATAHUB_WEBSITE_URL: 'https://example.org',
}

const onEnv = {
  ...env,
  OPENDATAHUB_STORE_WIDGETS: 'on',
  OPENDATAHUB_STORE_WIDGET_ORIGINS: 'https://cdn.store.example',
  OPENDATAHUB_STORE_API_URL: 'https://api.store.example',
  OPENDATAHUB_STORE_WIDGET_HOST: 'https://widgets.console.example/widget-host',
  OPENDATAHUB_STORE_URL: 'https://store.example',
  OPENDATAHUB_CONNECT_URLS: 'https://*.data.example',
}

describe('the console policy with store widgets', () => {
  it('names nothing of the store while they are off', () => {
    const policy = contentSecurityPolicy(config)
    expect(policy).not.toContain('store.example')
    expect(directive(policy, 'frame-src')).toBe("'self' https://auth.example")
  })

  it('frames the host page and reads the store API, but runs no store script itself', () => {
    const policy = contentSecurityPolicy({ ...config, storeWidgets })
    expect(directive(policy, 'frame-src')).toBe(
      "'self' https://auth.example https://widgets.console.example",
    )
    expect(directive(policy, 'connect-src')).toContain(
      'https://api.store.example',
    )
    expect(directive(policy, 'script-src')).toBe("'self'")
  })

  it('lets store scripts into the page only with dom isolation', () => {
    const policy = contentSecurityPolicy({
      ...config,
      storeWidgets: { ...storeWidgets, isolation: 'dom' },
    })
    expect(directive(policy, 'script-src')).toBe(
      "'self' https://cdn.store.example",
    )
  })

  it('is rendered from the switch of the image', () => {
    expect(renderCspFromEnv(env)).not.toContain('store.example')
    expect(renderCspFromEnv(onEnv)).toContain('https://widgets.console.example')
  })
})

describe('the widget host policy', () => {
  const policy = widgetHostPolicy({ ...config, storeWidgets })!

  it('does not exist while store widgets are off', () => {
    expect(widgetHostPolicy(config)).toBeUndefined()
    expect(widgetHostInclude(config)).toBe('return 404;\n')
  })

  it('sandboxes the page itself, without its own origin', () => {
    expect(directive(policy, 'sandbox')).toBe('allow-scripts')
    expect(policy).not.toContain('allow-same-origin')
  })

  it('may be framed by the console only', () => {
    expect(directive(policy, 'frame-ancestors')).toBe('https://console.example')
  })

  it('runs its own script and the store scripts, nothing else', () => {
    expect(directive(policy, 'script-src')).toBe(
      'https://widgets.console.example https://cdn.store.example',
    )
    expect(directive(policy, 'default-src')).toBe("'none'")
    expect(directive(policy, 'form-action')).toBe("'none'")
  })

  it('fetches from the store and the hosts the app names, never from the console APIs', () => {
    const wide = widgetHostPolicy(
      { ...config, storeWidgets },
      { connectUrls: ['https://*.data.example'] },
    )!
    expect(directive(wide, 'connect-src')).toBe(
      'https://cdn.store.example https://*.data.example',
    )
    expect(wide).not.toContain('account.example')
    expect(wide).not.toContain('catalog.example')
  })

  it('is an nginx include with the policy, no framing ban and the page as fallback', () => {
    const include = widgetHostInclude({ ...config, storeWidgets })
    expect(include).toContain(`Content-Security-Policy "${policy}" always;`)
    expect(include).not.toContain('X-Frame-Options')
    expect(include).toContain('try_files $uri /widget-host/index.html =404;')
  })

  it('is rendered from the environment, beside the other files', () => {
    expect(renderWidgetHostFromEnv(env)).toBe('return 404;\n')
    expect(renderWidgetHostFromEnv(onEnv)).toContain(
      'connect-src https://cdn.store.example https://*.data.example',
    )
  })
})

describe('the renderer', () => {
  const directories: string[] = []
  afterEach(() => {
    directories.splice(0).forEach((dir) => rmSync(dir, { recursive: true }))
  })

  it('writes the widget host include as its fourth file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'opendatahub-config-'))
    directories.push(dir)
    const cli = new URL('./bin.ts', import.meta.url).pathname
    const files = ['config.js', 'robots.txt', 'csp.conf', 'host.conf']
    execFileSync('node', [cli, ...files.map((name) => join(dir, name))], {
      env: { ...onEnv, PATH: process.env.PATH },
    })
    expect(readFileSync(join(dir, 'host.conf'), 'utf8')).toContain(
      'sandbox allow-scripts',
    )
  })
})
