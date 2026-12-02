import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  contentSecurityPolicy,
  widgetHostInclude,
  widgetHostPolicy,
  widgetHostServer,
} from './csp.ts'
import {
  renderCspFromEnv,
  renderWidgetHostFromEnv,
  renderWidgetHostServerFromEnv,
} from './render.ts'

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

// Every app of the environment under one domain, as in test and production.
const env = {
  OPENDATAHUB_ENVIRONMENT: 'test',
  OPENDATAHUB_CATALOG_API_URL: 'https://catalog.opendatahub.example',
  OPENDATAHUB_IAM_URL: 'https://account.opendatahub.example',
  OPENDATAHUB_KEYCLOAK_URL: 'https://auth.opendatahub.example/auth',
  OPENDATAHUB_KEYCLOAK_REALM: 'noi',
  OPENDATAHUB_KEYCLOAK_CLIENT_ID: 'opendatahub-console',
  OPENDATAHUB_DISCOVERY_URL: 'https://discovery.opendatahub.example',
  OPENDATAHUB_CONSOLE_URL: 'https://console.opendatahub.example',
  OPENDATAHUB_BACKOFFICE_URL: 'https://backoffice.opendatahub.example',
  OPENDATAHUB_WEBSITE_URL: 'https://opendatahub.example',
}

const onEnv = {
  ...env,
  OPENDATAHUB_STORE_WIDGETS: 'on',
  OPENDATAHUB_STORE_WIDGET_ORIGINS: 'https://cdn.store.example',
  OPENDATAHUB_STORE_API_URL: 'https://api.store.example',
  OPENDATAHUB_STORE_WIDGET_HOST: 'https://widgets.console.example/widget-host',
  OPENDATAHUB_STORE_URL: 'https://store.example',
  // The app's own lists name every host under the domain, IAM, the catalog and the console too.
  OPENDATAHUB_CONNECT_URLS: 'https://*.opendatahub.example',
  OPENDATAHUB_IMG_URLS: 'https://*.opendatahub.example',
  OPENDATAHUB_STORE_WIDGET_CONNECT_URLS:
    'https://mobility.api.opendatahub.example, https://tourism.api.opendatahub.example',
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
  })

  it('sandboxes the page itself, without its own origin', () => {
    expect(directive(policy, 'sandbox')).toBe('allow-scripts')
    expect(policy).not.toContain('allow-same-origin')
  })

  it('may be framed by the console only', () => {
    expect(directive(policy, 'frame-ancestors')).toBe('https://console.example')
  })

  it('runs its own script by its whole address and the store scripts, nothing else', () => {
    expect(directive(policy, 'script-src')).toBe(
      'https://widgets.console.example/widget-host/host.js https://cdn.store.example',
    )
    expect(directive(policy, 'default-src')).toBe("'none'")
    expect(directive(policy, 'form-action')).toBe("'none'")
  })

  it('fetches from the store and the origins named for it, never a wildcard', () => {
    const wide = widgetHostPolicy(
      { ...config, storeWidgets },
      { connectUrls: ['https://mobility.api.example'] },
    )!
    expect(directive(wide, 'connect-src')).toBe(
      'https://cdn.store.example https://mobility.api.example',
    )
    expect(() =>
      widgetHostPolicy(
        { ...config, storeWidgets },
        { connectUrls: ['https://*.example'] },
      ),
    ).toThrow()
  })

  it('is a 404 with nosniff while store widgets are off', () => {
    expect(widgetHostInclude(config)).toBe(
      'add_header X-Content-Type-Options "nosniff" always;\nreturn 404;\n',
    )
    expect(widgetHostServer(config)).toBe('')
  })
  it('is rendered from its own lists, not the wildcards of the app', () => {
    expect(renderWidgetHostFromEnv(env)).toContain('return 404;')
    const rendered = renderWidgetHostServerFromEnv(onEnv)
    const host = /Content-Security-Policy "([^"]*)"/.exec(rendered)![1]!
    expect(directive(host, 'connect-src')).toBe(
      'https://cdn.store.example https://mobility.api.opendatahub.example https://tourism.api.opendatahub.example',
    )
    expect(directive(host, 'img-src')).toBe(
      'data: blob: https://cdn.store.example',
    )
    expect(host).not.toContain('*.')
    for (const excluded of [
      'account.opendatahub.example',
      'catalog.opendatahub.example',
      'auth.opendatahub.example',
      'console.opendatahub.example',
    ]) {
      expect(directive(host, 'connect-src')).not.toContain(excluded)
      expect(directive(host, 'img-src')).not.toContain(excluded)
    }
  })
})

describe('where the widget host is served', () => {
  const policy = widgetHostPolicy({ ...config, storeWidgets })!
  const shared = {
    ...config,
    storeWidgets: {
      ...storeWidgets,
      hostUrl: 'https://console.example/widget-host',
    },
  }

  it('is a server of its own host name with the page and a 404 for everything else', () => {
    const server = widgetHostServer({ ...config, storeWidgets })
    expect(server).toContain('server_name widgets.console.example;')
    const [page, rest] = server.split('location / {')
    expect(page).toContain('location ^~ /widget-host/ {')
    expect(page).toContain(`Content-Security-Policy "${policy}" always;`)
    expect(page).toContain('try_files $uri $uri/ =404;')
    expect(page).not.toContain('X-Frame-Options')
    expect(rest).toContain('return 404;')
    expect(rest).not.toContain('try_files')
  })

  it('is a 404 on the console then', () => {
    expect(widgetHostInclude({ ...config, storeWidgets })).toBe(
      'add_header X-Content-Type-Options "nosniff" always;\nreturn 404;\n',
    )
  })

  it('is a location of the console when it shares its origin, with no server of its own', () => {
    const include = widgetHostInclude(shared)
    expect(include).toContain(
      `Content-Security-Policy "${widgetHostPolicy(shared)!}" always;`,
    )
    expect(include).toContain('try_files $uri $uri/ =404;')
    expect(include).not.toContain('index.html =404')
    expect(widgetHostServer(shared)).toBe('')
  })
})

describe('the renderer', () => {
  const directories: string[] = []
  afterEach(() => {
    directories.splice(0).forEach((dir) => rmSync(dir, { recursive: true }))
  })

  it('writes the widget host include and its server as its fourth and fifth files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'opendatahub-config-'))
    directories.push(dir)
    const cli = new URL('./bin.ts', import.meta.url).pathname
    const files = [
      'config.js',
      'robots.txt',
      'csp.conf',
      'host.conf',
      'server.conf',
    ]
    execFileSync('node', [cli, ...files.map((name) => join(dir, name))], {
      env: { ...onEnv, PATH: process.env.PATH },
    })
    expect(readFileSync(join(dir, 'host.conf'), 'utf8')).toContain(
      'return 404;',
    )
    expect(readFileSync(join(dir, 'server.conf'), 'utf8')).toContain(
      'sandbox allow-scripts',
    )
  })
})
