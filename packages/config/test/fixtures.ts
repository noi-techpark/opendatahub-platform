export const localConfig = {
  environment: 'local',
  catalogApiUrl: 'http://catalog.localhost:8800',
  iamUrl: 'http://account.localhost:8800',
  keycloak: {
    url: 'http://auth.localhost:8800/auth',
    realm: 'noi',
    clientId: 'opendatahub-discovery',
  },
  appUrls: {
    discovery: 'http://discovery.localhost:8800',
    console: 'http://console.localhost:8800',
    backoffice: 'http://backoffice.localhost:8800',
    website: 'http://website.localhost:8800',
  },
}

export function secureConfig(environment: 'test' | 'prod', clientId: string) {
  const domain =
    environment === 'prod' ? 'opendatahub.com' : 'opendatahub.testingmachine.eu'
  return {
    environment,
    catalogApiUrl: `https://catalog.${domain}`,
    iamUrl: `https://account.${domain}`,
    keycloak: { url: `https://auth.${domain}/auth`, realm: 'noi', clientId },
    appUrls: {
      discovery: `https://discovery.${domain}`,
      console: `https://console.${domain}`,
      backoffice: `https://backoffice.${domain}`,
      website: `https://${domain}`,
    },
  }
}
