import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, cspInclude } from './csp.ts'
import { renderConfigFromEnv, renderCspFromEnv } from './render.ts'

const config = {
  catalogApiUrl: 'https://catalog.opendatahub.testingmachine.eu',
  iamUrl: 'https://account.opendatahub.testingmachine.eu',
  keycloak: {
    url: 'https://auth.opendatahub.testingmachine.eu/auth',
    realm: 'noi',
    clientId: 'opendatahub-console',
    issuer: 'https://auth.opendatahub.testingmachine.eu/auth/realms/noi',
  },
}

const directive = (policy: string, name: string) =>
  policy
    .split('; ')
    .find((part) => part.startsWith(`${name} `))
    ?.slice(name.length + 1)

describe('contentSecurityPolicy', () => {
  const policy = contentSecurityPolicy(config)

  it('lets the page talk to itself, IAM, Keycloak and the catalog API only', () => {
    expect(directive(policy, 'connect-src')).toBe(
      "'self' https://account.opendatahub.testingmachine.eu https://auth.opendatahub.testingmachine.eu https://catalog.opendatahub.testingmachine.eu",
    )
  })

  it('lets the page also read the timeseries API the environment names', () => {
    const withChart = contentSecurityPolicy({
      ...config,
      timeseriesApiUrl: 'https://mobility.api.opendatahub.testingmachine.eu',
    })
    expect(directive(withChart, 'connect-src')).toBe(
      "'self' https://account.opendatahub.testingmachine.eu https://auth.opendatahub.testingmachine.eu https://catalog.opendatahub.testingmachine.eu https://mobility.api.opendatahub.testingmachine.eu",
    )
  })

  it('sends forms only to itself and Keycloak, and forbids framing and foreign bases', () => {
    expect(directive(policy, 'form-action')).toBe(
      "'self' https://auth.opendatahub.testingmachine.eu",
    )
    expect(directive(policy, 'frame-ancestors')).toBe("'none'")
    expect(directive(policy, 'base-uri')).toBe("'self'")
    expect(directive(policy, 'object-src')).toBe("'none'")
  })

  it('frames itself and Keycloak only', () => {
    expect(directive(policy, 'frame-src')).toBe(
      "'self' https://auth.opendatahub.testingmachine.eu",
    )
  })

  it('allows scripts and styles from the app itself, nothing inline', () => {
    expect(directive(policy, 'script-src')).toBe("'self'")
    expect(directive(policy, 'style-src')).toBe("'self'")
    expect(policy).not.toContain('unsafe')
  })

  it('names each origin once and keeps a local port', () => {
    const local = contentSecurityPolicy({
      catalogApiUrl: 'http://catalog.localhost:8800',
      iamUrl: 'http://account.localhost:8800',
      keycloak: {
        ...config.keycloak,
        url: 'http://auth.localhost:8800/auth',
      },
    })
    expect(directive(local, 'connect-src')).toBe(
      "'self' http://account.localhost:8800 http://auth.localhost:8800 http://catalog.localhost:8800",
    )
  })

  it('names no map server unless the app has a map', () => {
    expect(policy).not.toContain('blob:')
    expect(directive(policy, 'worker-src')).toBeUndefined()
    expect(directive(policy, 'img-src')).toBe("'self' data:")
  })

  it('lets an app with a map read tiles and images from its map server and run blob workers', () => {
    const map = contentSecurityPolicy(config, {
      mapUrls: [
        'https://tiles.example/styles/positron',
        'https://tiles.example',
      ],
    })
    expect(directive(map, 'connect-src')).toContain(' https://tiles.example')
    expect(
      directive(map, 'connect-src')?.match(/tiles\.example/g),
    ).toHaveLength(1)
    expect(directive(map, 'img-src')).toBe(
      "'self' data: blob: https://tiles.example",
    )
    expect(directive(map, 'worker-src')).toBe("'self' blob:")
    expect(directive(map, 'script-src')).toBe("'self'")
  })

  it('allows the origin of the map style the config names, once', () => {
    const map = contentSecurityPolicy(
      { ...config, mapStyleUrl: 'https://tiles.example/styles/positron' },
      { mapUrls: ['https://tiles.example', 'https://glyphs.example'] },
    )
    expect(directive(map, 'img-src')).toBe(
      "'self' data: blob: https://tiles.example https://glyphs.example",
    )
    expect(
      directive(map, 'connect-src')?.match(/tiles\.example/g),
    ).toHaveLength(1)
    expect(directive(map, 'worker-src')).toBe("'self' blob:")
  })

  it('lets an app fetch from more origins, a wildcard subdomain included', () => {
    const wide = contentSecurityPolicy(config, {
      connectUrls: ['https://*.opendatahub.com', 'https://feeds.example:8443'],
    })
    expect(directive(wide, 'connect-src')).toContain(
      ' https://*.opendatahub.com https://feeds.example:8443',
    )
    expect(directive(wide, 'img-src')).toBe("'self' data:")
  })

  it('refuses a connect origin that could break out of the header', () => {
    for (const url of [
      'https://*.a.example"; x "',
      'https://*',
      'javascript:alert(1)',
    ]) {
      expect(
        () => contentSecurityPolicy(config, { connectUrls: [url] }),
        url,
      ).toThrow()
    }
  })

  it('refuses credentials in any origin it names', () => {
    expect(() =>
      contentSecurityPolicy({
        ...config,
        catalogApiUrl: 'https://u:p@catalog.example',
      }),
    ).toThrow(/credentials/)
    expect(() =>
      contentSecurityPolicy(config, { mapUrls: ['https://u@tiles.example'] }),
    ).toThrow(/credentials/)
  })

  it('accepts a wildcard over a domain of two labels or more', () => {
    const wide = contentSecurityPolicy(config, {
      connectUrls: ['https://*.opendatahub.com', 'https://*.a.b.example'],
    })
    expect(directive(wide, 'connect-src')).toContain(
      'https://*.opendatahub.com https://*.a.b.example',
    )
  })

  it('refuses a map server that could break out of the header', () => {
    expect(() =>
      contentSecurityPolicy(config, { mapUrls: ['https://a.example"; x "'] }),
    ).toThrow()
  })

  it('refuses an origin that could break out of the header', () => {
    expect(() =>
      contentSecurityPolicy({
        ...config,
        iamUrl: 'https://a.example"; add_header X "y',
      }),
    ).toThrow()
  })
})

