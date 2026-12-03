import type { AppConfig } from '@opendatahub/config'
import type { SessionHint } from './store.ts'

export interface SessionOptions {
  /**
   * The cookie that says a session is probably alive (`sharedCookies(config).session`). With it a
   * page starts `checking` instead of `signed-out`; the session sets it when one is established and
   * clears it at sign-out and when Keycloak answers that it holds none. Absent: no hint, ever.
   */
  hint?: SessionHint
  /** Keycloak realm URL, `https://auth.opendatahub.com/auth/realms/noi`. */
  issuer: string
  /** The app's public Keycloak client. */
  clientId: string
  /** URLs of the APIs that receive the bearer, IAM's included. Nothing else ever does. */
  apiOrigins?: readonly string[]
  /** Where Keycloak sends the browser back; the app routes it to its callback page. */
  callbackPath?: string
  /**
   * Where Keycloak's silent answer ends; the app's build must serve a page there
   * (`@opendatahub/auth/vite`).
   */
  silentPath?: string
  /**
   * Milliseconds each wait of the single sign-on check takes at most: Keycloak's answer in the
   * frame and the exchange of its code.
   */
  ssoTimeout: number
  /** Where the browser lands after Keycloak ended the session. */
  signedOutPath?: string
  /**
   * Parameters added to every authorization request (redirect, in-place window and single
   * sign-on check), read when the request is made: `() => ({ ui_locales: 'it' })`. Only `ui_locales`,
   * `login_hint`, `kc_idp_hint`, `acr_values` and `max_age` are taken; anything else is dropped.
   */
  authorizeParams?: () => Record<string, string>
  /** Test seams: the network and the page navigation. */
  fetch?: typeof fetch
  navigate?: (url: string) => void
}

export function sessionOptions(
  config: Pick<
    AppConfig,
    'keycloak' | 'iamUrl' | 'catalogApiUrl' | 'ssoTimeoutMs'
  >,
  overrides: Partial<SessionOptions> = {},
): SessionOptions {
  return {
    issuer: config.keycloak.issuer,
    clientId: config.keycloak.clientId,
    apiOrigins: [config.catalogApiUrl, config.iamUrl],
    ssoTimeout: config.ssoTimeoutMs,
    ...overrides,
  }
}

/** The bearer is matched against `URL.origin`, so what is configured is reduced to exactly that. */
export function normaliseOrigins(origins: readonly string[]): string[] {
  return origins.map((origin) => new URL(origin).origin)
}
