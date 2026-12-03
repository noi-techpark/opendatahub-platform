import { describe, expect, it } from 'vitest'
import { contentSampleOf, contentSampleUrl } from './content-sample.ts'

const content = {
  standard: { name: 'opendatahub-content' as const },
  accessURL: 'https://tourism.api.opendatahub.com/v1/Accommodation',
  providers: [{ name: 'IDM', closed: false }],
}

describe('contentSampleUrl', () => {
  it('asks the content API for three records', () => {
    expect(contentSampleUrl(content)).toBe(
      'https://tourism.api.opendatahub.com/v1/Accommodation?pagesize=3',
    )
  })

  it('keeps the query of the access URL and replaces a page size', () => {
    const url = contentSampleUrl({
      ...content,
      accessURL:
        'https://tourism.api.opendatahub.com/v1/Poi?type=1&pagesize=50',
    })
    const query = new URL(url!).searchParams
    expect(query.get('type')).toBe('1')
    expect(query.getAll('pagesize')).toEqual(['3'])
  })

  it('has no sample for another format, upon request, or a URL that is not http', () => {
    expect(
      contentSampleUrl({ ...content, standard: { name: 'gtfs' } }),
    ).toBeUndefined()
    expect(
      contentSampleUrl({
        ...content,
        providers: [{ provider: { name: 'IDM' }, closed: true }],
      }),
    ).toBeUndefined()
    expect(
      contentSampleUrl({ ...content, accessURL: 'javascript:alert(1)' }),
    ).toBeUndefined()
  })
})

describe('contentSampleOf', () => {
  it('formats a page of records and counts them', () => {
    const sample = contentSampleOf(
      '{"TotalResults":120,"Items":[{"Id":"a"},{"Id":"b"}]}',
    )
    expect(sample).toMatchObject({
      shown: 2,
      total: 120,
      empty: false,
      truncated: false,
    })
    expect(sample.text).toContain('\n  "Items": [')
  })

  it('knows an answer without records', () => {
    expect(contentSampleOf('{"TotalResults":0,"Items":[]}').empty).toBe(true)
    expect(contentSampleOf('[]').empty).toBe(true)
    expect(contentSampleOf('{"a":1}')).toMatchObject({
      shown: undefined,
      empty: false,
    })
  })

  it('shows only the beginning of a very long answer', () => {
    const items = Array.from({ length: 3 }, () => ({
      text: 'x'.repeat(30_000),
    }))
    const sample = contentSampleOf(JSON.stringify({ Items: items }))
    expect(sample.truncated).toBe(true)
    expect(sample.display.endsWith('…')).toBe(true)
    expect(JSON.parse(sample.text)).toEqual({ Items: items })
  })

  it('throws on a payload that is not JSON', () => {
    expect(() => contentSampleOf('<html>')).toThrow()
  })
})
