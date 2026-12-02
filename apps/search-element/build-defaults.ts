/**
 * The catalog API and discovery the element falls back to when the page sets no `api-url` or
 * `discovery-url`. They differ per environment, so each build names them and none is assumed.
 */
export interface BuildDefaults {
  apiUrl: string
  discoveryUrl: string
}

export const buildDefaultVariables = {
  apiUrl: 'SEARCH_ELEMENT_DEFAULT_API_URL',
  discoveryUrl: 'SEARCH_ELEMENT_DEFAULT_DISCOVERY_URL',
} as const satisfies Record<keyof BuildDefaults, string>

function httpOrigin(value: string | undefined): string | undefined {
  try {
    const url = new URL(value ?? '')
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    return `${url.origin}${url.pathname}`.replace(/\/$/, '')
  } catch {
    return undefined
  }
}

/** Reads the defaults from the environment; throws naming every variable that is unset or not an http(s) URL. */
export function buildDefaultsFromEnv(
  env: Record<string, string | undefined>,
): BuildDefaults {
  const apiUrl = httpOrigin(env[buildDefaultVariables.apiUrl])
  const discoveryUrl = httpOrigin(env[buildDefaultVariables.discoveryUrl])
  const invalid = [
    ...(apiUrl ? [] : [buildDefaultVariables.apiUrl]),
    ...(discoveryUrl ? [] : [buildDefaultVariables.discoveryUrl]),
  ]
  if (!apiUrl || !discoveryUrl) {
    throw new Error(
      `${invalid.join(' and ')} must be set to the http(s) URL of this environment`,
    )
  }
  return { apiUrl, discoveryUrl }
}
