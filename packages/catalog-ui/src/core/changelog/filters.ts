import {
  defineUrlSchema,
  int,
  list,
  oneOf,
  serialize,
  type Codec,
} from 'opendatahub-vue-design/url-state'
import type { CatalogPaths } from '@opendatahub/api'
import type { ChangelogKind, ChangelogSeverity } from '../types.ts'
import { changelogKinds, changelogSeverities } from './entry.ts'
import { parseSubjectKey } from './subjects.ts'

/** What a feed or the changelog page is narrowed to; an empty list does not narrow. */
export interface ChangelogFilters {
  /** `type:id` keys; a dataset also takes in its distributions. */
  subjects: string[]
  kinds: ChangelogKind[]
  severities: ChangelogSeverity[]
}

export const noChangelogFilters = (): ChangelogFilters => ({
  subjects: [],
  kinds: [],
  severities: [],
})

/** The catalog takes at most this many `subject` values in one request. */
export const maxChangelogSubjects = 50

export type ChangelogQuery = NonNullable<
  CatalogPaths['/v1/changelog']['get']['parameters']['query']
>

/** The query of `GET /v1/changelog` for these filters and page; unknown subject keys are dropped. */
export function changelogQuery(
  filters: ChangelogFilters,
  page: { number: number; size: number },
): ChangelogQuery {
  const subjects = filters.subjects
    .filter((key) => parseSubjectKey(key) !== undefined)
    .slice(0, maxChangelogSubjects)
  return {
    ...(subjects.length ? { subject: subjects } : {}),
    ...(filters.kinds.length ? { kind: filters.kinds } : {}),
    ...(filters.severities.length ? { severity: filters.severities } : {}),
    pagenumber: page.number,
    pagesize: page.size,
  }
}

/** One `type:id` key; a key of no known type is invalid and dropped from the list. */
const subjectKeyCodec: Codec<string | undefined> = {
  default: undefined,
  history: 'push',
  parse: ([value]) =>
    value !== undefined && value.length <= 300 && parseSubjectKey(value)
      ? value
      : undefined,
  format: (value) => (value === undefined ? [] : [value]),
}

/**
 * The address of discovery's changelog (`/changelog`): its filters and page. Declared here, not in
 * discovery, because the console widget and the changelog element link to it with their filters.
 */
export const changelogUrl = defineUrlSchema({
  subject: list(subjectKeyCodec, {
    style: 'repeat',
    max: maxChangelogSubjects,
  }),
  kind: list(oneOf(changelogKinds), { style: 'repeat' }),
  severity: list(oneOf(changelogSeverities), { style: 'repeat' }),
  page: int({ min: 1, default: 1 }),
})

/** The path and query of discovery's changelog narrowed to these filters, relative to discovery's root. */
export function changelogListPath(filters: Partial<ChangelogFilters> = {}) {
  const query = serialize(
    changelogUrl.write({
      subject: filters.subjects ?? [],
      kind: filters.kinds ?? [],
      severity: filters.severities ?? [],
    }),
  )
  return query ? `/changelog?${query}` : '/changelog'
}

/** The page of one entry in discovery, relative to discovery's root. */
export const changelogEntryPath = (id: string) =>
  `/changelog/${encodeURIComponent(id)}`
