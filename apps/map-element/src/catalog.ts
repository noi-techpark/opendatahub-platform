import { createCatalogClient } from '@opendatahub/api'
import type { CatalogClient } from '@opendatahub/api'
import { liveKindOf } from '@opendatahub/catalog-ui'
import type {
  Category,
  Dataset,
  DatasetSummary,
  Distribution,
  DistributionSummary,
  Language,
  Tool,
} from '@opendatahub/catalog-ui'

/** `apiBase` is the catalog's origin and `/v1`; the generated client wants the origin. */
export function catalogClient(
  apiBase: string,
  fetcher: typeof fetch,
): CatalogClient {
  const origin = apiBase.replace(/\/v1\/?$/, '').replace(/\/$/, '')
  return createCatalogClient(
    { catalogApiUrl: origin },
    { fetch: (input, init) => fetcher(input, init) },
  )
}

export class CatalogError extends Error {
  constructor(readonly status: number) {
    super(`The catalog answered ${status}.`)
    this.name = 'CatalogError'
  }
}

function value<T>(result: { data?: T; response: Response }): T {
  if (result.data === undefined) throw new CatalogError(result.response.status)
  return result.data
}

const railPageSize = 50
/** Pages of the rail read at most: a map is not the place to browse a catalog of thousands. */
const railPages = 4

/** The geographic datasets the rail lists, by title: those with a map of their own, a page at a time. */
export async function loadRailDatasets(
  client: CatalogClient,
  query: { category: string; lang: Language },
  signal?: AbortSignal,
): Promise<DatasetSummary[]> {
  const items: DatasetSummary[] = []
  for (let pagenumber = 1; pagenumber <= railPages; pagenumber++) {
    const page = value(
      await client.GET('/v1/datasets', {
        params: {
          query: {
            geospatial: true,
            pagenumber,
            pagesize: railPageSize,
            sort: 'title',
            lang: query.lang,
            ...(query.category
              ? { category: [query.category as Category] }
              : {}),
          },
        },
        signal,
      }),
    )
    items.push(...page.items)
    if (pagenumber >= (page.totalPages ?? 0)) break
  }
  return items.filter((item) => item.preview)
}

export async function loadDataset(
  client: CatalogClient,
  id: string,
  signal?: AbortSignal,
): Promise<Dataset> {
  return value(
    await client.GET('/v1/datasets/{id}', {
      params: { path: { id } },
      signal,
    }),
  )
}

export async function loadDistribution(
  client: CatalogClient,
  id: string,
  signal?: AbortSignal,
): Promise<Distribution> {
  return value(
    await client.GET('/v1/distributions/{id}', {
      params: { path: { id } },
      signal,
    }),
  )
}

/** The tools only decorate the details: a failure is no tools, never an error on the map. */
export async function loadTools(
  client: CatalogClient,
  signal?: AbortSignal,
): Promise<Tool[]> {
  try {
    return value(await client.GET('/v1/tools', { signal })).items
  } catch {
    return []
  }
}

/** The realtime distributions of a dataset whose feed this map can read, judged from the summary alone. */
export function liveCandidates(summaries: DistributionSummary[]) {
  return summaries.filter(
    (item) =>
      item.nature === 'realtime' &&
      item.lifecycle !== 'retired' &&
      liveKindOf({
        standard: item.standard,
        mediaType: item.mediaType,
        nature: item.nature,
        accessURL: 'https://summary.invalid',
      }),
  )
}

/** A distribution id names its dataset before the first dot; a dataset id has none. */
export const isDistributionId = (id: string) => id.includes('.')

export const datasetIdOf = (id: string) => id.split('.')[0]!
