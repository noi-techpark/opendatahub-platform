// The modules of the app read this once, when they are first imported.
window.__OPENDATAHUB_CONFIG__ = {
  environment: 'prod',
  catalogApiUrl: 'https://catalog.example',
  iamUrl: 'https://account.example',
  keycloak: {
    url: 'https://auth.example/auth',
    realm: 'noi',
    clientId: 'opendatahub-backoffice',
  },
  appUrls: {
    discovery: 'https://discovery.example',
    console: 'https://console.example',
    backoffice: 'https://backoffice.example',
    website: 'https://website.example',
  },
}
