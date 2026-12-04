import { describe, expect, it } from 'vitest'
import type { ChangelogEntryAdmin } from '../api/types.ts'
import {
  blankSubject,
  changelogDraft,
  changelogInput,
  previewEntry,
  type ChangelogDraft,
} from './forms.ts'
import { validateChangelog } from './validate.ts'

const stored: ChangelogEntryAdmin = {
  id: '0193f0a1-5c2e-7d41-9b3a-2e6f8c1d4a07',
  kind: 'maintenance',
  severity: 'notice',
  title: { en: 'Database upgrade', de: 'Datenbank-Upgrade' },
  body: { en: '<p>Short.</p>' },
  publishedAt: '2026-12-01T09:00:00Z',
  effectiveAt: '2026-12-10T20:00:00Z',
  effectiveUntil: '2026-12-10T22:00:00Z',
  subjects: [
    {
      type: 'data-service',
      id: 'opendatahub-timeseries-api',
      operation: 'GET /v2/flat/{stationType}',
      fields: { deprecated: ['scode'], added: ['code', 'origin'] },
      name: { en: 'Timeseries API' },
    },
    { type: 'tool', id: 'databrowser' },
  ],
  state: 'published',
  writerKind: 'human',
  writer: 'editor',
  writtenAt: '2026-12-01T09:00:00Z',
}

function draftWith(change: Partial<ChangelogDraft>): ChangelogDraft {
  return { ...changelogDraft(stored, 'en'), ...change }
}

describe('a changelog entry as a draft and back', () => {
  it('gives the stored entry back as it was written', () => {
    const { state, writer, writerKind, writtenAt, id, ...written } = stored
    void [state, writer, writerKind, writtenAt, id]
    const subjects = written.subjects.map(({ name, ...subject }) => {
      void name
      return subject
    })
    const input = changelogInput(changelogDraft(stored, 'en'))
    expect(input).toEqual({
      ...written,
      subjects: [
        {
          ...subjects[0],
          fields: { added: ['code', 'origin'], deprecated: ['scode'] },
        },
        subjects[1],
      ],
    })
  })

  it('names a subject in the language of the editor, else in English', () => {
    const named = {
      ...stored,
      subjects: [
        {
          ...stored.subjects[0]!,
          name: { en: 'Timeseries API', de: 'Zeitreihen-API' },
        },
      ],
    }
    expect(changelogDraft(named, 'de').subjects[0]!.text).toBe('Zeitreihen-API')
    expect(changelogDraft(named, 'it').subjects[0]!.text).toBe('Timeseries API')
  })

  it('names a subject that is gone by its id', () => {
    expect(changelogDraft(stored, 'en').subjects[1]!.text).toBe('databrowser')
  })

  it('starts a new entry as a draft change with a UUIDv7', () => {
    const draft = changelogDraft(undefined, 'en')
    expect(draft.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/)
    expect(
      changelogInput({ ...draft, title: { en: 'Hi', it: '', de: '' } }),
    ).toEqual({
      kind: 'change',
      severity: 'info',
      title: { en: 'Hi' },
      subjects: [],
    })
  })

  it('leaves out the window end of an entry that is no longer maintenance', () => {
    expect(
      changelogInput(draftWith({ kind: 'change' })).effectiveUntil,
    ).toBeUndefined()
  })

  it('sends an operation only for a data service and field changes only where they are taken', () => {
    const provider = {
      ...blankSubject('provider'),
      id: 'noi',
      operation: 'GET /x',
      added: 'a',
    }
    const distribution = {
      ...blankSubject('distribution'),
      id: 'a.b',
      operation: 'GET /x',
      removed: 'old\n\nold\n other ',
    }
    const input = changelogInput(
      draftWith({ subjects: [provider, distribution] }),
    )
    expect(input.subjects).toEqual([
      { type: 'provider', id: 'noi' },
      {
        type: 'distribution',
        id: 'a.b',
        fields: { removed: ['old', 'other'] },
      },
    ])
  })

  it('previews the subjects picked with their registered names', () => {
    const preview = previewEntry(
      draftWith({
        title: { en: '', it: '', de: '' },
        subjects: [
          { ...blankSubject('dataset'), id: 'parking' },
          blankSubject('provider'),
        ],
      }),
      [
        {
          key: 'dataset:parking',
          type: 'dataset',
          id: 'parking',
          name: 'Parking',
        },
      ],
      'Untitled entry',
    )
    expect(preview.title.en).toBe('Untitled entry')
    expect(preview.subjects).toEqual([
      { type: 'dataset', id: 'parking', name: { en: 'Parking' } },
    ])
  })
})

describe('checking a changelog entry before it is saved', () => {
  it('accepts the stored entry', () => {
    expect(validateChangelog(changelogDraft(stored, 'en'))).toEqual({})
  })

  it('asks for an English title, and English first for a body', () => {
    const errors = validateChangelog(
      draftWith({
        title: { en: '', it: 'Ciao', de: '' },
        body: { en: '', it: '<p>Ciao</p>', de: '' },
      }),
    )
    expect(Object.keys(errors).sort()).toEqual(['body.en', 'title.en'])
  })

  it('refuses a title over 200 characters and a body the allowlist refuses', () => {
    const errors = validateChangelog(
      draftWith({
        title: { en: 'x'.repeat(201), it: '', de: '' },
        body: { en: '<script>x</script>', it: '', de: '' },
      }),
    )
    expect(errors['title.en']?.values).toEqual({ max: 200 })
    expect(errors['body.en']?.key).toBe(
      'backoffice.changelog.validation.bodyRefused',
    )
  })

  it('needs a maintenance window to start before it ends', () => {
    expect(
      validateChangelog(draftWith({ effectiveAt: '' })).effectiveAt?.key,
    ).toBe('backoffice.changelog.validation.windowStart')
    expect(
      validateChangelog(draftWith({ effectiveUntil: '2026-12-10T19:00:00Z' }))
        .effectiveUntil?.key,
    ).toBe('backoffice.changelog.validation.windowOrder')
  })

  it('refuses an unpicked subject, a repeated one and a malformed operation', () => {
    const service = changelogDraft(stored, 'en').subjects[0]!
    const errors = validateChangelog(
      draftWith({
        subjects: [
          service,
          { ...service },
          { ...service, operation: 'FETCH /x' },
          blankSubject('dataset'),
        ],
      }),
    )
    expect(Object.keys(errors).sort()).toEqual([
      'subjects.1.id',
      'subjects.2.operation',
      'subjects.3.id',
    ])
  })

  it('caps the subjects at 20 and the fields at 100 a list', () => {
    const many = Array.from({ length: 21 }, (_, index) => ({
      ...blankSubject('dataset'),
      id: `d${index}`,
    }))
    expect(
      validateChangelog(draftWith({ subjects: many })).subjects?.values,
    ).toEqual({ max: 20 })
    const fields = {
      ...blankSubject('distribution'),
      id: 'a.b',
      added: Array.from({ length: 101 }, (_, index) => `f${index}`).join('\n'),
      removed: 'y'.repeat(201),
    }
    const errors = validateChangelog(draftWith({ subjects: [fields] }))
    expect(errors['subjects.0.added']?.values).toEqual({ max: 100 })
    expect(errors['subjects.0.removed']?.values).toEqual({ max: 200 })
  })
})
