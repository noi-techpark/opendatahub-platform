import { changelogSubjectTypeValues } from '@opendatahub/api'
import { labelIn } from '../text.ts'
import type {
  ChangelogSubject,
  ChangelogSubjectInput,
  ChangelogSubjectType,
  Language,
} from '../types.ts'

/** The subject types in the order the contract lists them, which is the order pickers offer them. */
export const changelogSubjectTypes = changelogSubjectTypeValues

/**
 * How the catalog's `subject` filter names a record: `type:id`. The id may itself hold colons, so
 * only the first one separates.
 */
export const subjectKey = (
  subject: Pick<ChangelogSubjectInput, 'type' | 'id'>,
) => `${subject.type}:${subject.id}`

export function isSubjectType(value: string): value is ChangelogSubjectType {
  return (changelogSubjectTypes as readonly string[]).includes(value)
}

/** The type and id a `type:id` key names, or undefined for a key of no known type or without an id. */
export function parseSubjectKey(
  key: string,
): Pick<ChangelogSubjectInput, 'type' | 'id'> | undefined {
  const colon = key.indexOf(':')
  if (colon < 0) return undefined
  const type = key.slice(0, colon)
  const id = key.slice(colon + 1)
  return isSubjectType(type) && id ? { type, id } : undefined
}

/**
 * What to call a subject: its current name in the language, or its id once the record is gone (the
 * catalog then sends no name).
 */
export const subjectName = (subject: ChangelogSubject, lang: Language) =>
  labelIn(subject.name, lang) ?? subject.id

/**
 * The page of a subject in discovery, relative to discovery's root. A data service and a tool have
 * none: a data service links to its documentation (`url`), a tool is named without a link.
 */
export function subjectPath(
  subject: Pick<ChangelogSubject, 'type' | 'id'>,
): string | undefined {
  const id = encodeURIComponent(subject.id)
  if (subject.type === 'dataset') return `/datasets/${id}`
  if (subject.type === 'distribution') return `/distributions/${id}`
  if (subject.type === 'provider') return `/providers/${id}`
  return undefined
}

/** Whether a subject still names a record: the catalog leaves the name out once it is deleted. */
export const subjectExists = (subject: ChangelogSubject) =>
  subject.name !== undefined

/** The subjects that carry field changes, in the entry's order. */
export const subjectsWithFields = (subjects: readonly ChangelogSubject[]) =>
  subjects.filter((subject) => subject.fields !== undefined)
