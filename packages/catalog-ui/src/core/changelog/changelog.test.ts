import { describe, expect, it } from 'vitest'
import { changelogEntry } from '../../../test/changelog.ts'
import {
  bodyIn,
  changelogListPath,
  changelogQuery,
  changelogUrl,
  effectiveOf,
  groupByMonth,
  localDate,
  localDateTime,
  resolveSubject,
  subjectChoices,
  subjectLabels,
  parseSubjectKey,
  stateOf,
  subjectKey,
  subjectName,
  subjectPath,
  upcomingBreaking,
  type SubjectRegistry,
} from '../index.ts'

const now = new Date('2026-12-04T12:00:00Z')

describe('subject keys', () => {
  it('name a record as type:id and read back, the id keeping its colons', () => {
    expect(subjectKey({ type: 'data-service', id: 'a:b' })).toBe(
      'data-service:a:b',
    )
    expect(parseSubjectKey('data-service:a:b')).toEqual({
      type: 'data-service',
      id: 'a:b',
    })
  })

  it('refuse an unknown type and a key without id', () => {
    expect(parseSubjectKey('app:console')).toBeUndefined()
    expect(parseSubjectKey('collection:')).toBeUndefined()
    expect(parseSubjectKey('parking')).toBeUndefined()
  })

  it('show the current name, or the id once the record is gone', () => {
    const [service, collection] = changelogEntry().subjects
    expect(subjectName(collection!, 'de')).toBe('Parkplätze')
    expect(subjectName(service!, 'de')).toBe('Open Data Hub timeseries API')
    expect(subjectName({ type: 'tool', id: 'old-tool' }, 'en')).toBe('old-tool')
  })

  it('lead to discovery pages for collections, datasets and providers only', () => {
    expect(subjectPath({ type: 'dataset', id: 'a.b c' })).toBe(
      '/datasets/a.b%20c',
    )
    expect(subjectPath({ type: 'provider', id: 'a22' })).toBe('/providers/a22')
    expect(subjectPath({ type: 'data-service', id: 'x' })).toBeUndefined()
    expect(subjectPath({ type: 'tool', id: 'x' })).toBeUndefined()
  })
})

describe('when an entry takes effect', () => {
  it('is urgent for a breaking change still ahead, not once past', () => {
    expect(effectiveOf(changelogEntry(), now)).toEqual({
      kind: 'ahead',
      at: '2027-03-01T00:00:00Z',
      urgent: true,
    })
    expect(
      effectiveOf(changelogEntry({ effectiveAt: '2026-11-01T00:00:00Z' }), now),
    ).toMatchObject({ kind: 'past', urgent: false })
    expect(
      effectiveOf(changelogEntry({ severity: 'notice' }), now)?.urgent,
    ).toBe(false)
    expect(
      effectiveOf(changelogEntry({ effectiveAt: undefined }), now),
    ).toBeUndefined()
  })

  it('is a window for maintenance with an end, urgent until it ends', () => {
    const entry = changelogEntry({
      kind: 'maintenance',
      effectiveAt: '2026-12-04T10:00:00Z',
      effectiveUntil: '2026-12-04T14:00:00Z',
    })
    expect(effectiveOf(entry, now)).toEqual({
      kind: 'window',
      from: '2026-12-04T10:00:00Z',
      until: '2026-12-04T14:00:00Z',
      urgent: true,
    })
  })

  it('finds the first breaking change still ahead', () => {
    const past = changelogEntry({
      id: 'a',
      effectiveAt: '2026-01-01T00:00:00Z',
    })
    const ahead = changelogEntry({ id: 'b' })
    expect(upcomingBreaking([past, ahead], now)?.id).toBe('b')
    expect(upcomingBreaking([past], now)).toBeUndefined()
  })
})

describe('the state of an unsaved entry', () => {
  it('is a draft without publishedAt, scheduled ahead and published otherwise', () => {
    expect(stateOf({}, now)).toBe('draft')
    expect(stateOf({ publishedAt: '2026-12-05T00:00:00Z' }, now)).toBe(
      'scheduled',
    )
    expect(stateOf({ publishedAt: '2026-12-04T12:00:00Z' }, now)).toBe(
      'published',
    )
  })
})

describe('the body', () => {
  it('is read in the language, else in English with that language named', () => {
    expect(bodyIn({ en: '<p>a</p>', it: '<p>b</p>' }, 'it')).toEqual({
      html: '<p>b</p>',
      lang: 'it',
    })
    expect(bodyIn({ en: '<p>a</p>', de: '  ' }, 'de')).toEqual({
      html: '<p>a</p>',
      lang: 'en',
    })
    expect(bodyIn(undefined, 'en')).toBeUndefined()
  })
})

