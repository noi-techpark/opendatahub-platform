import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  contentSecurityPolicy,
  cspInclude,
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
  hostUrl: 'https://*.console-widgets.example/widget-host',
  storeUrl: 'https://store.example',
  isolation: 'frame' as const,
  blocked: [],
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
  OPENDATAHUB_STORE_WIDGET_HOST:
    'https://*.console-widgets.example/widget-host',
  OPENDATAHUB_STORE_URL: 'https://store.example',
  // The app's own lists name every host under the domain, IAM, the catalog and the console too.
  OPENDATAHUB_CONNECT_URLS: 'https://*.opendatahub.example',
  OPENDATAHUB_IMG_URLS: 'https://*.opendatahub.example',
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
      "'self' https://auth.example https://*.console-widgets.example",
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
    expect(renderCspFromEnv(onEnv)).toContain(
      "frame-src 'self' https://auth.opendatahub.example https://*.console-widgets.example;",
    )
  })
})

describe('the widget host policy', () => {
  const policy = widgetHostPolicy({ ...config, storeWidgets })!

  it('does not exist while store widgets are off', () => {
    expect(widgetHostPolicy(config)).toBeUndefined()
  })

  it("sandboxes the page itself and keeps its origin, which is one component's own", () => {
    expect(directive(policy, 'sandbox')).toBe('allow-scripts allow-same-origin')
    expect(policy).not.toMatch(/allow-(popups|top-navigation|forms|modals)/)
  })

  it('takes the origin away on a host that every component shares', () => {
    const shared = widgetHostPolicy({
      ...config,
      storeWidgets: {
        ...storeWidgets,
        hostUrl: 'https://console-widgets.example/widget-host',
      },
    })!
    expect(directive(shared, 'sandbox')).toBe('allow-scripts')
    expect(shared).not.toContain('allow-same-origin')
  })

  it('may be framed by the console only', () => {
    expect(directive(policy, 'frame-ancestors')).toBe('https://console.example')
  })

  it('runs its own script by its whole address and the store scripts, nothing else', () => {
    expect(directive(policy, 'script-src')).toBe(
      'https://*.console-widgets.example/widget-host/host.js https://cdn.store.example',
    )
    expect(directive(policy, 'default-src')).toBe("'none'")
    expect(directive(policy, 'form-action')).toBe("'none'")
  })

  it('reaches any https host, and nothing but https and its websockets', () => {
    expect(directive(policy, 'connect-src')).toBe('https: wss:')
    expect(directive(policy, 'style-src')).toBe("'unsafe-inline' https:")
    expect(directive(policy, 'img-src')).toBe('data: blob: https:')
    expect(directive(policy, 'font-src')).toBe('data: https:')
    expect(directive(policy, 'media-src')).toBe('data: blob: https:')
  })

  it('names a store served over http, as locally', () => {
    const local = widgetHostPolicy({
      ...config,
      storeWidgets: {
        ...storeWidgets,
        origins: ['http://webcomponents.localhost:8800'],
      },
    })!
    expect(directive(local, 'connect-src')).toBe(
      'https: wss: http://webcomponents.localhost:8800',
    )
  })

  it('names the host page for its stylesheet when it is served over http, as locally', () => {
    const local = widgetHostPolicy({
      ...config,
      storeWidgets: {
        ...storeWidgets,
        hostUrl: 'http://console.localhost:8800/widget-host',
      },
    })!
    expect(directive(local, 'style-src')).toBe(
      "'unsafe-inline' https: http://console.localhost:8800",
    )
  })

  it('refuses eval, frames inside the frame and inline handlers', () => {
    expect(policy).not.toContain('unsafe-eval')
    expect(policy).not.toContain('unsafe-hashes')
    expect(directive(policy, 'script-src')).not.toContain('unsafe-inline')
    expect(directive(policy, 'frame-src')).toBeUndefined()
    expect(directive(policy, 'child-src')).toBeUndefined()
    expect(directive(policy, 'default-src')).toBe("'none'")
  })

  it('has no wildcard but the subdomains of its own host', () => {
    expect(
      policy.replaceAll('https://*.console-widgets.example', ''),
    ).not.toContain('*')
  })

  it('is a 404 with nosniff while store widgets are off', () => {
    expect(widgetHostInclude(config)).toBe(
      'add_header X-Content-Type-Options "nosniff" always;\nreturn 404;\n',
    )
    expect(widgetHostServer(config)).toBe('')
  })
  it('is rendered from the switch, not the wildcards of the app', () => {
    expect(renderWidgetHostFromEnv(env)).toContain('return 404;')
    const rendered = renderWidgetHostServerFromEnv(onEnv)
    const host = /Content-Security-Policy "([^"]*)"/.exec(rendered)![1]!
    expect(directive(host, 'connect-src')).toBe('https: wss:')
    expect(host).not.toContain('*.opendatahub.example')
    expect(directive(host, 'script-src')).toBe(
      'https://*.console-widgets.example/widget-host/host.js https://cdn.store.example',
    )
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
    expect(server).toContain(
      'server_name console-widgets.example *.console-widgets.example;',
    )
    const [page, rest] = server.split('location / {')
    expect(page).toContain('location ^~ /widget-host/ {')
    expect(page).toContain(`Content-Security-Policy "${policy}" always;`)
    expect(page).toContain('try_files $uri $uri/ =404;')
    expect(page).not.toContain('X-Frame-Options')
    expect(rest).toContain('return 404;')
    expect(rest).not.toContain('try_files')
  })

  it('sends its origin as the Referer, once, so tile servers that require one serve the frame', () => {
    for (const page of [
      widgetHostServer({ ...config, storeWidgets }),
      widgetHostInclude(shared),
    ]) {
      expect(page.match(/Referrer-Policy "[^"]*"/g)).toEqual([
        'Referrer-Policy "strict-origin-when-cross-origin"',
      ])
    }
    expect(widgetHostInclude({ ...config, storeWidgets })).not.toContain(
      'Referrer-Policy',
    )
  })

  it("leaves the referrer policy of the console's own pages to their shared headers", () => {
    expect(
      cspInclude({ ...config, storeWidgets }, { styleNonce: true }),
    ).not.toContain('Referrer-Policy')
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
    const server = readFileSync(join(dir, 'server.conf'), 'utf8')
    expect(server).toContain('sandbox allow-scripts allow-same-origin')
    expect(server).toContain(
      'add_header Referrer-Policy "strict-origin-when-cross-origin" always;',
    )
    expect(readFileSync(join(dir, 'csp.conf'), 'utf8')).not.toContain(
      'Referrer-Policy',
    )
  })
})
