export const defaultDiscoveryUrl = 'https://discovery.opendatahub.com'

/**
 * The origin and path of discovery the element sends visitors to. An attribute that is not an
 * http(s) URL, such as a `javascript:` one, falls back to the default.
 */
export function resolveDiscoveryUrl(value: string | null | undefined) {
  try {
    const url = new URL(value || defaultDiscoveryUrl)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return defaultDiscoveryUrl
    }
    return `${url.origin}${url.pathname}`.replace(/\/$/, '')
  } catch {
    return defaultDiscoveryUrl
  }
}

/** The search page of discovery, at its root, for a text; `q` is the parameter it reads. */
export function searchUrl(discovery: string, search: { q?: string }) {
  const url = new URL(`${resolveDiscoveryUrl(discovery)}/`)
  const q = search.q?.trim()
  if (q) url.searchParams.set('q', q)
  return url.href
}
