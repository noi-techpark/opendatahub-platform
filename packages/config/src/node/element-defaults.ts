/**
 * The environments a webcomponent is built for. Each element declares its addresses for every one of
 * them, and a build names which one it is, so no address is assumed and none comes from elsewhere.
 */
export const elementEnvironments = ['local', 'test', 'prod'] as const
export type ElementEnvironment = (typeof elementEnvironments)[number]

/** The variable a build names its environment in (the process environment or `.env.local`). */
export const elementEnvironmentVariable = 'ELEMENT_ENVIRONMENT'

export type ElementDefaults<K extends string> = Record<K, string>

function httpOrigin(value: string): string | undefined {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    return `${url.origin}${url.pathname}`.replace(/\/$/, '')
  } catch {
    return undefined
  }
}

function isEnvironment(value: string | undefined): value is ElementEnvironment {
  return (elementEnvironments as readonly string[]).includes(value ?? '')
}

/**
 * Picks the addresses of the environment `env` names, each without a trailing slash; throws when the
 * environment is unset or unknown, or when one of its addresses is not an http(s) URL.
 */
export function elementDefaultsFor<K extends string>(
  env: Record<string, string | undefined>,
  defaults: Record<ElementEnvironment, ElementDefaults<K>>,
): ElementDefaults<K> {
  const environment = env[elementEnvironmentVariable]
  if (!isEnvironment(environment)) {
    throw new Error(
      `${elementEnvironmentVariable} must be one of ${elementEnvironments.join(', ')}`,
    )
  }
  const entries = (Object.entries(defaults[environment]) as [K, string][]).map(
    ([key, value]) => [key, httpOrigin(value)] as const,
  )
  const invalid = entries.filter(([, url]) => !url).map(([key]) => key)
  if (invalid.length) {
    throw new Error(
      `${invalid.join(' and ')} of ${environment} must be an http(s) URL`,
    )
  }
  return Object.fromEntries(entries) as ElementDefaults<K>
}