describe('the trusted widgets of the webcomponent store', () => {
  const file = (version: string) =>
    `https://cdn.webcomponents.example/dist/0b1f5e2e-7f0a-4d7c-9c52-2f6a8b1c9d10/${version}/odh-map-view.js`
  const pin = (url: string) => ({
    id: '0b1f5e2e-7f0a-4d7c-9c52-2f6a8b1c9d10',
    version: '1.0.0',
    scripts: [{ url, integrity: `sha384-${'A'.repeat(64)}` }],
  })
  const store = {
    ...config,
    trustedStoreWidgets: { 'odh-map-view': pin(file('1.0.0')) },
  }

  it('lets their files come from the store, each by its whole address, and nothing else', () => {
    expect(directive(contentSecurityPolicy(store), 'script-src')).toBe(
      `'self' ${file('1.0.0')}`,
    )
    expect(directive(contentSecurityPolicy(config), 'script-src')).toBe(
      "'self'",
    )
  })

  it('names the store with its port locally', () => {
    const url =
      'http://webcomponents.localhost:8800/dist/u/1.0.0/odh-map-view.js'
    const local = contentSecurityPolicy({
      ...config,
      trustedStoreWidgets: { 'odh-map-view': pin(url) },
    })
    expect(directive(local, 'script-src')).toBe(`'self' ${url}`)
    expect(local).not.toContain('unsafe')
  })

  const env = {
    ...localEnvForStore,
    OPENDATAHUB_TRUSTED_STORE_CDN_URL: 'https://cdn.webcomponents.example',
    OPENDATAHUB_TRUSTED_STORE_WIDGETS: JSON.stringify(
      store.trustedStoreWidgets,
    ),
  }

  it('is read from the environment of the image, for a tag the image trusts', () => {
    const include = renderCspFromEnv(env, {
      trustedStoreTags: ['odh-map-view'],
    })
    expect(include).toContain(`script-src 'self' ${file('1.0.0')};`)
  })

  it('refuses to start on a pin for a tag the image does not trust', () => {
    expect(() => renderCspFromEnv(env)).toThrow(
      /OPENDATAHUB_TRUSTED_STORE_WIDGETS: odh-map-view is not a trusted store widget/,
    )
    expect(() =>
      renderConfigFromEnv(env, { trustedStoreTags: ['odh-other'] }),
    ).toThrow(/odh-map-view is not a trusted store widget/)
  })
})

