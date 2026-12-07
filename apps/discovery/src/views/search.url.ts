import {
  bbox,
  defineUrlSchema,
  int,
  list,
  oneOf,
  shape,
  text,
  triState,
  type Codec,
  type UrlStateOf,
} from 'opendatahub-vue-design/url-state'
import {
  categoryValues,
  collectionAccessValues,
  collectionLifecycleValues,
  natureValues,
  searchSortValues,
  standardNameValues,
} from '@opendatahub/api'
import { isCoverageDate } from '@opendatahub/catalog-ui'

/** An ISO 8601 date of year, month or day precision; a date that does not exist is invalid. */
function coverageDate(): Codec<string> {
  const base = text({ maxLength: 10, history: 'push' })
  return {
    ...base,
    parse(values) {
      const value = base.parse(values)
      return value === undefined || value === '' || isCoverageDate(value)
        ? value
        : undefined
    },
  }
}

const facet = (values: readonly string[]) =>
  list(oneOf(values), { style: 'repeat' })

/** URL schema of /: the search, its filters and the page of results. */
export const searchUrl = defineUrlSchema({
  // Written when a search is submitted, which pushes; the draft in the box is not state.
  q: text(),
  category: facet(categoryValues),
  standard: facet(standardNameValues),
  nature: facet(natureValues),
  lifecycle: facet(collectionLifecycleValues),
  // Any licence the catalog lists, so no fixed set.
  license: list(text({ maxLength: 120 }), { style: 'repeat' }),
  access: facet(collectionAccessValues),
  geospatial: triState(),
  from: coverageDate(),
  to: coverageDate(),
  // Absent is the order the page derives: relevance for a text or an area, the title otherwise.
  sort: oneOf(searchSortValues),
  page: int({ min: 1, default: 1 }),
  shape: shape(),
  bbox: bbox({ history: 'push' }),
})

export type SearchUrlState = UrlStateOf<typeof searchUrl.fields>
