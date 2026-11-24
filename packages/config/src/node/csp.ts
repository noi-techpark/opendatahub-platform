import type { AppConfig } from '../runtime/schema/index.ts'

// What a validated origin looks like: scheme, host and an optional port. Anything else could end
// the quoted header value or a directive of the policy, so it stops the container instead.
const origin = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/

function originOf(url: string): string {
  const value = new URL(url).origin
  if (!origin.test(value)) {
    throw new Error(
      `Cannot put ${JSON.stringify(value)} into a Content-Security-Policy.`,
    )
  }
  return value
}

/**
 * The Content-Security-Policy of an app: its own files only, and the APIs, Keycloak and IAM it
 * talks to. The values come from the validated config, so one image serves every environment.
 */
export function contentSecurityPolicy(
  config: Pick<AppConfig, 'catalogApiUrl' | 'iamUrl' | 'keycloak'>,
): string {
  const keycloak = originOf(config.keycloak.url)
  const connect = [
    ...new Set([
      "'self'",
      originOf(config.iamUrl),
      keycloak,
      originOf(config.catalogApiUrl),
    ]),
  ]
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    `connect-src ${connect.join(' ')}`,
    "img-src 'self' data:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' ${keycloak}`,
    "frame-ancestors 'none'",
  ].join('; ')
}

/** An nginx include that adds the policy to every response of the location that includes it. */
export function cspInclude(
  config: Pick<AppConfig, 'catalogApiUrl' | 'iamUrl' | 'keycloak'>,
): string {
  return `add_header Content-Security-Policy "${contentSecurityPolicy(config)}" always;\n`
}