describe('cspInclude', () => {
  it('is one nginx directive that carries the policy on every response', () => {
    const include = cspInclude(config)
    expect(include).toBe(
      `add_header Content-Security-Policy "${contentSecurityPolicy(config)}" always;\n`,
    )
    expect(include.split('\n').filter(Boolean)).toHaveLength(1)
  })

  it('is rendered from the environment of the image', () => {
    const include = renderCspFromEnv({
      OPENDATAHUB_ENVIRONMENT: 'test',
      OPENDATAHUB_CATALOG_API_URL: config.catalogApiUrl,
      OPENDATAHUB_IAM_URL: config.iamUrl,
      OPENDATAHUB_KEYCLOAK_URL: config.keycloak.url,
      OPENDATAHUB_KEYCLOAK_REALM: 'noi',
      OPENDATAHUB_KEYCLOAK_CLIENT_ID: 'opendatahub-console',
      OPENDATAHUB_DISCOVERY_URL:
        'https://discovery.opendatahub.testingmachine.eu',
      OPENDATAHUB_CONSOLE_URL: 'https://console.opendatahub.testingmachine.eu',
      OPENDATAHUB_BACKOFFICE_URL:
        'https://backoffice.opendatahub.testingmachine.eu',
      OPENDATAHUB_WEBSITE_URL: 'https://opendatahub.testingmachine.eu',
    })
    expect(include).toContain('https://auth.opendatahub.testingmachine.eu')
    expect(() => renderCspFromEnv({})).toThrow(/OPENDATAHUB_ENVIRONMENT/)
  })

  it('takes the map origin from OPENDATAHUB_MAP_STYLE_URL', () => {
    const include = renderCspFromEnv({
      OPENDATAHUB_ENVIRONMENT: 'test',
      OPENDATAHUB_CATALOG_API_URL: config.catalogApiUrl,
      OPENDATAHUB_IAM_URL: config.iamUrl,
      OPENDATAHUB_KEYCLOAK_URL: config.keycloak.url,
      OPENDATAHUB_KEYCLOAK_REALM: 'noi',
      OPENDATAHUB_KEYCLOAK_CLIENT_ID: 'opendatahub-discovery',
      OPENDATAHUB_DISCOVERY_URL:
        'https://discovery.opendatahub.testingmachine.eu',
      OPENDATAHUB_CONSOLE_URL: 'https://console.opendatahub.testingmachine.eu',
      OPENDATAHUB_BACKOFFICE_URL:
        'https://backoffice.opendatahub.testingmachine.eu',
      OPENDATAHUB_WEBSITE_URL: 'https://opendatahub.testingmachine.eu',
      OPENDATAHUB_MAP_STYLE_URL: 'https://tiles.example/styles/positron',
    })
    expect(include).toContain('blob: https://tiles.example;')
  })

  it('reads the map servers of the image from OPENDATAHUB_MAP_URLS', () => {
    const env = {
      OPENDATAHUB_ENVIRONMENT: 'test',
      OPENDATAHUB_CATALOG_API_URL: config.catalogApiUrl,
      OPENDATAHUB_IAM_URL: config.iamUrl,
      OPENDATAHUB_KEYCLOAK_URL: config.keycloak.url,
      OPENDATAHUB_KEYCLOAK_REALM: 'noi',
      OPENDATAHUB_KEYCLOAK_CLIENT_ID: 'opendatahub-discovery',
      OPENDATAHUB_DISCOVERY_URL:
        'https://discovery.opendatahub.testingmachine.eu',
      OPENDATAHUB_CONSOLE_URL: 'https://console.opendatahub.testingmachine.eu',
      OPENDATAHUB_BACKOFFICE_URL:
        'https://backoffice.opendatahub.testingmachine.eu',
      OPENDATAHUB_WEBSITE_URL: 'https://opendatahub.testingmachine.eu',
    }
    expect(renderCspFromEnv(env)).not.toContain('worker-src')
    expect(
      renderCspFromEnv({
        ...env,
        OPENDATAHUB_MAP_URLS:
          'https://tiles.openfreemap.org, https://a.example',
      }),
    ).toContain(
      "img-src 'self' data: blob: https://tiles.openfreemap.org https://a.example",
    )
  })
})

