import { ConfigError, type ConfigIssue } from './errors.ts'
import {
  cookieDomainField,
  ssoTimeoutField,
  defaultDocsUrl,
  defaultHelpEmail,
  environmentField,
  nameField,
  optionalEmailField,
  optionalUrlField,
  switchField,
  traceTemplateField,
  urlField,
} from './fields.ts'
import { storeWidgetsField } from './store.ts'
import { trustedStoreWidgetsField } from './trusted.ts'
import type { AppConfig, Badge, Environment, RawConfig } from './types.ts'

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

function badgeOf(environment: Environment): Badge | null {
  if (environment === 'local') return 'LOCAL'
  if (environment === 'test') return 'TEST'
  return null
}

export function parseConfig(raw: unknown): AppConfig {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ConfigError([
      {
        key: 'window.__OPENDATAHUB_CONFIG__',
        problem: 'not set; /config.js must load before the bundle',
      },
    ])
  }
  const input = raw as RawConfig
  const keycloak = input.keycloak ?? {}
  const appUrls = input.appUrls ?? {}
  const issues: ConfigIssue[] = []

  const given = environmentField(input.environment, issues)
  const environment = given ?? 'local'
  const origin = {
    requireHttps: given !== undefined && given !== 'local',
  }
  const catalogApiUrl = urlField(
    input.catalogApiUrl,
    'catalogApiUrl',
    issues,
    origin,
  )
  const iamUrl = urlField(input.iamUrl, 'iamUrl', issues, origin)
  const url = urlField(keycloak.url, 'keycloak.url', issues, {
    ...origin,
    allowPath: true,
  })
  const realm = nameField(keycloak.realm, 'keycloak.realm', issues)
  const clientId = nameField(keycloak.clientId, 'keycloak.clientId', issues)
  const discovery = urlField(
    appUrls.discovery,
    'appUrls.discovery',
    issues,
    origin,
  )
  const consoleUrl = urlField(
    appUrls.console,
    'appUrls.console',
    issues,
    origin,
  )
  const backoffice = urlField(
    appUrls.backoffice,
    'appUrls.backoffice',
    issues,
    origin,
  )
  const website = urlField(appUrls.website, 'appUrls.website', issues, origin)
  const docsUrl = optionalUrlField(
    input.docsUrl,
    'docsUrl',
    issues,
    defaultDocsUrl,
    { ...origin, allowPath: true },
  )
  const helpEmail = optionalEmailField(
    input.helpEmail,
    'helpEmail',
    issues,
    defaultHelpEmail,
  )

  const ssoTimeoutMs = ssoTimeoutField(input.ssoTimeoutMs, issues)
  const cookieDomain = cookieDomainField(
    input.cookieDomain,
    issues,
    [discovery, consoleUrl, backoffice, website].map(hostOf),
  )

  const mapStyleUrl =
    typeof input.mapStyleUrl === 'string' && input.mapStyleUrl.trim() !== ''
      ? urlField(input.mapStyleUrl, 'mapStyleUrl', issues, {
          ...origin,
          allowPath: true,
        })
      : undefined

  const toolOrigin = (value: unknown, key: string) =>
    typeof value === 'string' && value.trim() !== ''
      ? urlField(value, key, issues, origin)
      : undefined
  const databrowserUrl = toolOrigin(input.databrowserUrl, 'databrowserUrl')
  const analyticsUrl = toolOrigin(input.analyticsUrl, 'analyticsUrl')
  const timeseriesApiUrl = toolOrigin(
    input.timeseriesApiUrl,
    'timeseriesApiUrl',
  )

  const tours = switchField(input.tours, 'tours', issues)
  if (tours && !databrowserUrl) {
    issues.push({
      key: 'databrowserUrl',
      problem:
        'required while tours are on: the tour hands over to the Databrowser',
    })
  }

  const trustedStoreWidgets = trustedStoreWidgetsField(input, issues, origin)

  const traceUrlTemplate = traceTemplateField(
    input.traceUrlTemplate,
    issues,
    origin,
  )

  const storeWidgets = storeWidgetsField(input, issues, given, consoleUrl)

  if (issues.length > 0) {
    throw new ConfigError(issues)
  }
  return {
    environment,
    badge: badgeOf(environment),
    robots: environment === 'prod' ? 'index' : 'noindex',
    catalogApiUrl,
    iamUrl,
    keycloak: { url, realm, clientId, issuer: `${url}/realms/${realm}` },
    appUrls: { discovery, console: consoleUrl, backoffice, website },
    docsUrl,
    helpEmail,
    ssoTimeoutMs,
    ...(tours ? { tours } : {}),
    ...(cookieDomain ? { cookieDomain } : {}),
    ...(mapStyleUrl ? { mapStyleUrl } : {}),
    ...(databrowserUrl ? { databrowserUrl } : {}),
    ...(analyticsUrl ? { analyticsUrl } : {}),
    ...(timeseriesApiUrl ? { timeseriesApiUrl } : {}),
    ...(trustedStoreWidgets ? { trustedStoreWidgets } : {}),
    ...(traceUrlTemplate ? { traceUrlTemplate } : {}),
    ...(storeWidgets ? { storeWidgets } : {}),
  }
}
