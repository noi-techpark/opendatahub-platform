import {
  changelogKinds,
  changelogSeverities,
  maxChangelogSubjects,
  parseSubjectKey,
  type ChangelogFilters,
  type ChangelogKind,
  type ChangelogSeverity,
} from '@opendatahub/catalog-ui'
import { defaultLocale, matchLocale, type Locale } from '@opendatahub/i18n'

/** The attributes of `<opendatahub-changelog>`, as Vue hands them to the element. */
export interface ChangelogAttributes {
  subjects?: string
  kinds?: string
  severity?: string
  lang?: string
  limit?: string
  apiOrigin?: string
}

export const defaultLimit = 5
export const maxLimit = 20

const words = (value: string | undefined) => [
  ...new Set((value ?? '').split(/\s+/).filter(Boolean)),
]

const among =
  <T extends string>(values: readonly T[]) =>
  (value: string): value is T =>
    (values as readonly string[]).includes(value)

/** The filters the attributes name; a value the catalog does not know is left out, never sent. */
export function filtersOf(attributes: ChangelogAttributes): ChangelogFilters {
  return {
    subjects: words(attributes.subjects)
      .filter((key) => parseSubjectKey(key) !== undefined)
      .slice(0, maxChangelogSubjects),
    kinds: words(attributes.kinds).filter(among<ChangelogKind>(changelogKinds)),
    severities: words(attributes.severity).filter(
      among<ChangelogSeverity>(changelogSeverities),
    ),
  }
}

/** A whole number from 1 to 20; anything else is the default. */
export function limitOf(value: string | undefined) {
  const limit = Number(value)
  return Number.isInteger(limit) && limit >= 1 && limit <= maxLimit
    ? limit
    : defaultLimit
}

/** The element's own `lang`, else the page's, else English. */
export function languageOf(
  own: string | undefined,
  page: string | null | undefined,
): Locale {
  for (const tag of [own, page]) {
    const locale = tag ? matchLocale(tag) : null
    if (locale) return locale
  }
  return defaultLocale
}

/** An http(s) origin the page names, else the catalog of the build's environment. */
export function apiUrlOf(value: string | undefined, fallback: string) {
  try {
    const url = new URL(value ?? '')
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin
  } catch {
    // Not a URL: the build's catalog is used.
  }
  return fallback
}
