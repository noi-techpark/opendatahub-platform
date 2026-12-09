import type { ConfigIssue } from './errors.ts'
import { environments, type Environment } from './types.ts'

// Starts with a letter or digit so a value can never be `.` or `..` in a URL path.
const identifier = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const schemeAndSlashes = /^https?:\/\//i
const backslashOrSpace = /[\\\s]/
const dotSegment = /^(?:\.|%2e){1,2}$/i

export interface UrlRules {
  /** Whether the URL may carry a path (Keycloak under `/auth`); otherwise it is an origin. */
  allowPath?: boolean
  /** True outside the local environment, where every URL must be https. */
  requireHttps?: boolean
}

function hasControlCharacter(value: string): boolean {
  return [...value].some((char) => {
    const code = char.charCodeAt(0)
    return code < 0x20 || code === 0x7f
  })
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== ''
    ? value.trim()
    : undefined
}

function problemWithUrl(
  given: string,
  url: URL,
  rules: UrlRules,
): string | undefined {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return `"${given}" must be an http(s) URL`
  }
  if (
    !schemeAndSlashes.test(given) ||
    backslashOrSpace.test(given) ||
    hasControlCharacter(given)
  ) {
    return `"${given}" must be written as http(s)://host with no backslash or whitespace`
  }
  if (given.includes('?') || given.includes('#')) {
    return `"${given}" must not carry a query or a fragment`
  }
  const afterScheme = given.replace(schemeAndSlashes, '')
  const slash = afterScheme.indexOf('/')
  const authority = slash === -1 ? afterScheme : afterScheme.slice(0, slash)
  const path = slash === -1 ? '' : afterScheme.slice(slash)
  if (authority.includes('@')) {
    return `"${given}" must not carry credentials`
  }
  if (!rules.allowPath && path !== '' && path !== '/') {
    return `"${given}" must be an origin without a path`
  }
  if (path.split('/').some((segment) => dotSegment.test(segment))) {
    return `"${given}" must not contain "." or ".." path segments`
  }
  if (rules.requireHttps && url.protocol !== 'https:') {
    return `"${given}" must be an https URL outside the local environment`
  }
  return undefined
}

/** The normalised origin, plus the path without trailing slashes where a path is allowed. */
export function urlField(
  value: unknown,
  key: string,
  issues: ConfigIssue[],
  rules: UrlRules = {},
): string {
  const given = text(value)
  if (given === undefined) {
    issues.push({ key, problem: 'missing' })
    return ''
  }
  let url: URL
  try {
    url = new URL(given)
  } catch {
    issues.push({ key, problem: `"${given}" is not an absolute URL` })
    return ''
  }
  const problem = problemWithUrl(given, url, rules)
  if (problem) {
    issues.push({ key, problem })
    return ''
  }
  const path = rules.allowPath ? url.pathname.replace(/\/+$/, '') : ''
  return `${url.origin}${path}`
}

export function nameField(
  value: unknown,
  key: string,
  issues: ConfigIssue[],
): string {
  const given = text(value)
  if (given === undefined) {
    issues.push({ key, problem: 'missing' })
    return ''
  }
  if (!identifier.test(given)) {
    issues.push({
      key,
      problem: `"${given}" is not a valid name (letters, digits, ".", "_" and "-", starting with a letter or digit)`,
    })
    return ''
  }
  return given
}

export function environmentField(
  value: unknown,
  issues: ConfigIssue[],
): Environment | undefined {
  const given = text(value)
  if (given === undefined) {
    issues.push({ key: 'environment', problem: 'missing' })
    return undefined
  }
  const known = environments.find((candidate) => candidate === given)
  if (!known) {
    issues.push({
      key: 'environment',
      problem: `"${given}" is not one of ${environments.join(', ')}`,
    })
  }
  return known
}

export const defaultDocsUrl = 'https://docs.opendatahub.com'
export const defaultHelpEmail = 'help@opendatahub.com'
export const defaultSsoTimeoutMs = 4_000

const minSsoTimeoutMs = 500
const maxSsoTimeoutMs = 30_000

/** How long each wait of the single sign-on check takes at most; absent means the default. */
export function ssoTimeoutField(value: unknown, issues: ConfigIssue[]): number {
  const given = typeof value === 'number' ? String(value) : text(value)
  if (given === undefined) return defaultSsoTimeoutMs
  const milliseconds = /^\d+$/.test(given) ? Number(given) : Number.NaN
  if (
    !Number.isInteger(milliseconds) ||
    milliseconds < minSsoTimeoutMs ||
    milliseconds > maxSsoTimeoutMs
  ) {
    issues.push({
      key: 'ssoTimeoutMs',
      problem: `"${given}" must be a whole number of milliseconds from ${minSsoTimeoutMs} to ${maxSsoTimeoutMs}`,
    })
    return defaultSsoTimeoutMs
  }
  return milliseconds
}

