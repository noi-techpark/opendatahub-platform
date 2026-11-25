import type { Category } from '@opendatahub/catalog-ui'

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

/** The search page of discovery for a text and a category, which are the parameters it reads. */
export function searchUrl(
  discovery: string,
  search: { q?: string; category?: Category },
) {
  const url = new URL(`${resolveDiscoveryUrl(discovery)}/datasets`)
  const q = search.q?.trim()
  if (q) url.searchParams.set('q', q)
  if (search.category) url.searchParams.set('category', search.category)
  return url.href
}
