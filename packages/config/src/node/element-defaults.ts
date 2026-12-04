/**
 * The addresses a webcomponent falls back to when its page sets none, baked in at build time. They
 * differ per environment, so each build names them in its environment and none is assumed.
 */
export type ElementDefaults<K extends string> = Record<K, string>

function httpOrigin(value: string | undefined): string | undefined {
  try {
    const url = new URL(value ?? '')
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    return `${url.origin}${url.pathname}`.replace(/\/$/, '')
  } catch {
    return undefined
  }
}

/**
 * Reads each default from the variable `variables` names for it, without a trailing slash; throws
 * naming every variable that is unset or not an http(s) URL.
 */
export function elementDefaultsFromEnv<K extends string>(
  env: Record<string, string | undefined>,
  variables: Record<K, string>,
): ElementDefaults<K> {
  const entries = (Object.entries(variables) as [K, string][]).map(
    ([key, variable]) => [key, variable, httpOrigin(env[variable])] as const,
  )
  const invalid = entries.filter(([, , url]) => !url).map(([, name]) => name)
  if (invalid.length) {
    throw new Error(
      `${invalid.join(' and ')} must be set to the http(s) URL of this environment`,
    )
  }
  return Object.fromEntries(
    entries.map(([key, , url]) => [key, url]),
  ) as ElementDefaults<K>
}