describe('times', () => {
  it('are shown in the reader’s zone with UTC for the tooltip', () => {
    expect(localDate('2026-12-31T23:30:00Z', 'en', 'Europe/Rome')).toEqual({
      iso: '2026-12-31T23:30:00Z',
      text: '1 Jan 2027',
      utc: '31 Dec 2026, 23:30 UTC',
    })
    expect(
      localDateTime('2026-12-04T09:00:00Z', 'de', 'Europe/Rome')?.text,
    ).toBe('4. Dez. 2026, 10:00')
    expect(localDate(undefined, 'en')).toBeUndefined()
  })

  it('group the entries by the month of the reader’s calendar, in order', () => {
    const entries = [
      { publishedAt: '2027-01-01T00:30:00+01:00' },
      { publishedAt: '2026-12-31T23:30:00Z' },
      { publishedAt: '2026-12-01T10:00:00Z' },
    ]
    const months = groupByMonth(entries, 'it', 'Europe/Rome')
    expect(
      months.map((month) => [month.key, month.label, month.entries.length]),
    ).toEqual([
      ['2027-01', 'gennaio 2027', 2],
      ['2026-12', 'dicembre 2026', 1],
    ])
  })
})

describe('filters', () => {
  it('become the request, unknown subject keys dropped and empty lists left out', () => {
    expect(
      changelogQuery(
        {
          subjects: ['collection:parking', 'nonsense'],
          kinds: ['removal'],
          severities: [],
        },
        { number: 2, size: 20 },
      ),
    ).toEqual({
      subject: ['collection:parking'],
      kind: ['removal'],
      pagenumber: 2,
      pagesize: 20,
    })
  })

  it('become the address of discovery’s changelog, which reads them back', () => {
    const path = changelogListPath({
      subjects: [
        'collection:parking-stations',
        'data-service:opendatahub-timeseries-api',
      ],
      severities: ['breaking'],
    })
    expect(path).toBe(
      '/changelog?subject=collection:parking-stations&subject=data-service:opendatahub-timeseries-api&severity=breaking',
    )
    expect(changelogUrl.read(path.split('?')[1])).toEqual({
      subject: [
        'collection:parking-stations',
        'data-service:opendatahub-timeseries-api',
      ],
      kind: [],
      severity: ['breaking'],
      page: 1,
    })
    expect(changelogListPath()).toBe('/changelog')
    expect(
      changelogUrl.read('subject=app:console&subject=tool:x').subject,
    ).toEqual(['tool:x'])
  })
})

describe('picking a subject', () => {
  const registry: SubjectRegistry = {
    options: [
      { key: 'collection:a', type: 'collection', id: 'a', name: 'Parking' },
      { key: 'provider:b', type: 'provider', id: 'b', name: 'Parking' },
      { key: 'provider:c', type: 'provider', id: 'c', name: 'Parking' },
    ],
    unavailable: [],
  }
  const labels = subjectLabels(registry.options, (type) => type)

  it('labels each option name · type, with the id where two would read alike', () => {
    expect([...labels.values()]).toEqual([
      'Parking · collection',
      'Parking · provider (b)',
      'Parking · provider (c)',
    ])
  })

  it('lists each record by name with its type, with the id where one type has the name twice', () => {
    expect(subjectChoices(registry.options, (type) => type)).toEqual([
      { value: 'collection:a', label: 'Parking', description: 'collection' },
      { value: 'provider:b', label: 'Parking (b)', description: 'provider' },
      { value: 'provider:c', label: 'Parking (c)', description: 'provider' },
    ])
  })

  it('resolves a label, a key, and within a type an id or a name only one record has', () => {
    expect(resolveSubject('Parking · provider (c)', registry, labels)).toBe(
      'provider:c',
    )
    expect(resolveSubject(' collection:a ', registry, labels)).toBe(
      'collection:a',
    )
    expect(resolveSubject('collection:gone', registry, labels)).toBeUndefined()
    expect(resolveSubject('b', registry, labels, 'provider')).toBe('provider:b')
    expect(resolveSubject('Parking', registry, labels, 'collection')).toBe(
      'collection:a',
    )
    expect(
      resolveSubject('Parking', registry, labels, 'provider'),
    ).toBeUndefined()
    expect(resolveSubject('Park', registry, labels)).toBeUndefined()
  })

  it('takes a typed id as it is while the type’s list is unavailable', () => {
    const down = { ...registry, unavailable: ['tool' as const] }
    expect(resolveSubject('databrowser', down, labels, 'tool')).toBe(
      'tool:databrowser',
    )
    expect(resolveSubject('tool:databrowser', down, labels)).toBe(
      'tool:databrowser',
    )
    expect(resolveSubject('nope', down, labels, 'collection')).toBeUndefined()
  })
})
