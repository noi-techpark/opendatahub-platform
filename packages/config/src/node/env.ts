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
  mapStyleUrl: 'OPENDATAHUB_MAP_STYLE_URL',
  databrowserUrl: 'OPENDATAHUB_DATABROWSER_URL',
  analyticsUrl: 'OPENDATAHUB_ANALYTICS_URL',
  mapElementUrl: 'OPENDATAHUB_MAP_ELEMENT_URL',
  mapElementIntegrity: 'OPENDATAHUB_MAP_ELEMENT_INTEGRITY',
  traceUrlTemplate: 'OPENDATAHUB_TRACE_URL_TEMPLATE',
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
    mapStyleUrl: value('mapStyleUrl'),
    databrowserUrl: value('databrowserUrl'),
    analyticsUrl: value('analyticsUrl'),
    mapElementUrl: value('mapElementUrl'),
    mapElementIntegrity: value('mapElementIntegrity'),
    traceUrlTemplate: value('traceUrlTemplate'),
  }
}
