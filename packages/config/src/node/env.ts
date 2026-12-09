import type { RawConfig } from '../runtime/schema/index.ts'

export const envNames = {
  environment: 'OPENDATAHUB_ENVIRONMENT',
  catalogApiUrl: 'OPENDATAHUB_CATALOG_API_URL',
  iamUrl: 'OPENDATAHUB_IAM_URL',
  'keycloak.url': 'OPENDATAHUB_KEYCLOAK_URL',
  'keycloak.realm': 'OPENDATAHUB_KEYCLOAK_REALM',
  'keycloak.clientId': 'OPENDATAHUB_KEYCLOAK_CLIENT_ID',
  'appUrls.discovery': 'OPENDATAHUB_DISCOVERY_URL',
  'appUrls.console': 'OPENDATAHUB_CONSOLE_URL',
  'appUrls.backoffice': 'OPENDATAHUB_BACKOFFICE_URL',
  'appUrls.website': 'OPENDATAHUB_WEBSITE_URL',
  docsUrl: 'OPENDATAHUB_DOCS_URL',
  helpEmail: 'OPENDATAHUB_HELP_EMAIL',
  ssoTimeoutMs: 'OPENDATAHUB_SSO_TIMEOUT_MS',
  cookieDomain: 'OPENDATAHUB_COOKIE_DOMAIN',
  mapStyleUrl: 'OPENDATAHUB_MAP_STYLE_URL',
  databrowserUrl: 'OPENDATAHUB_DATABROWSER_URL',
  analyticsUrl: 'OPENDATAHUB_ANALYTICS_URL',
  timeseriesApiUrl: 'OPENDATAHUB_TIMESERIES_API_URL',
  tours: 'OPENDATAHUB_TOURS',
  trustedStoreWidgets: 'OPENDATAHUB_TRUSTED_STORE_WIDGETS',
  trustedStoreCdnUrl: 'OPENDATAHUB_TRUSTED_STORE_CDN_URL',
  traceUrlTemplate: 'OPENDATAHUB_TRACE_URL_TEMPLATE',
  storeWidgets: 'OPENDATAHUB_STORE_WIDGETS',
  storeWidgetOrigins: 'OPENDATAHUB_STORE_WIDGET_ORIGINS',
  storeApiUrl: 'OPENDATAHUB_STORE_API_URL',
  storeWidgetHost: 'OPENDATAHUB_STORE_WIDGET_HOST',
  storeWidgetIsolation: 'OPENDATAHUB_STORE_WIDGET_ISOLATION',
  storeUrl: 'OPENDATAHUB_STORE_URL',
  storeWidgetsBlocked: 'OPENDATAHUB_STORE_WIDGETS_BLOCKED',
} as const

export type Env = Record<string, string | undefined>

export function rawConfigFromEnv(env: Env): RawConfig {
  const value = (key: keyof typeof envNames) => env[envNames[key]]
  return {
    environment: value('environment'),
    catalogApiUrl: value('catalogApiUrl'),
    iamUrl: value('iamUrl'),
    keycloak: {
      url: value('keycloak.url'),
      realm: value('keycloak.realm'),
      clientId: value('keycloak.clientId'),
    },
    appUrls: {
      discovery: value('appUrls.discovery'),
      console: value('appUrls.console'),
      backoffice: value('appUrls.backoffice'),
      website: value('appUrls.website'),
    },
    docsUrl: value('docsUrl'),
    helpEmail: value('helpEmail'),
    ssoTimeoutMs: value('ssoTimeoutMs'),
    cookieDomain: value('cookieDomain'),
    mapStyleUrl: value('mapStyleUrl'),
    databrowserUrl: value('databrowserUrl'),
    analyticsUrl: value('analyticsUrl'),
    timeseriesApiUrl: value('timeseriesApiUrl'),
    tours: value('tours'),
    trustedStoreWidgets: value('trustedStoreWidgets'),
    trustedStoreCdnUrl: value('trustedStoreCdnUrl'),
    traceUrlTemplate: value('traceUrlTemplate'),
    storeWidgets: value('storeWidgets'),
    storeWidgetOrigins: value('storeWidgetOrigins'),
    storeApiUrl: value('storeApiUrl'),
    storeWidgetHost: value('storeWidgetHost'),
    storeWidgetIsolation: value('storeWidgetIsolation'),
    storeUrl: value('storeUrl'),
    storeWidgetsBlocked: value('storeWidgetsBlocked'),
  }
}
