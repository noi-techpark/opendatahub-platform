import type { CatalogClient } from '@opendatahub/api'
import { result } from '../errors.ts'
import type { ChangelogList } from '../types.ts'
import { changelogQuery, type ChangelogFilters } from './filters.ts'

/** One page of the published entries for these filters, newest first, with the facet counts. */
export async function readChangelog(
  client: CatalogClient,
  filters: ChangelogFilters,
  page: { number: number; size: number },
  signal?: AbortSignal,
): Promise<ChangelogList> {
  return result(
    await client.GET('/v1/changelog', {
      params: { query: changelogQuery(filters, page) },
      signal,
    }),
  )
}