/** An optional URL: absent means the default, a given one is checked like any other. */
export function optionalUrlField(
  value: unknown,
  key: string,
  issues: ConfigIssue[],
  fallback: string,
  rules: UrlRules = {},
): string {
  if (text(value) === undefined) return fallback
  return urlField(value, key, issues, rules)
}

// The local part is plain letters, digits and `._+-`: nothing that could smuggle a second recipient
// or a header into a mailto link.
const emailAddress = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/

/** An optional mail address: absent means the default. */
export function optionalEmailField(
  value: unknown,
  key: string,
  issues: ConfigIssue[],
  fallback: string,
): string {
  const given = text(value)
  if (given === undefined) return fallback
  if (!emailAddress.test(given)) {
    issues.push({ key, problem: `"${given}" is not a mail address` })
    return ''
  }
  return given
}

/** An optional link template with `{traceId}`; the placeholders are replaced by the app. */
export function traceTemplateField(
  value: unknown,
  issues: ConfigIssue[],
  rules: Pick<UrlRules, 'requireHttps'>,
): string | undefined {
  const given = text(value)
  if (given === undefined) return undefined
  const problem = traceTemplateProblem(given, rules)
  if (problem) {
    issues.push({ key: 'traceUrlTemplate', problem })
    return undefined
  }
  return given
}

function traceTemplateProblem(
  given: string,
  rules: Pick<UrlRules, 'requireHttps'>,
): string | undefined {
  if (!given.includes('{traceId}')) {
    return `"${given}" must contain {traceId}`
  }
  if (backslashOrSpace.test(given) || hasControlCharacter(given)) {
    return `"${given}" must not contain a backslash, whitespace or control characters`
  }
  const filled = given.replaceAll('{traceId}', 'x').replaceAll('{spanId}', 'y')
  if (/[{}]/.test(filled)) {
    return `"${given}" may only use the placeholders {traceId} and {spanId}`
  }
  let url: URL
  try {
    url = new URL(filled)
  } catch {
    return `"${given}" is not a valid URL`
  }
  const scheme = rules.requireHttps ? 'https:' : null
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return `"${given}" must be an http(s) URL`
  }
  if (scheme && url.protocol !== scheme) {
    return `"${given}" must be an https URL`
  }
  return undefined
}

const sha384 = /^sha384-[A-Za-z0-9+/]{64}$/

/** A Subresource Integrity hash of one file: SHA-384 in base64, which is what the console pins. */
export function integrityField(
  value: unknown,
  key: string,
  issues: ConfigIssue[],
): string {
  const given = text(value)
  if (given === undefined) {
    issues.push({ key, problem: 'missing' })
    return ''
  }
  if (!sha384.test(given)) {
    issues.push({
      key,
      problem: `"${given}" is not a SHA-384 integrity hash (sha384- and 64 base64 characters)`,
    })
    return ''
  }
  return given
}

const hostname =
  /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/

/**
 * The domain of the shared cookies: a host name without scheme, port or leading dot, that every
 * given app URL is on or under. Absent means host-only cookies.
 */
export function cookieDomainField(
  value: unknown,
  issues: ConfigIssue[],
  appHosts: readonly string[],
): string | undefined {
  const given = text(value)
  if (given === undefined) return undefined
  const domain = given.toLowerCase()
  if (!hostname.test(domain)) {
    issues.push({
      key: 'cookieDomain',
      problem: `"${given}" must be a domain such as opendatahub.com, with no scheme, port or leading dot`,
    })
    return undefined
  }
  const outside = appHosts.filter(
    (host) => host !== '' && host !== domain && !host.endsWith(`.${domain}`),
  )
  if (outside.length > 0) {
    issues.push({
      key: 'cookieDomain',
      problem: `"${given}" must contain every app host, but ${outside.join(', ')} ${outside.length === 1 ? 'is' : 'are'} outside it`,
    })
    return undefined
  }
  return domain
}

/** One of `allowed`, or `fallback` when the value is absent. */
export function choiceField<T extends string>(
  value: unknown,
  key: string,
  allowed: readonly T[],
  fallback: T,
  issues: ConfigIssue[],
): T {
  const given = text(value)
  if (given === undefined) return fallback
  const known = allowed.find((candidate) => candidate === given)
  if (!known) {
    issues.push({
      key,
      problem: `"${given}" is not one of ${allowed.join(', ')}`,
    })
    return fallback
  }
  return known
}

/** A deployment switch written `off` or `on`; off when absent. */
export function switchField(
  value: unknown,
  key: string,
  issues: ConfigIssue[],
): boolean {
  return choiceField(value, key, ['off', 'on'] as const, 'off', issues) === 'on'
}
