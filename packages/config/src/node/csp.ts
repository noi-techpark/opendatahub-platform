import type { AppConfig } from '../runtime/schema/index.ts'

// What a validated origin looks like: scheme, host and an optional port. Anything else could end
// the quoted header value or a directive of the policy, so it stops the container instead.
const origin = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/

function originOf(url: string): string {
  const parsed = new URL(url)
  if (parsed.username || parsed.password) {
    throw new Error(
      `Cannot put ${JSON.stringify(url)} into a Content-Security-Policy: it carries credentials.`,
    )
  }
  const value = parsed.origin
  if (!origin.test(value)) {
    throw new Error(
      `Cannot put ${JSON.stringify(value)} into a Content-Security-Policy.`,
    )
  }
  return value
}

// `https://*.opendatahub.com` names every subdomain; the wildcard is taken out for the parsing and
// put back, so what is left is validated like any origin.
function wildcardOriginOf(url: string): string {
  const wildcard = /^(https?:\/\/)\*\./.exec(url)
  if (!wildcard) return originOf(url)
  const origin = originOf(url.replace('*.', ''))
  // `*.com` would name every site under a public suffix; a wildcard needs a domain of its own.
  const host = new URL(origin).hostname
  if (host.split('.').length < 2) {
    throw new Error(
      `Cannot put ${JSON.stringify(url)} into a Content-Security-Policy: a wildcard needs a domain, such as *.example.com.`,
    )
  }
  return origin.replace('://', '://*.')
}

export interface CspOptions {
  /** Origins the page may load images from, such as `https://*.opendatahub.com` for tool icons. */
  imgUrls?: string[]
}

/**
 * The Content-Security-Policy of an app: its own files only, and the APIs, Keycloak and IAM it
 * talks to. The values come from the validated config, so one image serves every environment.
 * An app that shows images from other hosts names them in `imgUrls`.
 */
export function contentSecurityPolicy(
  config: Pick<AppConfig, 'catalogApiUrl' | 'iamUrl' | 'keycloak'>,
  options: CspOptions = {},
): string {
  const imgOrigins = [...new Set((options.imgUrls ?? []).map(wildcardOriginOf))]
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
    `img-src 'self' data:${imgOrigins.length > 0 ? ` ${imgOrigins.join(' ')}` : ''}`,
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
  options: CspOptions = {},
): string {
  return `add_header Content-Security-Policy "${contentSecurityPolicy(config, options)}" always;\n`
}
