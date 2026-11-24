import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, cspInclude } from './csp.ts'
import { renderCspFromEnv } from './render.ts'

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

  it('sends forms only to itself and Keycloak, and forbids framing and foreign bases', () => {
    expect(directive(policy, 'form-action')).toBe(
      "'self' https://auth.opendatahub.testingmachine.eu",
    )
    expect(directive(policy, 'frame-ancestors')).toBe("'none'")
    expect(directive(policy, 'base-uri')).toBe("'self'")
    expect(directive(policy, 'object-src')).toBe("'none'")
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

  it('refuses an origin that could break out of the header', () => {
    expect(() =>
      contentSecurityPolicy({
        ...config,
        iamUrl: 'https://a.example"; add_header X "y',
      }),
    ).toThrow()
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
    })
    expect(include).toContain('https://auth.opendatahub.testingmachine.eu')
    expect(() => renderCspFromEnv({})).toThrow(/OPENDATAHUB_ENVIRONMENT/)
  })
})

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
}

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
