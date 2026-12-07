import { createCatalogClient } from '@opendatahub/api'

export const defaultApiUrl = __SEARCH_DEFAULT_API_URL__

/**
 * The catalog API the count is read from: the build's default when the host names none, nothing
 * when the attribute is not an http(s) URL, so no request goes to a `javascript:` or other scheme.
 */
export function resolveApiUrl(
  value: string | null | undefined,
): string | undefined {
  try {
    const url = new URL(value || defaultApiUrl)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    return `${url.origin}${url.pathname}`.replace(/\/$/, '')
  } catch {
    return undefined
  }
}

export type CatalogTotals = { collections: number; datasets: number }

/**
 * The numbers of collections and datasets in the catalog, each read as the total of a one-item
 * page; undefined when either request fails, so the text never states half a count.
 */
export async function fetchCatalogTotals(
  apiUrl: string,
  signal?: AbortSignal,
): Promise<CatalogTotals | undefined> {
  try {
    const client = createCatalogClient({ catalogApiUrl: apiUrl })
    const options = {
      params: { query: { pagesize: 1 } },
      ...(signal ? { signal } : {}),
    }
    const [collections, datasets] = await Promise.all([
      client.GET('/v1/collections', options),
      client.GET('/v1/datasets', options),
    ])
    const a = collections.data?.total
    const b = datasets.data?.total
    return typeof a === 'number' && typeof b === 'number'
      ? { collections: a, datasets: b }
      : undefined
  } catch {
    return undefined
  }
}
