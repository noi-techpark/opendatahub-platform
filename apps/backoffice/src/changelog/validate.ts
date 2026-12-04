import { sanitizeProfile } from '@opendatahub/catalog-ui'
import { languageValues } from '../api/catalog.ts'
import type { Errors, FormError } from '../catalog/forms.ts'
import {
  fieldChanges,
  fieldLines,
  operationExample,
  takesFields,
  takesOperation,
  type ChangelogDraft,
  type SubjectDraft,
} from './forms.ts'

const area = 'backoffice.changelog.validation'

/** The limits of `ChangelogEntryInput` in the catalog contract. */
export const limits = {
  title: 200,
  body: 20_000,
  subjects: 20,
  fieldNames: 100,
  fieldName: 200,
}

const operationPattern = /^(GET|POST|PUT|PATCH|DELETE) \/\S{0,500}$/

function textErrors(draft: ChangelogDraft, errors: Errors) {
  if (!draft.title.en.trim())
    errors['title.en'] = { key: 'backoffice.catalog.validation.englishTitle' }
  const bodyWritten = languageValues.some((lang) => draft.body[lang].trim())
  if (bodyWritten && !draft.body.en.trim())
    errors['body.en'] = { key: `${area}.englishBody` }
  for (const lang of languageValues) {
    if (draft.title[lang].trim().length > limits.title)
      errors[`title.${lang}`] = maxLength(limits.title)
    const body = draft.body[lang].trim()
    if (body.length > limits.body)
      errors[`body.${lang}`] = maxLength(limits.body)
    else if (body && sanitizeProfile(body).refused.length)
      errors[`body.${lang}`] = { key: `${area}.bodyRefused` }
  }
}

const maxLength = (max: number): FormError => ({
  key: 'backoffice.catalog.validation.maxLength',
  values: { max },
})

function timeErrors(draft: ChangelogDraft, errors: Errors) {
  if (draft.kind !== 'maintenance' || !draft.effectiveUntil) return
  if (!draft.effectiveAt) errors.effectiveAt = { key: `${area}.windowStart` }
  else if (new Date(draft.effectiveUntil) <= new Date(draft.effectiveAt))
    errors.effectiveUntil = { key: `${area}.windowOrder` }
}

function subjectErrors(subject: SubjectDraft, prefix: string, errors: Errors) {
  if (!subject.id) errors[`${prefix}.id`] = { key: `${area}.subjectUnknown` }
  const operation = subject.operation.trim()
  if (
    takesOperation(subject.type) &&
    operation &&
    !operationPattern.test(operation)
  )
    errors[`${prefix}.operation`] = {
      key: `${area}.operation`,
      values: { example: operationExample },
    }
  if (!takesFields(subject.type)) return
  for (const change of fieldChanges) {
    const names = fieldLines(subject[change])
    if (names.length > limits.fieldNames)
      errors[`${prefix}.${change}`] = {
        key: `${area}.tooManyFields`,
        values: { max: limits.fieldNames },
      }
    else if (names.some((name) => name.length > limits.fieldName))
      errors[`${prefix}.${change}`] = maxLength(limits.fieldName)
  }
}

/** What the catalog would refuse, checked before the write; it checks again, and the ids against its registry. */
export function validateChangelog(draft: ChangelogDraft): Errors {
  const errors: Errors = {}
  textErrors(draft, errors)
  timeErrors(draft, errors)
  if (draft.subjects.length > limits.subjects)
    errors.subjects = {
      key: `${area}.tooManySubjects`,
      values: { max: limits.subjects },
    }
  const seen = new Set<string>()
  draft.subjects.forEach((subject, index) => {
    const prefix = `subjects.${index}`
    subjectErrors(subject, prefix, errors)
    const operation = takesOperation(subject.type)
      ? subject.operation.trim()
      : ''
    const key = `${subject.type}:${subject.id} ${operation}`
    if (subject.id && seen.has(key))
      errors[`${prefix}.id`] = { key: `${area}.subjectDuplicate` }
    seen.add(key)
  })
  return errors
}
