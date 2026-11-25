import { describe, expect, it } from 'vitest'
import { featureRows } from './feature-rows.ts'

describe('featureRows', () => {
  it('labels the record attributes and leaves out what is only for the map', () => {
    expect(
      featureRows({
        id: 'st-1',
        title: 'Station',
        kind: 'bike',
        region_id: 3,
        address: ' Via Roma 1 ',
        empty: '',
        count: 1,
        members: '[]',
        nested: { a: 1 },
      }),
    ).toEqual([
      { key: 'id', label: 'Id', value: 'st-1' },
      { key: 'region_id', label: 'Region id', value: '3' },
      { key: 'address', label: 'Address', value: 'Via Roma 1' },
    ])
  })

  it('has no rows for a feature without attributes', () => {
    expect(featureRows(undefined)).toEqual([])
  })
})
