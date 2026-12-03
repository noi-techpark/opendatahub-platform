import {
  defineUrlSchema,
  int,
  list,
  oneOf,
  text,
  type Codec,
} from 'opendatahub-vue-design/url-state'
import {
  lifecycleValues,
  natureValues,
  standardNameValues,
} from '@opendatahub/api'
import {
  datasetAccessValues,
  datasetPageSizes,
  datasetSorts,
} from '@opendatahub/catalog-ui'

const facet = <const V extends string>(values: readonly V[]) =>
  list(oneOf(values), { style: 'repeat' })

const pageSizes: readonly number[] = datasetPageSizes

/** One of the sizes a table of datasets offers; any other number is invalid. */
export function datasetPageSize(): Codec<number> {
  const base = int({ default: datasetPageSizes[0] })
  return {
    ...base,
    parse(values) {
      const value = base.parse(values)
      return value !== undefined && pageSizes.includes(value)
        ? value
        : undefined
    },
  }
}

/**
 * URL schema of /collections/:id: the search, filters, order and page of the table of datasets.
 * `provider` holds provider keys (a registered provider's id, a free-text provider's name), `license` licenses as written (`none` for a provider without one)
 * and `media` one media type; `access` is the quick choice between open datasets and those on
 * request, absent for all. The map tab has `mapUrl`.
 */
export const collectionUrl = defineUrlSchema({
  q: text({ maxLength: 200 }),
  access: oneOf(datasetAccessValues, { history: 'push' }),
  standard: facet(standardNameValues),
  media: text({ maxLength: 120, history: 'push' }),
  nature: facet(natureValues),
  lifecycle: facet(lifecycleValues),
  provider: list(text({ maxLength: 200 }), { style: 'repeat' }),
  license: list(text({ maxLength: 200 }), { style: 'repeat' }),
  sort: oneOf(datasetSorts, { default: 'title' }),
  page: int({ min: 1, default: 1 }),
  pagesize: datasetPageSize(),
})
