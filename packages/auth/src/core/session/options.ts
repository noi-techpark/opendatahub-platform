import type { AppConfig } from '@opendatahub/config'

export interface SessionOptions {
  /** Keycloak realm URL, `https://auth.opendatahub.com/auth/realms/noi`. */
  issuer: string
  /** The app's public Keycloak client. */
  clientId: string
  /** URLs of the APIs that receive the bearer, IAM's included. Nothing else ever does. */
  apiOrigins?: readonly string[]
  /** Where Keycloak sends the browser back; the app routes it to its callback page. */
  callbackPath?: string
  /** Where the browser lands after Keycloak ended the session. */
  signedOutPath?: string
  /** Test seams: the network and the page navigation. */
  fetch?: typeof fetch
  navigate?: (url: string) => void
}

export function sessionOptions(
  config: Pick<AppConfig, 'keycloak' | 'iamUrl' | 'catalogApiUrl'>,
  overrides: Partial<SessionOptions> = {},
): SessionOptions {
  return {
    issuer: config.keycloak.issuer,
    clientId: config.keycloak.clientId,
    apiOrigins: [config.catalogApiUrl, config.iamUrl],
    ...overrides,
  }
}

/** The bearer is matched against `URL.origin`, so what is configured is reduced to exactly that. */
export function normaliseOrigins(origins: readonly string[]): string[] {
  return origins.map((origin) => new URL(origin).origin)
}
