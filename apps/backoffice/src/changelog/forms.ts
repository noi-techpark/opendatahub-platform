import type { ShownEntry, SubjectOption } from '@opendatahub/catalog-ui'
import { languageValues } from '../api/catalog.ts'
import type {
  ChangelogEntryAdmin,
  ChangelogEntryInput,
  ChangelogKind,
  ChangelogSeverity,
  ChangelogSubject,
  ChangelogSubjectInput,
  ChangelogSubjectType,
  Language,
} from '../api/types.ts'
import { uuidv7 } from './uuid.ts'

export const fieldChanges = ['added', 'deprecated', 'removed'] as const
export type FieldChange = (typeof fieldChanges)[number]

export interface SubjectDraft {
  /** Tells the rows apart while they are added, removed and reordered; never sent. */
  key: string
  type: ChangelogSubjectType
  /** The registered id; empty until the text names a record of the type. */
  id: string
  /** What the person typed or picked: a name or an id. */
  text: string
  operation: string
  added: string
  deprecated: string
  removed: string
}

/** Times are ISO strings, empty when unset, so the draft compares and copies as JSON. */
export interface ChangelogDraft {
  id: string
  kind: ChangelogKind
  severity: ChangelogSeverity
  publishedAt: string
  effectiveAt: string
  effectiveUntil: string
  title: Record<Language, string>
  body: Record<Language, string>
  subjects: SubjectDraft[]
}

/** How an operation is written, shown as the placeholder of the field and in its error. */
export const operationExample = 'GET /v2/flat/{stationType}'

/** Only these subject types take an operation, and these field changes. */
export const takesOperation = (type: ChangelogSubjectType) =>
  type === 'data-service'
export const takesFields = (type: ChangelogSubjectType) =>
  type === 'data-service' || type === 'distribution'

const perLanguage = (text?: Partial<Record<Language, string>>) =>
  Object.fromEntries(
    languageValues.map((lang) => [lang, text?.[lang] ?? '']),
  ) as Record<Language, string>

export function blankSubject(
  type: ChangelogSubjectType = 'dataset',
): SubjectDraft {
  return {
    key: uuidv7(),
    type,
    id: '',
    text: '',
    operation: '',
    added: '',
    deprecated: '',
    removed: '',
  }
}

function subjectDraft(subject: ChangelogSubject, lang: Language): SubjectDraft {
  return {
    key: uuidv7(),
    type: subject.type,
    id: subject.id,
    text: subject.name?.[lang] ?? subject.name?.en ?? subject.id,
    operation: subject.operation ?? '',
    added: (subject.fields?.added ?? []).join('\n'),
    deprecated: (subject.fields?.deprecated ?? []).join('\n'),
    removed: (subject.fields?.removed ?? []).join('\n'),
  }
}

/**
 * A new entry gets its UUIDv7 here, once, so a retried save writes the same entry. Subjects are
 * named in `lang`, the language of the editor.
 */
export function changelogDraft(
  entry: ChangelogEntryAdmin | undefined,
  lang: Language,
): ChangelogDraft {
  return {
    id: entry?.id ?? uuidv7(),
    kind: entry?.kind ?? 'change',
    severity: entry?.severity ?? 'info',
    publishedAt: entry?.publishedAt ?? '',
    effectiveAt: entry?.effectiveAt ?? '',
    effectiveUntil: entry?.effectiveUntil ?? '',
    title: perLanguage(entry?.title),
    body: perLanguage(entry?.body),
    subjects: (entry?.subjects ?? []).map((subject) =>
      subjectDraft(subject, lang),
    ),
  }
}

/** Field names one per line, blank lines and repeats dropped. */
export function fieldLines(text: string) {
  return [
    ...new Set(
      text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ]
}

const filled = <T extends Record<Language, string>>(text: T) =>
  Object.fromEntries(
    languageValues
      .filter((lang) => text[lang].trim())
      .map((lang) => [lang, text[lang].trim()]),
  )

function subjectFields(draft: SubjectDraft) {
  if (!takesFields(draft.type)) return undefined
  const fields = Object.fromEntries(
    fieldChanges
      .map((change) => [change, fieldLines(draft[change])] as const)
      .filter(([, names]) => names.length),
  )
  return Object.keys(fields).length ? fields : undefined
}

export function subjectInput(draft: SubjectDraft): ChangelogSubjectInput {
  const operation = takesOperation(draft.type) ? draft.operation.trim() : ''
  const fields = subjectFields(draft)
  return {
    type: draft.type,
    id: draft.id,
    ...(operation ? { operation } : {}),
    ...(fields ? { fields } : {}),
  }
}

/** The body is sent when any language has text; validation asks for English then, as the contract does. */
export function changelogInput(draft: ChangelogDraft): ChangelogEntryInput {
  const body = filled(draft.body)
  const maintenance = draft.kind === 'maintenance'
  return {
    kind: draft.kind,
    severity: draft.severity,
    title: filled(draft.title) as ChangelogEntryInput['title'],
    ...(Object.keys(body).length
      ? { body: body as NonNullable<ChangelogEntryInput['body']> }
      : {}),
    ...(draft.publishedAt ? { publishedAt: draft.publishedAt } : {}),
    ...(draft.effectiveAt ? { effectiveAt: draft.effectiveAt } : {}),
    ...(maintenance && draft.effectiveUntil
      ? { effectiveUntil: draft.effectiveUntil }
      : {}),
    subjects: draft.subjects.map(subjectInput),
  }
}

/**
 * The entry as discovery would list it, for the live preview: subjects named from the registry, a
 * subject not picked yet left out. An empty English title shows `untitled`.
 */
export function previewEntry(
  draft: ChangelogDraft,
  options: readonly SubjectOption[],
  untitled: string,
): ShownEntry {
  const input = changelogInput(draft)
  const named = new Map(options.map((option) => [option.key, option.name]))
  return {
    ...input,
    id: draft.id,
    title: { ...input.title, en: input.title.en || untitled },
    subjects: (input.subjects ?? [])
      .filter((subject) => subject.id)
      .map((subject) => {
        const name = named.get(`${subject.type}:${subject.id}`)
        return name ? { ...subject, name: { en: name } } : subject
      }),
  }
}
