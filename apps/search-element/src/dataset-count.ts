import { createCatalogClient } from '@opendatahub/api'

export const defaultApiUrl = 'https://catalog.opendatahub.com'

/**
 * The catalog API the count is read from: the production one when the host names none, nothing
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

/** The number of datasets in the catalog, the request the home of discovery made; undefined when it fails. */
export async function fetchDatasetTotal(
  apiUrl: string,
  signal?: AbortSignal,
): Promise<number | undefined> {
  try {
    const client = createCatalogClient({ catalogApiUrl: apiUrl })
    const { data } = await client.GET('/v1/datasets', {
      params: { query: { pagesize: 1 } },
      ...(signal ? { signal } : {}),
    })
    return typeof data?.total === 'number' ? data.total : undefined
  } catch {
    return undefined
  }
}