const localEnvForStore = {
  OPENDATAHUB_ENVIRONMENT: 'test',
  OPENDATAHUB_CATALOG_API_URL: config.catalogApiUrl,
  OPENDATAHUB_IAM_URL: config.iamUrl,
  OPENDATAHUB_KEYCLOAK_URL: config.keycloak.url,
  OPENDATAHUB_KEYCLOAK_REALM: 'noi',
  OPENDATAHUB_KEYCLOAK_CLIENT_ID: 'opendatahub-console',
  OPENDATAHUB_DISCOVERY_URL: 'https://discovery.opendatahub.testingmachine.eu',
  OPENDATAHUB_CONSOLE_URL: 'https://console.opendatahub.testingmachine.eu',
  OPENDATAHUB_BACKOFFICE_URL:
    'https://backoffice.opendatahub.testingmachine.eu',
  OPENDATAHUB_WEBSITE_URL: 'https://opendatahub.testingmachine.eu',
}

const localEnv = {
  OPENDATAHUB_ENVIRONMENT: 'test',
  OPENDATAHUB_CATALOG_API_URL: config.catalogApiUrl,
  OPENDATAHUB_IAM_URL: config.iamUrl,
  OPENDATAHUB_KEYCLOAK_URL: config.keycloak.url,
  OPENDATAHUB_KEYCLOAK_REALM: 'noi',
  OPENDATAHUB_KEYCLOAK_CLIENT_ID: 'opendatahub-backoffice',
  OPENDATAHUB_DISCOVERY_URL: 'https://discovery.opendatahub.testingmachine.eu',
  OPENDATAHUB_CONSOLE_URL: 'https://console.opendatahub.testingmachine.eu',
  OPENDATAHUB_BACKOFFICE_URL:
    'https://backoffice.opendatahub.testingmachine.eu',
  OPENDATAHUB_WEBSITE_URL: 'https://opendatahub.testingmachine.eu',
}

describe('style nonce', () => {
  it("stays 'self' without it", () => {
    expect(directive(contentSecurityPolicy(config), 'style-src')).toBe("'self'")
    expect(cspInclude(config)).not.toContain('sub_filter')
  })

  it('allows the nonce of the response and writes it into the page', () => {
    const include = cspInclude(config, { styleNonce: true })
    expect(
      directive(
        contentSecurityPolicy(config, { styleNonce: true }),
        'style-src',
      ),
    ).toBe("'self' 'nonce-$request_id'")
    expect(include).toContain(
      `sub_filter '<head>' '<head><meta name="csp-nonce" content="$request_id">';`,
    )
  })

  it('is switched on by OPENDATAHUB_STYLE_NONCE of the image', () => {
    const include = renderCspFromEnv({
      ...localEnv,
      OPENDATAHUB_STYLE_NONCE: 'true',
    })
    expect(include).toContain("style-src 'self' 'nonce-$request_id'")
    expect(renderCspFromEnv(localEnv)).not.toContain('nonce')
  })
})

describe('image origins', () => {
  const imgSrc = (imgUrls: string[]) =>
    directive(contentSecurityPolicy(config, { imgUrls }), 'img-src')

  it('stays own files and data URIs without any', () => {
    expect(imgSrc([])).toBe("'self' data:")
  })

  it('adds each origin once, a wildcard domain and a port included', () => {
    expect(
      imgSrc([
        'https://icons.example.com/path',
        'https://icons.example.com',
        'https://*.opendatahub.com',
        'http://localhost:9000',
      ]),
    ).toBe(
      "'self' data: https://icons.example.com https://*.opendatahub.com http://localhost:9000",
    )
  })

  it.each([
    'https://*.com',
    'https://user:secret@icons.example.com',
    'ftp://icons.example.com',
    'https://icons.example.com;script-src',
  ])('refuses %s', (url) => {
    expect(() => contentSecurityPolicy(config, { imgUrls: [url] })).toThrow()
  })

  it('keeps map servers and image hosts together, each origin once, with the same validation', () => {
    const policy = contentSecurityPolicy(config, {
      mapUrls: ['https://tiles.example'],
      imgUrls: ['https://tiles.example', 'https://*.opendatahub.com'],
    })
    expect(directive(policy, 'img-src')).toBe(
      "'self' data: blob: https://tiles.example https://*.opendatahub.com",
    )
    expect(() =>
      contentSecurityPolicy(config, { mapUrls: ['https://*.com'] }),
    ).toThrow(/wildcard/)
  })

  it('is read from OPENDATAHUB_IMG_URLS of the image', () => {
    const include = renderCspFromEnv({
      ...localEnv,
      OPENDATAHUB_IMG_URLS: 'https://*.opendatahub.com, https://tiles.example',
    })
    expect(include).toContain(
      "img-src 'self' data: https://*.opendatahub.com https://tiles.example;",
    )
  })
})
