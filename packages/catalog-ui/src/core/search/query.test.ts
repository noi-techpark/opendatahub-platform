import { describe, expect, it } from 'vitest'
import { searchQuerySerializer } from './query.ts'

describe('searchQuerySerializer', () => {
  it('repeats a list and writes scalars as they are', () => {
    expect(
      searchQuerySerializer({
        q: 'park',
        category: ['mobility', 'tourism'],
        access: ['open', 'partly'],
        pagenumber: 2,
      }),
    ).toBe(
      'q=park&category=mobility&category=tourism&access=open&access=partly&pagenumber=2',
    )
  })

  it('writes the box as one comma-separated value', () => {
    expect(searchQuerySerializer({ bbox: [11.3, 46.47, 11.38, 46.52] })).toBe(
      'bbox=11.3%2C46.47%2C11.38%2C46.52',
    )
  })

  it('leaves out what is not set and encodes a WKT area', () => {
    expect(
      searchQuerySerializer({
        shape: 'POLYGON ((1 2, 3 2, 3 4, 1 2))',
        license: undefined,
      }),
    ).toBe('shape=POLYGON+%28%281+2%2C+3+2%2C+3+4%2C+1+2%29%29')
  })
})
